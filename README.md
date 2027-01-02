# 仿真总台 · SIM-DESK（DSH 插件）

[![CI](https://github.com/C-Interst/dsh-simdesk/actions/workflows/ci.yml/badge.svg)](https://github.com/C-Interst/dsh-simdesk/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/dsh-simdesk)](https://www.npmjs.com/package/dsh-simdesk)
[![Listed in awesome-dsh-plugin](https://img.shields.io/badge/awesome--dsh--plugin-listed-2ea043)](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)
[![DSH plugin](https://img.shields.io/badge/dsh--plugin-topic-0e7490)](https://github.com/topics/dsh-plugin)

<sub>收录：awesome-dsh-plugin（PR #27650 已合并）· dsh-market（自动索引）· bruc3van/awesome-dsh-plugin-pro（自动收录）· beancookie / kejixiaoliang / Alex-Yanggg 的 DSH 插件列表（PR 审核中）。</sub>

> **一句话**：给 DSH 的「仿真进度看板 + AI 参谋」——把 CFD / COMSOL / Fluent / OpenFOAM 算例的门禁、求解器进度、关键变量和 AI 研判放进一个面板。AI 参谋由 DSH 子代理运行：读你的工作区与手册，产出 **任务卡 → 关键变量 → L0–L5 研判 → 发现与建议 → 红队复核**，再画成态势图、思维导图、研究路线图。只读、只建议，不会擅自启动或停止求解器。

![SIM-DESK AI 参谋 · 研判报告（0.5.1 真实工作区示例）](docs/advisor-report-v051.jpg)

<p align="center"><sub>AI 参谋研判报告：结论 / 执行摘要 / 关键数字 / 任务卡 / 证据与引用（真实 CVD 复现线，深色主题）</sub></p>

![AI 参谋演示：研判报告 → 研究路线图 → 思维导图 → 态势图](docs/demo.gif)

<p align="center"><sub>演示（真实截图轮播）：研判报告 → 研究路线图 → 思维导图 → 态势图</sub></p>

## 它解决什么

- **看板**：每条仿真线的阶段门禁、开工预检、完成度、求解器活动（Fluent 步数 / 残差 / 监测量，COMSOL，OpenFOAM）、决策台、作业队列、运行台账——一屏看完「哪条线卡在哪、下一步做什么」。
- **AI 参谋**：不是又一个聊天框。它带着**任务卡 + 关键变量（代码实时监控 + 阈值判定）+ 状态指纹**去读你的工作区（case.json、gates.md、run.json、trn、笔记）和手册（MCP：Ansys 手册、COMSOL 工具），按 **L0–L5 检查表**（证据 → 设定合理性 → 迭代收敛 → 数值可信度 GCI → 物理合理性与验证 → 结论与行动）写研判；每条发现必须给「观察（数值+单位+来源）/ 判据 / 评估 / 置信度 / 引用」，每条建议给「动作 / 预期 / 验证判据 / 停止条件」。还会派第二个子代理做**红队复核**，并支持追问、全局研判、AI 修订待确认。
- **科研图**：态势图（关键变量区间、残差/监测量曲线、可信度矩阵）、思维导图、研究路线图（1600×1000 申请书风格，确定性渲染，可导出 SVG / PNG）。
- **报告**：导出 Markdown / Word（.docx）/ 打印 PDF；研判带 `[文件:行]`、`[手册, p.N]` 引用。**0.5.0 起引用逐条带确定性核验徽标**：✓ 文件存在且行号在范围内 / △ 仅核文件存在（§小节或 JSON 键选择器）/ ✗ 文件不存在、行号越界或格式无法识别 / 外 外部手册与知识库 / 源 运行时数据源（顶部统计「引用 N · 已核 M · 未通过 u · 外 k」；只核位置，语义审查仍靠红队）。
- **0.5.0 可信 · 可对话 · 可闭环**：① 自动研判降噪——只在变量恶化/恢复（bad/warn↔ok）、门禁 `gate.fail` 或 `stage` 变化、新 `runTag` 或从未研判过时触发，纯 ok→ok 数值/步数推进不再打扰；块内「自动研判：开/关」按钮可关（落盘 `var/simdesk/advisor/auto.json`，`SIMDESK_ADVISOR_AUTO=0` 仍硬关）。② 多轮追问带最近 3 轮上下文（落盘 `turn`，按「第 N 轮」时间线展示）。③ 采纳闭环对账——采纳后记录指纹基线，弹层显示「已采纳 · 待对账」，下次研判自动带上该建议的 `acceptance` 判据并输出 `reconcileNotes`（`stats` 增 `acceptRate` / `acceptedStale`）。④ GCI 网格无关性图——算例目录放 `<case>/gci.json`（`{"grids":[{"h":4,"phi":...},{"h":2,"phi":...},{"h":1,"phi":...}],"quantity":"..."}`）且 ≥3 套网格时自动画 Richardson 外推 + GCI 图，没数据不出图；另加「路线图·深色」入口（0.5.1 收进路线图弹层顶部的「深/浅色切换」按钮）。**0.5.1 起弹层 BLUF 改版**：结论与「采纳/否决/红队」操作条置顶，建议排在背景档案之前，任务卡/变量表/历史折叠收纳，弹层加锚点导航与底部吸底追问栏；追问草稿在后台轮询重绘时不丢失，追问失败内联展示错误原因；自动研判开关标注为「全局」。
- **真实案例**：看两条 CVD 复现线上 AI 实际写出了什么 → [中文案例帖](docs/case-study-20261228.md) ｜ [English case study](docs/case-study-20261228-en.md)。

**30 秒上手（DSH 里）**：`dsh plugin add dsh-simdesk@0.5.1`（新版本发布 24 小时内需带版本号；之后可省略）→ 在 profile 的 `cordis.patch.yml` 里把 `root` 指向你的仿真工作区 → 重启 DSH → 侧栏「仿真总台」→ 选一条线 → 点「研判」。没有自己的项目？用自带 demo 工作区 30 秒看界面（见下）。

> **English summary** — SIM-DESK is a plugin for DSH (DeepSeek Harness): a simulation progress dashboard **and AI advisor** for CFD / COMSOL / Fluent / OpenFOAM workspaces. The panel shows stage gates, preflight, solver activity, decisions, job queue and run log. Its **AI advisor** runs as a DSH subagent: it builds a task card and a key-variable watch (thresholds, state fingerprint, auto-trigger), performs an **L0–L5 review** (evidence, setup, convergence, verification, validation, actions) reading your workspace files and manuals via MCP, cites `[file:line]` / `[manual, p.N]`, red-teams its own advice, answers follow-ups and renders charts, a mind map and a research roadmap. Read-only: it never launches or kills a solver unless you configure `launchers.json`. Windows-only; Node >= 22, DSH >= 0.2.2-rc.5. Set `root` in plugin config (or `SIMDESK_ROOT`) to your workspace. License: MIT.

### 看板界面（demo 工作区，假数据）

![仿真总台界面（demo 工作区，假数据）](docs/screenshot.png)

> 上图是自带 `examples/demo-workspace` 的截图（**假数据**：两个演示算例、假的门禁/求解器活动）。真实工作区里显示你自己的复现线。浅色模式见 [docs/screenshot-light.png](docs/screenshot-light.png)。

## AI 参谋长什么样

| 研判报告完整版（结论 / 执行摘要 / 关键数字 / 任务卡 / 证据与引用） | 研究路线图（AI 参谋 state → 1600×1000，确定性渲染） |

> **0.5.1 新弹层预览**（BLUF 结论 + 锚点导航 + 建议置顶 + 引用核验徽标 + 吸底追问栏）：`docs/advisor-report-v051.jpg`
|---|---|
| ![研判报告完整版](docs/advisor-report-full.jpg) | ![研究路线图](docs/advisor-roadmap.jpg) |
| **思维导图（任务 / 关键变量 / 分析层 / 建议 / 局限）** | **态势图（关键变量区间 / 残差历史 / 监测量 / 可信度矩阵）** |
| ![思维导图](docs/advisor-mindmap.jpg) | ![态势图](docs/advisor-charts.jpg) |

（截图为真实工作区：研判报告来自一条单丝硅沉积 CVD 复现线；研究路线图 / 思维导图 / 态势图来自一条三温区 AP-CVD 复现线，均由 advisor state 的确定性 SVG 直接渲染，非模型生成图。更多界面见 [docs/](docs/)。）

## 界面

侧栏「仿真总台」→ 主区 iframe 页面（结构如下）：

- **顶栏**：品牌 + 数据时间戳、「自动刷新」（每 60 s 重采一次，会重新跑门禁）、**「浅色 / 深色」主题切换**（默认跟随系统 `prefers-color-scheme`，选择记在 localStorage）、「AI 设置」、「刷新」。页面顶部红条用于「环境缺项」（如未配置 root）和「加载失败」。
- **浅色模式**：顶栏按钮一键切换（深色 ↔ 浅色）；颜色全部走 CSS 变量（`:root[data-theme="light"]` 覆盖）。浅色截图：[docs/screenshot-light.png](docs/screenshot-light.png)。
- **KPI 行（7 个）**：复现线数、阶段门禁 0 FAIL、开工预检 0 FAIL、平均完成度、待决策、已排除（不再投入）、求解器运行中（副标题如 `Fluent 1103/3000 步`）。
- **左列 · 复现线卡片**：每条线的门禁 / 预检 / 完成度 / 阶段，以及求解器活动芯片（运行中呼吸点、停滞、完成）。
- **中列 · 详情**：状态与后续安排、门禁 / 预检结果、`gates.md` 原文、「求解器活动」区（进度条、flow-time、Tmax·Tmin、mon_wafer、MF 差 %、cont_end、残差、自动存盘、异常计数）、「求解器内部参数（实时）」按钮（`/fluent/state`）、COMSOL 行按钮（检测 / 启动会话 / 模型列表 / 结束会话）。
- **右列 · 「AI 提示 · 后续工作路线」**：每条线有出处的内置路线 + 「AI 生成」路线；每条路线有「详情」弹层（brief）与「采纳 / 否决」按钮。
- **下方标签页**：决策链检索、待决策事项（选项按钮 + 自定义… + 详情）、已排除、运行记录（表单 + 来源徽标 手工/自动/启动/队列）、作业（白名单作业提交、推进队列、日志尾、SVG 折线、基线对账表、导出 `monitors.csv`）。
- **弹层**：决策详情 brief（静态或 AI 生成，标注来源）、AI 设置（baseUrl / model / apiKey）。

## 快速体验（自带 demo 工作区）

发布包/仓库里带了一个**假数据**演示工作区 `examples/demo-workspace/`（两个演示算例 + 门禁/预检/求解器活动/决策/已排除的假数据，还有假的 `tools/sim_board.py` 等），不接自己的项目也能看界面：

```bash
node standalone.mjs 8765 --root examples/demo-workspace
# 打开 http://127.0.0.1:8765/api/simdesk/app
```

或在 DSH 里把插件 `config.root` 指到 `examples/demo-workspace` 的绝对路径。demo 里所有数字都是编的，只用于看界面；换自己的项目时把 `root` 指向你的工作区（见下一节「工作区根需要什么」）。

## 安装

> 收录声明：本项目授权 [DSH Plugin](https://dsh-plugin.org/) 收录本仓库，并在该站展示插件信息。

安装命令（DSH CLI，已发布 npm 包 `dsh-simdesk`）：

```bash
# Web profile（浏览器访问的 DSH）
dsh plugin --profile web add dsh-simdesk@0.5.1

# 桌面版（桌面应用使用 desktop profile）
dsh plugin --profile desktop add dsh-simdesk@0.5.1
```

三种方式任选其一。装完都要**重启 DSH**（或等 HMR 重新组合；改 profile 配置后重启最稳）。加载成功的标志：侧栏出现「仿真总台」。

### 1) npm 包（已发布到 npm 时）

在 DSH 插件市场 / 设置里安装 npm 包 `dsh-simdesk`；或在 DSH profile 的 `package.json` 里加依赖并登记 bundle（见方式 2）。

### 2) 本地目录（`file:` 依赖）

把发布包目录放到任意位置（例如 `D:\your-workspace\plugins\dsh-simdesk`），在 DSH profile 的 `package.json` 里写：

```json
{
  "dependencies": {
    "dsh-simdesk": "file:D:/your-workspace/plugins/dsh-simdesk"
  },
  "dsh": {
    "profile": {
      "bundles": ["dsh-simdesk"]
    }
  }
}
```

`dsh.profile.bundles` 里如果已有其它条目，保留它们，只追加 `"dsh-simdesk"`。

### 3) 解压 tgz

GitHub Release 已直接附带打好包的 tgz（例如 `dsh-simdesk-0.5.1.tgz`），下载后不需要解压，在 profile 目录直接把它加进依赖并安装（以 pnpm 为例）：

```bash
# 假设 tgz 下载到了当前目录
cd /d <你的 DSH profile 目录>
pnpm add ./dsh-simdesk-0.5.1.tgz
```

然后确认 profile 的 `package.json` 里 `"dsh"."profile"."bundles"` 数组包含 `"dsh-simdesk"`，并按「配置」一节在 `cordis.patch.yml` 配 `root`。

## 配置（重点）

在 DSH profile 的 `cordis.patch.yml`（或插件配置）里加：

```yaml
- id: dsh-simdesk
  name: dsh-simdesk
  config:
    root: 'D:\your-workspace'            # 必填：仿真工作区根（含 tools/sim_board.py）
    python: 'C:\path\to\python.exe'    # 可选：门禁/看板/解析用 python（不设用 PATH 的 python）
    fluentPython: 'C:\path\to\python.exe'  # 可选：装 pyfluent 的 python（实时参数）
    theoryRoot: 'E:\theory-library'      # 可选：外部理论库（含 20_精炼讲义、30_速查卡）；不设用插件自带 knowledge/
```

注意：YAML 单引号内反斜杠按字面读，Windows 路径写单反斜杠即可（不要写成双反斜杠）；也可以直接用正斜杠，如 `root: 'D:/your-workspace'`。

### 环境变量（与 config 等价，config 优先）

| 变量 | 作用 |
|---|---|
| `SIMDESK_ROOT` | 工作区根目录（`config.root` 优先） |
| `SIMDESK_PY` | 门禁 / 看板 / 解析用 Python（`config.python` 优先；都不设用 PATH 上的 `python`） |
| `SIMDESK_FLUENT_PY` | 装 `pyfluent` 的 Python（`config.fluentPython` 优先；不设则实时参数不可用） |
| `SIMDESK_THEORY_ROOT` | 外部理论库根目录（`config.theoryRoot` 优先） |
| `SIMDESK_DATA_DIR` | 台账 / 缓存目录，默认 `<root>/var/simdesk` |
| `SIMDESK_LLM_BASE_URL` / `SIMDESK_LLM_API_KEY` / `SIMDESK_LLM_MODEL` | 外部 OpenAI 兼容 API（也可写 `<root>/var/simdesk/llm.json`，格式 `{baseUrl, apiKey, model}`；环境变量优先） |
| `SIMDESK_MCP_TIMEOUT_S` | COMSOL MCP 单次调用超时秒数（默认 600） |
| `SIMDESK_LAUNCHERS` | `launchers.json` 路径（默认插件目录下的 `launchers.json`） |
| `SIMDESK_HOME` | 作业 / 运行 / 日志目录，默认 `<root>/simdesk`（`simdesk_jobs.py` 用） |
| `SIMDESK_BLUECFD` | （可选）blueCFD / OpenFOAM 安装根，用于求解器活动探测 |

**未配置 `root` 时**：页面顶部红条显示「环境缺项：工作区根目录（未配置）…」，看板 / 门禁等接口返回可读错误（JSON `{error: "SIM-DESK 未配置工作区根目录：…"}`），插件本身仍能加载。

## 工作区根需要什么

插件不打包任何工作区脚本；`root` 指向的目录里需要有这些（按功能可选）：

| 路径 | 必需 | 作用 |
|---|---|---|
| `tools/sim_board.py` | 必需 | 看板数据：`--json` 输出项目 / 门禁 / 预检 / 完成度 / 待决策 / 已排除；`--solver-only --json` 只跑求解器探测（15 s 轮询用） |
| `tools/sim_gate.py` + `tools/sim_preflight.py` | 必需 | 阶段门禁 / 开工预检：`--case <case>` |
| `var/projects.json` | 必需 | 项目登记（`projects[]`、`decisions[]`、`dead[]`…），人改的唯一处；决策台会写回 `decided` 并备份 |
| `tools/chain_search.py` | 可选 | 决策链检索：`<query> --top N`（依赖本地检索服务） |
| `tools/simdesk_sync_runs.py` | 可选 | 求解器运行自动登记（读 solver JSON → `runs.jsonl`，`runKey` 去重） |
| `tools/simdesk_jobs.py` + `tools/simdesk_job_runner.py` | 可选 | 作业队列（submit / tick / cancel / started / get / list） |
| `tools/fluent_state.py` | 可选 | 实时 Fluent 参数（需要 `fluentPython` 且 Fluent 已启动 server） |
| `simdesk/parse_fluent.py` | 可选 | Fluent 监控解析（`monitor_history*.csv`、`*.trn`、`rf_*.out`、`run*.log`、基线对账） |
| `simdesk/mcp_bridge.py` | 可选 | COMSOL MCP 桥（需要该 Python 环境里装 `comsol_mcp` + `mcp`） |
| `simdesk/backends/*.py` | 可选 | 求解器后端（`base/fluent/comsol/openfoam`：detect / submit / progress / artifacts / gate / cancel） |
| `<case>/case.json` | 可选 | 算例登记（几何 / 网格 / 边界 / 口径 / 基线） |
| `<case>/gates.md` | 可选 | 门禁记录（页面「gates.md」区展示；AI brief 证据包会读） |
| `<case>/runs/...` | 可选 | Fluent 产物：`monitor_history*.csv`、`*.trn`、`rf_*.out`、`run*.log`、自动存盘 `*.dat.h5` |
| `<case>/notes/baseline_3000s.csv` | 可选 | 监控基线，用于作业详情里的基线对账 |

没有这些文件时，对应功能在页面上会红条 / 报错（`/api/simdesk/env` 会列出缺项），但插件本身能加载、其余功能可用。

## 技术路线图

![SIM-DESK AI 仿真参谋 技术路线图](docs/技术路线图-SIM-DESK-AI参谋.png)

图 1 · 数据感知 → 确定性监控 → 智能研判 → 报告 / 图谱输出 → 闭环回灌（矢量原图：[docs/技术路线图-SIM-DESK-AI参谋.svg](docs/技术路线图-SIM-DESK-AI参谋.svg)）。

## 功能清单

- **看板 KPI**：复现线、阶段门禁 0 FAIL、开工预检 0 FAIL、平均完成度、待决策、已排除、求解器运行中。
- **求解器活动（只读）**：`GET /api/simdesk/solver` 15 s 轮询（10 s TTL）；Fluent 取最新 `monitor_history*.csv`、`*.trn` 残差、`run*.log` 目标步数、`*.dat.h5` 自动存盘；`active` = 文件 mtime ≤ 300 s，`stale` ≤ 1800 s；进程表枚举不全时 `processAlive=null`（不误报「无进程」）。
- **受控启动**：只接受 `launchers.json` 白名单；`POST /launch` 需 `x-dsh-simdesk: 1` 头；`requiresNoFluent` 且 Fluent 在跑 → 409；solver 探测失败 → 503 fail-closed；同一 launcher 5 分钟一次 → 429；启动前写 `planned` 台账，子进程 exit 追加同 `runKey` 终态（`done` / `failed`）。
- **作业队列**：同 solver 串行、资源闸门（空闲 RAM / 磁盘 ≥ 2 GB / `requiresNoFluent`）、状态机 `queued → blocked/running → done/failed/cancelled`；宿主每 15 s tick；取消 running 只写 `control.json`（不 kill，且仅当 launcher 声明 `supportsStop: true`）。
- **监控 CSV / SVG 基线对账**：`/jobs/:id/monitors` 返回降采样 ≤ 240 点的序列（SVG 折线）+ 基线对账表；`/jobs/:id/export.csv` 导出全量行。
- **COMSOL MCP 桥**：`simdesk/mcp_bridge.py`，17 个工具白名单（`comsol_detect` … `comsol_end_session`），**拒绝 `comsol_run_python`**；`seq` 在同一 MCP 会话里顺序调用，支持 `sleep` / `wait`（轮询 `solve_status` 到 done / failed）；`comsol_solve_start` 自动追加轮询；`attach` 后自动补 `comsol_load_model`。
- **实时参数**：`GET /api/simdesk/fluent/state?case=X`（需 `fluentPython` 与 Fluent serverinfo），60 s 缓存；无会话时 1.5 s 内返回 `{ok:false, connected:false, error}`。
- **决策台**：待决策事项选项按钮 + 自定义；`POST /decisions` 写 `var/projects.json` 的 `decided`（改前备份 `projects.json.bak-<时间>`）并追加 `var/simdesk/decisions.jsonl`；路线「采纳 / 否决」记台账。
- **决策详情 brief 弹层 + AI 生成**：静态 brief（`local-data.js` / `briefs.js`）优先；没有时 `POST /brief/generate` 用 DSH 默认模型（或外部 LLM）读证据包生成，缓存 `var/simdesk/briefs-ai.json`，标「由模型生成 · 未验证」。
- **AI 路线**：`POST /api/simdesk/suggest` 生成 2–3 条路线（最多保留 5 条）并缓存 `var/simdesk/suggestions.json`；DSH 默认模型优先，不可用回退外部 LLM；`GET /suggest` 只读缓存、不触发 AI。
- **AI 参谋（advisor）**：在 DSH 里起 in-process 子代理（`ctx.get('subagents').startActivation`，`delivery:'caller'`；不可用时回退单次 LLM）。三条线：① **任务卡**（goal / 完成判据 / 物理与机理 / 已知问题，任务无关：复现、进度、扫描、设计皆可）；② **关键变量表**（AI 识别，代码按 45 s tick 回填：solver / board / csv / runjson / mcp / manual 六类数据源 + 阈值 + 状态 + 事件 + 状态指纹）；③ **研判与建议**（结论先行 BLUF、执行摘要、关键数字、带 L1–L5 分层与置信度的发现、优先级建议含验证判据与停止条件、局限、引用）。0.5.0 起仅在**有意义变化**（变量状态恶化/恢复、gate.fail 或 stage 变化、新 runTag）或缺少研判时**自动触发**（每线 ≥10 分钟、每小时 ≤6 次；页面「自动研判」开关或 `SIMDESK_ADVISOR_AUTO=0` 关）。另有：全局研判（多线 roll-up）、红队复核（第二个子代理审引用/数字/推断）、多轮追问、AI 修订（watchUpdates/taskUpdates 需点「应用」才写回）、**科研感态势图**（adv-charts.js 确定性 SVG：变量区间图、残差/监测量历史（对数纵轴 + 判据线）、GCI 图、可信度矩阵）、**思维导图**（adv-mindmap.js 两侧布局 + 关键数字分支）、**导出**（MD / Word .docx / 打印存 PDF）。数据落 `var/simdesk/advisor/`（tasks / watch / advice / runs / events.jsonl / global.jsonl / state.json / mcp.json）。
- **外部 LLM 设置**：页面「AI 设置」→ `POST /llm/config` 写 `var/simdesk/llm.json`（只合并文件层，不落盘 env key）；`GET /llm/status` 不回显 apiKey。
- **运行记录**：`var/simdesk/runs.jsonl` 追加写（`case/title/status/summary/evidence/source/runKey/step/target`），按 `runKey` 取最后一条去重；`POST /sync` 强制自动登记一次。
- **环境自检**：`GET /api/simdesk/env` 检查 root / python / fluentPython / Node / 算例登记 / 理论库快照 / 外部 LLM（可选），缺项在页面顶部红条提示。
- **4 个会话工具 + 系统提示**：`simdesk_overview`（读看板）、`simdesk_gate`（重跑门禁 + 预检）、`simdesk_chain_search`（决策链检索）、`simdesk_run_note`（追加运行记录）；并在系统提示里注入一段用法说明。
- **理论库快照**：插件自带 `knowledge/20_精炼讲义`、`knowledge/30_速查卡`（自写讲义，约 0.4 MB）；`theoryRoot` / `SIMDESK_THEORY_ROOT` 可指向外部理论库。
- **内置路线 / 静态 brief 数据**：来自 `local-data.js`；**发布包默认是空表**（`CURATED / BRIEFS / DECISION_BRIEFS / ALIASES = {}`），想带自己的示例数据可改它（格式见文件内注释）。

## HTTP API 一览

全部在 `/api/simdesk` 前缀下；只监听本机回环、校验 Host（`localhost` / `127.0.0.1` / `[::1]`）；**POST 需要请求头 `x-dsh-simdesk: 1`**（否则 403）；请求体上限 512 KB。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/app` | 看板页面 HTML |
| GET | `/app.css` | 页面样式 |
| GET | `/overview?fresh=1` | 看板数据（`sim_board.py --json`，60 s 缓存）；附带决策台账；成功后内部触发自动登记（60 s 去抖） |
| GET | `/solver?case=&fresh=1` | 求解器活动（`sim_board.py --solver-only --json`，10 s 缓存） |
| GET | `/fluent/state?case=X&fresh=1` | 实时 Fluent 参数（需 `fluentPython`，60 s 缓存） |
| GET | `/gates?case=X` | `<case>/gates.md` 原文 |
| GET | `/launchers` | `launchers.json` 白名单（占位符已展开） |
| GET | `/runs` | `runs.jsonl` 全部记录 |
| GET | `/env` | 环境自检 + LLM 状态 |
| GET | `/decisions` | 决策台账（`decisions.jsonl`） |
| GET | `/decision-brief?q=&case=` | 决策详情 brief（静态或 AI 缓存；只读） |
| GET | `/brief?case=&title=` | 路线详情 brief（静态或 AI 缓存；只读） |
| GET | `/suggest?case=X` | 已缓存的路线 + 内置路线（**不触发 AI；缓存未命中时不写盘**） |
| GET | `/llm/status` | LLM 状态（不回显 apiKey） |
| GET | `/jobs?case=&solver=&status=` | 作业列表 |
| GET | `/jobs/:id` | 作业详情 |
| GET | `/jobs/:id/monitors` | 监控数据（CSV 解析 + 基线对账，降采样 ≤ 240 点） |
| GET | `/jobs/:id/export.csv` | 全量监控 CSV 导出 |
| GET | `/mcp/tools` | COMSOL MCP 工具白名单 |
| GET | `/mcp/status` | COMSOL MCP 状态（调 `comsol_detect`） |
| GET | `/advisor/state?case=X` | AI 参谋状态：任务卡 / 变量表 / 最新研判 / 态势图 figures / 思维导图 mindmap / runs / events / stale（无 case 时返回各线摘要 + 全局研判 + 采纳统计） |
| GET | `/advisor/runs?case=X` | AI 参谋运行记录（task / analyze / global / redteam / followup） |
| GET | `/agent/probe` | 诊断：subagents/agents 服务形态；`?run=1` 起极小子代理（需 `x-dsh-simdesk: 1` 头） |
| POST | `/gate` | `{case}` 重跑 `sim_gate.py` + `sim_preflight.py` |
| POST | `/search` | `{query, top}` 决策链检索 |
| POST | `/decisions` | `{kind: "decision" 或 "route", case, ref, choice, note}` 写决策 |
| POST | `/llm/config` | `{baseUrl, model, apiKey}` 保存外部 LLM 配置 |
| POST | `/brief/generate` | `{case, title, kind, force}` 生成 AI brief |
| POST | `/mcp/call` | `{tool, args}` 调白名单内 COMSOL MCP 工具 |
| POST | `/jobs` | `{launcherId, case?, params?}` 提交作业 |
| POST | `/jobs/tick` | 推进队列一次 |
| POST | `/jobs/:id/cancel` | 取消作业（running 只写 control.json） |
| POST | `/launch` | `{case, launcherId}` 受控启动白名单 launcher |
| POST | `/sync` | 强制自动登记一次 |
| POST | `/runs` | `{case, title, status, summary, evidence}` 追加运行记录 |
| POST | `/suggest` | `{case, ai, model}` 生成 AI 路线（`ai: true` 才调模型） |
| POST | `/advisor/run` | `{case, kind: 'task'\|'analyze'\|'all', focus?}` 启动任务卡/研判（全局互斥，busy 返回 409） |
| POST | `/advisor/global` | 启动多线全局研判 |
| POST | `/advisor/feedback` | `{case, adviceId, verdict: 'accepted'\|'rejected', note?, recommendationId?}` 采纳/否决 |
| POST | `/advisor/apply` | `{case, adviceId, part}` 应用 AI 的 watchUpdates / taskUpdates 修订 |
| POST | `/advisor/redteam` | `{case, adviceId}` 红队复核 |
| POST | `/advisor/ask` | `{case, adviceId, question}` 多轮追问（回答追加到 advice.followups） |
| POST | `/advisor/auto` | `{enabled:true|false}` 开关自动研判（写 `var/simdesk/advisor/auto.json`；`SIMDESK_ADVISOR_AUTO=0` 环境变量硬关时 `envHardOff=true`） |
| POST | `/advisor/roadmap` | `{case, theme?}` 由 AI 参谋 state 确定性生成 1600×1000「研究路线图」（调 `<root>/roadmap/roadmap_kit.py` autofill+render，落盘 `var/simdesk/roadmap/<case>.{spec.json,svg,png}`，返回 SVG + 填字报告；缺 kit 时 fail-soft） |

## launchers.json 格式

放在插件目录的 `launchers.json`（或用 `SIMDESK_LAUNCHERS` 指到别处）。**发布包默认是空数组**，自己加：

```json
{
  "launchers": [
    {
      "id": "my-smoke",
      "case": "MyCase",
      "title": "Fluent 烟雾 60 步",
      "python": "{FLUENT_PY}",
      "script": "{ROOT_FWD}/MyCase/runs/run_prod.py",
      "args": ["smoke60", "60"],
      "cwd": "{ROOT_FWD}/MyCase",
      "log": "{ROOT_FWD}/MyCase/runs/prod/smoke60/run.log",
      "etaMin": 10,
      "requiresNoFluent": true
    }
  ]
}
```

- 字段：`id`、`case`、`title`、`python`、`script`、`args`（数组）、`cwd`、`log`、`etaMin`、`requiresNoFluent`；作业队列还认 `supportsStop`（允许对 running 作业写 `control.json`）、`allowedParams`（`args` 里 `{name}` 占位符的白名单参数）。
- 占位符：`{ROOT}`（原生反斜杠根）、`{ROOT_FWD}`（正斜杠根）、`{FLUENT_PY}`（`fluentPython`，未设时用 `python`）。
- `requiresNoFluent: true` 表示 Fluent 在跑时拒绝启动（409）。

## 独立运行（不进 DSH）

```bash
node standalone.mjs [port] --root <workspace>
# 默认 port 8765，仅监听 127.0.0.1；没给 root（也没设 SIMDESK_ROOT）会报错退出（exit 2）
# 打开 http://127.0.0.1:8765/api/simdesk/app
```

standalone 模式没有 DSH 的默认模型注入，AI 路线 / AI brief 只走外部 LLM（`SIMDESK_LLM_*` 或 `<root>/var/simdesk/llm.json`）；其它看板 / 门禁 / 检索 / 作业 / 决策台功能相同。

## 限制

- **Windows-only**：进程枚举（`CreateToolhelp32Snapshot`）、路径与启动方式按 Windows 写。
- **Fluent / COMSOL 需要本机装好**：COMSOL 桥需要对应 Python 环境装 `comsol_mcp` + `mcp`。上游 `comsol_mcp` 有个小坑：同一秒两次导出 CSV / PNG 会互相覆盖或报 `Refusing to overwrite`——工作区侧脚本 `tools/patch_comsol_mcp.py`（不在本包内）可给它打 `_unique_path` 补丁，**重装 / 升级 `comsol_mcp` 后要重跑**（`--check` 只查不改）。
- `comsol_end_session(stop_server=true)` 停不掉 attach 的 server（需要手动结束进程）。
- 受控启动的 exit 监听随宿主重启丢失：重启前没结束的那条记录会停在 `planned`。
- `audit.jsonl` / `runs.jsonl` 只追加、**无轮转**，长期运行需自己清理。
- **不自动 kill 任何求解器**：作业取消 running 只写 `control.json`；受控启动没有「停止」按钮。
- 受限沙箱里子进程写 `var/simdesk` 可能被拒；用 DSH 宿主，或设 `SIMDESK_DATA_DIR` 指向可写目录。
- 作业同 solver 串行；COMSOL `start_session` 吃内存（约 0.6–1.6 GB），Fluent 跑着时不要点。
- **AI 参谋**：需要 DSH 活动会话（父会话）才能起子代理；没有 subagents 时回退单次 LLM（无工具/无 MCP 读数，会标注）。子代理继承父会话工具权限，「只读」是提示词约束而非硬隔离。每次研判约 1–4 分钟、耗 token；自动触发有 10 分钟/线与 6 次/小时上限，可用 `SIMDESK_ADVISOR_AUTO=0` 关闭。追问回答可能带模型思考前缀（原样保留）。发布包不含本机 `var/simdesk/advisor` 数据。
- **研究路线图**（`POST /advisor/roadmap`）查找 `<root>/roadmap/roadmap_kit.py`，找不到回退到插件目录内置的 `roadmap/roadmap_kit.py`（发布包已内置 roadmap_kit，带 --report json / autofill / validate）；仍需 python 环境带 Pillow + matplotlib 与微软雅黑字体，缺则按钮 fail-soft 报错。单次生成约 2–5 s，按「state 文件 size+mtime + kit + theme」缓存：重复点同一条线直接命中缓存（返回 `cached:true`，可用 `force:true` 强制重出）。产物写入 `var/simdesk/roadmap/<case>[ -dark].{spec.json,svg,png,info.json}`；`GET /advisor/state?case=` 的 `roadmap` 字段带上次生成信息与 `stale`（数据变过为 true）；图上的日期是生成日期（不是研判日期）。

## 隐私与安全

- 只在本机回环监听，并校验 Host（`localhost` / `127.0.0.1` / `[::1]`）与 remoteAddress（防 DNS rebinding）。
- POST 需要自定义头 `x-dsh-simdesk: 1`（挡跨站表单 / 简单请求）；GET 接口只读，AI 生成只走 POST。
- `var/simdesk/llm.json` **明文**存 `apiKey`（也可只用环境变量，不落盘）；状态接口不回显 key；保存时只合并文件层。
- `var/simdesk/audit.jsonl` 记录操作（决策 / 启动 / 作业 / MCP 调用 / LLM 配置 / AI brief / 同步错误）。
- `/launch`、`/jobs`、`/mcp/call`、`/gate` 能起进程或改项目数据，属于「本机信任环境」模型：只给本机、可信的 DSH profile 用，不要把端口暴露到局域网 / 公网。

## 测试

**CI（GitHub Actions，公开仓库）**：`.github/workflows/ci.yml` 在 Node 22 / 24 上跑——`node --check` 全部 JS、ESM 模块加载、roadmap kit 的 `py_compile`、以及 `standalone.mjs` 起 demo 工作区的 HTTP 冒烟（`/app`、`/app.css`、`/env`、`/overview`、`/solver`、`/gates?case=`、404 路径）。公开仓库是发布包、不含 `selftest/`，所以完整自检（下面这些）在开发仓里跑。

仓库里（**不进发布包**）：

```bash
node selftest/http-selftest.mjs
node selftest/client-selftest.mjs
node selftest/page-logic-test.mjs
node selftest/jobs-test.mjs
node selftest/state-decide-test.mjs
node selftest/ai-brief-test.mjs
node selftest/llm-config-test.mjs
node selftest/launch-ledger-test.mjs
node selftest/briefs-test.mjs
node selftest/mock-env-banner-test.mjs
node selftest/review-fixes-test.mjs
node selftest/review2-fixes-test.mjs
node selftest/review3-fixes-test.mjs
node selftest/advisor-test.mjs        # AI 参谋：schema/解析/监控/runner/global/redteam/ask/apply/自动触发（stub 子代理，不调模型）
node selftest/adv-charts-test.mjs     # 态势图 SVG 纯函数
node selftest/adv-mindmap-test.mjs    # 思维导图 SVG 纯函数
node selftest/advisor-exam.mjs        # 历史考卷（只读已落盘 advice；未设 SIMDESK_ROOT 时 SKIP）
python selftest/solver-activity-test.py
python selftest/sync-runs-test.py
python selftest/parse-fluent-test.py
python selftest/mcp-bridge-test.py
python selftest/comsol-export-unique-test.py
python selftest/backends-test.py
node selftest/release-test.mjs        # 发布包：大小 / 文件清单 / 无个人痕迹 / 解包加载 / 未配置 root
```

说明：`release-test.mjs` 是自包含的（自建临时 fixture 工作区 + mock ctx，不依赖你的工作区）；其余是**工作区集成测试**，需要 `SIMDESK_ROOT` 指向一个真实仿真工作区（含 `tools/`、`var/projects.json`、算例数据；`http-selftest` / `page-logic-test` 还会跑 `sim_gate.py`、`chain_search.py`），并建议设 `SIMDESK_PY` 为装有 `numpy` / `mcp` 的 Python；缺数据时 `briefs-test` 会跳过相关断言。

## 许可证

MIT，见 [LICENSE](LICENSE)。
