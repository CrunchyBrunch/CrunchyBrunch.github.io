# Cedar Annex

Cedar Annex is the one fictional building this site is built around. It is a teaching model, not a design.

The code definition is `data/cedar-annex.ts`. Change the building there, and only there.

## Where it comes from

The definition follows the SDI showcase drawing set, because the published SDI screenshots show that set:

| Sheet | Content |
| --- | --- |
| A-101 | First floor plan. Architectural. SDI skips it. |
| S-101 | Second floor framing plan. Concrete beams B1–B6 and columns C1, C2. Top of slab +4200. |
| S-102 | Roof framing plan. Steel beams, and one beam mark (B7) that no schedule lists. |
| S-501 | Beam and column schedules. |

Source: `scripts/showcase/make_showcase_set.py` in the SDI repository.

The SDI repository also has `scripts/generate_synthetic.py`. It draws two sheets with the Cedar Annex name, but a different building: three grid lines each way, steel members, sheets S101 and S601. That set is not Cedar Annex as defined here.

## The building

| Item | Value | Source |
| --- | --- | --- |
| Grid | Lines 1–5 by A–C | Drawings |
| Bays | 7.8 m (1–5) and 5.6 m (A–C) | Drawings measure 7.76 m and 5.64 m at 1:100. Rounded for this site. |
| Second floor | +4.20 m | S-101 |
| Roof | +7.80 m | Set for this site |
| Columns | C1 400 × 400 on the edges, C2 500 × 500 inside, foundation to roof | S-101, S-501. "Foundation to roof" set for this site. |
| Second-floor beams | Line A: B1 B2 B2 B1. Line B: B3 ×4. Line C: B1 B2 B4 B1. Lines 1 and 5: B5. Lines 2–4: B6. | S-101 |
| Roof beams | Steel, pinned at both ends | S-102. "Pinned" set for this site. |
| Concrete | E = 25 GPa, uncracked gross sections | Set for this site |

## The deliberate mistake

S-101 labels B4 (between grids 3 and 4 on line C) as 300 × 600. S-501 schedules B4 as 300 × 450. This is the one size discrepancy SDI finds in its showcase. The site keeps it.

B7 on S-102 is a mark that no schedule lists. The site doesn't use it yet.

## What the site computes

The homepage frame is grid line C from the foundation to the roof: five C1 columns, beams B1 B2 B4 B1 at the second floor, and pinned steel roof beams. Column bases are fixed. Second-floor joints are rigid.

`lib/frame.ts` solves it by the direct stiffness method: linear elastic, small displacements, no P-delta, no self-weight. `tests/` checks it against closed-form results (cantilever, fixed-ended beam, fixed-base portal frame) and checks equilibrium of the Cedar Annex frame.

Run the tests with `pnpm test` (Node 22.18 or newer runs TypeScript directly).

## Rules

- No AISC database values and no ASCE-derived content. The concrete members are rectangles, so their properties come from their sizes. The steel roof beams act only as pinned ties. Their area (0.005 m²) is a stand-in set for this site, not a W-shape property. It lets the far end of the roof move slightly less than the pushed end.
- Every assumption above that says "set for this site" must stay visible on the page where it matters.
- No result here is a design value.
