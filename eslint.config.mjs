import { defineConfig, globalIgnores } from "eslint/config";
import astro from "eslint-plugin-astro";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["out/**", "dist/**", ".astro/**", ".tmp/**", ".next/**", ".vinext/**", ".wrangler/**", ".pnpm-store/**"]),
  ...tseslint.configs.recommended,
  ...astro.configs.recommended,
]);
