// advisor-verify.js — F1 引用真实性确定性核验（纯函数、零依赖，不读写修改 advice）。
// 只证明「文件存在 + 行号在范围内」，不证明该行内容语义支撑结论（语义审查归红队）。
// 手册 / 知识库 / 运行时数据源标 external / source（计入汇总 external），本地不能核的不算 unverified。

import { existsSync, statSync, readFileSync as fsReadFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'

const FILE_EXT_RE = /^(.*?\.(?:md|markdown|json|jsonl|csv|tsv|txt|log|py|js|mjs|cjs|html|css|yaml|yml|xml|toml|ini|cfg|conf|sh|bat|ps1|out|trn|dat|rst|tex))([\s\S]*)$/i
const MANUAL_RE = /手册|(?:^|[\s,，\[])[pP]\.\s*\d+|Users Guide/i
const KNOWLEDGE_RE = /讲义|知识库|chunk|教材/i
const SOURCE_PREFIX_RE = /^(?:board:|trn:|evaluate:|mcp:|run\.json(?:$|[:#])|看板摘要)/i
const MAX_ITEMS = 200
const MAX_RAW = 1000
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024
// 行数缓存（避免 state 每 2.5s 轮询反复 readFileSync 大 CSV/日志）：key = 绝对路径，记录 mtimeMs+size+lineCount，最多 64 个条目 FIFO
const LINE_CACHE = new Map()
const READER_IDS = new WeakMap()
let READER_SEQ = 0
function readerId(fn) { let id = READER_IDS.get(fn); if (!id) { id = String(++READER_SEQ); READER_IDS.set(fn, id) } return id }
export function _clearLineCache() { LINE_CACHE.clear() }

function collectRaw(advice) {
  const out = []
  const push = (x) => { if (typeof x !== 'string') return; const t = x.trim(); if (t && !out.includes(t)) out.push(t) }
  if (!advice || typeof advice !== 'object') return out
  for (const c of Array.isArray(advice.citations) ? advice.citations : []) push(c)
  for (const f of Array.isArray(advice.findings) ? advice.findings : []) for (const c of (f && Array.isArray(f.citations) ? f.citations : [])) push(c)
  for (const r of Array.isArray(advice.recommendations) ? advice.recommendations : []) for (const c of (r && Array.isArray(r.citations) ? r.citations : [])) push(c)
  for (const o of Array.isArray(advice.observations) ? advice.observations : []) if (o && typeof o.source === 'string') push(o.source)
  for (const c of Array.isArray(advice.taskCitations) ? advice.taskCitations : []) push(c)
  return out.slice(0, MAX_ITEMS)
}

function unwrap(s) {
  let t = s.trim()
  if (t.startsWith('`') && t.endsWith('`') && t.length > 1) t = t.slice(1, -1).trim()
  while (t.startsWith('[') && t.endsWith(']') && t.length > 2) {
    t = t.slice(1, -1).trim()
  }
  return t
}

// 解析行号表达式（168-173 / 10,15 / 14-31 / 2-3,8）
function parseLineSpec(spec) {
  const s = String(spec || '').trim()
  if (!/^[0-9,\-\s]+$/.test(s)) return { ok: false }
  const tokens = s.split(',').map((t) => t.trim()).filter(Boolean)
  if (!tokens.length) return { ok: false }
  const ranges = []
  for (const tok of tokens) {
    if (/^-\d+$/.test(tok)) return { ok: true, invalidLine: tok }
    const m = /^(\d+)\s*-\s*(\d+)$/.exec(tok)
    if (m) { ranges.push([Number(m[1]), Number(m[2])]); continue }
    if (/^\d+$/.test(tok)) { ranges.push([Number(tok), Number(tok)]); continue }
    return { ok: false }
  }
  return { ok: true, ranges }
}

function checkLineRanges(ranges, lineCount) {
  for (const [a, b] of ranges) {
    if (a < 1) return { ok: false, note: 'line ' + a + ' invalid' }
    if (b < a) return { ok: false, note: 'invalid range ' + a + '-' + b }
    if (b > lineCount) return { ok: false, note: 'lines out of range: ' + b + ' > ' + lineCount }
  }
  return { ok: true }
}

function getJsonPath(obj, pathSpec) {
  if (!obj || typeof obj !== 'object') return undefined
  const m = pathSpec.match(/^([A-Za-z_$][\w$]*)((?:\.[A-Za-z_$][\w$]*|\[\d+\])*)$/)
  if (!m) return undefined
  let cur = obj
  const rest = m[2]
  const tokens = rest ? (rest.match(/(?:\.([A-Za-z_$][\w$]*))|\[(\d+)\]/g) || []) : []
  for (const tok of tokens) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined
    if (tok[0] === '.') cur = cur[tok.slice(1)]
    else cur = cur[Number(tok.slice(1, -1))]
  }
  // 键存在即返回包装（值可以是 undefined 或 null 也算键存在，用 in 判断需要逐段检查）
  cur = obj
  cur = cur[m[1]]
  if (!(m[1] in obj)) return undefined
  for (const tok of tokens) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined
    const key = tok[0] === '.' ? tok.slice(1) : Number(tok.slice(1, -1))
    if (!(key in cur)) return undefined
    cur = cur[key]
  }
  return { exists: true, value: cur }
}

function isSafeRelPath(rel) {
  const p = String(rel || '').replace(/\\/g, '/')
  if (!p || p.startsWith('/') || /^[A-Za-z]:/.test(p)) return false
  return !p.split('/').some((seg) => seg === '..')
}

export function verifyAdviceCitations(advice, opts = {}) {
  const root = String(opts.root || '')
  const caseName = String(opts.caseName || '')
  const maxBytes = Number(opts.maxFileBytes || DEFAULT_MAX_BYTES)
  const readText = typeof opts.readFileSync === 'function' ? opts.readFileSync : (p) => fsReadFileSync(p, 'utf8')
  const items = []
  const runLineCountCache = {}
  const counts = { verified: 0, unverified: 0, external: 0, source: 0 }
  const add = (it) => {
    items.push(it)
    if (it.status === 'verified') counts.verified++
    else if (it.status === 'unverified') counts.unverified++
    else if (it.status === 'source') counts.source++
    else counts.external++
  }

  const findLocalFile = (rel) => {
    const norm = rel.replace(/\\/g, '/')
    if (!isSafeRelPath(norm)) return { unsafe: true }
    const bases = []
    if (root) bases.push({ base: root, prefix: '' })
    if (root && caseName && isSafeRelPath(caseName)) bases.push({ base: join(root, caseName), prefix: caseName.replace(/\\/g, '/') + '/' })
    for (const b of bases) {
      const abs = join(b.base, norm)
      const rootAbs = resolve(b.base) + sep
      if (!resolve(abs).startsWith(rootAbs) && resolve(abs) !== resolve(b.base)) continue
      try { if (existsSync(abs)) return { abs, relFile: b.prefix + norm } } catch {}
    }
    return null
  }

  const runPart = (raw, part, t) => {
    const outOne = []
    const add = (it) => outOne.push(it)
    if (SOURCE_PREFIX_RE.test(t) || t.includes('solverData') || t.includes('comsol_evaluate') || /^(?:mcp__|simdesk_)/.test(t)) {
      add({ raw: part, kind: 'source', status: 'source' }); return outOne
    }
    const fm = FILE_EXT_RE.exec(t)
    if (fm) {
      const relPath = fm[1].trim()
      const suffix = fm[2] || ''
      const found = findLocalFile(relPath)
      if (found && found.unsafe) { add({ raw: part, kind: 'file', status: 'unverified', note: 'unsafe path outside root' }); return outOne }
      if (!found) {
        add({ raw: part, kind: 'file', status: 'unverified', file: relPath, note: 'file not found' }); return outOne
      }
      const suffixTrim = suffix.trim()
      if (!suffixTrim) {
        add({ raw: part, kind: 'file', status: 'verified', file: found.relFile }); return outOne
      }
      if (suffixTrim.startsWith('§')) {
        add({ raw: part, kind: 'file', status: 'verified', file: found.relFile, note: 'section reference: file exists (section not line-checked)' }); return outOne
      }
      if (suffixTrim.startsWith(':') || suffixTrim.startsWith('：')) {
        const rawSpec = suffixTrim.slice(1).trim()
        // 行号前缀提取：只提取开头的数字/逗号/区间段，后续空白+括号/第..段/—备注记录到 note
        const prefixM = rawSpec.match(/^(-?\d[\d,\-\s]*?)\s*((?:[（(—–第])[^]*)?$/)
        if (prefixM) {
          const spec = prefixM[1].trim().replace(/[,\-\s]+$/, (m) => m.includes('-') || m.includes(',') ? m.trim() : '')
          // 严格交给 parseLineSpec：尾随逗号去掉，内部空格数字如 "1 2" 判非法
          const cleanSpec = spec.replace(/[,\s]+$/, '')
          const ls = parseLineSpec(cleanSpec)
          const extraNote = prefixM[0].length > prefixM[1].trim().length ? '备注：' + rawSpec.slice(prefixM[1].length).trim() : ''
          if (!ls.ok) { add({ raw: part, kind: 'file', status: 'unverified', file: found.relFile, note: 'invalid line expression: ' + cleanSpec }); return outOne }
          if (ls.invalidLine !== undefined) {
            add({ raw: part, kind: 'file', status: 'unverified', file: found.relFile, line: ls.invalidLine, note: 'line ' + ls.invalidLine + ' invalid' }); return outOne
          }
          try {
            const st = statSync(found.abs)
            if (st.size > maxBytes) { add({ raw: part, kind: 'file', status: 'unverified', file: found.relFile, line: cleanSpec, note: 'file too large' }); return outOne }
          } catch {}
          let lineCount = -1, cachedMtime = 0, stCached = null
          try { stCached = statSync(found.abs); cachedMtime = stCached.mtimeMs } catch {}
          const useCache = opts.cacheLineCounts !== false
          const cacheKey = found.abs + '|' + maxBytes + '|r' + readerId(readText)
          if (useCache) {
            const hit = LINE_CACHE.get(cacheKey)
            if (hit && hit.size === (stCached ? stCached.size : 0) && hit.mtimeMs === cachedMtime) lineCount = hit.lineCount
          }
          if (lineCount < 0 && runLineCountCache[found.abs] !== undefined) lineCount = runLineCountCache[found.abs]
          if (lineCount < 0) {
            let content
            try { content = String(readText(found.abs)) } catch {
              add({ raw: part, kind: 'file', status: 'unverified', file: found.relFile, line: cleanSpec, note: 'file unreadable' }); return outOne
            }
            if (content.length > maxBytes) { add({ raw: part, kind: 'file', status: 'unverified', file: found.relFile, line: cleanSpec, note: 'file too large' }); return outOne }
            const normLines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n')
            if (normLines.length > 1 && normLines[normLines.length - 1] === '') normLines.pop()
            lineCount = normLines.length
            runLineCountCache[found.abs] = lineCount
            if (useCache) {
              if (LINE_CACHE.size >= 64) LINE_CACHE.delete(LINE_CACHE.keys().next().value)
              LINE_CACHE.set(cacheKey, { size: stCached ? stCached.size : 0, mtimeMs: cachedMtime, lineCount })
            }
          }
          const chk = checkLineRanges(ls.ranges, lineCount)
          if (chk.ok) add({ raw: part, kind: 'file', status: 'verified', file: found.relFile, line: cleanSpec, ...(extraNote ? { note: extraNote } : {}) })
          else add({ raw: part, kind: 'file', status: 'unverified', file: found.relFile, line: cleanSpec, note: chk.note + (extraNote ? '（' + extraNote + '）' : '') })
          return outOne
        }
        // 非行号选择器：仅 .json 文件的合法点路径键（如 data.json:physics.models），且必须在 JSON 内真实存在该键
        if (/\.json$/i.test(relPath) && /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*|\[\d+\])*$/.test(rawSpec)) {
          try {
            const st = statSync(found.abs)
            if (st.size > maxBytes) { add({ raw: part, kind: 'file', status: 'unverified', file: found.relFile, note: 'file too large' }); return outOne }
            const parsed = JSON.parse(String(readText(found.abs)))
            if (getJsonPath(parsed, rawSpec)) {
              add({ raw: part, kind: 'file', status: 'verified', file: found.relFile, note: 'json key exists (line not checked)' })
            } else {
              add({ raw: part, kind: 'file', status: 'unverified', file: found.relFile, note: 'json key not found: ' + rawSpec })
            }
          } catch {
            add({ raw: part, kind: 'file', status: 'unverified', file: found.relFile, note: 'json unreadable/parse error' })
          }
          return outOne
        }
        add({ raw: part, kind: 'file', status: 'unverified', file: found.relFile, note: 'invalid line expression or unsupported selector: ' + rawSpec.slice(0, 60) })
        return outOne
      }
      // 其它后缀（.bak:99 / .md5:1 / 紧跟中文无冒号等）：一律判格式不符 unverified，不允许截断成 .md/.json 逃逸
      add({ raw: part, kind: 'file', status: 'unverified', file: found.relFile, note: 'unexpected text after filename (expected :line or §section)' }); return outOne
    }
    if (KNOWLEDGE_RE.test(t)) { add({ raw: part, kind: 'knowledge', status: 'external' }); return outOne }
    if (MANUAL_RE.test(t)) { add({ raw: part, kind: 'manual', status: 'external' }); return outOne }
    if (/^[\w.\-\u4e00-\u9fa5]+(?:[\\/][\w.\-\u4e00-\u9fa5]+)+$/.test(t)) {
      const found = findLocalFile(t)
      if (found && !found.unsafe) { add({ raw: part, kind: 'file', status: 'verified', file: found.relFile }); return outOne }
    }
    add({ raw: part, kind: 'unknown', status: 'unverified', note: 'unrecognized citation format' })
    return outOne
  }

  for (const rawTrimmed of collectRaw(advice)) {
    const raw = rawTrimmed.slice(0, MAX_RAW)
    const parts = raw.split(/[；;]/).map((x) => x.trim()).filter(Boolean)
    const results = []
    for (const part of parts) results.push(...runPart(raw, part, unwrap(part)))
    if (!results.length) results.push({ raw, kind: 'unknown', status: 'unverified', note: 'empty citation' })
    const bad = results.find((r) => r.status === 'unverified')
    const firstNonSource = results.find((r) => r.status !== 'source') || results[0]
    const primary = bad || firstNonSource
    const merged = { raw, kind: primary.kind, status: bad ? 'unverified' : (results.some((r) => r.status === 'verified') ? 'verified' : firstNonSource.status) }
    if (primary.file) merged.file = primary.file
    if (primary.line) merged.line = primary.line
    if (bad) merged.note = (bad.note || '') + (bad.raw && bad.raw !== raw ? '（子项 ' + bad.raw + '）' : '')
    else if (results.some((r) => r.note)) merged.note = [...new Set(results.map((r) => r.note).filter(Boolean))].join(' | ')
    add(merged)
  }

  return {
    at: opts.now || new Date().toISOString(),
    total: items.length,
    verified: counts.verified,
    unverified: counts.unverified,
    external: counts.external + counts.source,
    items,
  }
}
