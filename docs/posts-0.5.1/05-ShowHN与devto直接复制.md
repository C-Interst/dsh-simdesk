# Show HN 与 dev.to 发布包

## A. Hacker News（Show HN）

- **提交入口**：https://news.ycombinator.com/submit
- **Title（≤80 字符）**：
  `Show HN: SIM-DESK – AI reviewer that checks CFD citation line numbers locally`
  （57 字符，合规；不要加惊叹号）
- **URL**：`https://github.com/C-Interst/dsh-simdesk`
- **发布后立刻自己发一条首评（top comment）**，内容直接复制下面这段：

```text
Hi HN, I build CFD reproductions in Fluent and COMSOL and kept noticing the same problem after closing a case: a "0 FAIL" gate report can hide the fact that a gate was closed by decision, or that a matched experimental number depended on a non-conservative formulation.

SIM-DESK is a read-only reviewer plugin for DeepSeek Harness. It reads the case files and manuals and writes a review with [file:line] citations. Version 0.5.1 adds deterministic checking of those citations: the backend opens the referenced file and verifies the line range, marking references as verified, file-only (section/JSON key), unverified (missing file / out of range), external (manual page), or runtime data.

Two lessons from shipping 0.5.0 and immediately auditing it: (1) my regex-based citation parser was trivially bypassed by Chinese comments after line numbers and by .md.bak suffixes, all caught only after adversarial review, and (2) the SVG roadmap renderer failed to strip double quotes from ids, which was an XSS vector until we added server-side quoting plus DOM-level SVG sanitization.

Repo and release: https://github.com/C-Interst/dsh-simdesk (v0.5.1 is on the GitHub releases page; npm dsh-simdesk is currently 0.4.1 until npm 2FA publish completes). It ships a demo workspace you can inspect locally with `node standalone.mjs` without a solver. Happy to discuss how citation checks work or where they fall short.
```

**HN 注意事项**：账号注册不满一天发 Show HN 可能会被过滤器拦（shadowflag，别人看不到）。如果你 HN 号是新号，先去回两三个帖子正常聊两句攒点 karma 再发。

---

## B. dev.to 英文长文

- **Title**：`I Let an AI Reviewer Pick Apart Two "Finished" CFD Reproductions. Then I Let Two Other AIs Review the Tool Itself.`
- **Tags（最多 4 个）**：`cfd`, `opensource`, `ai`, `softwareengineering`
- **正文**（dev.to 支持直接粘 Markdown 和 GitHub 图片链接，以下是干净正文）：

Repo: https://github.com/C-Interst/dsh-simdesk (MIT) · npm: `dsh-simdesk` · Release v0.5.1 on GitHub

I do a lot of CFD paper reproductions with Fluent and COMSOL. The annoying part isn't getting a solver to run 3000 steps. It's what happens two weeks later, when you're writing up the results and half-remembering why the gate script said `13 checks, 0 FAIL` and the dashboard showed 62.5% completion. Often, when I went back and read my own delivery notes carefully, a few sentences in my report were oversold. A gate I had manually decided to close read a lot like a gate that had passed. A parameter fit looked like a prediction.

SIM-DESK is the DSH (DeepSeek Harness) plugin I wrote to deal with that. Part of it is a workspace dashboard: stage gates, solver progress, a decision ledger, and job queues. The other part is an advisor subagent. It reads the case's `case.json`, `gates.md`, notes, and manuals, pulls live model values over MCP when a COMSOL session is open, and writes a review with citations. It has a read-only mandate: it doesn't edit files or start and stop solvers.

Below are two real cases it reviewed after I had already closed them, followed by an embarrassing lesson from its own 0.5.0 release.

## Case 1: single-filament silicon CVD (AIChE J 2026)

Goal: match filament deposition rate at 1100–1500 °C against Fig. 8 of the paper. At handoff, gates and preflight were 0 FAIL.

The advisor's summary (confidence: high):

> Closed and frozen (gates/preflight 0 FAIL); the evidence supports only this: 1100 °C hits the experiment under a no-buoyancy, Incompressible, calibrated formulation (1.939; positive-property variant 1.689, band 1.45–1.95), and that anchor relies on a mass-flow ratio of 0.2798, an inconsistent formulation. The conservative weakly-compressible (WC) g=0 baseline at 1100 °C is only 0.0505 µm/min (34–45× too low) and does not support reproducing Fig. 8.

| Metric | Value | Reference / criterion | Status |
|---|---|---|---|
| GR@1100 (delivered, calibrated) | 1.939 µm/min | paper 1.7–2.3; experiment 2.0±0.4 | warn |
| GR@1500 | 33.71 µm/min | paper 9.0 (peak 11.36 at 1400 °C, then falling) | bad |
| GR@1000 | 0.0168 µm/min | experiment 0.15±0.04 | bad |
| GR@1100 (WC, g=0) | 0.0505 µm/min | paper 1.7–2.3 | bad |
| Mass-flow ratio (Incompressible) | 0.2798 | 1±0.02 | bad |
| Gate / preflight failures | 0 | 0 FAIL | ok |

Its main criticism was that the one good number, 1.939 µm/min at 1100 °C, comes with strings attached. On the same mesh at g=0, the volumetric flow ratio Q is 0.9966, but the mass flow ratio M is 0.2798. Under that Incompressible formulation, mass isn't conserved. Switch to a mass-conservative weakly-compressible (WC) formulation and the 1100 °C rate drops to 0.0505 µm/min, 34 to 45 times below the paper.

It also pulled up my parameter changes: `A_R2` had been tuned from 5e9 in the paper to 2.4e8 and the reaction order changed to first order. With the paper's original parameters the rate is 21.54 µm/min. Beyond 1000 °C (about 9× low) and 1200–1500 °C (rising to 33.71 instead of peaking at 1400 °C and dropping, with negative HCl/H₂ above 1300 °C), the curve doesn't track Fig. 8 at all.

Its top recommendation (P0) was to keep the project closed, keep the numbers, and put the same caveat everywhere: no-buoyancy, Incompressible, calibrated, so nobody reading the README later writes "reproduced within experimental error" without conditions.

I then ran a second subagent as a red team against that report. It returned `revise` with 10 checks and 6 comments. Three of them were fair: don't label an unclosed external benchmark a flat "reproduction failure"; distinguish gates closed by decision from gates that failed; don't imply GCI was performed when it wasn't.

## Case 2: three-zone AP-CVD reactor (COMSOL 6.4 + Fluent)

Here the task was a 0–3000 s transient rebuild in COMSOL 6.4, checked against G0–G6 gates, with a Fluent run as a second implementation. Dashboard: 13 checks, 0 FAIL, 62.5% completion.

The advisor (confidence: medium) found that the two solvers do agree on the fluid thermal field (`Tmax` −2.21 K, `wall975` 0.00 K, `gapGas` −3.27 K). Then it listed where things fall apart:

- Fluent isn't actually steady. Continuity residual is 0.014102 (around 1e-2 in the ramp), with at most 20 iterations per time step and the last segment stopping after 4 iterations. At t = 3000 s the wafer monitor temperature is still climbing at 0.129 K/s.
- Species mass doesn't balance. Net inlet-to-outlet difference is 8.50e-8 kg/s, and the S8 wall source is recorded as 1.00e-7 kg/s, yet the S8 concentration field tops out at 5.18e-20 mol. Those numbers cannot coexist.
- What 62.5% means. The project had decided to close G3, G5 and G6; 62.5% is the score after removing them from the denominator, and the 13 checks are process gates. Also, on a 525k-cell grid retest `cS8` dropped 59.9%, and the two runs weren't even averaged the same way.

## What broke right after 0.5.0 passed all its tests

That part was version 0.4. For 0.5.0 I added features aimed at making the advisor less of a black box: automatic checking of `[file:line]` citations against real files, follow-up questions that carry the previous 3 turns of context, quieter auto-triggers (only fire on status changes like `bad`, `warn`, `missing`, gate failures, stage changes, or a new run instead of tiny residual noise), tracking what happens after you click "accept" on a recommendation, and a GCI plot that only draws when at least 3 meshes exist.

When I finished 0.5.0, 22 Node test suites passed and `advisor-test` passed all 121 assertions. I even ran mutation checks (breaking the new code on purpose to verify tests turned red) and reloaded it in the live desktop app. By my usual standards, it was done.

Instead of shipping straight away, I handed the code to two fresh subagents with instructions to attack it: one on backend logic and contracts, one on the UI. Then I opened the page in headless Edge and took screenshots to check for myself. They came back with 22 findings, and a lot of them were things unit tests never touch:

- The citation checker was easy to fool. `README.md:99999 第3段` (a Chinese note after the line number) fell into a fallback branch and got marked verified. `gates.md.bak:99999` matched `gates.md` as a filename prefix and passed because `gates.md` exists. A nonexistent file with `[manual, p.12]` tacked on was classified as an external manual and skipped.
- A real XSS hole. The roadmap SVG generator didn't strip double quotes from slot ids, and the frontend inserted the SVG into the DOM with `innerHTML`. A task id containing `" onload=...` could break out of the `id` attribute and run script in the page. Fixed on both sides: Python now whitelists slot id characters and quotes attributes with `quoteattr`, and the frontend strips scripts, `on*` handlers and external image URLs from every SVG before inserting it.
- A silent trigger bug. If a variable went from `ok` to `missing` during the 10-minute debounce window, the first tick was suppressed by debounce, and on the second tick the baseline updated to `missing` because nothing new happened. When the debounce expired, the trigger thought the state hadn't changed and never fired.
- Adoption tracking used the wrong timestamp. It recorded the advice's creation fingerprint instead of the fingerprint when you clicked "accept". If data had changed since the review, clicking "accept" immediately told you "data changed since adoption".
- The UI buried the answer. I measured it in the browser: the review modal was 6636 pixels tall. The recommendations sat below the task card, a known-issues list and a full variable table. The Accept/Reject buttons were near the very bottom, four screens down.
- Polling wiped out what you were typing. While an answer takes 30–90 seconds, the UI polls every 2.5 seconds and re-renders the modal with `innerHTML`. If you typed your next question while waiting, the finished response wiped your draft and jumped the scrollbar back to the top. And when a follow-up failed, there was no error message anywhere in view, just a small note in the run log at the bottom.

All of these went into 0.5.1. To test them for real, I wrote browser tests using Playwright and Microsoft Edge that actually type into the input box while waiting for a simulated API timeout. All 11 browser tests pass now: the draft stays in the box, and the 504 error message appears right above it.

## What 0.5.1 looks like

The first screen of the modal now shows the verdict, the citation check summary, and Accept / Reject / Red-team buttons (the buttons sit 519 px below the top of the modal instead of several thousand). Recommendations come right after that. Task cards, the variable table, limitations and full citation lists are collapsed into expandable sections below.

![0.5.1 review modal: verdict and recommendations first, background collapsed](https://raw.githubusercontent.com/C-Interst/dsh-simdesk/main/docs/advisor-report-v051.jpg)

Citation badges now tell you what was actually checked:

- `✓` file exists and the line number is within its line count.
- `△` file or section exists (for example `README.md §0` or a JSON key that was looked up), line number not checked.
- `✗` file not found, line number out of range, or unparseable reference.
- `外` external manual or knowledge base reference.
- `源` live runtime source (dashboard values, solver output, MCP calls).

One deliberate choice: when the model writes a bare `monitors_all.csv:3001` without its directory, the checker only looks in the workspace root and the case's top-level folder. If it isn't there, it gets marked `file not found` instead of searching subfolders for a file with a matching name. On real data, Line A's latest review got 35/35 `✓`. Line B got 27 `✓`, 1 external manual reference, and 8 `✗` because 8 citations omitted the subfolder path. I'd rather show that 8 honestly than claim 36/36.

Older charts, mind map and roadmap views are unchanged and still accessible from the modal:

![Research roadmap](https://raw.githubusercontent.com/C-Interst/dsh-simdesk/main/docs/advisor-roadmap.jpg)

![Mind map](https://raw.githubusercontent.com/C-Interst/dsh-simdesk/main/docs/advisor-mindmap.jpg)

![Charts](https://raw.githubusercontent.com/C-Interst/dsh-simdesk/main/docs/advisor-charts.jpg)

## Limits, stated plainly

- Line-number checking only proves a file exists and a line number isn't past EOF. It says nothing about whether line 225 actually supports the sentence citing it. Semantic checking is still the red-team agent's job, and ultimately yours.
- Models still misremember numbers. Also, the read-only rule is enforced through the system prompt, not OS-level sandboxing. Subagents inherit your DSH session's tool permissions.
- A review takes roughly 1–4 minutes and burns tokens. Auto-triggering is on by default, though 0.5.0+ only fires it on meaningful state changes, and there's a global on/off toggle on the page.
- It's early. Stars are in single digits and almost nobody outside my machine has run it yet.

## Try it

GitHub (MIT, Windows, Node ≥ 22, DSH ≥ 0.2.2-rc.5): https://github.com/C-Interst/dsh-simdesk

- npm package: `dsh-simdesk` (https://www.npmjs.com/package/dsh-simdesk). Note: at the time of writing, `latest` on npm is still 0.4.1; 0.5.0 and 0.5.1 are on the GitHub Release page.
- To run 0.5.1 today: download `dsh-simdesk-0.5.1.tgz` from the v0.5.1 release (https://github.com/C-Interst/dsh-simdesk/releases/tag/v0.5.1), and install it into your DSH profile via its local path (register it in the profile's `package.json` bundles and point `root` in `cordis.patch.yml` at your simulation workspace). Once 0.5.1 lands on npm, `dsh plugin add dsh-simdesk` will install it directly.
- No simulation workspace handy? The repo includes `examples/demo-workspace`. Extract the repo and run `node standalone.mjs 8765 --root examples/demo-workspace`, then open `http://127.0.0.1:8765` to poke around the dashboard UI. (Live AI reviews need the DSH model runtime.)

Already listed in `awesome-dsh-plugin` (PR #27650 merged) and indexed by `dsh-market`. MIT licensed. Issues, edge cases and pull requests are welcome, especially from people reproducing CFD or chemical vapor deposition papers.

