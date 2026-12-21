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
| `pnpm share-images` | Redraws `public/og/` from the built site. Needs Edge or Chrome. |

The site is [Astro](https://astro.build/). It builds to plain HTML. The homepage building is TypeScript and WebGL 2 with no framework and no 3D library.

## Where things are

- Profile and links: `data/site.ts`
- Project cards and case studies: `data/projects.ts`
- Homepage: `src/pages/index.astro`. The five stages: `src/components/Building.astro`
- Cedar Annex, the fictional building: `data/cedar-annex.ts`, described in `docs/cedar-annex.md`. Run `pnpm test` after changing it.
- Solver and geometry: `lib/`. Live view and controls: `src/scripts/`
- Styles: `src/styles/`

## Visual design

The site is drawn like a whiteprint, the blue-line copies that drawing sets were issued on. One blue ink serves for lettering and structure. Red is only for forces and mistakes. Text never animates in, and the building moves only because of a force or the visitor.

Lettering is Routed Gothic, traced by Darren Embry from a Leroy drafting template (SIL Open Font License, `public/fonts/routed-gothic-OFL.md`). The files are unmodified apart from WOFF2 compression, because the license reserves the name. Reading text is Atkinson Hyperlegible Next.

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

After purchasing and approving a domain:

1. Add an Actions repository variable named `CUSTOM_DOMAIN` with the bare domain, such as `brooksestadt.com`.
2. Add the DNS records GitHub Pages requests.
3. Run the deployment workflow again. It will build without a repository base path and create the required `CNAME` file.
4. Enable **Enforce HTTPS** in GitHub Pages after DNS verification succeeds.

Do not add a sample domain before it is owned.

## Publication safety

Before adding public case-study material:

- Keep source, employer templates, internal documentation, and real project files and calculations private.
- Do not add the AISC Shapes Database or ASCE-derived reference content.
- Use only authorized examples rendered from demonstration data. Stage uncertain materials outside `public/` for review.
- Keep client names, project numbers, addresses, network details, credentials, and local environment files out of the repository.
- Confirm the résumé, contact links, and social-preview public URL are current.

The case studies in `data/projects.ts` are intentionally qualitative and avoid invented performance metrics.
