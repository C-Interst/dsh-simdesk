// adv-mindmap.js — SIM-DESK 高级思维导图（纯函数 SVG）
// 无第三方依赖、无网络、无脚本；导出 esc(s) 与 svgMindmap(model, opts)。
// 颜色：结构/文字用 CSS 变量（带 fallback，深浅主题均可读），分支与状态用固定色板。

export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const FONT = "ui-sans-serif, 'Segoe UI', 'Microsoft YaHei', sans-serif"

const C = {
  surface: 'var(--bg-elev2, #17222d)',
  line: 'var(--line-soft, #223040)',
  fg: 'var(--fg, #d8dee9)',
  fgStrong: 'var(--fg-strong, #eef4fa)',
  muted: 'var(--muted, #7d93a8)',
  blue: '#3b82c4',
  sky: '#1f8fbf',
  teal: '#2b9c8c',
  purple: '#7a67d8',
  amber: '#c08a1e',
  rose: '#c0556a',
  grey: '#8a94a6',
}

const STATUS_COLORS = {
  ok: '#2f9e63',
  warn: '#c08a1e',
  bad: '#c0556a',
  missing: '#8a94a6',
  stale: '#8a94a6',
  static: '#8a94a6',
}

const SEV_COLORS = {
  critical: '#c0556a',
  major: '#c08a1e',
  minor: '#7d93a8',
  info: '#3b82c4',
}
const SEV_RANK = { critical: 3, major: 2, minor: 1, info: 0 }
const PRIO_COLORS = { P0: '#c0556a', P1: '#c08a1e', P2: '#8a94a6' }
const LAYERS = [
  ['L1', '设定合理性'],
  ['L2', '迭代收敛'],
  ['L3', '数值可信度'],
  ['L4', '物理合理性'],
  ['L5', '结论与行动'],
]

// ---------- 数值与文本工具 ----------

function isNum(v) {
  return typeof v === 'number' && Number.isFinite(v)
}

function toNum(v) {
  if (isNum(v)) return v
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v)
    if (Number.isFinite(n)) return n
  }
  return null
}

function r2(n) {
  if (!isNum(n)) return 0
  return Math.round(n * 100) / 100
}

// 数字格式化：<1e-3 或 >=1e6 用科学计数，否则保留 4 位有效；非数返回 '—'。
function fmtNum(v) {
  if (!isNum(v)) return '—'
  if (v === 0) return '0'
  const a = Math.abs(v)
  if (a >= 1e6 || a < 1e-3) {
    let out = v.toExponential(3)
    out = out
      .replace(/\.?0+e/, 'e')
      .replace(/e\+?(-?)0*(\d+)/, function (_m, sign, d) {
        return 'e' + (sign || '') + d
      })
    return out
  }
  return String(Number(v.toPrecision(4)))
}

function fmtValue(v, unit) {
  const u = (typeof unit === 'string' ? unit : unit == null ? '' : String(unit)).trim()
  let s
  if (v == null || v === '') s = '—'
  else if (typeof v === 'number') s = fmtNum(v)
  else if (typeof v === 'boolean') s = String(v)
  else if (typeof v === 'string') {
    const t = v.trim()
    const numeric = toNum(t)
    s = numeric != null && /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t) ? fmtNum(numeric) : t
    if (s === '') s = '—'
  } else s = '—'
  return u ? s + ' ' + u : s
}

function safeStr(v) {
  if (v == null) return ''
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''
  if (typeof v === 'boolean') return String(v)
  if (typeof v !== 'string') return ''
  return v.replace(/\b(undefined|NaN|Infinity)\b/g, '—')
}

function asObj(v) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
}

function asArr(v) {
  return Array.isArray(v) ? v : []
}

// 中文字符计 1，拉丁字符按 0.58 计。
function charWeight(ch) {
  const cp = ch.codePointAt(0)
  return cp >= 0x2e80 ? 1 : 0.58
}

function textW(s, fs) {
  let w = 0
  for (const ch of String(s == null ? '' : s)) w += charWeight(ch)
  return w * fs
}

function cutChars(s, maxChars) {
  const arr = Array.from(String(s == null ? '' : s))
  if (arr.length <= maxChars) return arr.join('')
  if (maxChars <= 1) return arr.slice(0, Math.max(0, maxChars)).join('')
  return arr.slice(0, maxChars - 1).join('') + '…'
}

// 先按字符数截断，再按估算宽度截断；截断时以 … 结尾。
function fitText(s, maxW, fs, maxChars) {
  let t = cutChars(s, maxChars)
  if (textW(t, fs) <= maxW) return t
  const arr = Array.from(t)
  if (arr.length && arr[arr.length - 1] === '…') arr.pop()
  while (arr.length > 0 && textW(arr.join('') + '…', fs) > maxW) arr.pop()
  return arr.join('') + '…'
}

// ---------- 布局常量 ----------

const W = 1240
const PAD_TOP = 26
const FOOTER_H = 64
const CX = W / 2
const CHILD_H = 28
const CHILD_GAP = 7
const BRANCH_H = 32
const BRANCH_GAP = 16
const CHILD_FS = 11.5
const MAX_CHILD_W = 300
const MAX_BRANCH_W = 150
const CHILD_PAD_L = 12
const CHILD_PAD_R = 10
const DOT_SPACE = 11
const LEFT_CHILD_RIGHT = 320 // 左侧子节点右对齐位置
const RIGHT_CHILD_LEFT = 920 // 右侧子节点左对齐位置
const LEFT_BRANCH_CX = 400
const RIGHT_BRANCH_CX = 840

const CAPTION_DEFAULT = 'AI 参谋 · 思维导图（由任务卡/变量表/研判结构化数据确定性生成）'

function curvePath(sx, sy, ex, ey) {
  const dx = ex - sx
  const c1x = sx + dx * 0.45
  const c2x = ex - dx * 0.45
  return (
    'M' + r2(sx) + ' ' + r2(sy) +
    ' C' + r2(c1x) + ' ' + r2(sy) + ' ' + r2(c2x) + ' ' + r2(ey) + ' ' + r2(ex) + ' ' + r2(ey)
  )
}

// 计算子节点最终文本与宽度
function sizeKid(kid) {
  const avail = MAX_CHILD_W - CHILD_PAD_L - CHILD_PAD_R - (kid.dot ? DOT_SPACE : 0)
  if (kid.kind === 'var') {
    const name = safeStr(kid.name).trim() || '未命名'
    const value = safeStr(kid.value).trim()
    const full = value ? name + ' ' + value : name
    if (textW(full, CHILD_FS) <= avail) {
      kid.nameText = name
      kid.valueText = value
      kid.text = full
      kid.w = Math.min(MAX_CHILD_W, Math.max(60, CHILD_PAD_L + DOT_SPACE + textW(full, CHILD_FS) + CHILD_PAD_R))
    } else {
      kid.nameText = fitText(full, avail, CHILD_FS, 30)
      kid.valueText = ''
      kid.text = kid.nameText
      kid.w = Math.min(MAX_CHILD_W, Math.max(60, CHILD_PAD_L + DOT_SPACE + textW(kid.text, CHILD_FS) + CHILD_PAD_R))
    }
    return kid
  }
  if (kid.kind === 'metric') {
    const name = safeStr(kid.name).trim() || '未命名'
    const value = safeStr(kid.value).trim()
    const target = safeStr(kid.target).trim()
    const base = value ? name + '  ' + value : name
    let text = base
    if (target) {
      const withTarget = base + '（目标 ' + target + '）'
      if (textW(withTarget, CHILD_FS) <= avail) text = withTarget
      else {
        const room = avail - textW(base + '（目标 ）', CHILD_FS)
        text = room >= 16 ? base + '（目标 ' + fitText(target, room, CHILD_FS, 14) + '）' : base
      }
    }
    if (textW(text, CHILD_FS) > avail) text = fitText(text, avail, CHILD_FS, 44)
    kid.text = text
    kid.w = Math.min(MAX_CHILD_W, Math.max(60, CHILD_PAD_L + DOT_SPACE + textW(text, CHILD_FS) + CHILD_PAD_R))
    return kid
  }
  const label = safeStr(kid.label || '')
  const main = safeStr(kid.main || '')
  const room = Math.max(24, avail - textW(label, CHILD_FS))
  const body = fitText(main, room, CHILD_FS, kid.maxChars || 34)
  kid.text = label + body
  kid.w = Math.min(
    MAX_CHILD_W,
    Math.max(54, CHILD_PAD_L + (kid.dot ? DOT_SPACE : 0) + textW(kid.text, CHILD_FS) + CHILD_PAD_R)
  )
  return kid
}

// ---------- 主函数 ----------

export function svgMindmap(model, opts = {}) {
  const m = asObj(model)
  const o = asObj(opts)

  const mainTitle = safeStr(o.title).trim() || safeStr(m.case).trim() || '未命名算例'
  const subtitle = safeStr(m.title).trim() || 'AI 参谋'
  const verdict = asObj(m.verdict)
  const confRaw = safeStr(verdict.confidence).trim().toLowerCase()
  const confLabel = confRaw === 'high' ? '高' : confRaw === 'medium' ? '中' : confRaw === 'low' ? '低' : '未标注'
  const confText = '置信度 ' + confLabel
  const summaryRaw = safeStr(verdict.summary).trim()

  // ---- 分支 1：任务目标 ----
  const task = asObj(m.task)
  const tKids = []
  const goal = safeStr(task.goal).trim()
  if (goal) tKids.push(sizeKid({ kind: 'text', label: '目标：', main: goal, maxChars: 34, dot: null, bar: C.blue }))
  for (const d of asArr(task.doneCriteria).slice(0, 2)) {
    const txt = typeof d === 'object' && d ? safeStr(d.text).trim() : safeStr(d).trim()
    if (txt) tKids.push(sizeKid({ kind: 'text', label: '验收：', main: txt, maxChars: 30, dot: '#2f9e63', bar: C.blue }))
  }
  for (const it of asArr(task.knownIssues).slice(0, 2)) {
    const obj = asObj(it)
    const what = safeStr(obj.what).trim() || safeStr(it).trim()
    if (!what) continue
    const sev = safeStr(obj.severity).trim().toLowerCase()
    const sevColor = SEV_COLORS[sev] || SEV_COLORS.minor
    tKids.push(sizeKid({ kind: 'text', label: '风险：', main: what, maxChars: 30, dot: sevColor, bar: sevColor }))
  }

  // ---- 分支 2：关键变量 ----
  const vKids = []
  for (const raw of asArr(asObj(m.watch).variables).slice(0, 6)) {
    const v = typeof raw === 'string' ? { name: raw } : asObj(raw)
    const st = safeStr(v.status).trim().toLowerCase()
    const dot = STATUS_COLORS[st] || C.grey
    const name = safeStr(v.name).trim() || '未命名'
    const value = fmtValue(v.value, v.unit)
    vKids.push(sizeKid({ kind: 'var', name, value, dot, bar: C.teal }))
  }

  // ---- 分支 2b：关键数字 ----
  const kKids = []
  for (const raw of asArr(m.keyMetrics).slice(0, 4)) {
    if (typeof raw !== 'string' && (!raw || typeof raw !== 'object')) continue
    const k = typeof raw === 'string' ? { name: raw } : asObj(raw)
    const name = safeStr(k.name).trim() || '未命名'
    const st = safeStr(k.status).trim().toLowerCase()
    const color = STATUS_COLORS[st] || C.grey
    const value = fmtValue(k.value, k.unit)
    let target = ''
    if (k.target != null && k.target !== '') {
      target = typeof k.target === 'number' ? fmtNum(k.target) : safeStr(k.target).trim()
    }
    if (name === '未命名' && value === '—' && !target) continue
    kKids.push(sizeKid({ kind: 'metric', name, value, target, dot: color, bar: color }))
  }

  // ---- 分支 3：分析层 ----
  const advice = asObj(m.advice)
  const findings = asArr(advice.findings).filter(function (f) {
    return f && typeof f === 'object'
  })
  const aKids = []
  for (const pair of LAYERS) {
    const lid = pair[0]
    const lname = pair[1]
    const group = findings.filter(function (f) {
      return safeStr(f.layer).trim().toUpperCase() === lid
    })
    if (!group.length) continue
    aKids.push(
      sizeKid({
        kind: 'text',
        label: '',
        main: lid + ' ' + lname + ' · ' + group.length + ' 项',
        maxChars: 40,
        dot: C.purple,
        bar: C.purple,
        bold: true,
      })
    )
    let worst = group[0]
    let worstRank = SEV_RANK[safeStr(worst.severity).trim().toLowerCase()] || 0
    for (const f of group) {
      const rk = SEV_RANK[safeStr(f.severity).trim().toLowerCase()] || 0
      if (rk > worstRank) {
        worst = f
        worstRank = rk
      }
    }
    const title = safeStr(worst.title).trim() || safeStr(worst.what).trim() || '未命名发现'
    const sev = safeStr(worst.severity).trim().toLowerCase()
    const sevColor = SEV_COLORS[sev] || SEV_COLORS.minor
    aKids.push(sizeKid({ kind: 'text', label: '· ', main: title, maxChars: 20, dot: sevColor, bar: sevColor }))
  }

  // ---- 分支 4：建议 ----
  const rKids = []
  for (const raw of asArr(advice.recommendations).slice(0, 4)) {
    const r = asObj(raw)
    const action = safeStr(r.action).trim() || (typeof raw === 'string' ? safeStr(raw).trim() : '')
    if (!action) continue
    const p = safeStr(r.priority).trim().toUpperCase()
    const prio = p === 'P0' || p === 'P1' || p === 'P2' ? p : 'P2'
    rKids.push(
      sizeKid({
        kind: 'text',
        label: '[' + prio + '] ',
        main: action,
        maxChars: 26,
        dot: PRIO_COLORS[prio],
        bar: C.amber,
      })
    )
  }

  // ---- 分支 5：局限 ----
  const limKids = []
  for (const raw of asArr(advice.limitations).slice(0, 2)) {
    const txt = typeof raw === 'string' ? safeStr(raw).trim() : safeStr(asObj(raw).text).trim() || safeStr(raw).trim()
    if (txt) limKids.push(sizeKid({ kind: 'text', label: '', main: txt, maxChars: 26, dot: null, bar: C.rose }))
  }

  let branches = [
    { key: 'task', name: '任务目标', color: C.blue, kids: tKids },
    { key: 'vars', name: '关键变量', color: C.teal, kids: vKids },
    { key: 'metrics', name: '关键数字', color: C.sky, kids: kKids },
    { key: 'layers', name: '分析层', color: C.purple, kids: aKids },
    { key: 'recs', name: '建议', color: C.amber, kids: rKids },
    { key: 'limits', name: '局限', color: C.rose, kids: limKids },
  ].filter(function (b) {
    return b.kids.length > 0
  })

  // ---- 根节点尺寸 ----
  const summaryFull = summaryRaw ? '结论：' + summaryRaw : ''
  const rootW = Math.min(
    240,
    Math.max(
      190,
      Math.max(
        textW(mainTitle, 16),
        textW(subtitle, 11),
        textW(confText, 10),
        textW(summaryFull, 10)
      ) + 30
    )
  )
  const rootInner = rootW - 28
  const rootMain = fitText(mainTitle, rootInner, 16, 26)
  const rootSub = fitText(subtitle, rootInner, 11, 36)
  const summaryRoom = Math.max(60, rootInner - textW('结论：', 10))
  const rootSummary = summaryRaw ? '结论：' + fitText(summaryRaw, summaryRoom, 10, 40) : ''
  const rootH = rootSummary ? 92 : 74

  // ---- 左右平衡（按叶子块高度贪心） ----
  branches.forEach(function (b, i) {
    b.idx = i
    b.kidsH = b.kids.length * CHILD_H + Math.max(0, b.kids.length - 1) * CHILD_GAP
    b.blockH = Math.max(BRANCH_H, b.kidsH)
  })
  const sorted = branches
    .slice()
    .sort(function (x, y) {
      return y.blockH - x.blockH || x.idx - y.idx
    })
  let lTot = 0
  let rTot = 0
  let lN = 0
  let rN = 0
  const eff = function (tot, n) {
    return tot + (n > 0 ? n * BRANCH_GAP : 0)
  }
  for (const b of sorted) {
    if (eff(lTot, lN) <= eff(rTot, rN)) {
      b.side = 'left'
      lTot += b.blockH
      lN++
    } else {
      b.side = 'right'
      rTot += b.blockH
      rN++
    }
  }
  const leftBranches = branches.filter(function (b) {
    return b.side === 'left'
  })
  const rightBranches = branches.filter(function (b) {
    return b.side === 'right'
  })
  const totalL = lTot + Math.max(0, lN - 1) * BRANCH_GAP
  const totalR = rTot + Math.max(0, rN - 1) * BRANCH_GAP

  const noData = branches.length === 0
  const contentH = Math.max(rootH, totalL, totalR, noData ? rootH + 56 : 0)
  const H = Math.round(Math.max(620, PAD_TOP + contentH + FOOTER_H))
  const cy = PAD_TOP + contentH / 2
  const rootX = CX - rootW / 2
  const rootY = cy - rootH / 2

  // ---- 几何定位 ----
  function placeSide(list, total, side) {
    let y = cy - total / 2
    for (const b of list) {
      b.blockTop = y
      b.bcy = y + b.blockH / 2
      b.nameText = fitText(b.name, MAX_BRANCH_W - 30, 12.5, 10)
      b.w = Math.min(MAX_BRANCH_W, Math.max(72, textW(b.nameText, 12.5) + 32))
      const bcx = side === 'left' ? LEFT_BRANCH_CX : RIGHT_BRANCH_CX
      b.x = bcx - b.w / 2
      b.y = b.bcy - BRANCH_H / 2
      const kTop = b.blockTop + (b.blockH - b.kidsH) / 2
      b.kids.forEach(function (k, i) {
        k.y = kTop + i * (CHILD_H + CHILD_GAP)
        k.x = side === 'left' ? LEFT_CHILD_RIGHT - k.w : RIGHT_CHILD_LEFT
        k.bcy = k.y + CHILD_H / 2
      })
      y += b.blockH + BRANCH_GAP
    }
  }
  placeSide(leftBranches, totalL, 'left')
  placeSide(rightBranches, totalR, 'right')

  // ---- 拼装 SVG ----
  const parts = []
  let idPrefix = safeStr(o.id).trim()
  if (!/^[A-Za-z][\w-]*$/.test(idPrefix)) idPrefix = 'am'
  const gid = idPrefix + '-root-grad'
  const glowId = idPrefix + '-root-glow'
  const dotsId = idPrefix + '-dots'

  const aria = '思维导图 · ' + mainTitle
  parts.push(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W +
      '" height="' + H + '" role="img" aria-label="' + esc(aria) + '" font-family="' + FONT + '">'
  )
  parts.push('<defs>')
  parts.push(
    '<linearGradient id="' + gid + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1f5fa8"/><stop offset="1" stop-color="#3d8bd9"/></linearGradient>'
  )
  parts.push(
    '<radialGradient id="' + glowId + '" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#3d8bd9" stop-opacity="0.28"/><stop offset="1" stop-color="#3d8bd9" stop-opacity="0"/></radialGradient>'
  )
  parts.push(
    '<pattern id="' + dotsId + '" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="var(--line, #223040)" opacity="0.25"/></pattern>'
  )
  parts.push('</defs>')
  parts.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="url(#' + dotsId + ')"/>')

  // 光晕
  parts.push(
    '<ellipse cx="' + r2(CX) + '" cy="' + r2(cy) + '" rx="250" ry="132" fill="url(#' + glowId + ')"/>'
  )

  // 连线（先画线，节点覆盖其上）
  const edges = []
  for (const b of branches) {
    const dir = b.side === 'left' ? -1 : 1
    const sx = CX + dir * (rootW / 2)
    const sy = cy
    const ex = b.side === 'left' ? b.x + b.w : b.x
    const ey = b.bcy
    edges.push(
      '<path d="' + curvePath(sx, sy, ex, ey) + '" fill="none" stroke="' + b.color +
        '" stroke-width="2.2" stroke-opacity="0.7" stroke-linecap="round"/>'
    )
    for (const k of b.kids) {
      const bx = b.side === 'left' ? b.x : b.x + b.w
      const by = b.bcy
      const kx = b.side === 'left' ? k.x + k.w : k.x
      const ky = k.bcy
      edges.push(
        '<path d="' + curvePath(bx, by, kx, ky) + '" fill="none" stroke="' + b.color +
          '" stroke-width="1.4" stroke-opacity="0.5" stroke-linecap="round"/>'
      )
    }
  }
  parts.push('<g class="am-edges">' + edges.join('') + '</g>')

  // 分支 + 子节点
  const nodeParts = []
  for (const b of branches) {
    nodeParts.push(
      '<rect x="' + r2(b.x) + '" y="' + r2(b.y) + '" width="' + r2(b.w) + '" height="' + BRANCH_H +
        '" rx="16" fill="' + b.color + '" fill-opacity="0.14" stroke="' + b.color +
        '" stroke-opacity="0.6" stroke-width="1"/>'
    )
    nodeParts.push(
      '<rect x="' + r2(b.x) + '" y="' + r2(b.y + 5) + '" width="4" height="' + (BRANCH_H - 10) +
        '" rx="2" fill="' + b.color + '"/>'
    )
    nodeParts.push(
      '<text x="' + r2(b.x + b.w / 2) + '" y="' + r2(b.y + 21) + '" font-size="12.5" font-weight="600" fill="' +
        C.fgStrong + '" text-anchor="middle">' + esc(b.nameText) + '</text>'
    )
    for (const k of b.kids) {
      nodeParts.push(
        '<rect x="' + r2(k.x) + '" y="' + r2(k.y) + '" width="' + r2(k.w) + '" height="' + CHILD_H +
          '" rx="6" fill="' + C.surface + '" stroke="' + C.line + '" stroke-width="1"/>'
      )
      nodeParts.push(
        '<rect x="' + r2(k.x) + '" y="' + r2(k.y + 4) + '" width="3" height="' + (CHILD_H - 8) +
          '" rx="1.5" fill="' + k.bar + '"/>'
      )
      const textX = k.x + CHILD_PAD_L + (k.dot ? DOT_SPACE : 0)
      if (k.dot) {
        nodeParts.push(
          '<circle cx="' + r2(k.x + 12) + '" cy="' + r2(k.bcy) + '" r="3" fill="' + k.dot + '"/>'
        )
      }
      if (k.kind === 'var' && k.valueText) {
        nodeParts.push(
          '<text x="' + r2(textX) + '" y="' + r2(k.y + 18) + '" font-size="' + CHILD_FS + '" fill="' + C.fg + '">' +
            esc(k.nameText) + ' <tspan fill="' + C.muted + '">' + esc(k.valueText) + '</tspan></text>'
        )
      } else {
        nodeParts.push(
          '<text x="' + r2(textX) + '" y="' + r2(k.y + 18) + '" font-size="' + CHILD_FS + '"' +
            (k.bold ? ' font-weight="600"' : '') + ' fill="' + C.fg + '">' + esc(k.text) + '</text>'
        )
      }
    }
  }

  // 根节点
  nodeParts.push(
    '<rect x="' + r2(rootX) + '" y="' + r2(rootY) + '" width="' + r2(rootW) + '" height="' + rootH +
      '" rx="16" fill="url(#' + gid + ')"/>'
  )
  nodeParts.push(
    '<rect x="' + r2(rootX + 0.5) + '" y="' + r2(rootY + 0.5) + '" width="' + r2(rootW - 1) + '" height="' + (rootH - 1) +
      '" rx="15.5" fill="none" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1"/>'
  )
  nodeParts.push(
    '<text x="' + r2(CX) + '" y="' + r2(rootY + 30) + '" font-size="16" font-weight="700" fill="#ffffff" text-anchor="middle">' +
      esc(rootMain) + '</text>'
  )
  nodeParts.push(
    '<text x="' + r2(CX) + '" y="' + r2(rootY + 48) + '" font-size="11" fill="#e6f0fb" fill-opacity="0.92" text-anchor="middle">' +
      esc(rootSub) + '</text>'
  )
  nodeParts.push(
    '<text x="' + r2(CX) + '" y="' + r2(rootY + 64) + '" font-size="10" fill="#d6e6f7" fill-opacity="0.88" text-anchor="middle">' +
      esc(confText) + '</text>'
  )
  if (rootSummary) {
    nodeParts.push(
      '<text x="' + r2(CX) + '" y="' + r2(rootY + 80) + '" font-size="10" fill="#eaf3fc" fill-opacity="0.92" text-anchor="middle">' +
        esc(rootSummary) + '</text>'
    )
  }

  // 无数据提示
  if (noData) {
    const py = cy + rootH / 2 + 28
    nodeParts.push(
      '<rect x="' + r2(CX - 62) + '" y="' + r2(py) + '" width="124" height="28" rx="14" fill="' + C.surface +
        '" stroke="' + C.line + '" stroke-width="1"/>'
    )
    nodeParts.push(
      '<text x="' + r2(CX) + '" y="' + r2(py + 18) + '" font-size="11.5" fill="' + C.muted + '" text-anchor="middle">暂无数据</text>'
    )
  }
  parts.push('<g class="am-nodes">' + nodeParts.join('') + '</g>')

  // ---- 图例 ----
  const legendItems = [
    { label: '状态' },
    { text: 'ok', color: STATUS_COLORS.ok },
    { text: 'warn', color: STATUS_COLORS.warn },
    { text: 'bad', color: STATUS_COLORS.bad },
    { text: '未测', color: STATUS_COLORS.missing },
    { label: '严重度' },
    { text: 'critical', color: SEV_COLORS.critical },
    { text: 'major', color: SEV_COLORS.major },
    { text: 'minor', color: SEV_COLORS.minor },
    { text: 'info', color: SEV_COLORS.info },
  ]
  const legendW = legendItems.reduce(function (acc, it) {
    return acc + (it.label ? textW(it.label, 10) + 10 : 14 + textW(it.text, 10) + 10)
  }, 0)
  let lx = (W - legendW) / 2
  const legendY = H - 40
  for (const it of legendItems) {
    if (it.label) {
      parts.push(
        '<text x="' + r2(lx) + '" y="' + r2(legendY) + '" font-size="10" fill="' + C.muted + '" fill-opacity="0.9">' +
          esc(it.label) + '</text>'
      )
      lx += textW(it.label, 10) + 10
    } else {
      parts.push(
        '<circle cx="' + r2(lx + 3) + '" cy="' + r2(legendY - 3.5) + '" r="3" fill="' + it.color + '"/>'
      )
      parts.push(
        '<text x="' + r2(lx + 10) + '" y="' + r2(legendY) + '" font-size="10" fill="' + C.fg + '">' + esc(it.text) + '</text>'
      )
      lx += 14 + textW(it.text, 10) + 10
    }
  }

  // ---- caption 与生成时间 ----
  const caption = safeStr(o.caption).trim() || CAPTION_DEFAULT
  const capY = H - 16
  parts.push(
    '<text x="24" y="' + r2(capY) + '" font-size="10" fill="' + C.muted + '">' + esc(fitText(caption, W - 260, 10, 90)) + '</text>'
  )
  const gen = safeStr(o.generatedAt).trim()
  if (gen) {
    parts.push(
      '<text x="' + (W - 24) + '" y="' + r2(capY) + '" font-size="10" fill="' + C.muted + '" text-anchor="end">生成于 ' +
        esc(fitText(gen, 220, 10, 40)) + '</text>'
    )
  }

  parts.push('</svg>')
  return parts.join('')
}

export default { esc, svgMindmap }
