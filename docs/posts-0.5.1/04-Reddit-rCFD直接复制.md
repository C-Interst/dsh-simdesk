# Reddit r/CFD 发布包（英文，重技术讨论、避免硬广被删）

**Subreddit**: r/CFD
**Post type**: Text post (手动在编辑器里上传 2–3 张图并插入到段落位置，Reddit 纯文本帖里的 raw 图片链接不会自动变图)

**Title**:
A reviewer subagent flagged that my "0 FAIL, reproduced" CVD case only hit the experiment because mass wasn't conserved (M ratio 0.28). Sharing the tool + a few failure modes.

**正文（直接复制）**:

Disclosure up front: I wrote this tool (it's MIT and free) and I'm posting it here because CFD verification people are the ones who'd care about the failure modes. Happy to answer questions about the numbers below.

I reproduce CVD papers in Fluent and COMSOL. Twice in the last couple of months I closed a reproduction with the gate script reporting 0 FAIL, and only later realized my write-up blurred three different things together:
1. a gate passing vs. a gate the project decided to close and drop from the denominator,
2. a parameter fit matching the target vs. the unmodified paper model predicting it,
3. conservation on paper vs. a formulation (e.g. incompressible density assumption at high temperature rise) quietly breaking mass balance.

So I built a small read-only reviewer that reads a case's `case.json`, `gates.md` and notes and checks claims against files and manuals. I pointed it at two cases I had already closed and written up as "closed/frozen".

### Case 1: single-filament Si CVD (1100–1500 °C)

The 1100 °C delivered rate is 1.939 µm/min, which sits nicely inside the experimental band (2.0±0.4) and paper range (1.7–2.3). Gate status: 0 FAIL.

What the reviewer flagged:
- On the same mesh at g=0 under the Incompressible formulation, volumetric flow ratio Q is 0.9966 but mass flow ratio M is 0.2798 (threshold 1±0.02). With a mass-conservative weakly-compressible formulation and g=0, the 1100 °C rate is 0.0505 µm/min — 34–45× below the paper.
- `A_R2` was changed from the paper's 5e9 to 2.4e8 and switched to first order to get that 1.939. With the paper's own `A_R2` the rate is 21.54 µm/min.
- 1000 °C is ~9× low (0.0168 vs experiment 0.15±0.04). 1200–1500 °C rises to 33.71 µm/min instead of peaking at 1400 °C (11.36) and falling to ~9, with negative HCl/H₂ concentrations above 1300 °C.
- Only 2 meshes (1.9–4.0% apart), no GCI.

A second red-team subagent pushed back on parts of that review too (`revise`, 6 comments out of 10 checks) — e.g. it said calling it a flat "reproduction failure" is misleading because the external benchmark itself doesn't close under consistent physics, and "closed by decision" shouldn't be written as "passed".

### Case 2: three-zone AP-CVD (COMSOL + Fluent cross-check)

Here the COMSOL baseline and Fluent second implementation agree well on the fluid thermal field (Tmax −2.21 K, wall975 0.00 K, gapGas −3.27 K). The reviewer pointed out why the 62.5% score wasn't proof of convergence:
- 62.5% comes from a project decision to close G3/G5/G6; the 13 passing checks are process checks.
- Fluent's continuity residual was 0.014102 (max 20 iterations/step, final segment marked converged after 4 iterations), and wafer temperature at 3000 s was still rising at 0.129 K/s.
- Inlet–outlet net flow difference is 8.50e-8 kg/s with a recorded S8 source of 1.00e-7 kg/s, yet the S8 field in the domain is ~0 (max 5.18e-20 mol).

### What I'd genuinely like r/CFD's opinion on

1. On high-temperature CVD with large gas expansion: for those of you doing wire/filament CVD, how do you normally handle the Incompressible vs. weakly-compressible formulation choice so you don't silently lose 70% of your mass flux while keeping a clean velocity field? (We eventually traced a 57× deposition discrepancy to this exact mass-ratio mismatch plus `Incompressible` density treatment.)
2. Do you use automated citation/line-reference checks on LLM-generated verification summaries? We started checking `[file:line]` mechanically and caught the model citing bare filenames without paths, plus ~8/36 references pointing to files that aren't in the case's root folder.

Tool details if anyone wants to poke at it: SIM-DESK, an open-source (MIT) plugin for DeepSeek Harness (Windows, Node ≥ 22), repo https://github.com/C-Interst/dsh-simdesk (v0.5.1 release is on GitHub; npm `dsh-simdesk` is currently at 0.4.1 while npm 2FA publishing is pending). It ships a `demo-workspace` you can run locally with `node standalone.mjs` without connecting any real solver. AI reviews take ~1–4 min per run and are strictly read-only.

**建议上传的 2 张图**（在 Reddit 编辑器里插在对应小节后面）：
1. 线 A 的关键变量区间图（直观显示 0.0505 对 1.939 的对比）：`docs/advisor-charts.jpg`
2. 0.5.1 报告弹窗：`docs/advisor-report-v051.jpg`

**如果 Reddit 提示 self-promotion 限制**：先发 r/CFD 或 r/cfd，避免同一时段连发 5 个英文版（r/FluidMechanics / r/engineering 会判 spam）；Show HN 是更好的英文首发渠道（见 05 号包）。
