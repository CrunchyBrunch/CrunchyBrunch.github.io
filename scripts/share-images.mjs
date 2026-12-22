/**
 * Makes the 1200 × 630 share images in public/og. Run `pnpm build:static` first, then `pnpm share-images`.
 * Name an image to redraw only that one: `pnpm share-images wind`.
 * The building is the live one from the built homepage, pulled at a corner.
 */
import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launch, serve } from "./browser.mjs";

const sharp = createRequire(createRequire(import.meta.url).resolve("astro"))("sharp");
const out = fileURLToPath(new URL("../out", import.meta.url));
const { projects } = await import("../data/projects.ts");
const site = await serve(out);
const browser = await launch();
const page = await browser.page({ width: 1200, height: 630 });
const only = process.argv[2];
const save = async (name) => {
  if (only && only !== name) return;
  const png = await sharp(await page.shot()).png({ palette: true, quality: 90, compressionLevel: 9 }).toBuffer();
  await writeFile(new URL(`../public/og/${name}.png`, import.meta.url), png);
  console.log(name, `${Math.round(png.length / 1024)} KB`);
};

await page.open(`${site.url}/`, 0);
await page.run(`
  document.head.insertAdjacentHTML("beforeend", "<style>.site-header,.hero-side,.hero-facts,.pull-note,.stage-nav{display:none!important}.hero{display:block!important;padding-top:52px!important}.hero h1{font-size:62px!important}.region-hero{left:8%!important;right:3%!important;top:29%!important;bottom:4%!important}.stand{height:630px!important}.who{position:absolute;left:58px;bottom:44px;font-size:26px;z-index:9}</style>");
  document.body.insertAdjacentHTML("beforeend", "<p class=who>Brooks Estadt</p>");
  window.dispatchEvent(new Event("resize"));
  await document.fonts.ready;
  await new Promise((done) => setTimeout(done, 1350));
`);
await save("home");

// The wind article: its own first drawing, larger.
await page.open(`${site.url}/wind/`, 0);
await page.run(`
  document.head.insertAdjacentHTML("beforeend", "<style>.site-header,.by,.lede,.press-notes,.press-hint,.idea,.site-footer{display:none!important}.wind-head{display:block!important;padding:44px 56px 0!important}.wind-head h1{font-size:62px!important}.press-stand{position:fixed!important;inset:0;height:630px!important}.press-area{inset:21% 2% 1% 9%!important}.labels .reaction{font-size:17px}.labels .force{font-size:22px!important}.who{position:absolute;left:58px;bottom:44px;font-size:26px;z-index:9}</style>");
  document.body.insertAdjacentHTML("beforeend", "<p class=who>Brooks Estadt</p>");
  window.dispatchEvent(new Event("resize"));
  await document.fonts.ready;
  await new Promise((done) => setTimeout(done, 1500));
`);
await save("wind");

for (const project of projects) {
  const picture = project.leadFigure ?? project.figures?.[0] ?? project.screenshot;
  const tall = picture.height > picture.width;
  await page.open(`${site.url}/projects/${project.slug}/`, 200);
  await page.run(`
    const name = ${JSON.stringify(project.name)};
    document.body.innerHTML = '<div style="position:fixed;inset:0;background:var(--paper);display:grid;grid-template-columns:${tall ? "1fr 330px" : "430px 1fr"};gap:48px;padding:56px 0 0 64px;color:var(--ink)">'
      + '<div style="display:flex;flex-direction:column;justify-content:space-between;padding-bottom:48px"><p style="font-size:${tall ? 88 : 54}px;line-height:1.04;letter-spacing:-0.035em;font-weight:var(--medium);margin:0">' + name.replace("&", "&amp;") + '</p><p style="font-size:26px;margin:0">Brooks Estadt</p></div>'
      + '<div style="overflow:hidden;border:1px solid var(--line-strong);border-width:1px 0 0 1px;background:var(--paper)"><img src="${site.url}${picture.src}" style="${tall ? "width:330px" : "height:640px;width:auto;max-width:none"};display:block;border:0"></div></div>';
    await Promise.all([...document.images].map((image) => image.decode()));
    await document.fonts.ready;
  `);
  await save(project.slug);
}
await browser.close();
site.close();
