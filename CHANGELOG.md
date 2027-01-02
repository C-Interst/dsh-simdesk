# Changelog

本文件记录 dsh-simdesk 的版本变更。版本号遵循语义化版本（SemVer）。

## 0.5.0 — 2027-01-02

主题「可信 · 可对话 · 可闭环」：AI 研判的引用可确定性核验、自动研判只在有意义变化时触发并可由页面开关、追问带上下文、采纳有对账。向后兼容：仅新增字段与文件，不改动既有数据结构语义；`promptVersion` 升级为 `advisor-v3`（旧 advice 无需迁移）。

### 新增
- **F1 引用真实性校验**（`advisor-verify.js`，纯函数 `verifyAdviceCitations(advice, opts)`）：确定性检查 `文件:行`（支持区间、逗号多行、中文/空格路径、`root` 与 `root/<case>` 两种查找、`[...]` 包裹、分号分隔多来源逐段核验）；手册/讲义/知识库标 `external`，`board:`/`trn:`/`mcp:`/`simdesk_` 等运行时来源标 `source`，本地找不到文件、行号越界/为 0/负数、文件过大/不可读、无法识别格式标 `unverified`。`state(kase)` 现算返回 `citationCheck`（fail-soft），弹层顶部显示「引用 N 处 · 已核 M · 未核 u · 外部 k」，发现/建议/总引用的每条引用旁显示 ✓ / ✗ / 外 徽标（悬停看原因）；有未核引用时在 `quality.issues` 追加提示（不改原 `quality.ok` 语义）。只证明「文件在且行号不越界」，不代替红队做语义审查。
- **F2 多轮追问**：`buildAskPrompt` 带最近 3 轮 `history`（每条 q/a ≤400 字）并要求承接上文、引用时标明「第几轮」；`advice.followups[]` 增 `turn`；弹层改为「第 N 轮 问 → 答」时间线。
- **F3 自动触发降噪 + 页面开关**：新增 `meaningfulChange`（`advisor-monitor.js`），自动研判只在「从未研判过、变量状态恶化/恢复（bad/warn↔ok）、threshold/missing/recovered 事件、board `gate.fail` 数值变化、`stage` 变化、新 `runTag`」触发；纯 `ok→ok` 数值或步数推进、`updatedAt` 变化不再触发。保留每线 ≥10 分钟去抖与每小时 ≤6 次上限；基线快照记录在 `state.json._auto.base`。新增 `advisor/auto.json`（`{enabled}`，默认 true）与 `POST /api/simdesk/advisor/auto {enabled}`（需 `x-dsh-simdesk: 1`），AI 参谋块内新增「自动研判：开/关」开关与上次自动研判时间；`SIMDESK_ADVISOR_AUTO=0` 仍为环境变量硬关。
- **F4 采纳闭环对账**：采纳时记录指纹基线（`feedback.fingerprint`），`state(kase)` 增 `acceptedPending`（建议 action/acceptance/采纳时间/stale）与 `stats`（含 `acceptedStale`、`acceptRate`）；下次 `analyze` prompt 带「上次采纳建议 + acceptance 判据」并要求输出 `reconcileNotes`（弹层显示「上次采纳 → 本次评估」）。
- **F5 GCI / 网格无关性图（有数据才画）**：可选文件 `<root>/<case>/gci.json`（`{grids:[{h, N?, phi}], p?, quantity?, hLabel?, yLabel?}`），仅 ≥3 套有效网格时由 `advisor-gci.js`（数值二分求解非等比阶数 p、Richardson 外推、Fs=1.25 GCI fine/coarse）计算并经 `svgGci` 出图到 `figures.gci`；无数据不出图。
- 研究路线图新增「路线图·深色」快捷按钮（调用 `POST /advisor/roadmap {theme:'dark'}`）。

### 测试
- 新增 `selftest/advisor-verify-test.mjs`（30 PASS，含真实 advice 抽样）、`selftest/advisor-050-routes-test.mjs`（8 PASS）、`selftest/advisor-gci-test.mjs`（8 PASS）；`selftest/advisor-test.mjs` 扩充至 121 PASS（含 state.citationCheck、多轮追问 history/turn、meaningfulChange 与自动开关、acceptedPending/stats/对账 prompt 断言）。
- 发布包新增 `advisor-verify.js`、`advisor-gci.js`（`package.json files`、`build_simdesk_release.mjs`、CI 语法/导入列表同步）。

## 0.4.1 — 2027-01-02

- README：首屏重写（一句话定位 + 研判报告主图 + demo GIF + 四图表格 + 30 秒上手 + 英文摘要），新增中文案例帖 `docs/case-study-20261228.md` 与英文版 `docs/case-study-20261228-en.md`、CI / npm / awesome-dsh-plugin / dsh-plugin 徽章。
- GitHub Actions CI（`.github/workflows/ci.yml`）：Node 22 / 24 上 `node --check` 全部 JS、ESM 模块加载、roadmap kit `py_compile`、`standalone.mjs` + demo 工作区的 HTTP 冒烟。
- 配图升级：`docs/advisor-report.jpg`（研判报告主图，裁切弹层）、`advisor-report-full.jpg`、`advisor-roadmap.jpg`（roadmap_kit 原生 PNG）、`advisor-mindmap.jpg` / `advisor-charts.jpg`（原生 SVG 渲染）、带字幕的 `demo.gif`。
- package.json keywords 增加 `ai-agent`、`advisor`、`research`、`scientific-computing`、`cae`、`engineering`（npm 搜索）。
- 已被 awesome-dsh-plugin 收录（PR #27650 合并）、dsh-market 自动索引、bruc3van/awesome-dsh-plugin-pro 自动收录；另向 beancookie / kejixiaoliang / Alex-Yanggg 三个列表提交 PR（审核中）。
- 功能代码与 0.4.0 相同（本版仅文档、关键词、CI）。

## 0.4.0 — 2026-12-23

### AI 参谋（M1–M4）
- 新增 **AI 参谋**（DSH 子代理，ctx.get('subagents').startActivation，delivery:'caller'）：任务卡（goal/doneCriteria/physics/knownIssues）、关键变量表（solver/board/csv/runjson/mcp/manual 数据源 + 阈值 + 事件 + 状态指纹）、研判与建议（observations/inferences/findings/recommendations，学术表述规范 + 引用 + quality 检查）。新文件 advisor.js、advisor-monitor.js、adv-charts.js。
- 自动触发：monitorTick（45 s）在状态指纹变化 / 缺少研判时自动 analyze（每线 ≥10 分钟、每小时 ≤6 次；SIMDESK_ADVISOR_AUTO=0 关闭）；MCP 表达式快照（COMSOL 活会话时）。
- 全局研判（多线 roll-up）、红队复核（第二个子代理独立审查 advice）、多轮追问（followups）、AI 修订待确认（watchUpdates/taskUpdates + apply）。
- 科研感态势图（M4）：确定性 SVG——关键变量区间图、残差/监测量历史（对数纵轴 + 判据线）、GCI/网格无关性图、可信度矩阵；弹层「态势图」区 + 导出 SVG。增补：高级思维导图（adv-mindmap.js，两侧布局 + 分支色板 + 贝塞尔曲线；弹层「思维导图」按钮 → 宽弹层 + 导出 SVG）。
- 报告导出：弹层「导出 MD / 导出 Word / 打印/PDF」——Word 为客户端纯 JS 生成的最小 OOXML .docx（无依赖），打印/PDF 用隐藏 iframe + window.print()。
- 思维导图增「关键数字」分支（adv-mindmap.js 接收 keyMetrics，≤4 个指标，按 status 着色）。
- 报告式增强（advisor-v2）：advice 增 executiveSummary / keyMetrics / suggestedQuestions / sinceLast；弹层研判置顶（结论 → 执行摘要 → 关键数字卡 → 背景材料 → 证据与细节），追问 chips、「导出报告 (MD)」、meta 行（引用来源数/发现/建议/触发/过期）。
- 新接口：GET /api/simdesk/advisor/state(?case=)、/advisor/runs；POST /api/simdesk/advisor/run、/feedback、/global、/apply、/redteam、/ask。
- 修复：core.js 的 MCP 桥 python 解析（mcpPython 用 config.python/解析后的 python，不再退回 PATH 上的 python）。
- 新增 selftest：advisor-test.mjs（92）、adv-charts-test.mjs（24）、adv-mindmap-test.mjs（15）、advisor-exam.mjs（历史考卷，4 PASS）。

### 研究路线图（roadmap_kit，2026-12-23）
- 新增 `roadmap/` 模块（Python，确定性渲染 1600×1000 申请书风格「研究技术路线图」）：`roadmap_kit.py` 子命令 blank / render / slots / new / **autofill**（AI 参谋 state → spec.json，缺字段留空不编造）/ **validate**（`--strict` 必填 + 溢出 → 退出码 2）；`--report json`；网页填字器 `kit/template.editor.html`（顶栏「已填 X / 共 Y 个输入口」+「只看空输入口」，导出 SVG/PNG/JSON）；方案 B 提示词 `roadmap_spec_prompt.md`。
- 插件接入：`POST /api/simdesk/advisor/roadmap {case, theme?, force?}` —— 调 roadmap_kit autofill + render，落盘 `var/simdesk/roadmap/<case>.{spec.json,svg,png,info.json}`；按内容 key 缓存（`cached:true`）、`force:true` 重出；kit 先找 `<root>/roadmap/roadmap_kit.py`，找不到回退插件内置 `roadmap/`。
- UI：AI 参谋块与详情弹层「研究路线图」按钮 → 宽弹层展示 SVG + 导出 SVG + 「重新生成」（force）+ 在途锁（连点不重复请求）；块内显示「上次路线图：填字 X/Y · 时间 · 过期」。`GET /advisor/state?case=` 增 `roadmap` / `roadmapDark`（含 `stale`）。
- 发布包内置 `roadmap/{roadmap_kit.py, roadmap_autofill.py, roadmap_editor.tpl.html, roadmap_spec_prompt.md}`；`release-test` 增相应断言并把个人痕迹扫描扩展到 `.py`。
- 新增 selftest：`advisor-roadmap-test.mjs`（28）、`selftest_autofill.py`（61）、`selftest_editor.js`（含 C3 断言）。
- 修复：路线图宽弹层「导出 SVG」在直接打开路线图时无处理器（改为全局 `advMapExport` 绑定）；`advisor.roadmap` 空 root / 非法 case 守卫；autofill 日期改取生成日（`--now`）；`validate --strict` 增卡片 title 必填（`missingCards`）/ en 空警告。

## 0.3.0 — 2026-12-20

发布化版本：去本机硬编码、拆个人数据、可公开发布。

### 变更

- **去本机硬编码**：不再写死工作区根、Python 解释器路径与理论库路径。工作区根必须由插件 `config.root` 或环境变量 `SIMDESK_ROOT` 给出（未配置时页面顶部红条「工作区根目录 未配置」，接口返回可读错误）；`python` / `fluentPython` 只从 `config` / `SIMDESK_PY` / `SIMDESK_FLUENT_PY` / PATH 取；`theoryRoot` 可由 `config.theoryRoot` 或 `SIMDESK_THEORY_ROOT` 指定。
- **个人研究数据拆分**：`briefs.js` / `suggest.js` 里的内置路线与静态 brief 拆到 `local-data.js`；发布构建用 `release/local-data.stub.js`（空表：`CURATED / BRIEFS / DECISION_BRIEFS / ALIASES = {}`）替换。
- **理论库快照**：`knowledge/` 只随包带自写讲义 `20_精炼讲义/`、`30_速查卡/`（约 0.4 MB）；教材 PDF / 文本抽取等不进发布包。
- **发布元数据**：`license: MIT`、`engines`（`node >= 22`、`dsh >= 0.2.0`）、`keywords`、`dsh` bundle 声明；仓库内 `private: true` 防误发，发布构建产物 `private: false`。
- **安全小修**：
  - `GET /api/simdesk/suggest` 只读缓存，**不触发 AI**（AI 生成只走 `POST /suggest`）；
  - `GET /brief`、`GET /decision-brief` 校验 `case` 名；
  - `GET /jobs/:id/export.csv` 的 job id 解码与其它路由一致（`decodeURIComponent`）；
  - POST 字段长度上限：`/runs`（title ≤ 300、summary ≤ 2000、evidence ≤ 1000、case ≤ 100）、`/decisions`（note ≤ 1000、ref ≤ 400、choice ≤ 300、case ≤ 100）、`/search`（query ≤ 500）、`/llm/config`（baseUrl ≤ 500、model ≤ 200、apiKey ≤ 500）、`/suggest`（model ≤ 200）、`/brief/generate`（title ≤ 300、kind 白名单）。
- **发布构建与测试**：新增 `tools/build_simdesk_release.mjs`（生成 `dist/dsh-simdesk`，`--pack` 产出 tgz，`--git` 初始化仓库并打 tag `v0.3.0`）与 `selftest/release-test.mjs`（发布包大小 / 文件清单 / 无个人痕迹 / 解包加载 / 未配置 root）。
- **浅色 / 深色主题**：顶栏「浅色 / 深色」按钮切换（默认跟随 `prefers-color-scheme`，localStorage 记 `simdesk-theme`）；`app.css` 颜色全部收进 CSS 变量，`:root[data-theme="light"]` 覆盖浅色调色板；新增 `docs/screenshot-light.png`。
- **自带 demo 工作区与截图**：`examples/demo-workspace/`（假数据：2 个演示算例 + 假的门禁/预检/求解器活动/决策/已排除 + 假 `tools/sim_board.py` 等），`node standalone.mjs 8765 --root examples/demo-workspace` 立刻能看；`docs/screenshot.png`、`docs/screenshot-decisions.png` 为 demo 界面截图（嵌在 README）。
- **0.2.0 之后项**（已并入下方 0.2.0 条目）：launch 台账 exit 翻转（子进程 exit 追加同 `runKey` 终态 `done` / `failed`）、`comsol_mcp` 导出文件名去重补丁（`tools/patch_comsol_mcp.py`）及其回归测试。

## 0.2.0 — 2026-12-19

求解器耦合与部署化：从「看板」扩到「看板 + 受控执行 + 决策」。

### 新增

- **求解器活动（只读）**：`GET /api/simdesk/solver`（`sim_board.py --solver-only --json`，10 s TTL，页面 15 s 轮询）；Fluent 最新 `monitor_history*.csv` / `*.trn` / `run*.log` / `*.dat.h5` 解析，COMSOL / OpenFOAM 探测；`active` ≤ 300 s、`stale` ≤ 1800 s；进程表枚举不全时 `processAlive=null`。
- **自动登记**：`tools/simdesk_sync_runs.py`（`runKey` 幂等去重、状态变化才追加、append-only 写 `runs.jsonl`）；`/overview` 成功后自动触发（60 s 去抖），`POST /sync` 强制一次。
- **受控启动**：`launchers.json` 白名单 + `x-dsh-simdesk` 头；`requiresNoFluent` 且 Fluent 在跑 → 409；solver 探测失败 → 503 fail-closed；同一 launcher 5 分钟限频 → 429；启动前写 `planned` 台账，子进程 exit 时追加同 `runKey` 终态记录（exit 0 → `done`，否则 `failed`）。
- **作业队列**：`tools/simdesk_jobs.py` + `tools/simdesk_job_runner.py`；同 solver 串行、资源闸门（空闲 RAM / 磁盘 ≥ 2 GB）、状态机 `queued → blocked/running → done/failed/cancelled`、取消 running 只写 `control.json`（不 kill）；`/jobs`、`/jobs/:id`、`/jobs/tick`、`/jobs/:id/cancel`。
- **求解器后端**：`simdesk/backends/{base,fluent,comsol,openfoam}.py`，统一 `detect / submit / progress / artifacts / gate / cancel`。
- **监控回读与基线对账**：`simdesk/parse_fluent.py`（`read_report` / `merge_monitors` / `parse_trn` / `compare_baseline`）；`/jobs/:id/monitors`（降采样 ≤ 240 点）、`/jobs/:id/export.csv`（全量）。
- **COMSOL MCP 桥**：`simdesk/mcp_bridge.py`（newline JSON-RPC 2.0 客户端）；17 工具白名单，拒绝 `comsol_run_python`；`seq` 顺序调用 + `sleep` / `wait` 轮询；`/mcp/tools`、`/mcp/status`、`/mcp/call`；`tools/patch_comsol_mcp.py` 给上游 `comsol_mcp` 加导出文件名去重（同名加 `-1/-2…`）。
- **实时参数**：`GET /api/simdesk/fluent/state?case=X`（`tools/fluent_state.py`，需 `fluentPython` / pyfluent，60 s 缓存）。
- **决策台**：`POST /decisions` 写 `var/projects.json` 的 `decided`（改前备份 `projects.json.bak-<时间>`）并追加 `var/simdesk/decisions.jsonl`；路线采纳 / 否决台账；`GET /decisions`。
- **决策详情 brief 弹层 + AI 生成**：静态 brief（`briefs.js`）+ `POST /brief/generate`（DSH 默认模型或外部 LLM 读证据包生成，缓存 `var/simdesk/briefs-ai.json`）。
- **外部 LLM 设置**：OpenAI 兼容 `/chat/completions`；`SIMDESK_LLM_BASE_URL / SIMDESK_LLM_API_KEY / SIMDESK_LLM_MODEL` 或 `var/simdesk/llm.json`；`GET /llm/status`、`POST /llm/config`；DSH 默认模型优先，不可用回退外部 API。
- **环境自检**：`GET /api/simdesk/env`（root / python / fluentPython / Node / 算例登记 / 理论库快照 / 外部 LLM），缺项在页面顶部红条提示。
- **理论库快照**：`knowledge/` 随插件打包（`20_精炼讲义`、`30_速查卡`），`theoryIndex()` 优先外部理论库，缺失时用自带快照。
- **对抗性审查修复**：spawn 挂 `error` 监听、fail-closed、`starting` 超时自动 failed、`runKey/evidence` 用 case 相对路径、`SIMDESK_HOME` 测试隔离、作业监控只认自己的 runDir、`export.csv` 全量行等。

## 0.1.0 — 2026-12-18

首个可用版。

### 新增

- **看板**：侧栏「仿真总台」入口（`sidebar.panellist`）+ 主区 iframe 页面（`/api/simdesk/app`）；KPI、复现线卡片、详情、决策链检索、待决策事项、已排除、运行记录标签页。
- **门禁 / 预检**：`POST /gate` 跑 `sim_gate.py` + `sim_preflight.py`；`GET /gates` 读 `gates.md`。
- **决策链检索**：`POST /search` 调 `tools/chain_search.py`。
- **运行记录**：`var/simdesk/runs.jsonl`（`GET/POST /runs`）。
- **AI 路线**：DSH 默认模型生成候选路线并缓存；右侧「AI 提示 · 后续工作路线」。
- **系统提示**：注入一段 SIM-DESK 用法说明。
- **4 个会话工具**：`simdesk_overview`、`simdesk_gate`、`simdesk_chain_search`、`simdesk_run_note`。
- **独立运行**：`standalone.mjs`（只监听 127.0.0.1，默认端口 8765）。
