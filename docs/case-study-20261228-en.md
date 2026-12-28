# I Gave My CFD Reproductions an "AI Advisor". It Didn't Congratulate Me — It Pointed Out the Things I Almost Put in My Conclusions

> A ready-to-post English case study (for Reddit r/CFD, Hacker News "Show HN" style posts, dev.to, LinkedIn, or the DSH community).
> Two real reproduction lines are referred to as **Line A** and **Line B**; screenshots come from real runs. Project: SIM-DESK (a DSH plugin), MIT, GitHub https://github.com/C-Interst/dsh-simdesk , npm `dsh-simdesk`.

---

## The short version

I've been building a DSH plugin called **SIM-DESK**: one side is a dashboard for my simulation reproduction lines (stage gates, solver progress, decisions, jobs); the other side is an **AI advisor** — a DSH subagent that reads my workspace files, consults manuals, pulls live data through MCP, and writes a review with citations.

I tested it on two CVD reproduction lines that were already closed. The result was surprising: **it did not follow the "0 FAIL gates, 62.5% completion" story. It pointed out, one by one, the issues most likely to sneak into a paper's conclusions.**

---

## It is not a chat box

A generic chatbot doesn't know which step your case is on, what the residuals are, which gates failed, or which variable is out of range. The advisor works like this:

1. **Task card** — it reads `case.json`, `README`, `gates.md`, `notes/` in your workspace and writes down the goal, acceptance criteria, physical models and assumptions, and known issues.
2. **Key-variable watch** — it distills 4–8 key variables (step count, residuals, target temperature, gate failures, …), each with a data source, threshold, reference value and a "why it matters". The plugin monitors them **in code** — threshold verdicts, a state fingerprint, change events, auto-triggered reviews. The model is not eyeballing numbers; the code is.
3. **An L0–L5 checklist** — evidence inventory → setup sanity → iterative convergence → numerical credibility (grid/time-step independence, GCI) → physical plausibility & validation (dimensionless numbers, conservation, theory/experiment/benchmark) → conclusions & actions.
4. **A strict writing contract** — every finding must state: observation (value + unit + source) / criterion / assessment / confidence / citation. Every recommendation must state: action / expected outcome / acceptance check / stop condition. Citations are `[file:line]` or `[manual, p.N]`; anything it could not read goes into "limitations" — no guessing.
5. **Red-team review** — a second, independent subagent attacks the advice: checks citations, numbers, inferences and omissions, returning `ok / revise` with item-by-item results.
6. **Read-only, advice-only** — it never edits files and never starts or stops a solver. Accept or reject is a human click.

---

## Case 1 — single-filament silicon CVD reproduction (Line A)

Task: reproduce a single-filament silicon CVD benchmark from an AIChE J 2026 paper and judge how well the filament deposition rate at 1100–1500 °C matches Fig. 8.

**The AI's verdict (confidence: high):**

> Closed and frozen (gates/preflight 0 FAIL); the evidence supports only this: 1100 °C hits the experiment under a no-buoyancy, Incompressible, calibrated formulation (1.939; positive-property variant 1.689, band 1.45–1.95) — and that anchor relies on a mass-flow ratio of 0.2798, an inconsistent formulation. The conservative weakly-compressible (WC) g=0 baseline at 1100 °C is only 0.0505 µm/min (34–45× too low) and does not support reproducing Fig. 8.

Its key numbers:

| Metric | Value | Reference / criterion | Status |
|---|---|---|---|
| GR@1100 (delivered, calibrated) | 1.939 µm/min | paper 1.7–2.3; experiment 2.0±0.4 | warn |
| GR@1500 | 33.71 µm/min | paper 9.0 (peak 11.36 at 1400 °C, then falling) | bad |
| GR@1000 | 0.0168 µm/min | experiment 0.15±0.04 | bad |
| GR@1100 (WC, g=0) | 0.0505 µm/min | paper 1.7–2.3 | bad |
| Mass-flow ratio (Incompressible) | 0.2798 | 1±0.02 | bad |
| Gate / preflight failures | 0 | 0 FAIL | ok |

**Six findings (excerpts):**

- **F1 · L2 · critical** — The delivered Incompressible formulation does not conserve mass: on the same mesh at g=0 the Q ratio is 0.9966 but the M ratio is only 0.2798 (WC gives 0.9995). The 1100 °C "hit" depends on exactly this inconsistent formulation.
- **F2 · L4 · critical** — The 1100 °C hit depends on calibration (`A_R2` moved from the paper's 5e9 to 2.4e8, rate law switched to first order). The paper's original parameters give 21.54 µm/min, while the physically consistent WC formulation is 34–45× too low.
- **F3 · L4 · major** — 1000 °C is ~9× low; 1200–1500 °C rises monotonically to 33.71 with no peak-and-fall (shape is opposite to the paper); above 1300 °C negative HCl / H₂ appear (non-negativity broken).
- **F4 · L3 · major** — Grid independence not demonstrated quantitatively: only two meshes on the delivered line (1.9–4.0% difference), no GCI / Richardson extrapolation.
- **F5 · L1 · major** — The delivered mesh still has 2 negative-concentration nodes (min −2.25e-5 mol/m³); an iso candidate would move the 1100 °C result from 1.939 to 1.8448 (−4.95%) and needs a human decision.
- **F6 · L1 · minor** — Inlet profile (uniform vs fully developed) and estimated σ/ε for SiHCl₃/SiCl₂ are unquantified deviations.

**What it recommended (excerpts):**

- **R1 · P0** — Keep the line closed and freeze it; unify the qualified wording: no-buoyancy, Incompressible, calibrated; 1100 °C 1.939/1.689 (1.45–1.95); WC g=0 0.0505; 1200–1500 °C opposite shape. Acceptance: report / README / dashboard / variable table all agree, and no unqualified "reproduced within experimental error" appears.
- **R2 · P1** — If reopened: first recompute 1100–1500 °C on three meshes in the WC, g=0 formulation, running both `A_R2` = 5e9 and 2.4e8 and checking the M ratio is 1±2%. Acceptance: three meshes monotonic, h3–h2 < 5%, GCI < 5%.
- **R3 · P1** — Decide on the iso formulation (1.8448, or explicitly accept the 2 negative nodes on h2 and record them as a delivery limitation).

**Red-team review** (a second independent subagent) returned **revise**: 10 checks, 6 issues — including "don't call it a reproduction failure; the external benchmark cannot be closed", "distinguish a decision to close a gate from a pass", "don't imply a GCI was done". The AI reviewing itself did not go easy.

---

## Case 2 — three-zone AP-CVD reactor (Line B)

Task: rebuild a three-zone AP-CVD reactor in COMSOL 6.4, reproduce 0–3000 s of thermal/flow/species fields, reconcile gate by gate (G0–G6); Fluent serves as a second implementation for cross-validation.

**The AI's verdict (confidence: medium):**

> The COMSOL baseline and the Fluent second implementation agree on the fluid thermal field (Tmax −2.21 K, wall975 0.00 K, gapGas −3.27 K), but on the Fluent side the continuity residual and monitors do not meet steady-state criteria, the S8 species field is inconsistent with the wall mass source (≈1e-7 kg/s), the solid thermal environment deviates (holder/boat −40~44 K; mon_wafer_temp still rising at 0.129 K/s at 3000 s), and G5/G6 fail. 62.5% and 13 checks / 0 FAIL are the archived accounting after the project decided to close G3/G5/G6; 0 FAIL is a process gate only and does not support "everything matches" or "physically converged".

**Selected findings:**

- **F1 · L2 · major** — Fluent time advancement did not reach the convergence criterion: live continuity residual 0.014102 (≈1e-2 in the ramp stage); at most 20 iterations per step, the last segment was declared converged after 4 iterations; the wafer monitor was still rising at 0.129 K/s at 3000 s.
- **F2 · L4 · critical** — S8 species field vs wall mass source inconsistent: inlet–outlet net difference 8.50e-8 kg/s, the S8 source recorded as an explanatory term is 1.00e-7 kg/s, yet the S8 field range is only [0, 5.18e-20] mol.
- **F3 · L3 · major** — G6 grid independence failed (525k-cell retest: cS8 −59.9%, cMoO3 −13.6%), and the two rounds used different averaging definitions, so they cannot be compared in one table.
- **F4 · L4 · major** — The G5 substrate-temperature target is defined on a 0.1 mm thin plate, not the same object as the holder in the model (and geometrically doesn't fit); b1 top measured 984.1/986.8 K at 1800/3000 s vs targets 740±40 / 970±50 K.
- **F5 · L1 · major** — The Fluent second implementation has two deliberate deviations (diffusion energy source off, gravity off) and a missing solid thermal path: holder_b1 −43.6 K, boat_b2 −40.6 K.

**Its recommendations:** add a fixed wording note at the top of the external report and gates.md (62.5% is the archived score after closing G3/G5/G6; 0 FAIL is a process gate only); if the Fluent species line is reopened, run a 60 s diagnostic first and check S8 mass-flux closure to ≤5%; for the thermal line raise ramp-stage iterations per step from 20 to ≥100, with acceptance "final continuity ≤1e-3 and wafer temperature drift <0.01 K/s".

---

## What I took away

- **The most valuable part is not that it writes reports — it is that it picks holes against evidence.** It separates "0 FAIL gates" from "physically valid"; "gates a project decided to close" from "gates that passed"; "hits after calibration" from "predicts". Those are exactly the places where a pretty completion number hides the truth.
- **Citations are traceable.** Every finding carries `[gates.md:11]`, `[README.md:173]`-style line references; the report exports to Markdown / Word / PDF, so in a group meeting you can jump straight to the line in the source.
- **It has boundaries.** Without a live COMSOL session it writes "did not read live model data"; it can misremember a line number or a detail, so the final call is always human. It is an advisor, not a judge.

---

## Want to try it?

- GitHub: https://github.com/C-Interst/dsh-simdesk (MIT; Windows; Node ≥ 22; DSH ≥ 0.2.2-rc.5)
- npm: `dsh-simdesk` (0.4.0)
- Install: `dsh plugin add dsh-simdesk@0.4.0` (pin the version within the first 24 h of a release), then point `root` in your profile's `cordis.patch.yml` at your simulation workspace.
- No project at hand? The repo ships `examples/demo-workspace`: `node standalone.mjs 8765 --root examples/demo-workspace` shows the UI.
- Best fit: people reproducing papers, running parameter sweeps or design validation with Fluent / COMSOL / OpenFOAM who want gates, records and an AI advisor that picks holes against evidence.

![AI advisor report](advisor-report.jpg)

![Research roadmap (deterministically rendered from the advisor state)](advisor-roadmap.jpg)

![Mind map](advisor-mindmap.jpg)

![Situation charts](advisor-charts.jpg)
