// Tailwind is compiled once, by whichever bundler is building the site.
//
// Turbopack (the usual one) does it with the loader named in next.config.mjs, so there is
// nothing left for PostCSS to do there. webpack has no such loader: it is used only where
// Turbopack cannot run (see scripts/build.mjs), and Tailwind then runs here, as a PostCSS plugin.
// Next.js sets TURBOPACK in the environment whenever Turbopack is the bundler.
const config = {
  plugins: process.env.TURBOPACK ? {} : { "@tailwindcss/postcss": {} },
};

export default config;
