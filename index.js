// index.js — 仿真总台（SIM-DESK）的宿主半侧。
// 只做三件事：注册 /api/simdesk 路由、挂 simdesk_* 会话工具、给系统提示加一小段用法。
// 数据层在 core.js，HTTP 层在 routes.js，都不依赖 DSH，可在普通 Node 里单测。
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { createSimdesk } from './core.js'
import { makeHandler } from './routes.js'
import { parseRoutes, promptFor, ROUTE_SYSTEM_PROMPT } from './suggest.js'
import { BRIEF_SYSTEM_PROMPT, briefPrompt, parseBrief } from './briefs.js'
import { createAdvisor } from './advisor.js'

const HERE = dirname(fileURLToPath(import.meta.url))

export const name = 'dsh-simdesk'
export const inject = ['webServer', 'tools', 'systemPrompt', 'llm']

const text = (s) => [{ type: 'text', text: s }]

export function apply(ctx, config = {}) {
  // 发布版不写死默认根：由插件 config.root / 环境变量 SIMDESK_ROOT 给出；没配时 envCheck 红条会提示
  const root = config.root || process.env.SIMDESK_ROOT || ''
  const python = config.python || undefined

  // aiText：用 DSH 当前默认模型，流式读回文本后解析成路线数组。
  // 只在页面点「AI 生成路线」时才调用，不用模型就不会产生调用费用。
  async function aiText(input, modelOverride) {
    const route = ctx.get('agentDefaultModel')?.currentSelection?.()
    const provider = (route && route.provider) || ''
    const model = modelOverride || (route && route.model) || ''
    if (!provider || !model) throw new Error('DSH 未配置默认模型（由 core 回退外部 LLM API）')
    const prompt = promptFor(input)
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), 90000)
    try {
      let textOut = ''
      let finish = null
      for await (const chunk of ctx.llm.stream({
        provider, model,
        system: ROUTE_SYSTEM_PROMPT,
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
        maxTokens: 4096,
        purpose: 'simdesk-suggest',
        signal: ac.signal,
      })) {
        if (chunk.type === 'text-delta') textOut += chunk.text
        else if (chunk.type === 'finish') finish = chunk.reason
      }
      if (finish && finish.kind === 'error') throw new Error('模型返回错误：' + (finish.failure && finish.failure.message || ''))
      if (finish && finish.kind === 'aborted') throw new Error('模型调用被中断/超时')
      if (!textOut.trim()) throw new Error('模型未返回文本内容（可能被推理过程耗尽 token 或触及限流），请重试')
      if (textOut.indexOf('{') < 0) throw new Error('模型没有返回 JSON（收到 ' + textOut.length + ' 字：' + textOut.slice(0, 120) + '）')
      return parseRoutes(textOut)
    } finally { clearTimeout(timer) }
  }

  // aiBrief：用 DSH 当前默认模型，把「证据包」→ 结构化决策详情 JSON（新算例没有静态 brief 时用）
  async function aiBrief(input) {
    const route = ctx.get('agentDefaultModel')?.currentSelection?.()
    const provider = (route && route.provider) || ''
    const model = (route && route.model) || ''
    if (!provider || !model) throw new Error('DSH 未配置默认模型（由 core 回退外部 LLM API）')
    // 截断会造成 JSON 不完整 → 解析失败：给足 maxTokens，并在解析失败时用更紧凑要求重试一次
    const attempts = [
      { maxTokens: 8192, extra: '' },
      { maxTokens: 8192, extra: '\n\n上一次输出被截断或不是合法 JSON。这次务必输出**合法、完整、紧凑**的 JSON：事实只留 3-5 条、每条简短，reasoning 3-4 条，options 2-3 条。不要输出任何 JSON 之外的文字。' },
    ]
    for (let i = 0; i < attempts.length; i++) {
      const ac = new AbortController()
      const timer = setTimeout(() => ac.abort(), 120000)
      try {
        let textOut = ''
        let finish = null
        for await (const chunk of ctx.llm.stream({
          provider, model,
          system: BRIEF_SYSTEM_PROMPT,
          messages: [{ role: 'user', content: [{ type: 'text', text: briefPrompt(input) + attempts[i].extra }] }],
          maxTokens: attempts[i].maxTokens,
          purpose: 'simdesk-brief',
          signal: ac.signal,
        })) {
          if (chunk.type === 'text-delta') textOut += chunk.text
          else if (chunk.type === 'finish') finish = chunk.reason
        }
        if (finish && finish.kind === 'error') throw new Error('模型返回错误：' + (finish.failure && finish.failure.message || ''))
        if (finish && finish.kind === 'aborted') throw new Error('模型调用被中断/超时')
        if (!textOut.trim()) throw new Error('模型未返回文本内容')
        const brief = parseBrief(textOut)
        if (brief) return brief
        if (i === attempts.length - 1) throw new Error('模型返回的内容无法解析为 brief JSON：' + textOut.slice(0, 160))
      } finally { clearTimeout(timer) }
    }
    throw new Error('模型返回的内容无法解析为 brief JSON')
  }

  const aiModelInfo = () => {
    try {
      const r = ctx.get('agentDefaultModel')?.currentSelection?.()
      if (r && r.model) return 'dsh:' + (r.provider || '') + '/' + r.model
    } catch {}
    return 'dsh'
  }
  // 诊断：向页面/测试证明 DSH 宿主的 subagents / agents 服务对插件可见，并（run=true）实测子代理结果结构。
  // 只用于 AI 决策助手的可行性验证；不写任何数据，不碰求解器。
  const agentProbe = async ({ run: doRun, text: probeText } = {}) => {
    const out = { at: new Date().toISOString(), services: {} }
    let sub = null
    try { sub = ctx.get('subagents') } catch (err) { out.services.subagentsError = String((err && err.message) || err) }
    let providers = null
    if (sub) {
      try {
        if (typeof sub.list === 'function') providers = sub.list()
        else if (sub.providers != null) {
          if (Array.isArray(sub.providers)) providers = sub.providers
          else if (typeof sub.providers.keys === 'function') providers = [...sub.providers.keys()]
          else if (typeof sub.providers === 'object') providers = Object.keys(sub.providers)
          else providers = [String(sub.providers)]
        }
      } catch (err) { providers = 'ERR ' + String((err && err.message) || err) }
      out.services.subagents = { available: true, keys: Object.keys(sub), typeofStart: typeof sub.start, providersType: sub.providers == null ? 'null' : Array.isArray(sub.providers) ? 'array' : typeof sub.providers, providers }
      // 深挖：本机 DSH 0.2.2-rc.5 的 subagents 服务没有 start 方法，看看 providers / manager 上有什么
      try { out.services.subagents.proto = Object.getOwnPropertyNames(Object.getPrototypeOf(sub)).slice(0, 80) } catch {}
      try { out.services.subagents.ownTypes = Object.fromEntries(Object.keys(sub).map((k) => { try { return [k, typeof sub[k]] } catch { return [k, 'threw'] } })) } catch {}
      try {
        if (sub.providers && typeof sub.providers.get === 'function') {
          out.services.subagents.providerDetail = {}
          for (const [k, v] of sub.providers) {
            out.services.subagents.providerDetail[k] = {
              type: typeof v,
              keys: v && typeof v === 'object' ? Object.keys(v).slice(0, 50) : null,
              proto: v && typeof v === 'object' ? Object.getOwnPropertyNames(Object.getPrototypeOf(v) || {}).slice(0, 50) : null,
            }
          }
        }
      } catch (err) { out.services.subagents.providerDetailError = String((err && err.message) || err) }
      try {
        const m = sub.manager
        out.services.subagents.manager = m ? { type: typeof m, keys: Object.keys(m).slice(0, 50), proto: Object.getOwnPropertyNames(Object.getPrototypeOf(m) || {}).slice(0, 80) } : null
        if (m) {
          out.services.subagents.managerMethods = {}
          for (const f of ['startLocal', 'startLocalNamed', 'startExternal', 'startExternalNamed', 'accept', 'submitAdmitted']) {
            try { const v = m[f]; out.services.subagents.managerMethods[f] = v ? { arity: v.length, src: String(v).slice(0, 700) } : null } catch {}
          }
        }
      } catch {}
      try {
        out.services.subagents.methods = {}
        for (const f of ['startActivation', 'prompt', 'sendMessage', 'resolveMaxDepth', 'waitForTreeWork', 'listDescendants', 'resolveName']) {
          try { const v = sub[f]; out.services.subagents.methods[f] = v ? { arity: v.length, src: String(v).slice(0, 600) } : null } catch {}
        }
        out.services.subagents.symbols = Object.getOwnPropertySymbols(Object.getPrototypeOf(sub)).map(String)
        try { out.services.subagents.typertRemote = sub.typertRemote && typeof sub.typertRemote === 'object' ? Object.keys(sub.typertRemote).slice(0, 40) : typeof sub.typertRemote } catch {}
      } catch {}
      try {
        const tools = ctx.tools || ctx.get('tools')
        let tg = null
        try { const t = tools && typeof tools.get === 'function' ? tools.get('subagent') : null; tg = t ? { type: typeof t, keys: Object.keys(t).slice(0, 30), execute: typeof t.execute } : null } catch (err) { tg = 'ERR ' + String((err && err.message) || err) }
        out.services.tools = { hasGet: typeof (tools && tools.get), hasList: typeof (tools && tools.list), hasRegister: typeof (tools && tools.register), subagentTool: tg }
      } catch (err) { out.services.toolsError = String((err && err.message) || err) }
    } else out.services.subagents = { available: false }
    let agents = null
    try { agents = ctx.get('agents') } catch (err) { out.services.agentsError = String((err && err.message) || err) }
    let list = []
    try {
      list = agents ? (typeof agents.roots === 'function' ? agents.roots() : (typeof agents.list === 'function' ? agents.list() : [])) : []
    } catch (err) { out.services.agentsListError = String((err && err.message) || err) }
    out.services.agents = agents ? { available: true, keys: Object.keys(agents), count: list.length, method: typeof agents.roots === 'function' ? 'roots' : (typeof agents.list === 'function' ? 'list' : 'none'), sample: list.slice(0, 4).map((a) => { try { return { id: a.id, cwd: (a.session && a.session.header && a.session.header.cwd) || a.cwd || null } } catch { return null } }) } : { available: false }
    if (!doRun) return out
    const runInfo = { started: false }
    out.run = runInfo
    if (!sub || typeof sub.startActivation !== 'function') { runInfo.error = 'subagents.startActivation 不可用'; return out }
    let provider = 'spawn'
    try { const l = Array.isArray(providers) ? providers : []; if (!l.includes(provider)) provider = l[0] } catch {}
    if (!provider) { runInfo.error = '没有可用 provider'; return out }
    const pick = list.find((a) => { try { return ((a.session && a.session.header && a.session.header.cwd) || '') === root } catch { return false } }) || list[0] || null
    if (!pick) { runInfo.error = '没有活动父会话（agents 为空）'; return out }
    runInfo.parentId = pick.id
    const ac = new AbortController()
    const t0 = Date.now()
    try {
      const started = await sub.startActivation({
        provider,
        label: 'simdesk-agent-probe',
        prompt: [{ type: 'text', text: probeText || '这是一次通路测试。请只回复两个字：正常。禁止调用任何工具、禁止读写任何文件。' }],
        parent: pick,
        maxDepth: 1,
        signal: ac.signal,
        delivery: 'caller',
      })
      runInfo.started = true
      runInfo.provider = provider
      runInfo.handleKeys = started && typeof started === 'object' ? Object.keys(started) : typeof started
      runInfo.childId = started && started.childId
      runInfo.name = started && started.name
      runInfo.startMs = Date.now() - t0
      const result = await Promise.race([
        started.result,
        new Promise((_, rej) => { const tm = setTimeout(() => { try { ac.abort() } catch {} ; rej(new Error('90s 超时')) }, 90000); if (tm.unref) tm.unref() }),
      ])
      runInfo.elapsedMs = Date.now() - t0
      runInfo.resultType = result === null ? 'null' : typeof result
      runInfo.resultKeys = result && typeof result === 'object' ? Object.keys(result) : null
      runInfo.stopReason = result && result.stopReason
      runInfo.outputType = Array.isArray(result && result.output) ? 'array:' + result.output.length : typeof (result && result.output)
      const textParts = []
      if (result && Array.isArray(result.output)) for (const blk of result.output) { try { if (blk && typeof blk.text === 'string') textParts.push(blk.text) } catch {} }
      runInfo.outputText = textParts.join('').slice(0, 500)
      try { runInfo.resultPreview = JSON.stringify(result).slice(0, 600) } catch { runInfo.resultPreview = String(result).slice(0, 300) }
      try { if (typeof started.dispose === 'function') started.dispose() } catch {}
    } catch (err) {
      runInfo.error = String((err && err.message) || err)
      runInfo.elapsedMs = Date.now() - t0
    }
    return out
  }

  // AI 参谋运行器：DSH 子代理（startActivation，delivery:'caller'）优先；不可用时回退单次 LLM。
  async function startAdvisorAgent(promptText, { label, signal } = {}) {
    let sub = null
    try { sub = ctx.get('subagents') } catch {}
    if (sub && typeof sub.startActivation === 'function') {
      let providers = []
      try { providers = Array.isArray(sub.providers) ? sub.providers : (sub.providers && typeof sub.providers.keys === 'function' ? [...sub.providers.keys()] : []) } catch {}
      const provider = providers.includes('spawn') ? 'spawn' : providers[0]
      if (provider) {
        let list = []
        try {
          const agents = ctx.get('agents')
          list = agents ? (typeof agents.roots === 'function' ? agents.roots() : (typeof agents.list === 'function' ? agents.list() : [])) : []
        } catch {}
        const cwdOf = (a) => { try { return (a && a.session && a.session.header && a.session.header.cwd) || a.cwd || '' } catch { return '' } }
        const parent = list.find((a) => cwdOf(a) === root) || list[0] || null
        if (!parent) throw new Error('没有活动父会话：请先在 DSH 里打开一个会话')
        const started = await sub.startActivation({
          provider,
          label: String(label || 'simdesk-advisor').slice(0, 60),
          prompt: [{ type: 'text', text: String(promptText || '') }],
          parent,
          maxDepth: 1,
          signal,
          delivery: 'caller',
        })
        try {
          const result = await new Promise((resolve, reject) => {
            let settled = false
            const onAbort = () => {
              if (settled) return
              settled = true
              try { const d = started && started.dispose; if (typeof d === 'function') Promise.resolve(d.call(started)).catch(() => {}) } catch {}
              reject(Object.assign(new Error('AI 分析超时（已中断子代理）'), { code: 'timeout' }))
            }
            if (signal) {
              if (signal.aborted) { onAbort(); return }
              try { signal.addEventListener('abort', onAbort, { once: true }) } catch {}
            }
            Promise.resolve(started.result).then((r) => { if (settled) return; settled = true; resolve(r) }, (err) => { if (settled) return; settled = true; reject(err) })
          })
          const blocks = result && Array.isArray(result.output) ? result.output : []
          const outText = blocks.map((b) => (b && typeof b.text === 'string') ? b.text : '').join('')
          if (result && result.stopReason && result.stopReason !== 'completed' && !outText.trim()) throw new Error('子代理未完成（' + result.stopReason + '）')
          return { text: outText, stopReason: (result && result.stopReason) || 'unknown', mode: 'subagent', childId: started.childId, name: started.name }
        } finally {
          try { const d = started && started.dispose; if (typeof d === 'function') Promise.resolve(d.call(started)).catch(() => {}) } catch {}
        }
      }
    }
    // 回退 1：DSH 默认模型（单次调用，无工具、无 MCP）
    const route = ctx.get('agentDefaultModel')?.currentSelection?.()
    const provider = (route && route.provider) || ''
    const model = (route && route.model) || ''
    if (provider && model) {
      const ac = new AbortController()
      const timer = setTimeout(() => ac.abort(), 180000)
      try {
        let out = ''
        let finish = null
        for await (const chunk of ctx.llm.stream({
          provider, model,
          system: '你是 SIM-DESK 的仿真分析智能体（AI 参谋）。',
          messages: [{ role: 'user', content: [{ type: 'text', text: String(promptText || '') }] }],
          maxTokens: 6000,
          purpose: 'simdesk-advisor',
          signal: ac.signal,
        })) {
          if (chunk.type === 'text-delta') out += chunk.text
          else if (chunk.type === 'finish') finish = chunk.reason
        }
        if (finish && finish.kind === 'error') throw new Error('模型返回错误：' + ((finish.failure && finish.failure.message) || ''))
        if (!out.trim()) throw new Error('模型未返回文本')
        return { text: out, stopReason: 'completed', mode: 'llm' }
      } finally { clearTimeout(timer) }
    }
    // 回退 2：外部 LLM API
    const outText = await core.llmComplete({ system: '你是 SIM-DESK 的仿真分析智能体（AI 参谋）。', user: String(promptText || ''), maxTokens: 6000, timeoutMs: 180000 })
    return { text: outText, stopReason: 'completed', mode: 'llm-external' }
  }

  const core = createSimdesk({ root, python, fluentPython: config.fluentPython || undefined, theoryRoot: config.theoryRoot || undefined, aiText, aiBrief, aiModelInfo })
  const advisor = createAdvisor({ root: core.root, core, dataDir: core.dataDir, startAgent: startAdvisorAgent })
  core.advisor = advisor
  const handler = makeHandler(core, { appHtmlPath: join(HERE, 'app.html'), appCssPath: join(HERE, 'app.css'), agentProbe })

  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: '/api/simdesk', handler }), 'simdesk: routes')

  // C1：宿主定时推进作业队列（15 s）。失败静默（tick 自己把错误写到 JSON，不抛）。
  try {
    const t = setInterval(() => { core.jobsTick().catch(() => {}) }, 15000)
    t.unref && t.unref()
    ctx.effect(() => () => clearInterval(t), 'simdesk: jobs tick')
  } catch (err) { ctx.logger?.warn?.('simdesk: jobs tick timer failed: ' + (err && err.message)) }

  // AI 参谋：确定性监控 tick（45 s；只读缓存数据，便宜）。没有变量表时立即返回。
  try {
    const at = setInterval(() => {
      if (!core.advisor || !core.advisor.monitorTick) return
      core.advisor.monitorTick().catch((err) => { try { ctx.logger?.warn?.('simdesk: advisor tick failed: ' + (err && err.message)) } catch {} })
    }, 45000)
    if (at.unref) at.unref()
    ctx.effect(() => () => clearInterval(at), 'simdesk: advisor tick')
  } catch (err) { ctx.logger?.warn?.('simdesk: advisor tick failed: ' + (err && err.message)) }

  // 会话工具：让 agent 能直接读看板/跑门禁/查决策链/记台账（每个都用 try 包住，注册失败不影响看板）
  const register = (def) => { try { ctx.tools.register(def) } catch (err) { ctx.logger?.warn?.('simdesk: tool ' + def.name + ' failed: ' + err.message) } }

  register({
    name: 'simdesk_overview',
    description: '读取仿真总台（SIM-DESK）当前状态：每条复现线的门禁/预检/完成度/状态摘要/后续安排、待决策事项、已排除事项。只读。',
    parameters: { type: 'object', properties: { fresh: { type: 'boolean', description: 'true=忽略 60 秒缓存重新收集' } } },
    output: { schema: { type: 'string' }, render: (_a, v) => text(v) },
    timeoutMs: 90000,
    async execute(args) {
      const d = await core.board(Boolean(args && args.fresh))
      const lines = ['# 仿真总台 · ' + d.generatedAt, '']
      for (const p of d.projects) {
        const g = p.gate; const gs = g.fail > 0 ? g.fail + ' FAIL' : (g.fail === 0 ? g.checks + ' ✓' : '未跑')
        const pf = p.preflight; const pfs = pf.fail > 0 ? pf.fail + ' FAIL' : (pf.fail === 0 ? pf.checks + ' ✓' : '未跑')
        lines.push('- ' + p.paper + ' [' + p.case + '] 门禁 ' + gs + ' / 预检 ' + pfs + (p.completion ? ' / 完成度 ' + p.completion : '') + ' / ' + (p.stage || '—'))
        lines.push('  状态: ' + p.state)
        lines.push('  后续安排: ' + (p.next || '—'))
      }
      if (d.decisions.length) lines.push('', '待决策 ' + d.decisions.length + ' 项：' + d.decisions.map((x) => x.q).join('；'))
      return lines.join('\n')
    },
  })

  register({
    name: 'simdesk_gate',
    description: '对某条复现线重新运行阶段门禁（sim_gate.py）与开工预检（sim_preflight.py），返回两者原文摘要。',
    parameters: { type: 'object', properties: { case: { type: 'string', description: '算例目录名（工作区根下的子目录名）' } }, required: ['case'] },
    output: { schema: { type: 'string' }, render: (_a, v) => text(v) },
    timeoutMs: 150000,
    async execute(args) {
      const caseName = String((args && args.case) || '')
      if (!/^[A-Za-z0-9_.-]+$/.test(caseName)) throw new Error('bad case name')
      const r = await core.runGate(caseName)
      return '=== sim_gate ===\n' + r.gate + '\n=== sim_preflight ===\n' + r.preflight
    },
  })

  register({
    name: 'simdesk_chain_search',
    description: '在工作区的思维链条学习本与算例决策链上做语义检索，回答「当时为什么这么判断」。返回 path :: heading + 摘要。',
    parameters: { type: 'object', properties: { query: { type: 'string' }, top: { type: 'integer', description: '1-10，默认 4' } }, required: ['query'] },
    output: { schema: { type: 'string' }, render: (_a, v) => text(v) },
    timeoutMs: 150000,
    async execute(args) {
      const r = await core.chainSearch(args.query, args.top)
      return r.hits.length ? r.hits.map((h) => '[' + h.rank + '] ' + h.score.toFixed(3) + ' ' + h.path + ' :: ' + h.heading + '\n   ' + h.snippet).join('\n') : ('无命中' + (r.raw ? '\n' + r.raw.slice(0, 500) : ''))
    },
  })

  register({
    name: 'simdesk_run_note',
    description: '向仿真总台运行记录（var/simdesk/runs.jsonl）追加一条记录：算例、工作内容、状态、结论摘要、证据路径。',
    parameters: { type: 'object', properties: { case: { type: 'string' }, title: { type: 'string' }, status: { type: 'string', enum: ['done', 'running', 'failed', 'planned'] }, summary: { type: 'string' }, evidence: { type: 'string' } }, required: ['case', 'title'] },
    output: { schema: { type: 'string' }, render: (_a, v) => text(v) },
    timeoutMs: 30000,
    async execute(args) {
      const rec = await core.addRun(args)
      return '已记录 ' + rec.id + '：' + rec.case + ' · ' + rec.title
    },
  })

  try {
    ctx.systemPrompt.section({
      name: 'tool:simdesk',
      order: ctx.systemPrompt.getSectionOrder('MCP_SERVERS') + 1,
      text: ({ scope }) => ctx.tools.get('simdesk_overview', scope) === undefined ? '' : '用户装了「仿真总台（SIM-DESK）」看板插件：仿真复现线进度看板（工作区根：' + (root || '未配置') + '）。查看进度与门禁状态用 simdesk_overview；重新运行某条线的阶段门禁用 simdesk_gate；检索决策依据用 simdesk_chain_search；登记运行记录用 simdesk_run_note。看板入口位于 DSH 侧栏「仿真总台」；右侧「AI 提示 · 后续工作路线」列出每条线的候选路线及其理论基础（来源：工作区 docs 与理论库讲义）。'
    })
  } catch (err) { ctx.logger?.warn?.('simdesk: systemPrompt section failed: ' + (err && err.message)) }
}