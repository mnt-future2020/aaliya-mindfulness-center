// @ts-check

// Plain JavaScript on purpose. A TypeScript config has to be compiled before it can be read,
// and not every build server can run the compiler that does it (see scripts/build.mjs).

/** @type {import('next').NextConfig} */
const nextConfig = {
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

export default nextConfig;
