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
| Floors | Rigid in their own plane | Set for this site |
| Floor masses | 210 t at the second floor, 45 t at the roof. Used for the sway, and for the weight in the wind article. | Set for this site |
| Damping | 5% of critical. Used only for the sway. | Set for this site |
| Roof beam shape | 264 × 138 × 9.5 × 6.5 mm, an invented shape (CA-4). Drawn and measured, never used in a calculation. | Set for this site |

## The deliberate mistake

S-101 labels B4 (between grids 3 and 4 on line C) as 300 × 600. S-501 schedules B4 as 300 × 450. This is the one size discrepancy SDI finds in its showcase. The site keeps it.

B7 on S-102 is a mark that no schedule lists. The site doesn't use it yet.

## What the site computes

The homepage solves the whole building for sideways loads, in the browser.

- `lib/frame.ts` solves one plane frame by the direct stiffness method: linear elastic, small displacements, no P-delta, no self-weight.
- `lib/building.ts` joins the eight grid-line frames (A to C and 1 to 5) with rigid floors. Six unknowns remain: two movements and a twist at each level. It also turns wall wind into floor forces, and steps the free sway through time.
- `lib/solids.ts` bends the drawn members to match. `lib/view.ts` projects them. `src/scripts/gl.ts` draws them.
- `lib/sections.ts` matches caliper readings to eight invented shapes. `lib/transfer.ts` makes the copying mistake in the Draw stage.
- The B4 comparison in the Check stage is grid line C alone (`gridlineCFrame`), with a push down at midspan.

The wind article (`/wind/`) uses the same building:

- `lib/wind.ts` follows a 100 kN push from any spot on the long wall to the fifteen column bases, by superposition of one push at each floor. It also has the one-bay frame and tipping formulas.
- `lib/trace.ts` turns that path into lines whose width is force. The route through a floor is a drawing convention. Only the amounts are calculated.
- The one-bay frames use bay A to B: 5.6 by 4.2 m, so the diagonal is 7.0 m. The diagonal is an invented 50 mm square steel bar.
- The tipping example spreads the two floor masses over the height: 255 t over 7.8 m.

`tests/` checks the plane frame against closed-form results, and the building against hand arithmetic, equilibrium and `tests/independent/space-frame.mjs`. That file is a separate full 3D model that shares no code with `lib/`. `tests/independent/plane-checks.mjs` does the same for the one-bay frames. Keep both separate. The `/check-my-math/` page prints the same comparisons and recalculates them at every build.

Run the tests with `pnpm test`.

## Rules

- No AISC database values and no ASCE-derived content. The concrete members are rectangles, so their properties come from their sizes. The steel roof beams act only as pinned ties. Their stiffness is a stand-in, not a W-shape property.
- Every assumption above that says "set for this site" must stay visible on the page where it matters.
- No result here is a design value.
