import type { APIRoute } from "astro";
import { projects } from "../../data/projects";
import { withBasePath } from "../../data/site";

export const GET: APIRoute = ({ site }) => {
  const paths = ["/", "/projects/", ...projects.map((project) => `/projects/${project.slug}/`), "/wind/", "/check-my-math/"];
  const urls = paths.map((path) => `<url><loc>${new URL(withBasePath(path), site)}</loc></url>`).join("");
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`, { headers: { "Content-Type": "application/xml" } });
};
