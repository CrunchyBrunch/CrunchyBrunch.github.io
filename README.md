# Brooks Estadt: Engineering Portfolio

A static personal portfolio for structural-engineering recruiting, career fairs, and concise project case studies. The site keeps professional work sanitized while giving public personal software direct GitHub and demo links.

## Local development

Requirements:

- Node.js 22.13 or newer
- pnpm 11

Install and run:

```powershell
pnpm install
pnpm dev
```

Open `http://localhost:3000/`.

Create the Sites-compatible production build:

```powershell
pnpm build
```

Create the static GitHub Pages export in `out/`:

```powershell
pnpm build:static
```

## Updating content

- Profile and link placeholders: `data/site.ts`
- Project cards and case studies: `data/projects.ts`
- Homepage sections: `app/page.tsx`
- Cedar Annex, the fictional building behind the homepage frame and plan check: `data/cedar-annex.ts`, described in `docs/cedar-annex.md`. Run `pnpm test` after changing it.
- Visual system: `app/globals.css`

Add the confirmed LinkedIn URL, contact email, and résumé path in `data/site.ts`. Keep the visible disabled states until each destination is real; the site intentionally avoids dead links.

## Visual design and review

Use OpenAI’s Frontend Skill (`frontend-skill`) for composition and hierarchy. Use OpenAI Product Design for reference gathering, comparing alternatives and visual QA. The user-level install reviewed for this portfolio includes the original OpenAI skill and Product Design 0.1.56. Taste Skill 2.5.1 (`design-taste-frontend`, source revision `952435f`) is supplementary guidance for typography, spacing and inspecting rendered pages. These are authoring tools. The portfolio builds using its own dependencies.

For the two personal software studies, start with the app’s actual interface and its own v1.0.0 toolkit under `design/brand/` in the corresponding repository. Use the portfolio’s cream canvas, navy actions, existing copy and approved SVG marks. The editorial still lifes in `public/project-editorials/` are generated illustrations of demo garments and a sample meal. The interface excerpts are crops of the full, authentic screenshots in `public/project-evidence/`. Keep each crop, caption and full-image destination together when refreshing an example.

For meaningful frontend changes:

1. Capture the existing local page at desktop and phone widths with the same content and browser zoom. For changes to art direction, render alternatives with the actual copy and assets.
2. Open the screenshots side by side. Inspect the first viewport and scroll through the changed content. Check hierarchy, line breaks, image crops and legibility at actual size. Record the selected treatment and any correction the comparison prompted.
3. Capture the implementation again at the same widths. Check the narrowest supported layout, keyboard focus, image alternatives, reduced motion and link destinations. Compare an unaffected page when changing a shared component. Keep review screenshots outside the public export.
4. Run lint, TypeScript, the production build and the Pages static export. Verify the selected local preview after the builds.

## Résumé

When the current résumé is approved, place the PDF in `public/` (for example `public/brooks-estadt-resume.pdf`), set `resumePath` in `data/site.ts`, and replace the disabled résumé controls with links that use that value.

## GitHub Pages

The workflow at `.github/workflows/deploy-pages.yml` builds and deploys the static `out/` directory on every push to `main`. It runs the checks in `.github/workflows/checks.yml` (lint and TypeScript) first and stops if they fail. Pull requests run the same checks and never deploy.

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
