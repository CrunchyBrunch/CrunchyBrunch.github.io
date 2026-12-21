import type { APIRoute } from "astro";
import { withBasePath } from "../../data/site";

export const GET: APIRoute = ({ site }) => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(withBasePath("/sitemap.xml"), site)}\n`);
