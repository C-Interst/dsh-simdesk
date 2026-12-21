// briefs.js — 「决策详情」：每条路线 / 每个待决策事项的深入分析（题面、证据、推理链、选项、反方、翻转条件）。
// 数据表在 local-data.js（本机）；发布构建会把它替换成空表 stub。
// 结构：{ question, recommend, confidence, oneLine, facts:[{k,v,src}], reasoning:[...], options:[{label,cost,upside,downside,verdict}], counter:[...], flips:[...], physics, refs:[...] }
import { BRIEFS, DECISION_BRIEFS, ALIASES } from './local-data.js'
export { BRIEFS, DECISION_BRIEFS, ALIASES }

export function briefFor(caseName, title) {
  const c = BRIEFS[caseName]
  if (c && c[title]) return c[title]
  const al = ALIASES[caseName]
  if (al && al[title] && c && c[al[title]]) return c[al[title]]
  return null
}
export function decisionBrief(q) {
  return DECISION_BRIEFS[q] || null
}

// ---------- AI 生成 brief（新算例没有静态 brief 时用） ----------
export const BRIEF_SYSTEM_PROMPT = '你是 CFD/仿真复现的决策分析助手。只依据用户给的证据（不得编造数字、文件名或结论）。输出一个 JSON 对象（不要 markdown 代码块），字段：' +
  '{"question":"这条决策要回答什么","recommend":"一句话建议","confidence":"high|medium|low","oneLine":"一句话结论（≤80字）",' +
  '"facts":[{"k":"项","v":"值/事实","src":"出处（文件名或 gates.md 行）"}],' +
  '"reasoning":["推理链，3-5条，每条≤60字"],' +
  '"options":[{"label":"选项","cost":"代价","upside":"利","downside":"弊","verdict":"推荐|次选|不推荐|可选"}],' +
  '"counter":["反方证据/风险"],"flips":["什么会翻转这个判断"],"physics":"物理背景（为什么成立，可空字符串）",' +
  '"refs":["引用的文件路径"]}。' +
  '要求：facts 至少 3 条且每条带 src；evidence 里没有的数字不要写；拿不准的写"未核"；options 至少 2 个；reasoning 要体现因果，不是罗列。'

export function briefPrompt(payload) {
  return JSON.stringify(payload)
}

function extractJsonObject(text) {
  const s = String(text || '')
  // 从每个 '{' 位置都试一次（前置说明里带花括号也能找到后面的合法 JSON）
  let from = 0
  while (true) {
    const a = s.indexOf('{', from)
    if (a < 0) return null
    let depth = 0, inStr = false, esc = false, end = -1
    for (let i = a; i < s.length; i++) {
      const c = s[i]
      if (inStr) {
        if (esc) esc = false
        else if (c === '\\') esc = true
        else if (c === '"') inStr = false
        continue
      }
      if (c === '"') { inStr = true; continue }
      if (c === '{') depth++
      else if (c === '}') {
        depth--
        if (depth === 0) { end = i; break }
      }
    }
    if (end > a) {
      try {
        const o = JSON.parse(s.slice(a, end + 1))
        if (o && typeof o === 'object' && !Array.isArray(o) && (o.oneLine || o.reasoning || o.facts || o.options || o.question)) return o
      } catch { /* 这个 { 不成 JSON，继续找下一个 */ }
    }
    from = a + 1
  }
}

export function parseBrief(text) {
  const obj = extractJsonObject(text)
  if (!obj || typeof obj !== 'object') return null
  const str = (v) => (v == null ? '' : String(v)).slice(0, 600)
  const arr = (v) => (Array.isArray(v) ? v : [])
  const out = {
    question: str(obj.question),
    recommend: str(obj.recommend),
    confidence: ['high', 'medium', 'low'].includes(obj.confidence) ? obj.confidence : 'medium',
    oneLine: str(obj.oneLine),
    facts: arr(obj.facts).filter((f) => f && typeof f === 'object').slice(0, 8).map((f) => ({ k: str(f.k).slice(0, 120), v: str(f.v).slice(0, 300), src: str(f.src).slice(0, 240) })),
    reasoning: arr(obj.reasoning).map(str).slice(0, 8),
    options: arr(obj.options).filter((o) => o && typeof o === 'object').slice(0, 6).map((o) => ({ label: str(o.label).slice(0, 120), cost: str(o.cost).slice(0, 80), upside: str(o.upside).slice(0, 200), downside: str(o.downside).slice(0, 200), verdict: str(o.verdict).slice(0, 30) })),
    counter: arr(obj.counter).map(str).slice(0, 6),
    flips: arr(obj.flips).map(str).slice(0, 6),
    physics: str(obj.physics),
    refs: arr(obj.refs).map(str).slice(0, 8),
  }
  if (!out.oneLine && !out.reasoning.length && !out.facts.length && !out.options.length && !out.question) return null
  return out
}
