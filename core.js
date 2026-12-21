// core.js — 仿真总台的数据层（无 DSH 依赖，可在普通 Node 里单测）。
// 为什么用「spawn + 文件重定向」而不是 execFile 的管道：
//   受限环境下 Node 子进程不能开命名管道，execFile 抓 stdout 会 spawn EPERM；
//   重定向到临时文件在普通环境和 DSH 宿主里都能跑。
import { spawn } from 'node:child_process'
import { readFileSync, existsSync, mkdirSync, appendFileSync, openSync, closeSync, rmSync, writeFileSync, statSync, readdirSync, renameSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { randomBytes } from 'node:crypto'
import { curatedFor, theoryIndex, ROUTE_SYSTEM_PROMPT, promptFor, parseRoutes } from './suggest.js'
const PLUGIN_DIR = dirname(fileURLToPath(import.meta.url))
import { briefFor, decisionBrief, BRIEF_SYSTEM_PROMPT, briefPrompt, parseBrief } from './briefs.js'

// 发布版不带任何本机路径：python 只从插件 config.python / 环境变量 SIMDESK_PY（或 PATH 上的 python）来。
const PY_CANDIDATES = [process.env.SIMDESK_PY].filter(Boolean)
const FLUENT_PY_CANDIDATES = [process.env.SIMDESK_FLUENT_PY].filter(Boolean)

function pickPython(explicit) {
  if (explicit) return explicit
  if (process.env.SIMDESK_PY) return process.env.SIMDESK_PY
  for (const p of PY_CANDIDATES) if (existsSync(p)) return p
  return 'python'
}

function pickFluentPython() {
  if (process.env.SIMDESK_FLUENT_PY) return process.env.SIMDESK_FLUENT_PY
  for (const p of FLUENT_PY_CANDIDATES) if (existsSync(p)) return p
  return null
}

function canWrite(dir) {
  try { mkdirSync(dir, { recursive: true }); const f = join(dir, '_w_' + process.pid + '.tmp'); writeFileSync(f, 'x'); rmSync(f, { force: true }); return true } catch { return false }
}

export function parseChain(stdout) {
  const lines = String(stdout || '').split(/\r?\n/)
  const hits = []
  let cur = null
  for (const line of lines) {
    const m = /^\[(\d+)\]\s+([\d.]+)\s+(.*?)\s+::\s+(.*)$/.exec(line)
    if (m) {
      cur = { rank: Number(m[1]), score: Number(m[2]), path: m[3], heading: m[4], snippet: '' }
      hits.push(cur)
      continue
    }
    if (cur && /^\s{2,}\S/.test(line)) cur.snippet += (cur.snippet ? ' ' : '') + line.trim()
  }
  const c = String(stdout || '').match(/语料：(\d+) 块/)
  return { hits, corpus: c ? Number(c[1]) : null }
}

export function createSimdesk(options = {}) {
  // 发布版不写死默认根目录：必须由插件 config.root 或环境变量 SIMDESK_ROOT 给出（没配就红条提示，不猜）
  // 相对路径先 resolve 成绝对路径：否则 join(root,'tools',...) 会跟着进程 cwd 走，envCheck 也可能误判通过
  const rootRaw = String(options.root || process.env.SIMDESK_ROOT || '')
  const root = rootRaw ? resolve(rootRaw) : ''
  const python = pickPython(options.python)
  const toolsDir = join(root, 'tools')
  // 未配置 root 时不要把台账/缓存写到 cwd 的相对路径里（用一个不可写的占位目录）
  const dataDir = options.dataDir || process.env.SIMDESK_DATA_DIR || (root ? join(root, 'var', 'simdesk') : join(tmpdir(), 'simdesk-unconfigured'))
  const UNCONFIGURED = 'SIM-DESK 未配置工作区根目录：在插件 config.root 或环境变量 SIMDESK_ROOT 指定一个仿真工作区（含 tools/sim_board.py 等）'
  const runsFile = join(dataDir, 'runs.jsonl')
  const scratchDir = [dataDir, join(toolsDir, '.simdesk-tmp'), tmpdir()].find(canWrite) || tmpdir()
  let cache = { at: 0, data: null }
  let solverCache = { at: 0, data: null }

  async function run(script, args, timeout = 120000) {
    if (!root) throw new Error(UNCONFIGURED)
    mkdirSync(scratchDir, { recursive: true })
    const outFile = join(scratchDir, '_run_' + process.pid + '_' + Math.random().toString(36).slice(2, 8) + '.txt')
    const fd = openSync(outFile, 'w')
    try {
      await new Promise((resolve, reject) => {
        const child = spawn(python, [join(toolsDir, script), ...args], { cwd: root, windowsHide: true, stdio: ['ignore', fd, fd] })
        const timer = setTimeout(() => { try { child.kill() } catch {} ; reject(new Error(script + ' 超时 ' + timeout + ' ms')) }, timeout)
        child.on('error', (err) => { clearTimeout(timer); reject(err) })
        child.on('close', (code) => {
          clearTimeout(timer)
          if (code === 0) return resolve()
          reject(new Error(script + ' 退出码 ' + code + '：' + String(safeRead(outFile)).slice(-400)))
        })
      })
      return safeRead(outFile)
    } finally {
      try { closeSync(fd) } catch {}
      try { rmSync(outFile, { force: true }) } catch {}
    }
  }

  function safeRead(p) { try { return readFileSync(p, 'utf8') } catch { return '' } }

  function projectsMtime() {
    try { return new Date(statSync(join(root, 'var', 'projects.json')).mtimeMs).toISOString() } catch { return null }
  }

  async function board(force = false) {
    if (!force && cache.data && Date.now() - cache.at < 60000) return cache.data
    const out = await run('sim_board.py', ['--json'], 60000)
    const data = JSON.parse(out)
    // projects.json 的 mtime 由 Node 自己读，不用 python 传（页面拿它判「登记快照是否过期」）
    data.projectsMtime = projectsMtime()
    cache = { at: Date.now(), data }
    return data
  }

  // solver-only：不带 gate/preflight，给页面 15 s 轮询进度条用（TTL 10 s）
  async function solverData(force = false) {
    if (!force && solverCache.data && Date.now() - solverCache.at < 10000) return solverCache.data
    const out = await run('sim_board.py', ['--solver-only', '--json'], 30000)
    const data = JSON.parse(out)
    solverCache = { at: Date.now(), data }
    return data
  }

  async function runGate(kase) {
    const [gate, pre] = await Promise.all([
      run('sim_gate.py', ['--case', kase], 120000),
      run('sim_preflight.py', ['--case', kase], 120000),
    ])
    cache.at = 0
    return { case: kase, gate, preflight: pre }
  }

  async function chainSearch(query, top = 4) {
    const out = await run('chain_search.py', [String(query || ''), '--top', String(Math.min(Math.max(Number(top) || 4, 1), 10))], 150000)
    return { query: String(query || ''), ...parseChain(out), raw: out }
  }

  async function gatesText(kase) {
    if (!root) throw new Error(UNCONFIGURED)
    if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(kase) || kase === '.' || kase === '..') throw new Error('bad case name')
    return safeRead(join(root, kase, 'gates.md'))
  }

  async function readRuns() {
    const t = safeRead(runsFile)
    return t.split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
  }

  const suggestCacheFile = join(dataDir, 'suggestions.json')
  const briefAiCacheFile = join(dataDir, 'briefs-ai.json')

  // ---------- 外部 LLM API（OpenAI 兼容 /chat/completions） ----------
  // 配置优先级：环境变量 SIMDESK_LLM_BASE_URL / SIMDESK_LLM_API_KEY / SIMDESK_LLM_MODEL
  //           > var/simdesk/llm.json（{baseUrl, apiKey, model}）
  const llmConfigFile = join(dataDir, 'llm.json')
  // 凭据：env 只参与运行时；落盘(llm.json)只看文件层——env 的 key 绝不写进文件（H3）
  function maskUrl(u) {
    const s = String(u || '')
    try {
      const x = new URL(s)
      const q = x.search ? '?…' : ''
      return x.protocol + '//' + ((x.username || x.password) ? '***@' : '') + x.host + x.pathname + q
    } catch {
      return s.replace(/\/\/[^/@]+@/, '//***@').replace(/\?.*$/, '?…')
    }
  }
  function sanitizeErr(msg, secret) {
    let s = String(msg == null ? '' : msg)
    if (secret) s = s.split(secret).join('***')
    return s.replace(/([a-z][a-z0-9+.-]*:\/\/)([^/@\s]+)@/gi, '$1***@').slice(0, 500)
  }
  function readLlmFile() {
    try {
      const f = JSON.parse(readFileSync(llmConfigFile, 'utf8'))
      return (f && typeof f === 'object') ? f : {}
    } catch { return {} }
  }
  function readLlmConfig() {
    const file = readLlmFile()
    const baseUrl = process.env.SIMDESK_LLM_BASE_URL || file.baseUrl || ''
    const apiKey = process.env.SIMDESK_LLM_API_KEY || file.apiKey || ''
    const model = process.env.SIMDESK_LLM_MODEL || file.model || ''
    return { baseUrl, apiKey, model, configured: !!(baseUrl && apiKey && model), file: llmConfigFile, fromEnvKey: !!process.env.SIMDESK_LLM_API_KEY }
  }
  function llmStatus() {
    const c = readLlmConfig()
    return {
      configured: c.configured,
      baseUrl: c.baseUrl ? maskUrl(c.baseUrl) : '',
      baseUrlMasked: /\*\*\*@/.test(maskUrl(c.baseUrl)),
      model: c.model,
      apiKeySet: !!c.apiKey,
      apiKeyFromEnv: c.fromEnvKey,
      file: c.file,
    }
  }
  function saveLlmConfig(body = {}) {
    try {
      const cur = readLlmFile()   // 只合并文件层，不把 env 值落盘
      const pick = (v, old) => {
        const s = v == null ? '' : String(v).trim()
        return s ? s : old
      }
      let baseUrl = pick(body.baseUrl, cur.baseUrl || '')
      const model = pick(body.model, cur.model || '')
      // 掩码值（***@）绝不写回文件：直接拒绝
      if (/\*\*\*@/.test(baseUrl)) return { ok: false, error: 'baseUrl 是掩码值，不能保存：请填完整 URL' }
      if (baseUrl) {
        let u
        try { u = new URL(baseUrl) } catch { return { ok: false, error: 'baseUrl 不是合法 URL: ' + maskUrl(baseUrl) } }
        if (!/^https?:$/.test(u.protocol)) return { ok: false, error: 'baseUrl 协议只支持 http/https' }
        if (u.protocol === 'http:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)) {
          // http 非本机会明文发 Bearer——允许但提示
          audit('llm_config_warn', { msg: 'http 非本机 baseUrl，key 将明文传输', host: u.hostname })
        }
      }
      // baseUrl 换了主机而没给新 key：拒绝（不让旧 key 被发到新主机）
      if ((body.apiKey == null || !String(body.apiKey).trim()) && body.clearApiKey !== true) {
        const oldHost = (() => { try { return cur.baseUrl ? new URL(cur.baseUrl).host : '' } catch { return '' } })()
        const newHost = (() => { try { return baseUrl ? new URL(baseUrl).host : '' } catch { return '' } })()
        if (oldHost && newHost && oldHost !== newHost && cur.apiKey) {
          return { ok: false, error: 'baseUrl 换了主机（' + oldHost + ' → ' + newHost + '），请同时填新的 apiKey（或清除已存 key）' }
        }
      }
      const next = { baseUrl, model }
      if (body.clearApiKey === true) { /* 明确清除 */ }
      else {
        const key = body.apiKey != null ? String(body.apiKey).trim() : ''
        if (key) next.apiKey = key
        else if (cur.apiKey) next.apiKey = cur.apiKey
      }
      mkdirSync(dataDir, { recursive: true })
      if (!atomicWrite(llmConfigFile, JSON.stringify(next, null, 1))) return { ok: false, error: '写 llm.json 失败（atomicWrite）' }
      audit('llm_config', { baseUrl: maskUrl(next.baseUrl), model: next.model, keySet: !!next.apiKey })
      return { ok: true, status: llmStatus() }
    } catch (e) { return { ok: false, error: sanitizeErr(e && e.message || e) } }
  }
  function llmEndpoint(baseUrl) {
    const b = String(baseUrl || '').trim().replace(/\/+$/, '')
    return /\/chat\/completions$/.test(b) ? b : b + '/chat/completions'
  }
  async function readTextCapped(res, maxBytes = 2 * 1024 * 1024) {
    if (!res.body || typeof res.body.getReader !== 'function') {
      const t = await res.text()
      if (Buffer.byteLength(t) > maxBytes) throw new Error('LLM API 响应超过上限 ' + maxBytes + ' 字节')
      return t
    }
    const reader = res.body.getReader()
    const chunks = []
    let total = 0
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > maxBytes) { try { await reader.cancel() } catch {} ; throw new Error('LLM API 响应超过上限 ' + maxBytes + ' 字节') }
        chunks.push(Buffer.from(value))
      }
    } finally { try { reader.releaseLock() } catch {} }
    return Buffer.concat(chunks).toString('utf8')
  }
  async function llmComplete(input) {
    const c = readLlmConfig()
    if (!c.configured) throw new Error('未配置外部 LLM API：设 SIMDESK_LLM_BASE_URL / SIMDESK_LLM_API_KEY / SIMDESK_LLM_MODEL，或写 ' + llmConfigFile)
    const url = llmEndpoint(c.baseUrl)
    const ac = new AbortController()
    const timer = setTimeout(() => ac.abort(), Number(input.timeoutMs) || 120000)
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + c.apiKey },
        body: JSON.stringify({
          model: c.model,
          messages: [
            { role: 'system', content: String(input.system || '') },
            { role: 'user', content: String(input.user || '') },
          ],
          max_tokens: Number(input.maxTokens) || 4096,
          temperature: typeof input.temperature === 'number' ? input.temperature : 0.2,
          stream: false,
        }),
        signal: ac.signal,
      })
      let text
      try { text = await readTextCapped(r, 2 * 1024 * 1024) }
      catch (e) { if (!r.ok) throw new Error('LLM API HTTP ' + r.status); throw e }
      if (!r.ok) throw new Error('LLM API HTTP ' + r.status + '：' + text.slice(0, 300))
      let j
      try { j = JSON.parse(text) } catch { throw new Error('LLM API 返回非 JSON：' + text.slice(0, 200)) }
      const msg = j.choices && j.choices[0] && j.choices[0].message
      let out = msg && msg.content != null ? msg.content : ''
      if (Array.isArray(out)) out = out.map((x) => (x && (x.text || x.content)) || '').join('')
      if (!out) throw new Error('LLM API 返回为空（choices[0].message.content 为空）')
      return String(out)
    } catch (err) {
      const nm = err && err.name
      const raw = nm === 'AbortError' ? ('LLM API 请求超时（' + (Number(input.timeoutMs) || 120000) + ' ms）') : (err && err.message || err)
      throw new Error(sanitizeErr(raw, c.apiKey))
    } finally { clearTimeout(timer) }
  }

  // ---------- AI 生成决策详情（新算例没有静态 brief 时的兜底） ----------
  function briefAiCache() { return readJsonSafe(briefAiCacheFile, {}) }
  function briefAiKey(caseName, title, kind) { return String(caseName || '') + '::' + (kind || 'route') + '::' + String(title || '') }
  function getAiBrief(caseName, title, kind) {
    const c = briefAiCache()
    const k = briefAiKey(caseName, title, kind || 'route')
    if (c[k]) return c[k]
    // 兼容旧 key（无 kind 段：case::title）
    return c[String(caseName || '') + '::' + String(title || '')] || null
  }
  function saveAiBrief(caseName, title, brief, meta) {
    const all = briefAiCache()
    const kind = (meta && meta.kind) || 'route'
    all[briefAiKey(caseName, title, kind)] = { brief, at: new Date().toISOString(), ...(meta || {}) }
    try { mkdirSync(dataDir, { recursive: true }); atomicWrite(briefAiCacheFile, JSON.stringify(all, null, 1)) } catch {}
    return all[briefAiKey(caseName, title, kind)]
  }
  function isBriefShape(b) {
    if (!b || typeof b !== 'object') return false
    return Boolean(b.oneLine || b.recommend || (Array.isArray(b.reasoning) && b.reasoning.length) || (Array.isArray(b.facts) && b.facts.length) || (Array.isArray(b.options) && b.options.length))
  }
  // 统一解析：AI 生成优先（用户显式生成过的覆盖静态）→ 静态 briefs.js
  function resolveBrief(caseName, title, kind) {
    const ab = getAiBrief(caseName, title, kind || 'route')
    if (ab && ab.brief) return { brief: ab.brief, briefSource: 'ai', briefAt: ab.at || '' }
    const sb = (kind === 'decision') ? decisionBrief(title) : briefFor(caseName, title)
    if (sb) return { brief: sb, briefSource: 'static' }
    return { brief: null, briefSource: null }
  }
  function readTextLimited(p, max) {
    try { const t = readFileSync(p, 'utf8'); return t.length > max ? t.slice(0, max) + '\n…(截断)' : t } catch { return '' }
  }
  function auditSectionFor(caseName) {
    try {
      const fs = readdirSync(join(root, 'docs')).filter((f) => /^论文数据缺口审计-.*\.md$/.test(f)).sort()
      if (!fs.length) return ''
      const txt = readFileSync(join(root, 'docs', fs[fs.length - 1]), 'utf8')
      const lines = txt.split(/\r?\n/)
      let start = -1
      for (let i = 0; i < lines.length; i++) if (/^## /.test(lines[i]) && lines[i].includes(caseName)) { start = i; break }
      if (start < 0) return ''
      let end = lines.length
      for (let i = start + 1; i < lines.length; i++) if (/^## /.test(lines[i])) { end = i; break }
      return lines.slice(start, end).join('\n').slice(0, 6000)
    } catch { return '' }
  }
  function briefEvidence(caseName, title, kind) {
    const ev = { case: caseName, title, kind: kind || 'route' }
    const caseDir = join(root, caseName)
    ev.gates = readTextLimited(join(caseDir, 'gates.md'), 5000)
    try {
      const cj = JSON.parse(readFileSync(join(caseDir, 'case.json'), 'utf8'))
      ev.caseTitle = cj.title || ''
      ev.caseStatus = cj.status || ''
      ev.caseUpdated = cj.updated || ''
      ev.caseDecisions = (cj.decisions || cj.open_decisions || []).slice(0, 10)
      ev.caseBaseline = Object.keys(cj).filter((k) => /baseline|reproduc/i.test(k)).slice(0, 6)
    } catch {}
    ev.auditSection = auditSectionFor(caseName)
    try {
      const pj = JSON.parse(readFileSync(join(root, 'var', 'projects.json'), 'utf8'))
      const p = (pj.projects || []).find((x) => x.case === caseName) || {}
      ev.project = { stage: p.stage || '', state: p.state || '', next: p.next || '', paper: p.paper || '' }
      ev.dead = (pj.dead || []).slice(0, 12)
    } catch {}
    ev.curated = curatedFor(caseName).routes || []
    return ev
  }
  const aiBriefInflight = new Map()
  async function aiBrief(caseName, title, opts = {}) {
    const kind = opts.kind === 'decision' ? 'decision' : 'route'
    title = String(title == null ? '' : title)
    caseName = String(caseName == null ? '' : caseName)
    if (!caseName || !title) return { ok: false, error: 'case/title 必填', status: 400 }
    if (!opts.force) {
      const hit = getAiBrief(caseName, title, kind)
      if (hit && hit.brief) return { ok: true, brief: hit.brief, at: hit.at, cached: true, source: 'ai' }
    }
    const ikey = briefAiKey(caseName, title, kind)
    if (!opts.force && aiBriefInflight.has(ikey)) return aiBriefInflight.get(ikey)
    const run = (async () => {
      try {
        const evidence = briefEvidence(caseName, title, kind)
        const extOk = readLlmConfig().configured
        const hasDsh = typeof options.aiBrief === 'function'
        if (!hasDsh && !extOk) {
          const msg = '未配置模型：在 DSH 里设默认模型，或配置外部 LLM API（SIMDESK_LLM_* 或 var/simdesk/llm.json）'
          audit('ai_brief', { case: caseName, title: title.slice(0, 80), ok: false, error: 'no-model' })
          return { ok: false, error: msg, status: 503 }
        }
        let brief = null
        let modelUsed = ''
        let dshErr = null
        let extErr = null
        if (hasDsh) {
          try {
            const b0 = await options.aiBrief({ case: caseName, title, kind, evidence })
            if (isBriefShape(b0)) { brief = b0; modelUsed = (typeof options.aiModelInfo === 'function' ? options.aiModelInfo() : 'dsh') || 'dsh' }
            else if (b0) dshErr = new Error('DSH 返回的 brief 结构不合法')
          } catch (e) { dshErr = e }
        }
        if (!brief && extOk) {
          try {
            const textOut = await llmComplete({ system: BRIEF_SYSTEM_PROMPT, user: briefPrompt({ case: caseName, title, kind, evidence }), maxTokens: 8192 })
            const b1 = parseBrief(textOut)
            if (b1) { brief = b1; modelUsed = 'external:' + readLlmConfig().model }
            else extErr = new Error('外部模型返回的内容无法解析为 brief JSON')
          } catch (e) { extErr = e }
        }
        if (!brief) {
          const parts = []
          if (dshErr) parts.push('DSH：' + sanitizeErr(dshErr.message || dshErr).slice(0, 140))
          if (extErr) parts.push('外部：' + sanitizeErr(extErr.message || extErr).slice(0, 140))
          const msg = '模型没有返回可解析的 brief JSON' + (parts.length ? '（' + parts.join('；') + '）' : '')
          audit('ai_brief', { case: caseName, title: title.slice(0, 80), ok: false, error: msg.slice(0, 200) })
          return { ok: false, error: msg, status: 502 }
        }
        const rec = saveAiBrief(caseName, title, brief, { model: modelUsed, kind })
        audit('ai_brief', { case: caseName, title: title.slice(0, 80), ok: true, model: modelUsed })
        return { ok: true, brief, at: rec.at, cached: false, source: 'ai', model: modelUsed }
      } catch (err) {
        const msg = sanitizeErr(err && err.message || err)
        audit('ai_brief', { case: caseName, title: title.slice(0, 80), ok: false, error: msg.slice(0, 200) })
        return { ok: false, error: msg, status: 502 }
      }
    })()
    aiBriefInflight.set(ikey, run)
    try { return await run } finally { if (aiBriefInflight.get(ikey) === run) aiBriefInflight.delete(ikey) }
  }

  function atomicWrite(path, text) {
    let tmp = ''
    try {
      tmp = path + '.tmp-' + process.pid + '-' + Date.now()
      writeFileSync(tmp, text, 'utf8')
      renameSync(tmp, path)
      return true
    } catch (e) {
      try { if (tmp) rmSync(tmp, { force: true }) } catch {}
      try { writeFileSync(path, text, 'utf8'); return true } catch { return false }
    }
  }
  function readJsonSafe(p, fallback) {
    try { return JSON.parse(readFileSync(p, 'utf8')) } catch (e) {
      // 坏 JSON：备份成 .corrupt-<ts> 再回退（不静默吞掉）
      try {
        if (existsSync(p) && e && /JSON|Unexpected/i.test(String(e.message))) {
          renameSync(p, p + '.corrupt-' + Date.now())
        }
      } catch {}
      return fallback
    }
  }

  function saveSuggestion(caseName, rec) {
    const all = readJsonSafe(suggestCacheFile, {})
    all[caseName] = rec
    try { mkdirSync(dataDir, { recursive: true }); atomicWrite(suggestCacheFile, JSON.stringify(all, null, 1)) } catch {}
    return rec
  }

  // 按算例挑出相关待决策事项：case 前段 token（去尾年份）+ paper 里的词（作者/年份等）
  function relatedDecisions(data, caseName, project) {
    const toks = new Set()
    const base = String(caseName || '').split('_')[0].toLowerCase().replace(/\d+$/, '')
    if (base) toks.add(base)
    const paper = String((project && project.paper) || '').toLowerCase()
    const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'this', 'that', 'fig', 'journal', 'nanoscale', 'adv', 'comput', 'mater'])
    for (const w of paper.split(/[^a-z0-9]+/)) {
      if (w && w.length >= 4 && !/^\d+$/.test(w) && !STOP.has(w)) toks.add(w)
    }
    const out = (data.decisions || []).filter((d) => {
      const s = (String(d.blocks || '') + ' ' + String(d.q || '')).toLowerCase()
      for (const t of toks) if (s.includes(t)) return true
      return false
    })
    return out.slice(0, 10)
  }

  /**
   * suggest(caseName, { useAi, force, model })
   *  - 总是先有内置路线（有出处的 curated），马上返回；
   *  - 若已有缓存且没要求 force，返回缓存（AI 结果保留）；
   *  - useAi=true 且宿主注入 aiText 时，生成 AI 路线并与内置路线并存。
   */
  async function suggest(caseName, opts = {}) {
    if (!root) throw new Error(UNCONFIGURED)
    const cached = readJsonSafe(suggestCacheFile, {})
    const hit = cached[caseName]
    const needAi = Boolean(opts.useAi)
    if (hit && !opts.force && (!needAi || hit.aiRoutes && hit.aiRoutes.length)) {
      // 不在本次请求 AI 时，不要拿上一次的失败信息继续吓人；
      // 每次都按当前 briefs.js 重新挂 brief（缓存里的旧 aiRoutes 用别名映射也能对上）
      const patched = { ...hit }
      const attach = (r) => { const rb = resolveBrief(caseName, r.title, 'route'); return { ...r, brief: rb.brief, briefSource: rb.briefSource } }
      patched.routes = (hit.routes || []).map(attach)
      patched.aiRoutes = (hit.aiRoutes || []).map(attach)
      try {
        const d0 = await board(false)
        patched.decisionBriefs = (d0.decisions || []).map((d) => { const rb = resolveBrief(caseName, String(d.q || ''), 'decision'); const base = decisionBrief(String(d.q || '')) || null; return { q: d.q, brief: rb.brief, briefSource: rb.briefSource, staticBrief: base } })
        delete patched.decisionBriefsStale
      } catch (e) {
        patched.decisionBriefsStale = true
        patched.decisionBriefsError = String(e && e.message || e).slice(0, 200)
      }
      if (needAi && patched.aiRoutes && patched.aiRoutes.length) patched.aiError = ''
      return needAi ? patched : { ...patched, aiError: '' }
    }
    const data = await board(false).catch(() => ({ projects: [], dead: [], decisions: [] }))
    const project = (data.projects || []).find((p) => p.case === caseName) || null
    const cur = curatedFor(caseName)
    const theory = theoryIndex(options.theoryRoot || null)
    let aiRoutes = (hit && hit.aiRoutes) || []
    let aiError = ''
    let aiAt = (hit && hit.aiAt) || ''
    const relDecisions = relatedDecisions(data, caseName, project)
    if (needAi) {
      const extOk = readLlmConfig().configured
      const promptPayload = { case: caseName, project: project || {}, curated: cur, theory, dead: (data.dead || []).slice(0, 20), decisions: relDecisions }
      let done = false
      let firstErr = null
      if (typeof options.aiText === 'function') {
        try {
          const out = await options.aiText(promptPayload, opts.model)
          if (!Array.isArray(out) || !out.length) throw new Error('aiText 返回空路线（被当作失败，保留旧路线）')
          aiRoutes = out
          aiAt = new Date().toISOString()
          aiError = ''
          done = true
        } catch (err) { firstErr = err }
      }
      if (!done && extOk) {
        // 外部 LLM API：DSH 缺失、未配置或调用失败都走这里
        try {
          const outText = await llmComplete({ system: ROUTE_SYSTEM_PROMPT, user: promptFor(promptPayload), maxTokens: 4096 })
          aiRoutes = parseRoutes(outText)
          aiAt = new Date().toISOString()
          aiError = ''
          done = true
        } catch (err) { firstErr = err }
      }
      if (!done) {
        if (firstErr) aiError = sanitizeErr(firstErr && firstErr.message || firstErr)
        else aiError = '未配置模型：在 DSH 里设默认模型，或配置外部 LLM API（SIMDESK_LLM_* 或 var/simdesk/llm.json）'
      }
    }
    // 「决策详情」：每条路线 / 每个待决策事项附深入分析（AI 生成优先，其次 briefs.js 静态分析）
    const attachRoute = (r) => { const rb = resolveBrief(caseName, r.title, 'route'); return { ...r, brief: rb.brief, briefSource: rb.briefSource } }
    const routesWithBrief = (cur.routes || []).map(attachRoute)
    const aiWithBrief = (aiRoutes || []).map(attachRoute)
    const decs = (data.decisions || []).map((d) => { const rb = resolveBrief(caseName, String(d.q || ''), 'decision'); return { q: d.q, brief: rb.brief, briefSource: rb.briefSource, staticBrief: decisionBrief(String(d.q || '')) || null } })
    const rec = {
      at: (hit && hit.at) || new Date().toISOString(),
      case: caseName,
      hasAi: Boolean(aiRoutes && aiRoutes.length),
      aiAt, aiError,
      note: cur.note || '',
      routes: routesWithBrief,
      aiRoutes: aiWithBrief,
      decisionBriefs: decs,
    }
    // GET（useAi=false）是只读路径：缓存未命中时不写盘（首次访问不应产生副作用）
    return needAi ? saveSuggestion(caseName, rec) : rec
  }

  const mcpBridge = join(root, 'simdesk', 'mcp_bridge.py')
  const mcpPython = options.mcpPython || pickPython()
  // C4：COMSOL MCP 白名单（与 simdesk/mcp_bridge.py 内白名单一致；comsol_run_python 不在其中）
  const MCP_ALLOW = ['comsol_detect', 'comsol_start_session', 'comsol_attach_session', 'comsol_session_status', 'comsol_list_models', 'comsol_load_model', 'comsol_describe_model', 'comsol_get_parameters', 'comsol_set_parameters', 'comsol_set_property', 'comsol_solve_start', 'comsol_solve_status', 'comsol_evaluate', 'comsol_export_plot_image', 'comsol_export_output', 'comsol_snapshot', 'comsol_end_session']
  let mcpChain = Promise.resolve()

  async function mcpRun(args, timeout = 660000) {
    const p = mcpChain.then(() => new Promise((resolve, reject) => {
      const outFile = join(scratchDir, '_mcp_' + process.pid + '_' + Math.random().toString(36).slice(2, 8) + '.txt')
      try { mkdirSync(scratchDir, { recursive: true }) } catch {}
      let fd
      try { fd = openSync(outFile, 'w') } catch (e) { return reject(e) }
      const child = spawn(mcpPython, [mcpBridge, ...args], { cwd: root, windowsHide: true, stdio: ['ignore', fd, fd], env: { ...process.env, SIMDESK_MCP_TIMEOUT_S: process.env.SIMDESK_MCP_TIMEOUT_S || String(Math.round(timeout / 1000)) } })
      const timer = setTimeout(() => { try { child.kill() } catch {} }, timeout + 5000)
      child.on('error', (err) => { clearTimeout(timer); reject(err) })
      child.on('close', (code) => {
        clearTimeout(timer)
        let txt = ''
        try { txt = readFileSync(outFile, 'utf8') } catch {}
        try { closeSync(fd) } catch {}
        try { rmSync(outFile, { force: true }) } catch {}
        const last = txt.trim().split('\n').filter(Boolean).pop() || '{}'
        let j = null
        try { j = JSON.parse(last) } catch { j = { ok: false, error: 'mcp_bridge 输出非 JSON（退出码 ' + code + '）: ' + txt.slice(-300) } }
        if (j && j.ok === undefined) j.ok = code === 0
        resolve(j)
      })
    }))
    mcpChain = p.catch(() => {})
    return p
  }

  async function mcpList() { return mcpRun(['list'], 120000) }
  async function mcpStatus() {
    const det = await mcpCall('comsol_detect', {})
    return { ok: Boolean(det && det.ok), detect: det }
  }
  // COMSOL session 状态：mcp_bridge 每个进程只连一次 MCP server，start_session 后
  // 后续调用要先用 comsol_attach_session(port) 在同一 MCP 会话里 attach（用 seq 子命令）。
  let comsolPort = null
  // 2026-12-19 实测：mcp_bridge 每次调用是一个新的 MCP 进程，新进程 attach 后 main_model 为空
  // （headless 起会话时没有桌面客户端可 adopt），describe/evaluate 会报 "This session has no main model yet"。
  // 所以 seq 里要先 comsol_load_model(上次的模型) 再调工具。solve_start 的作业线程活在该 MCP
  // 进程里，进程一退作业就没了，所以同一 seq 内用 wait 步轮询 solve_status 直到 done/failed。
  let comsolModel = null
  let comsolGui = true // 起会话时的 gui 开关：headless(gui:false) 起的话后续 attach 也必须 gui:false，否则 attach 会自己弹一个 COMSOL 桌面（实测 2026-12-19：多出 ComsolUI 718 MB）
  const COMSOL_NEED_MODEL = ['comsol_describe_model', 'comsol_get_parameters', 'comsol_set_parameters', 'comsol_set_property', 'comsol_solve_start', 'comsol_solve_status', 'comsol_evaluate', 'comsol_export_plot_image', 'comsol_export_output', 'comsol_snapshot']
  async function mcpCall(tool, args = {}) {
    const t = String(tool || '')
    if (!MCP_ALLOW.includes(t)) {
      audit('mcp_call', { tool: t, ok: false, error: 'tool not allowlisted' })
      return { ok: false, error: 'tool not allowlisted: ' + t }
    }
    const noAttach = ['comsol_detect', 'comsol_start_session', 'comsol_attach_session']
    let r = null
    if (comsolPort && !noAttach.includes(t)) {
      const steps = [{ tool: 'comsol_attach_session', args: { port: comsolPort, gui: comsolGui } }]
      if (COMSOL_NEED_MODEL.includes(t) && comsolModel) steps.push({ tool: 'comsol_load_model', args: { path: comsolModel } })
      steps.push({ tool: t, args: args || {} })
      if (t === 'comsol_solve_start') steps.push({ tool: 'comsol_solve_status', args: {}, wait: { until_state: ['done', 'failed', 'error'], timeout_s: 600, interval_s: 3 } })
      const seq = await mcpRun(['seq', JSON.stringify(steps)], 660000)
      if (seq && seq.ok && Array.isArray(seq.results) && seq.results.length) {
        const last = seq.results[seq.results.length - 1]
        r = { ok: Boolean(last.ok), tool: t, result: last.result, error: last.error || '', viaSeq: true }
        if (t === 'comsol_solve_start') {
          if (last.polls) r.solvePolls = last.polls
          if (last.wait_timed_out) r.waitTimedOut = true
        }
        // attach 失败 → 会话没了，清掉缓存端口
        const att = seq.results[0]
        if (!att || !att.ok) comsolPort = null
      } else r = seq
    } else {
      r = await mcpRun(['call', t, JSON.stringify(args || {})], 660000)
    }
    if (t === 'comsol_start_session' || t === 'comsol_attach_session') {
      const port = r && r.ok && r.result && r.result.port
      if (port) comsolPort = port
      if (r && r.ok && args && args.gui !== undefined) comsolGui = Boolean(args.gui)
      const mp = r && r.ok ? ((args && args.model_path) || (r.result && r.result.main_model && r.result.main_model.path)) : null
      if (mp) comsolModel = mp
    }
    if (t === 'comsol_load_model' && r && r.ok && args && args.path) comsolModel = args.path
    if (t === 'comsol_end_session' && r && r.ok) { comsolPort = null; comsolModel = null }
    audit('mcp_call', { tool: t, ok: Boolean(r && r.ok), error: (r && r.error) || '' })
    return r
  }

  const jobsScript = join(toolsDir, 'simdesk_jobs.py')
  const jobsPython = options.jobsPython || pickPython()
  let jobsChain = Promise.resolve()
  // C1 作业队列：串行化子进程调用（每次 tick/list 都直接调 python 脚本）
  function jobsRun(args, timeout = 120000) {
    const p = jobsChain.then(() => new Promise((resolve, reject) => {
      const outFileSuffix = Math.random().toString(36).slice(2, 8)
      const outFile = join(scratchDir, '_jobs_' + process.pid + '_' + outFileSuffix + '.txt')
      mkdirSync(scratchDir, { recursive: true })
      let fd
      try { fd = openSync(outFile, 'w') } catch (e) { return reject(e) }
      const child = spawn(jobsPython, [jobsScript, '--json', ...args], { cwd: root, windowsHide: true, stdio: ['ignore', fd, fd], env: { ...process.env, SIMDESK_LAUNCHERS: options.launchersFile || process.env.SIMDESK_LAUNCHERS || join(PLUGIN_DIR, 'launchers.json') } })
      const timer = setTimeout(() => { try { child.kill() } catch {} ; reject(new Error('simdesk_jobs ' + args[0] + ' 超时')) }, timeout)
      child.on('error', (err) => { clearTimeout(timer); reject(err) })
      child.on('close', (code) => {
        clearTimeout(timer)
        let txt = ''
        try { txt = readFileSync(outFile, 'utf8') } catch {}
        try { closeSync(fd) } catch {}
        try { rmSync(outFile, { force: true }) } catch {}
        try { resolve(JSON.parse(txt.trim().split('\n').filter(Boolean).pop() || '{}')) } catch (e) { reject(new Error('simdesk_jobs 输出非 JSON: ' + txt.slice(-300))) }
      })
    }))
    jobsChain = p.catch(() => {})
    return p
  }
  const jobsList = (f = {}) => { const a = ['list']; if (f.caseName) a.push('--case', f.caseName); if (f.solver) a.push('--solver', f.solver); if (f.status) a.push('--status', f.status); return jobsRun(a) }
  const jobGet = (id) => jobsRun(['get', String(id)])
  const jobSubmit = (body = {}) => { const a = ['submit', '--launcher', String(body.launcherId || body.launcher || '')]; if (body.case) a.push('--case', String(body.case)); if (body.params) a.push('--params', typeof body.params === 'string' ? body.params : JSON.stringify(body.params)); return jobsRun(a) }
  const jobCancel = (id) => jobsRun(['cancel', String(id)])
  // tick 返回 starts=待起进程的规格；由宿主 spawn(detached, stdio→文件) 后回调 started。
  // （沙箱实测：短命 python 进程 Popen 的子进程随父进程退出被收走，只有宿主 Node 起的才活得下来。）
  let tickBusy = false
  async function jobsTick() {
    if (tickBusy) return { ok: true, skipped: true, reason: 'tick 已在执行中' }
    tickBusy = true
    try {
      const r = await jobsRun(['tick'])
      if (r && Array.isArray(r.starts)) {
        for (const s of r.starts) {
          let spawnErr = null
          try {
            if (!s.runner || !existsSync(s.runner)) throw new Error('runner 不存在: ' + s.runner)
            if (s.cwd && !existsSync(s.cwd)) throw new Error('cwd 不存在: ' + s.cwd)
            let fd = null
            try { fd = openSync(s.runnerLog, 'a') } catch {}
            const child = spawn(s.runnerPython, [s.runner, ...s.args], { cwd: s.cwd, stdio: ['ignore', fd == null ? 'ignore' : fd, fd == null ? 'ignore' : fd], windowsHide: true })
            // S1：必须挂 error listener（异步错误否则 uncaughtException 打死宿主）
            child.on('error', (e) => { spawnErr = e })
            child.unref()
            if (fd != null) { try { closeSync(fd) } catch {} }
            await new Promise((r2) => setTimeout(r2, 150))
            if (spawnErr || !child.pid) throw new Error('spawn 失败: ' + String((spawnErr && spawnErr.message) || 'no pid'))
            await jobsRun(['started', String(s.jobId), '--pid', String(child.pid)])
          } catch (err) {
            await jobsRun(['started', String(s.jobId), '--error', String(err && err.message || err)])
          }
        }
        delete r.starts
      }
      return r
    } finally { tickBusy = false }
  }
  // C3b：作业监控回读 —— 找作业 runDir 或 case 的 Fluent run 目录，调 parse_fluent.py
  function findFluentRunDir(caseName) {
    const base = join(root, caseName || '', 'runs')
    let best = null
    const consider = (rd) => { try { const mt = statSync(rd).mtimeMs; if (!best || mt > best.mt) best = { mt, rd } } catch {} }
    try {
      for (const d of readdirSync(base, { withFileTypes: true })) {
        if (!d.isDirectory()) continue
        const p = join(base, d.name)
        const prod = join(p, 'prod')
        if (existsSync(prod)) {
          for (const r of readdirSync(prod, { withFileTypes: true })) if (r.isDirectory()) consider(join(prod, r.name))
        }
        // 也支持 runs/<case>/... 下直接是 run 目录（有 monitor_history*.csv 或 rf_*）
        if (findFirst(p, 'rf_monitors*.out')) consider(p)
      }
    } catch {}
    return best ? best.rd : null
  }
  function bestRunDirForJob(job) {
    if (job && job.runDir) {
      const rd = join(root, String(job.runDir))
      if (existsSync(rd) && (findFirst(rd, 'monitor_history*.csv') || findFirst(rd, 'rf_monitors*.out'))) return rd
    }
    // H2：不再回退到 case 最新 run（那是别的作业的产物）
    return null
  }
  function findFirst(dir, pat) {
    try {
      const re = new RegExp('^' + pat.split('*').join('.*').split('.').join('\\.') + '$')
      return readdirSync(dir).some((f) => re.test(f))
    } catch { return false }
  }
  function parseCsv(text) {
    const lines = String(text || '').split(/\r?\n/).filter(Boolean)
    if (!lines.length) return []
    const head = lines[0].split(',')
    return lines.slice(1).map((l) => { const c = l.split(','); const o = {}; head.forEach((h, i) => { o[h] = c[i] === '' || c[i] === undefined ? null : (isNaN(Number(c[i])) ? c[i] : Number(c[i])) }); return o })
  }
  // 注意：本沙箱里 Node spawn 用 stdio:'pipe' 会 EPERM（core.js 顶部注释），一律走文件重定向
  async function monitorsData(jobOrCase) {
    let jid = null, job = null
    if (typeof jobOrCase === 'object' && jobOrCase) job = jobOrCase
    else {
      jid = String(jobOrCase || '')
      job = jid ? await jobGet(jid).then((r) => r && r.job).catch(() => null) : null
      // H2：作业 id 查不到时，只有它是一个真实 case 目录（explicit case mode）才允许走 case 回退；
      // 否则报错，绝不把别的 run 的曲线显示给一个不存在的作业
      if (jid && !job) {
        const caseDir = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(jid) ? join(root, jid) : ''
        if (!caseDir || !existsSync(join(caseDir, 'runs'))) return { ok: false, error: '作业不存在或没有监控产物: ' + jid }
      }
    }
    const caseName = (job && job.case) || String(jobOrCase || '')
    const rd = job ? bestRunDirForJob(job) : findFluentRunDir(caseName)
    if (!rd) return { ok: false, error: '该作业没有监控产物（runDir 内无 monitor_history*/rf_*）' }
    const baseline = join(root, caseName, 'notes', 'baseline_3000s.csv')
    const tag = process.pid + '_' + Math.random().toString(36).slice(2, 8)
    const tmpCsv = join(scratchDir, '_mon_' + tag + '.csv')
    const outFile = join(scratchDir, '_mon_' + tag + '.json')
    try {
      mkdirSync(scratchDir, { recursive: true })
      const args = [join(root, 'simdesk', 'parse_fluent.py'), '--run-dir', rd, '--json', '--out', tmpCsv]
      if (existsSync(baseline)) args.push('--baseline', baseline)
      const fd = openSync(outFile, 'w')
      try {
        await new Promise((resolve, reject) => {
          const child = spawn(mcpPython, args, { cwd: root, windowsHide: true, stdio: ['ignore', fd, fd] })
          const timer = setTimeout(() => { try { child.kill() } catch {} ; reject(new Error('parse_fluent 超时')) }, 60000)
          child.on('error', (e) => { clearTimeout(timer); reject(e) })
          child.on('close', () => { clearTimeout(timer); resolve() })
        })
      } finally { try { closeSync(fd) } catch {} }
      const txt = readFileSync(outFile, 'utf8')
      const data = JSON.parse(txt.trim().split('\n').filter(Boolean).pop())
      let rows = []
      try { rows = parseCsv(readFileSync(tmpCsv, 'utf8')) } catch {}
      let series = rows
      if (series.length > 240) {
        const stride = Math.ceil(series.length / 240)
        series = series.filter((_, i) => i % stride === 0 || i === rows.length - 1)
      }
      // H3：series 是给 SVG 的降采样；rows 必须是全量（导出 CSV 用），二者分开
      return { ok: true, runDir: rd, data, series, rows, fullRows: rows }
    } catch (e) { return { ok: false, error: String(e && e.message || e) } }
    finally { try { rmSync(outFile, { force: true }) } catch {} ; try { rmSync(tmpCsv, { force: true }) } catch {} }
  }
  const jobExportCsv = async (id) => {
    try {
      const r = await monitorsData(id)
      if (!r.ok) return { ok: false, error: r.error }
      const rows = r.rows || []
      const cols = ['step', 'flow_time', 'tmax', 'tmin', 'mon_outlet', 'mon_wafer', 'mon_slot_velocity', 'mon_slot_ref_velocity', 'mf_in', 'mf_out', 'cont', 'iters_per_step']
      const lines = [cols.join(',')]
      for (const row of rows) lines.push(cols.map((c) => (row[c] == null ? '' : row[c])).join(','))
      return { ok: true, csv: lines.join('\n') + '\n' }
    } catch (e) { return { ok: false, error: String(e.message || e) } }
  }

  // ---------- 求解器内部参数（实时状态，Plan A） ----------
  let stateCache = { at: 0, key: '', data: null }
  const STATE_TTL_MS = 60000

  async function fluentState(caseName, force = false) {
    const key = String(caseName || '')
    if (!force && stateCache.data && stateCache.key === key && Date.now() - stateCache.at < STATE_TTL_MS) return stateCache.data
    const outFile = join(scratchDir, '_fstate_' + process.pid + '_' + Math.random().toString(36).slice(2, 8) + '.json')
    try {
      mkdirSync(scratchDir, { recursive: true })
      const fd = openSync(outFile, 'w')
      try {
        await new Promise((resolve, reject) => {
          // fluent_state.py 需要 pyfluent 所在的 python（config.fluentPython / SIMDESK_FLUENT_PY）
          const fpy = options.fluentPython || pickFluentPython() || python
          const child = spawn(fpy, [join(toolsDir, 'fluent_state.py'), '--json', '--out', outFile], { cwd: root, windowsHide: true, stdio: ['ignore', fd, fd] })
          const timer = setTimeout(() => { try { child.kill() } catch {} ; reject(new Error('fluent_state 超时')) }, 90000)
          child.on('error', (e) => { clearTimeout(timer); reject(e) })
          child.on('close', () => { clearTimeout(timer); resolve() })
        })
      } finally { try { closeSync(fd) } catch {} }
      let data = null
      try { data = JSON.parse(readFileSync(outFile, 'utf8')) } catch {}
      if (!data) {
        const txt = (() => { try { return readFileSync(outFile, 'utf8') } catch { return '' } })()
        data = { ok: false, connected: false, error: 'fluent_state 输出不可解析: ' + txt.slice(-200) }
      }
      stateCache = { at: Date.now(), key, data }
      return data
    } catch (e) {
      return { ok: false, connected: false, error: String(e && e.message || e) }
    } finally { try { rmSync(outFile, { force: true }) } catch {} }
  }

  // ---------- 决策台（做决策：待决策事项 + 路线采纳/否决） ----------
  const decisionsFile = join(dataDir, 'decisions.jsonl')
  function readDecisionLedger() {
    const t = safeRead(decisionsFile)
    return t.split(/\r?\n/).filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
  }
  // 决策 id：问题摘要的稳定短 hash（FNV-1a），待决策事项（无 id 字段）与路线通用
  function decisionId(kind, ref) {
    let h = 2166136261
    const s = kind + '|' + ref
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
    return (h >>> 0).toString(16).padStart(8, '0')
  }
  const DECISIONS_BACKUP = () => join(root, 'var', 'projects.json.bak-' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14))

  async function addDecision(body = {}) {
    const kind = String(body.kind || 'decision')
    const caseName = String(body.case || '')
    const ref = String(body.ref || '')
    const choice = String(body.choice || '').trim()
    const note = String(body.note || '').trim()
    if (!choice) return { ok: false, error: 'choice 不能为空' }
    if (!['decision', 'route'].includes(kind)) return { ok: false, error: 'kind 必须是 decision 或 route' }
    const id = decisionId(kind, ref || caseName)
    let pj = null
    if (kind === 'decision') {
      const pjPath = join(root, 'var', 'projects.json')
      try { pj = JSON.parse(readFileSync(pjPath, 'utf8')) } catch { pj = null }
      if (!pj || !Array.isArray(pj.decisions)) return { ok: false, error: 'projects.json 不可读或没有 decisions 数组' }
      const target = pj.decisions.find((d) => decisionId('decision', String(d.q || '')) === ref || String(d.q || '') === ref)
      if (!target) return { ok: false, error: '找不到对应待决策事项: ' + ref }
      if (!target.id) target.id = decisionId('decision', String(target.q || ''))
      if (target.decided) return { ok: false, error: '该事项已在 ' + target.decided.at + ' 决定为「' + target.decided.choice + '」' }
      try { writeFileSync(DECISIONS_BACKUP(), JSON.stringify(pj, null, 1), 'utf8') } catch {}
      target.decided = { choice, note, at: new Date().toISOString(), by: String(body.by || 'user') }
      pj.updated = new Date().toISOString().slice(0, 10)
      try { writeFileSync(pjPath, JSON.stringify(pj, null, 1), 'utf8') } catch (e) { return { ok: false, error: '写 projects.json 失败: ' + String(e.message || e) } }
    }
    const rec = { id, at: new Date().toISOString(), kind, case: caseName, ref: ref || null, choice, note, by: String(body.by || 'user') }
    try {
      mkdirSync(dataDir, { recursive: true })
      appendFileSync(decisionsFile, JSON.stringify(rec) + '\n', 'utf8')
    } catch (e) { return { ok: false, error: '写决策台账失败: ' + String(e.message || e) } }
    audit('decision', { kind, case: caseName, ref: ref || '', choice })
    return { ok: true, decision: rec }
  }

  const launchersFile = options.launchersFile || process.env.SIMDESK_LAUNCHERS || join(PLUGIN_DIR, 'launchers.json')
  const auditFile = join(dataDir, 'audit.jsonl')
  const launchGuard = new Map()

  // launchers.json 里允许 {ROOT} 占位符（换机器时不用改 json）
  function expandLauncher(v) {
    if (typeof v === 'string') return v.split('{ROOT}').join(root).split('{ROOT_FWD}').join(root.replace(/\\/g, '/')).split('{FLUENT_PY}').join(options.fluentPython || pickFluentPython() || python)
    if (Array.isArray(v)) return v.map(expandLauncher)
    if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = expandLauncher(v[k]); return o }
    return v
  }
  function readLaunchers() {
    try {
      const j = JSON.parse(readFileSync(launchersFile, 'utf8'))
      const arr = Array.isArray(j) ? j : (Array.isArray(j.launchers) ? j.launchers : [])
      return arr.filter((l) => l && typeof l.id === 'string').map(expandLauncher)
    } catch { return [] }
  }

  function audit(action, detail) {
    try {
      mkdirSync(dataDir, { recursive: true })
      appendFileSync(auditFile, JSON.stringify({ at: new Date().toISOString(), action, ...detail }) + '\n', 'utf8')
    } catch {}
  }

  /**
   * B2 受控启动（演练档）：只接受 launchers.json 白名单条目。
   * 规则：requiresNoFluent 且 Fluent 在跑 → 拒绝 409；同一 launcher 5 分钟一次；spawn(detached, stdio:'ignore') 不用管道；
   * 启动前写一条 planned 台账（source:"launch"）。不做停止按钮（D3）。COMSOL/OpenFOAM 不启动。
   */
  async function launch(body = {}) {
    const caseName = String(body.case || '')
    const launcherId = String(body.launcherId || body.id || '')
    if (!/^[A-Za-z0-9_.-]+$/.test(caseName)) return { ok: false, status: 400, error: 'bad case' }
    const all = readLaunchers()
    const L = all.find((x) => x.id === launcherId)
    if (!L) return { ok: false, status: 404, error: 'launcher 不在白名单: ' + launcherId }
    if (L.case !== caseName) return { ok: false, status: 400, error: 'launcher 属于 ' + L.case + '，不是 ' + caseName }
    if (!existsSync(L.python) || !existsSync(L.script)) return { ok: false, status: 500, error: '白名单指向的 python 或 script 不存在' }
    const key = launcherId
    const now = Date.now()
    const prev = launchGuard.get(key) || 0
    if (now - prev < 5 * 60 * 1000) return { ok: false, status: 429, error: '同一 launcher 5 分钟内只允许一次（上次 ' + new Date(prev).toISOString() + '）' }
    if (L.requiresNoFluent) {
      // S2：探测失败必须 fail-closed（不知道有没有 Fluent 在跑时不允许起新作业）
      const sd = await solverData(true).catch(() => null)
      if (!sd || typeof sd !== 'object' || !sd.solvers || typeof sd.solvers !== 'object') {
        audit('launch', { case: caseName, launcherId, ok: false, error: 'solver probe failed (fail-closed)' })
        return { ok: false, status: 503, error: '无法确认 Fluent 是否在跑（solver 探测失败），保守拒绝启动' }
      }
      const solvers = sd.solvers
      const f = solvers[caseName] && solvers[caseName].fluent
      if (!f) return { ok: false, status: 503, error: 'solver 探测结果里没有 ' + caseName + ' 的 fluent 记录，保守拒绝启动' }
      const anyFluent = Object.keys(solvers).some((k) => solvers[k] && solvers[k].fluent && solvers[k].fluent.active)
      if (anyFluent || f.active) return { ok: false, status: 409, error: 'Fluent 正在运行（solver.active），按 requiresNoFluent 拒绝启动' }
      if (f.processAlive === true) return { ok: false, status: 409, error: '进程表里有 fluent，拒绝启动' }
    }
    if (typeof L.args !== 'undefined' && !Array.isArray(L.args)) return { ok: false, status: 500, error: 'launcher.args 必须是数组' }
    const args = [L.script, ...(L.args || []).map(String)]
    try { mkdirSync(require_dirname(L.log), { recursive: true }) } catch {}
    // 启动前写 planned 台账（与 B1 同格式，source:"launch"）
    // 2026-12-19：跑完要翻转 —— 子进程 exit 时追加一条同 runKey 的终态记录（append-only；页面按 runKey 取最后一条，
    // 与 sync-runs 的「状态变化追加行」同一约定）。没有 monitor CSV 的短作业（smoke60 等）靠这条才能从 planned 变 done/failed。
    const runKey = 'launch:' + launcherId + ':' + new Date().toISOString()
    const ledTitle = (L.title || launcherId) + ' (launch)'
    const ledArgs = JSON.stringify(L.args || [])
    const ledgerWrite = async (status, detail) => {
      try {
        await addRun({ case: caseName, title: ledTitle, status, summary: 'launcher=' + launcherId + ' args=' + ledArgs + (detail ? ' · ' + detail : ''), evidence: L.log || '', source: 'launch', runKey })
      } catch {}
    }
    await ledgerWrite('planned', '')
    // S1：spawn 的 error 事件是异步的；不挂 listener 会 uncaughtException 打死 DSH 宿主进程。
    // 这里用「先等很小一段窗口看有没有 spawn 错误」的方式拿同步结果，同时始终挂 error 监听。
    let child
    let spawnErr = null
    const startedAt = Date.now()
    try {
      if (L.cwd && !existsSync(L.cwd)) { await ledgerWrite('failed', 'launcher.cwd 不存在: ' + L.cwd); return { ok: false, status: 400, error: 'launcher.cwd 不存在: ' + L.cwd } }
      child = spawn(L.python, args, { cwd: L.cwd || root, stdio: 'ignore', windowsHide: true })
      child.on('error', (e) => { spawnErr = e; audit('launch', { case: caseName, launcherId, ok: false, error: 'spawn error: ' + String(e && e.message || e) }) })
      // 跑完翻转台账（有 error listener 在，但 spawn 失败时 'exit' 也可能触发 → 用 spawnErr 挡掉，避免把一条失败记录写成 done）
      child.on('exit', (code, signal) => {
        if (spawnErr || !child.pid) return
        const wall = Math.round((Date.now() - startedAt) / 1000)
        const okExit = code === 0
        const detail = okExit ? ('exit 0 · ' + wall + ' s') : ('exit ' + (code === null ? ('signal ' + signal) : code) + ' · ' + wall + ' s')
        ledgerWrite(okExit ? 'done' : 'failed', detail)
        audit('launch_exit', { case: caseName, launcherId, pid: child.pid, code, signal, wall, status: okExit ? 'done' : 'failed' })
        // 顺手让自动登记刷一次（有 monitor CSV 的运行能及时登记）
        try { syncRuns(false).catch(() => {}) } catch {}
      })
      child.unref()
    } catch (err) {
      audit('launch', { case: caseName, launcherId, ok: false, error: String(err && err.message || err) })
      await ledgerWrite('failed', 'spawn 失败: ' + String(err && err.message || err))
      return { ok: false, status: 500, error: 'spawn 失败: ' + String(err && err.message || err) }
    }
    await new Promise((r) => setTimeout(r, 150))
    if (spawnErr || !child.pid) {
      audit('launch', { case: caseName, launcherId, ok: false, error: 'spawn error: ' + String((spawnErr && spawnErr.message) || 'no pid') })
      await ledgerWrite('failed', 'spawn 失败: ' + String((spawnErr && spawnErr.message) || 'no pid'))
      return { ok: false, status: 500, error: 'spawn 失败: ' + String((spawnErr && spawnErr.message) || 'no pid') }
    }
    launchGuard.set(key, now)
    audit('launch', { case: caseName, launcherId, ok: true, pid: child.pid, log: L.log })
    return { ok: true, status: 200, pid: child.pid, log: L.log, launcherId, etaMin: L.etaMin || null, title: L.title || launcherId, args: L.args || [] }
  }

  function require_dirname(p) { return String(p || '').replace(/[\\/][^\\/]*$/, '') }

  let lastSync = 0
  let syncPromise = null
  let lastSyncError = ''
  const getSyncError = () => lastSyncError

  /**
   * 自动登记（B1）：把 solver 活动 JSON 交给 tools/simdesk_sync_runs.py，它幂等、去抖、append-only 地追加 runs.jsonl。
   * 由宿主（Node 进程）调用 —— 受限沙箱里被 pwsh 起的 python 写不了 var/simdesk，Node 能写。
   */
  async function syncRuns(force = false) {
    if (!force && Date.now() - lastSync < 60000) return { skipped: true, reason: '60 s 内已同步过' }
    if (!force && syncPromise) return syncPromise
    const p = (async () => {
      const sd = await solverData(true)
      const inFile = join(scratchDir, '_sync_in_' + process.pid + '_' + Math.random().toString(36).slice(2, 8) + '.json')
      try {
        mkdirSync(scratchDir, { recursive: true })
        writeFileSync(inFile, JSON.stringify(sd), 'utf8')
        const out = await run('simdesk_sync_runs.py', ['--input', inFile, '--data-dir', dataDir, '--json'], 30000)
        const j = JSON.parse(out)
        lastSync = Date.now()
        lastSyncError = ''
        return j
      } catch (err) {
        lastSyncError = String(err && err.message || err)
        audit('sync_error', { error: lastSyncError.slice(0, 500) })
        throw err
      } finally { try { rmSync(inFile, { force: true }) } catch {} }
    })()
    syncPromise = p
    try { return await p } finally { syncPromise = null }
  }

  async function addRun(rec = {}) {
    if (!canWrite(dataDir)) {
      throw new Error('台账目录不可写: ' + dataDir + '（在受限沙箱里请改用 DSH 宿主，或设环境变量 SIMDESK_DATA_DIR 指向可写目录）')
    }
    mkdirSync(dataDir, { recursive: true })
    const item = {
      id: 'run-' + Date.now().toString(36) + '-' + randomBytes(2).toString('hex'),
      at: new Date().toISOString(),
      case: String(rec.case || ''),
      title: String(rec.title || ''),
      status: String(rec.status || 'done'),
      summary: String(rec.summary || ''),
      evidence: String(rec.evidence || '') ,
    }
    // B1/B2：只增不改 —— 把 source / runKey / step / target 等可选字段带进去
    for (const k of ['source', 'runKey', 'step', 'target', 'wall', 'launcher']) {
      if (rec[k] !== undefined && rec[k] !== null) item[k] = rec[k]
    }
    appendFileSync(runsFile, JSON.stringify(item) + '\n', 'utf8')
    return item
  }

  // ---------- 环境自检（部署到别的机器时：缺什么要明说） ----------
  function findOnPath(exe) {
    try {
      for (const dir of String(process.env.PATH || '').split(';').filter(Boolean)) {
        if (existsSync(join(dir, exe))) return join(dir, exe)
      }
    } catch {}
    return ''
  }
  function envCheck() {
    const checks = []
    const add = (id, label, ok, detail, hint, optional) => checks.push({ id, label, ok: Boolean(ok), detail: detail || '', hint: hint || '', optional: Boolean(optional) })
    add('root', '工作区根目录', !!root && existsSync(join(root, 'tools', 'sim_board.py')) && existsSync(join(root, 'tools', 'sim_gate.py')), root || '未配置', '在插件 config.root 或环境变量 SIMDESK_ROOT 里指定仿真工作区根（含 tools/sim_board.py、sim_gate.py）')
    const pyOk = python === 'python' ? !!findOnPath('python.exe') || !!findOnPath('python') : existsSync(python)
    add('python', 'Python（门禁/看板/解析）', pyOk, python === 'python' ? (findOnPath('python.exe') || 'PATH 上找不到 python') : python, '设插件 config.python 或环境变量 SIMDESK_PY 指向装有 numpy 等依赖的 python（不设就用 PATH 上的 python）')
    const fpy = options.fluentPython || pickFluentPython()
    add('fluentPython', 'Python（pyfluent，实时参数）', !!fpy && existsSync(fpy), fpy || '未找到', '设插件 config.fluentPython 或环境变量 SIMDESK_FLUENT_PY 指向装有 pyfluent 的 python；不设则无法读实时参数', true)
    add('node', 'Node（宿主）', typeof process.version === 'string' && process.version.length > 0, process.version, '')
    add('cases', '算例目录', !!root && existsSync(join(root, 'var', 'projects.json')), root ? join(root, 'var', 'projects.json') : '未配置', 'var/projects.json 是项目登记（人改的唯一处）')
    add('knowledge', '理论库快照', existsSync(join(PLUGIN_DIR, 'knowledge', '20_精炼讲义')), join(PLUGIN_DIR, 'knowledge'), '插件自带 knowledge/（20_精炼讲义、30_速查卡）；另有外部理论库可设 SIMDESK_THEORY_ROOT', true)
    const lc = readLlmConfig()
    add('llm', '外部 LLM API（可选）', lc.configured, lc.configured ? maskUrl(lc.baseUrl) + ' / ' + lc.model : '未配置', '设 SIMDESK_LLM_BASE_URL / SIMDESK_LLM_API_KEY / SIMDESK_LLM_MODEL，或写 var/simdesk/llm.json；不配也能用 DSH 默认模型', true)
    const failed = checks.filter((c) => !c.ok && !c.optional)
    return { ok: failed.length === 0, root, checks, failed: failed.map((c) => c.id) }
  }

  return { root, python, dataDir, scratchDir, board, solverData, syncRuns, getSyncError, fluentState, readDecisionLedger, decisionId, addDecision, aiBrief, briefEvidence, relatedDecisions, resolveBrief, envCheck, llmStatus, llmComplete, readLlmConfig, saveLlmConfig, readLaunchers, launch, audit, jobsList, jobGet, jobSubmit, jobCancel, jobsTick, monitorsData, jobExportCsv, mcpList, mcpStatus, mcpCall, runGate, chainSearch, gatesText, readRuns, addRun, suggest }
}