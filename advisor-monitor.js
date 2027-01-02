// advisor-monitor.js — AI 参谋的确定性监控层：关键变量取值 / 阈值判定 / 事件 / 状态指纹。
// 纯函数（不读写文件），可在普通 Node 里单测。数据来源：
//   solver  -> core.solverData()（sim_board.py --solver-only --json）里 solvers[case] 的字段路径
//   board   -> core.board()（sim_board.py --json）里 projects[] 的字段路径
//   mcp     -> 外部传入的 mcpValues[expression]（M1 可选，读不到即 missing）
//   manual  -> 文档/人工静态值（无实时源）
import { createHash } from 'node:crypto'

export const VAR_STATUSES = ['ok', 'warn', 'bad', 'missing', 'stale', 'static']

function getPath(obj, path) {
  if (obj == null || path == null || path === '') return undefined
  const parts = String(path).split('.').filter(Boolean)
  let cur = obj
  for (const part of parts) {
    if (cur == null) return undefined
    const m = /^([A-Za-z0-9_$-]*)(?:\[(\d+)\])?$/.exec(part)
    if (!m) { cur = cur[part]; continue }
    if (m[1]) cur = cur[m[1]]
    if (m[2] !== undefined) cur = cur == null ? undefined : cur[Number(m[2])]
  }
  return cur
}

function numOf(v) {
  if (typeof v === 'boolean') return v ? 1 : 0
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

// 阈值判定：op 'lte'（≤ 为好）/ 'gte'（≥ 为好）/ 'range'（区间内为好）/ expect（相等）
export function judgeStatus(variable, value) {
  if (value === undefined || value === null) return 'missing'
  const th = variable && variable.threshold
  if (!th || typeof th !== 'object') {
    if (variable && variable.expect !== undefined) {
      const exp = variable.expect
      return (value === exp || String(value) === String(exp)) ? 'ok' : 'bad'
    }
    return 'ok'
  }
  if (th.expect !== undefined) {
    const exp = th.expect
    const got = value
    if (typeof exp === 'boolean') return (got === true || got === 'true' || got === 1) === exp ? 'ok' : 'bad'
    return (got === exp || String(got) === String(exp)) ? 'ok' : 'bad'
  }
  const op = th.op || 'lte'
  const x = numOf(value)
  if (x === null) return 'ok'
  if (op === 'range') {
    const lo = numOf(th.min), hi = numOf(th.max)
    if (lo === null && hi === null) return 'ok'
    if (lo !== null && x < lo) return 'bad'
    if (hi !== null && x > hi) return 'bad'
    return 'ok'
  }
  const okB = numOf(th.ok)
  const warnB = numOf(th.warn)
  if (op === 'gte') {
    const okT = okB !== null ? okB : warnB
    const warnT = warnB !== null ? warnB : okT
    if (okT === null && warnT === null) return 'ok'
    if (okT === null || x >= okT) return 'ok'
    if (warnT !== null && x >= warnT) return 'warn'
    return 'bad'
  }
  // 默认 lte：越小越好；ok = 达标界，warn = 可容忍界
  const okT = okB !== null ? okB : warnB
  const warnT = warnB !== null ? warnB : okT
  if (okT === null && warnT === null) return 'ok'
  if (okT === null || x <= okT) return 'ok'
  if (warnT !== null && x <= warnT) return 'warn'
  return 'bad'
}

export function resolveVariable(variable, data = {}) {
  const src = (variable && variable.source) || {}
  const type = String(src.type || '').toLowerCase()
  const loc = src.locator != null ? String(src.locator) : (src.path != null ? String(src.path) : '')
  if (type === 'solver') {
    const sv = ((data.solverData || {}).solvers || {})[data.case] || {}
    return { value: getPath(sv, loc), from: 'solver:' + loc, live: true }
  }
  if (type === 'board') {
    const p = ((data.board || {}).projects || []).find((x) => x && x.case === data.case) || {}
    return { value: getPath(p, loc), from: 'board:' + loc, live: true }
  }
  if (type === 'mcp') {
    const mv = (data.mcpValues || {})[loc]
    if (mv && typeof mv === 'object') return { value: mv.value, unit: mv.unit, from: 'mcp:' + loc, live: true }
    return { value: mv !== undefined ? mv : undefined, from: 'mcp:' + loc, live: true }
  }
  if (type === 'csv') {
    // locator: "文件名:列名"（最新 Fluent run dir 里的 CSV，取最后一行；文件与列匹配不区分大小写）
    const parts = loc.split(':')
    const file = String(parts[0] || '').trim()
    const col = String(parts[1] || parts[0] || '').trim()
    const d = data.datasets || {}
    const csv = d.csv ? (d.csv[file] || Object.entries(d.csv).find(([k]) => k.toLowerCase() === file.toLowerCase())?.[1]) : null
    const row = csv && csv.last ? csv.last : null
    if (!row) return { value: undefined, from: 'csv:' + loc, live: true }
    const key = Object.keys(row).find((k) => k.toLowerCase() === col.toLowerCase())
    return { value: key === undefined ? undefined : row[key], from: 'csv:' + loc, live: true, row: key === undefined ? null : { column: key, at: csv.at || null } }
  }
  if (type === 'runjson') {
    const d = data.datasets || {}
    return { value: getPath(d.runjson || null, loc), from: 'runjson:' + loc, live: true }
  }
  if (type === 'manual' || type === 'static' || type === 'file') {
    const v = variable && variable.value
    const refV = variable && variable.reference && variable.reference.value
    const useV = v !== undefined && v !== null && v !== '' ? v : ((refV !== undefined && refV !== null && refV !== '') ? refV : undefined)
    return { value: useV, from: type + ':' + loc, live: false, static: true }
  }
  return { value: undefined, from: type || 'unknown', live: false }
}

// 评估一张变量表：返回 { watch（新对象，variables 带 value/status/updatedAt）, events }
export function evaluateWatch(watch, data = {}, nowIso) {
  const now = nowIso || new Date().toISOString()
  const variables = Array.isArray(watch && watch.variables) ? watch.variables : []
  const events = []
  const out = variables.map((v) => {
    const prevStatus = v && v.status
    const prevValue = v && v.value
    let value, status, from = ''
    try {
      const r = resolveVariable(v, data)
      value = r.value
      from = r.from || ''
      if (r.static) {
        status = (value === undefined || value === null || value === '') ? ((prevValue !== undefined && prevValue !== null && prevValue !== '') ? 'static' : 'missing') : 'static'
      } else {
        status = judgeStatus(v, value)
      }
    } catch { status = 'missing' }
    // live 源读到了空（例如 solver 从没跑过）→ missing
    if ((value === undefined || value === null) && status !== 'static') status = 'missing'
    const next = {
      ...v,
      value: value === undefined ? null : value,
      status,
      sourceResolved: from,
      updatedAt: status === 'missing' ? (v.updatedAt || null) : now,
    }
    if (prevStatus && prevStatus !== status) {
      let type = 'threshold'
      if (status === 'ok' && (prevStatus === 'warn' || prevStatus === 'bad' || prevStatus === 'missing')) type = 'recovered'
      else if (status === 'missing') type = 'missing'
      else if (status === 'static') type = 'static'
      events.push({ at: now, case: data.case || '', varId: v.id || v.name || '', type, from: prevStatus, to: status, value: next.value })
    }
    return next
  })
  return { watch: { ...(watch || {}), variables: out, updatedAt: now }, events }
}

// 状态指纹：看板里该线（门禁/预检/阶段/状态/求解器步与残差）+ 变量状态。变了就说明研判可能已过期。
export function computeFingerprint({ board, solverData, case: kase, watch } = {}) {
  const p = ((board || {}).projects || []).find((x) => x && x.case === kase) || {}
  const sv = ((solverData || {}).solvers || {})[kase] || {}
  const f = ((sv && sv.fluent) || (p.solver && p.solver.fluent) || {})
  const vars = ((watch && watch.variables) || []).map((v) => [v.id || v.name || '', v.status || '', v.value === null || v.value === undefined ? null : (typeof v.value === 'number' ? Number(v.value.toPrecision(6)) : v.value)])
  const obj = {
    gate: p.gate ? [p.gate.checks, p.gate.fail] : null,
    preflight: p.preflight ? [p.preflight.checks, p.preflight.fail] : null,
    stage: p.stage || '',
    completion: p.completion || '',
    state: String(p.state || '').slice(0, 240),
    solver: { active: f.active === true, stale: f.stale === true, step: f.step === undefined ? null : f.step, target: f.target === undefined ? null : f.target, runTag: f.runTag || '', r: f.residuals || null },
    vars,
  }
  return createHash('sha1').update(JSON.stringify(obj)).digest('hex').slice(0, 16)
}

// 展示用：挑 ≤max 个变量（bad/warn 优先，其次 progress，再其余）
const STATUS_RANK = { bad: 0, warn: 1, missing: 2, stale: 2, ok: 3, static: 4 }
export function chipsFromWatch(watch, max = 5) {
  const vars = Array.isArray(watch && watch.variables) ? watch.variables.slice() : []
  vars.sort((a, b) => {
    const ra = STATUS_RANK[a.status] === undefined ? 9 : STATUS_RANK[a.status]
    const rb = STATUS_RANK[b.status] === undefined ? 9 : STATUS_RANK[b.status]
    if (ra !== rb) return ra - rb
    const ka = a.kind === 'progress' ? 0 : (a.kind === 'health' ? 1 : 2)
    const kb = b.kind === 'progress' ? 0 : (b.kind === 'health' ? 1 : 2)
    return ka - kb
  })
  return vars.slice(0, max).map((v) => ({ id: v.id || v.name, name: v.name || v.id || '', value: v.value === undefined ? null : v.value, unit: v.unit || '', status: v.status || '', kind: v.kind || '' }))
}

// 有意义变化（F3 自动触发降噪）：只在阈值/状态恶化或恢复、gate.fail、stage、新 run 变化时触发；纯 ok→ok 数值/步数变化不触发。
export function meaningfulChange(prevWatch, nextWatch, events = [], boardDelta = {}) {
  const reasons = []
  const prevVars = Array.isArray(prevWatch && prevWatch.variables) ? prevWatch.variables : []
  const nextVars = Array.isArray(nextWatch && nextWatch.variables) ? nextWatch.variables : []
  const prevMap = {}
  for (const v of prevVars) if (v) prevMap[v.id || v.name || ''] = v
  const baseStatus = (boardDelta && boardDelta.watchStatuses && typeof boardDelta.watchStatuses === 'object') ? boardDelta.watchStatuses : null
  for (const nv of nextVars) {
    if (!nv) continue
    const id = nv.id || nv.name || ''
    const pv = prevMap[id]
    const fromS = baseStatus ? (baseStatus[id] || (pv && pv.status)) : (pv && pv.status)
    const toS = nv.status
    if (fromS && toS && fromS !== toS) {
      const toBad = toS === 'bad' || toS === 'warn' || (toS === 'missing' && fromS !== 'missing')
      const recovered = (fromS === 'bad' || fromS === 'warn' || fromS === 'missing') && toS === 'ok'
      if (toBad || recovered) reasons.push('var ' + id + ': ' + fromS + ' -> ' + toS + (recovered ? ' (recovered)' : ''))
    }
  }
  for (const ev of (Array.isArray(events) ? events : [])) {
    if (!ev || typeof ev !== 'object') continue
    if (['threshold', 'missing', 'recovered'].includes(ev.type) && !(ev.from === 'ok' && ev.to === 'ok')) {
      reasons.push('event ' + ev.type + (ev.varId ? ' ' + ev.varId : ''))
    }
  }
  const d = boardDelta || {}
  if (d.gateFailFrom !== undefined && d.gateFailTo !== undefined && Number(d.gateFailFrom) !== Number(d.gateFailTo)) {
    reasons.push('gate.fail: ' + d.gateFailFrom + ' -> ' + d.gateFailTo)
  }
  if (d.stageFrom !== undefined && d.stageTo !== undefined && d.stageTo !== '' && String(d.stageFrom) !== String(d.stageTo)) {
    reasons.push('stage: ' + d.stageFrom + ' -> ' + d.stageTo)
  }
  if (d.runTagFrom !== undefined && d.runTagTo !== undefined && d.runTagTo && String(d.runTagFrom) !== String(d.runTagTo)) {
    reasons.push('new run: ' + (d.runTagFrom || '') + ' -> ' + d.runTagTo)
  }
  return { meaningful: reasons.length > 0, reasons: [...new Set(reasons)].slice(0, 8) }
}
