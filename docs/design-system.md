# Design system

Clean, modern, engineering first. The building is the only loud thing on the page.

`src/styles/tokens.css` holds every value. The page, the build-time drawing and the live 3D model all read it, so they can't drift apart. `/design-system/` shows the system live. It is not linked or indexed.

## Where it comes from

| Precedent | What it does | What we take |
| --- | --- | --- |
| The first version of this site | Navy, paper and rust, in a plain humanist sans | The palette, with a job for each color |
| Guy Nordenson and Associates, structural engineers | One DIN, black on white, nothing else | Restraint is normal in this field |
| Vitsœ | One Univers, two weights, one link color | One family for everything |
| Walter P Moore, SOM | One light sans; photographs of buildings carry the color | The building carries the color |
| NASA Graphics Standards Manual, 1975 | Helvetica Light and Medium, flush left. One active red, on white or a light neutral only, beside a warm gray | Two weights, flush left, one warm accent, warm gray as its partner |
| Bartosz Ciechanowski | Neutral page; color marks what is being explained | Color is information |

## Rules

1. **Color names a thing.** Warm gray is concrete. Gray-blue is steel. Rust is force, or a mistake. Navy is the member in question, or something you can press.
2. **Rust is never decoration.** No rust links, buttons, rules or headings.
3. **One family, two weights.** Hanken Grotesk, regular and medium. No italics, no capitals for labels, no monospace. Figures are tabular.
4. **Flush left.** Never centered, never justified. Numbers in tables align right.
5. **Space and hairlines separate things.** No boxes around boxes, no shadows, no gradients. A thin line only where a list or table needs one.
6. **Two grounds.** White for the drawing and the page. Warm gray for notes beside the drawing.
7. **Movement has a cause.** The building moves because of a force or the visitor. Text never animates in.

## Color

| Token | Value | Job |
| --- | --- | --- |
| `--paper` | `#ffffff` | The page and the drawing |
| `--notes` | `#f6f5f2` | Notes beside the drawing |
| `--ink` | `#152029` | Text |
| `--ink-soft` | `#55616b` | Second-level text |
| `--navy` | `#163a57` | Controls, links, the picked member |
| `--force` | `#bf4318` | Loads, reactions, mistakes |
| `--concrete-*` | warm grays | Columns and floor beams |
| `--steel-*` | gray-blues | Roof beams |

`tests/design.test.mjs` checks that every text pair reaches a contrast of at least 4.5 to 1.

## Type

| Token | Size | Use |
| --- | --- | --- |
| `--title-l` | 38 to 57 px | One per page |
| `--title-m` | 28 to 40 px | Sections |
| `--title-s` | 24 to 28 px | Sections inside a project |
| `--text-xl` | 22 px | Introductions, results |
| `--text-l` | 18 px | Reading |
| `--text-m` | 16 px | Controls, captions, lists |
| `--text-s` | 14 px | Labels on drawings, table heads |

## Changing it

Change a token, not a rule that uses it. Then run `pnpm test`, look at `/design-system/`, and check the homepage at a desktop and a phone width.
