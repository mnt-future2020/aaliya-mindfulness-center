import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // The site shows pictures through its own component, which asks for a picture in /public/images
  // by an address that changes when the file does (src/lib/picture-version.ts).
  {
    files: ["src/components/**", "src/app/(site)/**"],
    ignores: ["src/components/ui/picture.tsx"],
    rules: {
      "no-restricted-imports": ["error", { paths: [{ name: "next/image", message: "Use @/components/ui/picture, so a replaced picture shows at once on the live site." }] }],
    },
  },
]);

export default eslintConfig;
