/**
 * Builds the site with the bundler this machine can run.
 *
 * Next.js builds with Turbopack, which lives inside its native compiler. That compiler is a
 * binary made for recent systems: on Linux it needs glibc 2.30, and some hosts (Hostinger's
 * build servers among them) are older than that. There it cannot be loaded, and `next build`
 * stops before it has built anything.
 *
 * So this script looks first. If the native compiler loads, it runs `next build` as it always
 * did. If it is installed but will not load, it runs `next build --webpack`, which Next.js
 * supports with its portable WebAssembly compiler. Next.js downloads that compiler from the
 * npm registry by itself the first time it is needed, so the build server must reach the registry.
 * That build is slower; the site it produces behaves the same.
 *
 * Arguments are passed on: `node scripts/build.mjs --debug` runs `next build --debug`.
 */
import { spawn, spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(join(process.cwd(), "package.json"));

/** The native compiler packages npm installed for this machine, e.g. @next/swc-linux-x64-gnu. */
function nativeCompilers() {
  try {
    const scope = dirname(dirname(require.resolve("next/package.json")));
    return readdirSync(join(scope, "@next"))
      .filter((name) => name.startsWith("swc-") && !name.includes("wasm"))
      .map((name) => `@next/${name}`);
  } catch {
    return [];
  }
}

/** Whether one package loads. Tried in a process of its own, so a bad binary cannot take this one down. */
function loads(name) {
  const probe = spawnSync(process.execPath, ["-e", "require(process.argv[1])", name], { cwd: process.cwd(), stdio: "ignore" });
  return probe.status === 0;
}

const installed = nativeCompilers();
// With none installed, Next.js fetches the right one by itself, so only a compiler that is
// there and will not load sends the build down the other road.
const fallback = installed.length > 0 && !installed.some(loads);

if (fallback) {
  console.log(`[build] The native Next.js compiler cannot run on this machine (${installed.join(", ")}).`);
  console.log("[build] Building with webpack and the WebAssembly compiler instead. This takes longer.");
}

const next = require.resolve("next/dist/bin/next");
const build = spawn(process.execPath, [next, "build", ...(fallback ? ["--webpack"] : []), ...process.argv.slice(2)], { stdio: "inherit" });

build.on("error", (error) => {
  console.error("[build] next build could not be started:", error.message);
  process.exit(1);
});
build.on("exit", (code, signal) => {
  if (signal) console.error(`[build] next build was stopped by ${signal}.`);
  process.exit(code ?? 1);
});
