// routes.js — /api/simdesk/* 的 HTTP 路由（无 DSH 依赖，可在普通 Node 里单测）。
import { readFile } from 'node:fs/promises'

const LOOPBACK = ['127.0.0.1', '::1', '::ffff:127.0.0.1']

// 查询参数里的布尔：只有 '1'/'true' 才算真（Boolean('0') 是 true，曾把 ?ai=0 当生成）
function flag(v) { return v === '1' || v === 'true' }
// 统一的口径：case 名（也用于 /suggest 等）；拒绝 '.'、'..' 与带路径分隔符的名字
function badCase(s) { return !/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(String(s || '')) || s === '.' || s === '..' }
// 路径里的 job id 解码：畸形的 %ZZ 不让它变 500，返回 null 由调用方回 400
function decodeJid(s) { try { return decodeURIComponent(s) } catch { return null } }

function json(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(data))
}

function text(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' })
  res.end(body)
}

async function readBody(req, limit = 512 * 1024) {
  const chunks = []
  let size = 0
  for await (const c of req) {
    size += c.length
    if (size > limit) { const e = new Error('body too large'); e.statusCode = 413; throw e }
    chunks.push(c)
  }
  const s = Buffer.concat(chunks).toString('utf8')
  if (!s) return {}
  try { return JSON.parse(s) } catch { const e = new Error('bad JSON body'); e.statusCode = 400; throw e }
}

export function makeHandler(core, opts = {}) {
  const appHtmlPath = opts.appHtmlPath
  const appCssPath = opts.appCssPath
  return async function handler(req, res) {
    try {
      const host = req.headers.host || ''
      const remote = req.socket.remoteAddress || ''
      if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) || !LOOPBACK.includes(remote)) {
        return json(res, 403, { error: '仅支持本机访问' })
      }
      const url = new URL(req.url, 'http://localhost')
      const p = url.pathname
      if (req.method === 'GET' && p === '/api/simdesk/app') {
        const html = await readFile(appHtmlPath, 'utf8')
        return text(res, 200, html, 'text/html; charset=utf-8')
      }
      if (req.method === 'GET' && p === '/api/simdesk/app.css') {
        try {
          const css = await readFile(appCssPath, 'utf8')
          return text(res, 200, css, 'text/css; charset=utf-8')
        } catch {
          return text(res, 404, '', 'text/css; charset=utf-8')
        }
      }
      if (req.method === 'GET' && p === '/api/simdesk/agent/probe') {
        // 诊断：DSH 宿主是否向插件暴露 subagents / agents 服务（只读；?run=1 时起一个极小子代理验证返回结构，会消耗少量 token）
        if (typeof opts.agentProbe !== 'function') return json(res, 200, { ok: false, error: 'agentProbe not wired' })
        // 安全：run=1 会真的起一个极小子代理（有副作用/耗 token）→ 必须带 POST 同款请求头；只读探测（不带 run）不受影响
        const probeRun = flag(url.searchParams.get('run'))
        if (probeRun && req.headers['x-dsh-simdesk'] !== '1') return json(res, 403, { ok: false, error: 'probe ?run=1 需要请求头 x-dsh-simdesk: 1' })
        return json(res, 200, { ok: true, ...(await opts.agentProbe({ run: probeRun, text: (url.searchParams.get('q') || '').slice(0, 2000) })) })
      }
      if (req.method === 'GET' && p === '/api/simdesk/advisor/state') {
        const adv = core.advisor
        if (!adv) return json(res, 200, { ok: false, error: 'advisor 未启用' })
        const kase = url.searchParams.get('case') || ''
        if (kase && badCase(kase)) return json(res, 400, { ok: false, error: 'bad case' })
        if (!kase) return json(res, 200, { ok: true, summaries: await adv.summaries(), global: adv.globalState ? adv.globalState() : null, stats: adv.stats ? adv.stats() : null })
        return json(res, 200, await adv.state(kase))
      }
      if (req.method === 'GET' && p === '/api/simdesk/advisor/runs') {
        const adv = core.advisor
        if (!adv) return json(res, 200, { ok: false, error: 'advisor 未启用' })
        const kase = url.searchParams.get('case') || ''
        if (kase && badCase(kase)) return json(res, 400, { ok: false, error: 'bad case' })
        return json(res, 200, { ok: true, runs: adv.listRuns(kase || '') })
      }
      if (req.method === 'GET' && p === '/api/simdesk/overview') {
        const data = await core.board(flag(url.searchParams.get('fresh')))
        // 决策台账（采纳/否决 记录）随 overview 一起给页面，避免页面再多跑一次请求
        data.decisionsLedger = core.readDecisionLedger ? core.readDecisionLedger() : []
        // AI 参谋摘要（任务卡一句话 / 变量 chips / 最新研判）随看板一起给页面
        try { if (core.advisor) data.advisor = await core.advisor.summaries(data) } catch (err) { try { if (core.audit) core.audit('advisor_summary_error', { error: String((err && err.message) || err).slice(0, 200) }) } catch {} }
        // B1：overview 成功后顺带同步一次运行记录（内部 60 s 去抖；失败不影响看板，但错误要能看见）
        if (core.syncRuns) core.syncRuns(false).catch(() => {})
        const syncError = core.getSyncError ? core.getSyncError() : ''
        return json(res, 200, { ok: true, data, ...(syncError ? { syncError } : {}) })
      }
      if (req.method === 'GET' && p === '/api/simdesk/solver') {
        const kase = url.searchParams.get('case') || ''
        if (kase && !/^[A-Za-z0-9_.-]+$/.test(kase)) return json(res, 400, { error: 'bad case' })
        const sd = await core.solverData(flag(url.searchParams.get('fresh')))
        const solvers = (sd && sd.solvers) || {}
        return json(res, 200, { ok: true, generatedAt: sd && sd.generatedAt, solverSummary: (sd && sd.solverSummary) || null, case: kase || null, solver: kase ? (solvers[kase] || null) : null, solvers: kase ? undefined : solvers })
      }
      if (req.method === 'GET' && p === '/api/simdesk/fluent/state') {
        const kase = url.searchParams.get('case') || ''
        if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(kase) || kase === '.' || kase === '..') return json(res, 400, { error: 'bad case' })
        const st = await core.fluentState(kase, flag(url.searchParams.get('fresh')))
        return json(res, 200, { ok: true, case: kase, state: st })
      }
      if (req.method === 'GET' && p === '/api/simdesk/decisions') {
        return json(res, 200, { ok: true, ledger: core.readDecisionLedger() })
      }
      if (req.method === 'GET' && p === '/api/simdesk/mcp/tools') {
        return json(res, 200, await core.mcpList())
      }
      if (req.method === 'GET' && p === '/api/simdesk/mcp/status') {
        return json(res, 200, await core.mcpStatus())
      }
      if (req.method === 'GET' && p === '/api/simdesk/jobs') {
        const r = await core.jobsList({ caseName: url.searchParams.get('case') || '', solver: url.searchParams.get('solver') || '', status: url.searchParams.get('status') || '' })
        return json(res, 200, r)
      }
      if (req.method === 'GET' && p.startsWith('/api/simdesk/jobs/') && p.endsWith('/monitors')) {
        const jid = decodeJid(p.slice('/api/simdesk/jobs/'.length, -'/monitors'.length))
        if (jid === null) return json(res, 400, { ok: false, error: 'bad job id' })
        const r = await core.monitorsData(jid)
        return json(res, r.ok ? 200 : 404, r)
      }
      if (req.method === 'GET' && p.startsWith('/api/simdesk/jobs/') && p.endsWith('/export.csv')) {
        const jid = decodeJid(p.slice('/api/simdesk/jobs/'.length, -'/export.csv'.length))
        if (jid === null) return json(res, 400, { error: 'bad job id' })
        const r = await core.jobExportCsv(jid)
        if (!r.ok) return json(res, 404, { error: r.error })
        res.writeHead(200, { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="' + jid + '-monitors.csv"' })
        return res.end(r.csv)
      }
      if (req.method === 'GET' && p.startsWith('/api/simdesk/jobs/')) {
        const jid = decodeJid(p.slice('/api/simdesk/jobs/'.length))
        if (jid === null) return json(res, 400, { ok: false, error: 'bad job id' })
        const r = await core.jobGet(jid)
        return json(res, r.ok ? 200 : 404, r)
      }
      if (req.method === 'GET' && p === '/api/simdesk/env') {
        return json(res, 200, { ok: true, env: core.envCheck(), llm: core.llmStatus() })
      }
      if (req.method === 'GET' && p === '/api/simdesk/llm/status') {
        return json(res, 200, { ok: true, llm: core.llmStatus() })
      }
      if (req.method === 'GET' && p === '/api/simdesk/decision-brief') {
        const q = (url.searchParams.get('q') || '').slice(0, 300)
        const kase = url.searchParams.get('case') || ''
        if (kase && !/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(kase)) return json(res, 400, { error: 'bad case' })
        let rb = null
        if (kase && core.resolveBrief) rb = core.resolveBrief(kase, q, 'decision')
        if (!rb) { const { decisionBrief } = await import('./briefs.js'); rb = { brief: decisionBrief(q), briefSource: 'static' } }
        return json(res, 200, { ok: true, q, brief: rb.brief, briefSource: rb.briefSource })
      }
      if (req.method === 'GET' && p === '/api/simdesk/brief') {
        const kase = url.searchParams.get('case') || ''
        const title = (url.searchParams.get('title') || '').slice(0, 300)
        if (kase && !/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(kase)) return json(res, 400, { error: 'bad case' })
        let rb = null
        if (kase && core.resolveBrief) rb = core.resolveBrief(kase, title, 'route')
        if (!rb) { const { briefFor } = await import('./briefs.js'); rb = { brief: briefFor(kase, title), briefSource: 'static' } }
        return json(res, 200, { ok: true, brief: rb.brief, briefSource: rb.briefSource })
      }
      if (req.method === 'GET' && p === '/api/simdesk/launchers') {
        return json(res, 200, { ok: true, launchers: core.readLaunchers() })
      }
      if (req.method === 'GET' && p === '/api/simdesk/gates') {
        const kase = url.searchParams.get('case') || ''
        if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(kase) || kase === '.' || kase === '..') return json(res, 400, { error: 'bad case' })
        return json(res, 200, { ok: true, case: kase, text: await core.gatesText(kase) })
      }
      if (req.method === 'GET' && p === '/api/simdesk/runs') {
        return json(res, 200, { ok: true, runs: await core.readRuns() })
      }
      if (req.method === 'GET' && p === '/api/simdesk/suggest') {
        const kase = url.searchParams.get('case') || ''
        if (badCase(kase)) return json(res, 400, { error: 'bad case' })
        // 安全：GET 只读缓存，绝不触发 AI 调用（会花钱/有副作用）；AI 生成只走 POST /api/simdesk/suggest
        return json(res, 200, { ok: true, ...(await core.suggest(kase, { useAi: false, force: false })) })
      }
      if (req.method === 'POST') {
        if (req.headers['x-dsh-simdesk'] !== '1') return json(res, 403, { error: '请求头 x-dsh-simdesk 缺失' })
        const body = await readBody(req)
        if (p === '/api/simdesk/gate') {
          const kase = String(body.case || '')
          if (!/^[A-Za-z0-9_.-]+$/.test(kase)) return json(res, 400, { error: 'bad case' })
          return json(res, 200, { ok: true, ...(await core.runGate(kase)) })
        }
        if (p === '/api/simdesk/search') {
          const q = String(body.query || '').trim()
          if (!q) return json(res, 400, { error: 'query 为空' })
          if (q.length > 500) return json(res, 400, { error: 'query 过长（>500）' })
          const r = await core.chainSearch(q, body.top)
          return json(res, 200, { ok: true, ...r })
        }
        if (p === '/api/simdesk/decisions') {
          if (String(body.note || '').length > 1000 || String(body.ref || '').length > 400 || String(body.choice || '').length > 300 || String(body.case || '').length > 100) {
            return json(res, 400, { ok: false, error: '字段过长（note ≤1000、ref ≤400、choice ≤300、case ≤100）' })
          }
          const r = await core.addDecision(body)
          return json(res, r.ok ? 200 : 400, r)
        }
        if (p === '/api/simdesk/llm/config') {
          if ((body.baseUrl && String(body.baseUrl).length > 500) || (body.model && String(body.model).length > 200) || (body.apiKey && String(body.apiKey).length > 500)) {
            return json(res, 400, { ok: false, error: '字段过长（baseUrl ≤500、model ≤200、apiKey ≤500）' })
          }
          const r = core.saveLlmConfig(body || {})
          return json(res, r.ok ? 200 : 400, r)
        }
        if (p === '/api/simdesk/brief/generate') {
          const kase = String(body.case || '')
          const title = String(body.title || '').slice(0, 300)
          if (body.kind != null && body.kind !== 'route' && body.kind !== 'decision') return json(res, 400, { error: 'kind 只能是 route 或 decision' })
          const kind = body.kind === 'decision' ? 'decision' : 'route'
          if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(kase) || kase === '.' || kase === '..') return json(res, 400, { error: 'bad case' })
          if (!title.trim()) return json(res, 400, { error: 'title 为空' })
          if (String(body.title || '').length > 300) return json(res, 400, { error: 'title 过长（>300）' })
          const r = await core.aiBrief(kase, title, { force: Boolean(body.force), kind })
          return json(res, r.ok ? 200 : (r.status || 500), r)
        }
        if (p === '/api/simdesk/mcp/call') {
          const r = await core.mcpCall(String(body.tool || ''), body.args || {})
          return json(res, r.ok ? 200 : 400, r)
        }
        if (p === '/api/simdesk/jobs') {
          const r = await core.jobSubmit(body)
          core.audit('job_submit', { id: (r.job && r.job.id) || '', ok: Boolean(r.ok), error: r.error || '' })
          return json(res, r.ok ? 200 : 400, r)
        }
        if (p === '/api/simdesk/jobs/tick') {
          const r = await core.jobsTick()
          if (r && r.events && r.events.length) core.audit('jobs_tick', { events: r.events.length })
          return json(res, 200, r)
        }
        if (p.startsWith('/api/simdesk/jobs/') && p.endsWith('/cancel')) {
          const jid = decodeJid(p.slice('/api/simdesk/jobs/'.length, -'/cancel'.length))
          if (jid === null) return json(res, 400, { ok: false, error: 'bad job id' })
          const r = await core.jobCancel(jid)
          core.audit('job_cancel', { id: jid, ok: Boolean(r.ok), error: r.error || '' })
          return json(res, r.ok ? 200 : 400, r)
        }
        if (p === '/api/simdesk/launch') {
          const r = await core.launch(body)
          const { ok, status, ...rest } = r
          return json(res, status || 200, { ok, ...rest })
        }
        if (p === '/api/simdesk/sync') {
          const r = await core.syncRuns(true)
          return json(res, 200, { ok: true, ...r })
        }
        if (p === '/api/simdesk/runs') {
          if (String(body.title || '').length > 300 || String(body.summary || '').length > 2000 || String(body.evidence || '').length > 1000 || String(body.case || '').length > 100) {
            return json(res, 400, { ok: false, error: '字段过长（title ≤300、summary ≤2000、evidence ≤1000、case ≤100）' })
          }
          const rec = await core.addRun(body)
          return json(res, 200, { ok: true, run: rec })
        }
        if (p === '/api/simdesk/suggest') {
          const kase = String(body.case || '')
          if (badCase(kase)) return json(res, 400, { error: 'bad case' })
          if (body.model != null && String(body.model).length > 200) return json(res, 400, { error: 'model 过长（>200）' })
          return json(res, 200, { ok: true, ...(await core.suggest(kase, { useAi: body.ai === true || body.ai === 1 || body.ai === '1' || body.ai === 'true', force: true, model: body.model })) })
        }
        if (p === '/api/simdesk/advisor/roadmap') {
          const adv = core.advisor
          if (!adv || typeof adv.roadmap !== 'function') return json(res, 200, { ok: false, error: 'advisor 未启用' })
          const kase = String(body.case || '')
          if (badCase(kase)) return json(res, 400, { ok: false, error: 'bad case' })
          const theme = body.theme === 'dark' ? 'dark' : 'light'
          const r = await adv.roadmap(kase, { theme, force: Boolean(body.force) })
          return json(res, r.ok ? 200 : 500, r)
        }
        if (p === '/api/simdesk/advisor/run') {
          const adv = core.advisor
          if (!adv) return json(res, 200, { ok: false, error: 'advisor 未启用' })
          const kase = String(body.case || '')
          if (badCase(kase)) return json(res, 400, { ok: false, error: 'bad case' })
          const kind = String(body.kind || 'analyze')
          if (!['task', 'analyze', 'all'].includes(kind)) return json(res, 400, { ok: false, error: 'bad kind（task|analyze|all）' })
          if (String(body.focus || '').length > 500) return json(res, 400, { ok: false, error: 'focus 过长（≤500）' })
          const r = await adv.run(kase, kind, String(body.focus || ''))
          return json(res, r.ok ? 200 : 409, r)
        }
        if (p === '/api/simdesk/advisor/feedback') {
          const adv = core.advisor
          if (!adv) return json(res, 200, { ok: false, error: 'advisor 未启用' })
          const kase = String(body.case || '')
          if (badCase(kase)) return json(res, 400, { ok: false, error: 'bad case' })
          const r = typeof adv.feedbackWithCurrentFp === 'function' ? await adv.feedbackWithCurrentFp(kase, String(body.adviceId || ''), String(body.verdict || ''), String(body.note || ''), String(body.recommendationId || '')) : adv.feedback(kase, String(body.adviceId || ''), String(body.verdict || ''), String(body.note || ''), String(body.recommendationId || ''))
          return json(res, r.ok ? 200 : 400, r)
        }
        if (p === '/api/simdesk/advisor/auto') {
          const adv = core.advisor
          if (!adv || typeof adv.setAutoEnabled !== 'function') return json(res, 200, { ok: false, error: 'advisor 未启用' })
          if (typeof body.enabled !== 'boolean') return json(res, 400, { ok: false, error: 'enabled 必须是 boolean' })
          const r = adv.setAutoEnabled(body.enabled)
          return json(res, r.ok ? 200 : 409, r)
        }
        if (p === '/api/simdesk/advisor/global') {
          const adv = core.advisor
          if (!adv || !adv.runGlobal) return json(res, 200, { ok: false, error: 'advisor 未启用' })
          const r = await adv.runGlobal()
          return json(res, r.ok ? 200 : (r.code === 'busy' ? 409 : 400), r)
        }
        if (p === '/api/simdesk/advisor/apply') {
          const adv = core.advisor
          if (!adv || !adv.applyUpdates) return json(res, 200, { ok: false, error: 'advisor 未启用' })
          const kase = String(body.case || '')
          if (badCase(kase)) return json(res, 400, { ok: false, error: 'bad case' })
          const part = ['all', 'watch', 'task'].includes(String(body.part || 'all')) ? String(body.part || 'all') : 'all'
          const r = adv.applyUpdates(kase, String(body.adviceId || ''), part)
          return json(res, r.ok ? 200 : 400, r)
        }
        if (p === '/api/simdesk/advisor/redteam') {
          const adv = core.advisor
          if (!adv || !adv.runRedTeam) return json(res, 200, { ok: false, error: 'advisor 未启用' })
          const kase = String(body.case || '')
          if (badCase(kase)) return json(res, 400, { ok: false, error: 'bad case' })
          const r = await adv.runRedTeam(kase, String(body.adviceId || ''))
          return json(res, r.ok ? 200 : (r.code === 'busy' ? 409 : 400), r)
        }
        if (p === '/api/simdesk/advisor/ask') {
          const adv = core.advisor
          if (!adv || !adv.ask) return json(res, 200, { ok: false, error: 'advisor 未启用' })
          const kase = String(body.case || '')
          if (badCase(kase)) return json(res, 400, { ok: false, error: 'bad case' })
          if (String(body.question || '').length > 1000) return json(res, 400, { ok: false, error: 'question 过长（≤1000）' })
          const r = await adv.ask(kase, String(body.adviceId || ''), String(body.question || ''))
          return json(res, r.ok ? 200 : (r.code === 'busy' ? 409 : 400), r)
        }
      }
      return json(res, 404, { error: 'not found' })
    } catch (err) {
      const code = err && err.statusCode ? err.statusCode : 500
      return json(res, code, { error: String(err && err.message || err) })
    }
  }
}