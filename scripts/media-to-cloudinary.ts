/**
 * Moves pictures uploaded before Cloudinary was set up into Cloudinary:
 *
 *   npm run media:cloudinary -- --dry-run     list what would be moved, change nothing
 *   npm run media:cloudinary                  move them
 *   npm run media:cloudinary -- --from <dir>  read locally stored files from another folder
 *                                             (a backup of .data/uploads, say)
 *
 * It needs DATABASE_URL and the Cloudinary settings, from .env.local or the
 * environment. The same move can be started from the Media library in the
 * admin panel, which is the way to do it on a host with no terminal.
 *
 * Nothing is deleted: each file is copied, checked, and only then is the
 * database pointed at the copy. See src/server/storage/migrate.ts.
 */
import "./env";
import { resolve } from "node:path";
import { closeDb } from "../src/server/db/client";
import { env, hasDatabase } from "../src/server/env";
import { describeError, isDatabaseUnreachable } from "../src/server/errors";
import { moveToCloudinary } from "../src/server/storage/migrate";

function argument(name: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? "" : (process.argv[index + 1] ?? "");
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const from = argument("from");
  if (!hasDatabase()) throw new Error("DATABASE_URL is not set. Add it to .env.local (see .env.example).");
  if (!env.cloudinary) throw new Error("Cloudinary is not set up. Add CLOUDINARY_URL to .env.local (see .env.example).");

  console.log(`[media] ${dryRun ? "Checking" : "Moving"} pictures into the Cloudinary cloud "${env.cloudinary.cloudName}", folder "${env.cloudinary.folder}".`);
  const result = await moveToCloudinary({
    dryRun,
    uploadsDir: from ? resolve(from) : undefined,
    log: (message) => console.log(`[media] ${message}`),
  });

  if (dryRun) {
    console.log(`[media] ${result.moved.length} would be moved, ${result.failed.length} cannot be read. Nothing was changed.`);
  } else {
    console.log(`[media] ${result.moved.length} moved, ${result.failed.length} left as they were, ${result.remaining} still outside Cloudinary.`);
    if (result.leftovers.length) console.log(`[media] An old address is still written in: ${result.leftovers.join(", ")}. It keeps working; have a look when convenient.`);
    if (result.moved.length) console.log("[media] A running website shows the new addresses once its cached pages are refreshed: save any item in the admin panel, or restart it.");
  }
  if (result.failed.length) process.exitCode = 1;
}

main()
  .catch((error) => {
    if (isDatabaseUnreachable(error)) console.error("[media] The database cannot be reached. Is it running?");
    else console.error("[media] stopped:", describeError(error));
    process.exitCode = 1;
  })
  .finally(() => closeDb());
