import { defineConfig } from "astro/config";

// The Pages workflow sets both. A project repository needs a base path; a user site or custom domain doesn't.
const site = process.env.SITE_URL || "https://crunchybrunch.github.io/";
const base = process.env.SITE_BASE_PATH || "/";

export default defineConfig({
  site,
  base,
  outDir: "./out",
  trailingSlash: "ignore",
  build: { format: "directory", inlineStylesheets: "auto" },
  devToolbar: { enabled: false },
  server: { port: 3000 },
});
