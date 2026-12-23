# LLM 写 spec.json 的提示词（方案 B）

思路：**不调用生图模型**，让 LLM（DSH 子代理 / 任意对话模型）按 roadmap_kit 的 spec schema 输出一份 JSON；版式、字体、中文渲染仍由 kit 保证。适合"申请书里的图需要更像人写的"或"想让它自己挑重点"的场合。
和方案 A（autofill 确定性映射）互补：A 出快稿/事实完整，B 出润色稿；人最后在填字器或 JSON 里定稿。

## 流程（4 步）
1. 准备 state：`GET /api/simdesk/advisor/state?case=<算例>` 的 JSON，或 `roadmap_autofill.load_state(root, case)` 的返回（task/watch/advice 三块都行）。
2. 把 state 贴进下面提示词最后，发给 LLM；它只回一个 spec JSON。
3. 存成 `spec.json` 后自检 + 出图：
   ~~~bash
   python roadmap_kit.py validate spec.json --strict          # 必填空/溢出/超宽 → 退出码 2
   python roadmap_kit.py render spec.json --out out --theme light --dpi 200 --report json
   ~~~
4. 想手改：打开 `kit/template.editor.html`（或把 spec.json 当输入喂给自有流程），再导出 SVG/PNG/JSON。

## 提示词（复制即用）

~~~text
你是科研绘图内容编辑。请把下面的「仿真线 state」整理成一份【技术路线图 spec JSON】，只输出这一个 JSON 对象：不要 markdown 代码块、不要注释、不要解释文字。

【硬性结构（不得改）】
- 顶层字段：columns=3, numbering=true, header{title,subtitle,meta}, panels[6], chainLabel="仿真模拟主链", bar{title,en,tags[7]}, caption。
- 6 个面板顺序与颜色固定：
  1 blue「问题与目标 / Problem & Goal」
  2 purple「建模与网格 / Geometry, Mesh & Physics」
  3 orange「数值求解 / Numerical Solution」
  4 orange「验证与可信度 / Verification & Validation」
  5 green「结果与研判 / Results & AI Analysis」
  6 teal「结论与行动 / Verdict & Action」
  每个面板正好 4 张卡。卡字段只有 title（中文，≤22 字）、en（英文小字，≤34 字符）、icon；面板字段 color/title/en/cards。
- 图标库（只能从这些里选）：arrow bars book boundary brain bubble check checksquare chip clock cube curve curve2 doc droplet eye flame gauge loop magnifier mesh nested robot scale shield sliders steps target
- bar：title="AI 参谋闭环 · AI Advisor Loop"，en="Monitor → Trigger → Evidence → Analyze → Advise → Feedback"，tags=["关键变量监控","阈值与状态指纹","自动 / 手动触发","证据与工具（MCP · 手册 · 理论）","L0–L5 深度分析","建议与红队","采纳 / 否决回灌"]。
- header.title = "<case> · 技术路线图"（case 超过 16 字时只写 case）；header.subtitle = 目标一句话（≤40 字）；header.meta = "Technical Roadmap · <日期>"。
- caption = "图 · <case> 技术路线图（AI 参谋自动生成 · 确定性渲染 · <日期>）"。
- chainLabel = "仿真模拟主链"。

【内容要求】
- 只准用 state 里已有的事实和数字，不要编造；state 里没有的内容留空字符串 ""（空 = 虚线输入口，之后人工补）。
- 每张卡 title 一行说清一件事（可用「名词：内容」）；en 写这张卡的角色（如 "Research question" / "Done criteria" / "Verdict"）或数据的补充（如 "R1 · 判据：…"）。
- 面板内容建议：
  ① goal / doneCriteria 前 2 条 / knownIssues 第 1 条 / constraints 第 1 条；
  ② physics.models / assumptions / mechanisms / 其他已知问题；
  ③ watch 里 source.type=solver 变量的「name：value unit」；
  ④ watch 里 kind=target/reference 变量 + layer 为 L3/L4 的 findings 标题；
  ⑤ keyMetrics 前 3 + findings 前若干；
  ⑥ verdict.summary + recommendations 前 3（"[P0] 动作"；en 放 "id · 判据 acceptance"）。
- 表述严谨、学术化，不要口语与绝对化；中文标题可以压缩改写，但不得改变含义与数字。
- 输出 1 个 JSON 对象，总长 ≤ 8 KB。

【state】
<在这里粘贴 state JSON（或 task / watch / advice 三块）>

【输出】只输出 JSON。
~~~
