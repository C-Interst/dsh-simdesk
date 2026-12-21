// suggest.js — 「AI 提示 · 可能的下一步路线 + 理论基础」。
// 内置路线来自 local-data.js（本机；发布构建替换为空表），理论路径来自知识库讲义（见 theoryRoot）；
// 不在插件里编造：理论库没有的直接写「理论库未覆盖」。
import { readdirSync, statSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
// 理论库快照随插件打包（knowledge/20_精炼讲义 + 30_速查卡，约 0.4 MB）：
// 另有外部理论库时用环境变量 SIMDESK_THEORY_ROOT（或插件 config.theoryRoot）指过去；都没有就用插件自带快照。
export const BUNDLED_THEORY = join(HERE, 'knowledge')
export const THEORY_ROOT = process.env.SIMDESK_THEORY_ROOT || ''
import { CURATED } from './local-data.js'
export { CURATED }

export function curatedFor(caseName) {
  const c = CURATED[caseName]
  if (!c) return { note: '', routes: [] }
  return JSON.parse(JSON.stringify(c))
}

export function theoryIndex(root = null) {
  // 显式给了 root（config.theoryRoot）但里面没有讲义时，回退到插件自带快照（不让理论库整个消失）
  const roots = (root ? [root, BUNDLED_THEORY] : [THEORY_ROOT, BUNDLED_THEORY]).filter(Boolean)
  const out = []
  for (const r of roots) {
    try {
      const tmp = []
      for (const sub of ['20_精炼讲义', '30_速查卡']) {
        const dir = join(r, sub)
        const walk = (d) => {
          for (const name of readdirSync(d)) {
            const p = join(d, name)
            const st = statSync(p)
            if (st.isDirectory()) walk(p)
            else if (name.endsWith('.md')) tmp.push(relative(r, p).replace(/\\/g, '/'))
          }
        }
        walk(dir)
      }
      if (tmp.length) return tmp
    } catch { /* 这个根不可用就试下一个 */ }
  }
  return out
}

export const ROUTE_SYSTEM_PROMPT = '你是 CFD/仿真复现线的技术路线分析助手。仅依据所给事实（不得编造）为该复现线提出 2-3 条后续工作路线。只输出 JSON：{"routes":[{"title":"≤20字","summary":"≤80字","steps":["≤5条，每条≤30字"],"cost":"≤20字","status":"candidate|blocked|open|dead","statusLabel":"可开展|待决策|未闭合|已排除|已归档","theory":[{"name":"讲义标题","ref":"讲义相对路径"}],"evidence":["≤2条"]}]}。statusLabel 必须使用上述五个学术化标签之一，不得使用口语（如“可做”“拍板”“判死”“踩线”）。theory 的 name 只能取自所给 theoryIndex 中的讲义标题，ref 使用其相对路径；无覆盖时 name 写“理论库未覆盖”、ref 留空。不要写代码，不要承诺结果。'

export function promptFor(input) {
  const caseName = input.caseName || input.case || ''
  const project = input.project || null
  const decisions = input.decisions || []
  const dead = input.dead || []
  const curated = input.curated || { routes: [] }
  const theory = input.theory || []
  const payload = {
    case: caseName,
    paper: project ? project.paper : '',
    state: project ? project.state : '',
    next: project ? project.next : '',
    gate: project ? project.gate : null,
    preflight: project ? project.preflight : null,
    completion: project ? project.completion : '',
    decisions: (decisions || []).map((d) => ({ q: d.q, blocks: d.blocks, options: d.options, recommend: d.recommend })),
    dead: (dead || []).map((d) => ({ what: d.what, why: d.why })).slice(0, 20),
    curated: (curated.routes || []).map((r) => ({ title: r.title, summary: r.summary, status: r.status, theory: r.theory })),
    theoryIndex: theory.slice(0, 60),
  }
  return JSON.stringify(payload)
}

function extractRouteObjects(text) {
  // 容错：从文本里逐字符扫描，收集 "routes" 数组内每个完整的 {...} 对象。
  // 模型偶发截断时，至少保住前面完整的几条。
  const s = String(text)
  const key = s.search(/"?routes"?\s*:\s*\[/)
  let i = key >= 0 ? s.indexOf('[', key) : s.indexOf('[')
  if (i < 0) return []
  const out = []
  let depth = 0, inStr = false, esc = false, start = -1
  for (let k = i; k < s.length; k++) {
    const c = s[k]
    if (inStr) {
      if (esc) esc = false
      else if (c === '\\') esc = true
      else if (c === '"') inStr = false
      continue
    }
    if (c === '"') { inStr = true; continue }
    if (c === '{') { if (depth === 0) start = k; depth++ }
    else if (c === '}') {
      depth--
      if (depth === 0 && start >= 0) {
        try { out.push(JSON.parse(s.slice(start, k + 1))) } catch { /* 丢弃坏对象 */ }
        start = -1
      }
    } else if (c === ']' && depth === 0) break
  }
  return out
}

export function parseRoutes(text) {
  const s = String(text || '')
  const str = (v) => (v == null ? '' : String(v)).slice(0, 600)
  let arr = null
  try {
    const a = s.indexOf('{'); const b = s.lastIndexOf('}')
    if (a >= 0 && b > a) {
      const data = JSON.parse(s.slice(a, b + 1))
      arr = Array.isArray(data) ? data : data.routes
    }
  } catch { arr = null }
  if (!Array.isArray(arr)) arr = extractRouteObjects(s)
  if (!Array.isArray(arr)) arr = []
  const out = arr.filter((r) => r && typeof r === 'object').slice(0, 5).map((r) => ({
    title: str(r.title).slice(0, 120),
    summary: str(r.summary),
    steps: Array.isArray(r.steps) ? r.steps.map(str).slice(0, 8) : [],
    cost: str(r.cost).slice(0, 120),
    status: str(r.status || 'candidate').slice(0, 30),
    statusLabel: str(r.statusLabel || r.status || 'candidate').slice(0, 30),
    theory: Array.isArray(r.theory) ? r.theory.map((th) => ({ name: str(th && th.name).slice(0, 120), ref: str(th && th.ref).slice(0, 240) })).slice(0, 4) : [],
    evidence: Array.isArray(r.evidence) ? r.evidence.map(str).slice(0, 4) : [],
  })).filter((r) => r.title)
  // 解析为零条路线 = 模型输出坏了：抛错（之前的实现静默返回 []，会把上一轮好结果覆盖掉）
  if (!out.length) throw new Error('模型没有返回可解析的路线 JSON（收到 ' + s.length + ' 字）')
  return out
}