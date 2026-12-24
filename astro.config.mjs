import { defineConfig } from "astro/config";

// The Pages workflow sets both. A project repository needs a base path; a user site doesn't.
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
  // Pages load only from this site. GitHub Pages can't send headers, so Astro writes this as a meta tag.
  // It applies to the built site, not to `pnpm dev`.
  security: {
    csp: {
      directives: ["default-src 'self'", "font-src 'self' data:", "object-src 'none'", "base-uri 'none'", "form-action 'none'"],
      styleDirective: { resources: ["'self'", { resource: "'unsafe-inline'", kind: "attribute" }] },
    },
  },
});
