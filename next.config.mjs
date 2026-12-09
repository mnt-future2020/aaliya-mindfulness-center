// @ts-check

// Plain JavaScript on purpose. A TypeScript config has to be compiled before it can be read,
// and not every build server can run the compiler that does it (see scripts/build.mjs).

import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));

/**
 * A short stamp made from every file in /public/images: their names and their contents.
 * It ends each picture's address (src/lib/picture-version.ts), so replacing a file, even under
 * the same name, gives the pictures new addresses and no browser or network shows a kept copy.
 */
function picturesVersion() {
  const hash = createHash("sha1");
  const read = (folder, within) => {
    const entries = readdirSync(folder, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const path = join(folder, entry.name);
      const name = `${within}/${entry.name}`;
      if (entry.isDirectory()) read(path, name);
      else hash.update(name).update(readFileSync(path));
    }
  };
  try {
    read(join(root, "public", "images"), "");
  } catch {
    return "0";
  }
  return hash.digest("hex").slice(0, 10);
}

/** The stamp the last build put into its pages, so the running server accepts exactly those addresses. */
function builtVersion() {
  try {
    const built = JSON.parse(readFileSync(join(root, ".next", "required-server-files.json"), "utf8"));
    return built.config?.env?.NEXT_PUBLIC_PICTURES_VERSION || null;
  } catch {
    return null;
  }
}

/** @param {string} phase @returns {import('next').NextConfig} */
const nextConfig = (phase) => {
  // "phase-production-server" is `next start`: the pages are already built, with their stamp in them
  const pictures = (phase === "phase-production-server" && builtVersion()) || picturesVersion();
  return {
    env: { NEXT_PUBLIC_PICTURES_VERSION: pictures },
    cacheComponents: true,
    partialPrefetching: true,
    images: {
      formats: ["image/avif", "image/webp"],
      // 90 is for the home hero's central figure, which is looked at closely
      qualities: [75, 90],
      // While developing, pictures are sent as they are, not as resized copies. A resized copy is kept
      // (four hours by default) and goes on being sent after its file in /public is replaced under the
      // same name; sent as it is, a replaced picture shows on the next refresh. Builds are not affected.
      ...(process.env.NODE_ENV === "development" ? { unoptimized: true } : {}),
      // A local picture is resized from its plain address, or from /images with the current stamp.
      // No other query string is accepted, so nobody can make the server keep endless copies.
      localPatterns: [
        { pathname: "/**", search: "" },
        { pathname: "/images/**", search: `?v=${pictures}` },
      ],
      // pictures uploaded from the admin panel are kept in Cloudinary (or, before it was set up, Vercel Blob)
      remotePatterns: [
        { protocol: "https", hostname: "res.cloudinary.com" },
        { protocol: "https", hostname: "**.public.blob.vercel-storage.com" },
      ],
    },
    // the Postgres driver, the image library, the mailer and the storage client run as they are, not bundled
    serverExternalPackages: ["pg", "sharp", "nodemailer", "@vercel/blob"],
    // The Videos page became the Gallery (photos and videos). Old links and bookmarks still arrive.
    async redirects() {
      return [
        { source: "/videos", destination: "/gallery", permanent: true },
        { source: "/admin/gallery", destination: "/admin/gallery/photos", permanent: false },
        { source: "/admin/videos", destination: "/admin/gallery/videos", permanent: false },
        { source: "/admin/videos/edit", destination: "/admin/gallery/videos/edit", permanent: false },
      ];
    },
    // sent with every response; the admin area adds its own stricter set in src/proxy.ts
    async headers() {
      return [
        {
          source: "/:path*",
          headers: [
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
            { key: "X-Frame-Options", value: "SAMEORIGIN" },
            { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
          ],
        },
      ];
    },
    // Tailwind under Turbopack. Under webpack it runs through PostCSS instead: see postcss.config.mjs.
    turbopack: {
      rules: {
        "*.css": {
          loaders: ["@tailwindcss/turbopack"],
          as: "*.css",
        },
      },
    },
  };
};

export default nextConfig;
