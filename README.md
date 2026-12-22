# Brooks Estadt: Engineering Portfolio

A static personal portfolio for structural-engineering recruiting, career fairs, and concise project case studies. The site keeps professional work sanitized while giving public personal software direct GitHub and demo links.

## Local development

Requirements: Node.js 22.23.4 or newer (an even-numbered version) and pnpm 11.

```powershell
pnpm install
pnpm dev
```

Open `http://localhost:3000/`.

| Command | What it does |
| --- | --- |
| `pnpm lint` | ESLint |
| `pnpm test` | Solver, building and content tests |
| `pnpm build` | TypeScript check, then the static site in `out/` |
| `pnpm build:static` | The static site only. The Pages workflow uses this. |
| `pnpm share-images` | Redraws `public/og/` from the built site. Add a name, such as `wind`, to redraw one. Needs Edge or Chrome. |

The site is [Astro](https://astro.build/). It builds to plain HTML. The homepage building is TypeScript and WebGL 2 with no framework and no 3D library.

## Where things are

- Profile and links: `data/site.ts`
- Project cards and case studies: `data/projects.ts`
- Homepage: `src/pages/index.astro`. The five stages: `src/components/Building.astro`
- The article on wind: `src/pages/wind.astro`. Its mechanics are in `lib/wind.ts`, its drawings in `lib/wind-figures.ts` and its live sentences in `lib/wind-words.ts`.
- Cedar Annex, the fictional building: `data/cedar-annex.ts`, described in `docs/cedar-annex.md`. Run `pnpm test` after changing it.
- Solver and geometry: `lib/`. Live view and controls: `src/scripts/`
- Styles: `src/styles/`

## Visual design

The rules and their reasons are in `docs/design-system.md`. Every value is in `src/styles/tokens.css`, which the page and the 3D model both read. `/design-system/` shows the system live; it is not linked or indexed.

In short: one family (Hanken Grotesk) in two weights, flush left, on white. Color names a thing: warm gray is concrete, gray-blue is steel, rust is a force or a mistake, navy is a control or the member in question. Text never animates in, and the building moves only because of a force or the visitor.

Keep each screenshot, its caption and its full-size link together when refreshing an example. For visible changes, check a desktop and a phone width, the keyboard, reduced motion, and the page with JavaScript off.

## Résumé

The résumé is `public/brooks-estadt-resume.pdf`. To replace it, keep the same file name, or change `resumePath` in `data/site.ts`.

## GitHub Pages

The workflow at `.github/workflows/deploy-pages.yml` builds and deploys the static `out/` directory on every push to `main`. It runs the checks in `.github/workflows/checks.yml` (lint, TypeScript and tests) first and stops if they fail. Pull requests run the same checks and never deploy.

1. Create a new repository for this portfolio. Do not reuse an engineering-tool repository.
2. Initialize this directory as that repository, commit, and push to `main`.
3. In GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
4. Run the **Deploy portfolio to GitHub Pages** workflow or push to `main`.
5. Review the generated Pages URL before sharing it.

The workflow supports both a user-site repository such as `CrunchyBrunch.github.io` and an ordinary project repository. It computes the required base path automatically.

## Custom domain

GitHub ignores a `CNAME` file when a workflow deploys the site, so the domain is set in **Settings → Pages**. The workflow only needs to know the address, for links, the sitemap and share images. Do these in order:

1. Buy the domain. In your GitHub profile settings, open **Pages**, add the domain and create the `TXT` record it asks for. This stops anyone else from claiming it on GitHub.
2. In this repository, open **Settings → Pages** and enter the domain under **Custom domain**.
3. At the registrar, add the DNS records that [GitHub's guide](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site) lists for an apex domain, and a `CNAME` record for `www` that points to `crunchybrunch.github.io`.
4. Add an Actions repository variable named `CUSTOM_DOMAIN` with the bare domain. Run the deploy workflow.
5. When GitHub shows the DNS check as passed, turn on **Enforce HTTPS**.
6. Check that the old address forwards to the new one. The QR codes in `share/` use the old address.

Do not add a sample domain before it is owned.

## Publication safety

Before adding public case-study material:

- Keep source, employer templates, internal documentation, and real project files and calculations private.
- Do not add the AISC Shapes Database or ASCE-derived reference content.
- Use only authorized examples rendered from demonstration data. Stage uncertain materials outside `public/` for review.
- Keep client names, project numbers, addresses, network details, credentials, and local environment files out of the repository.
- Confirm the résumé, contact links, and social-preview public URL are current.

The case studies in `data/projects.ts` are intentionally qualitative and avoid invented performance metrics.
