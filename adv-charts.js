// adv-charts.js — SIM-DESK 纯函数 SVG 图表模块
// 无第三方依赖、无网络、无脚本；所有函数返回完整的 <svg ...>...</svg> 字符串。
// 颜色优先使用 CSS 变量并带 fallback，深浅主题均可读。

const FONT = "ui-sans-serif, 'Segoe UI', 'Microsoft YaHei', sans-serif"

const C = {
  accent: 'var(--accent, #4f8fd0)',
  ok: 'var(--ok, #2f9e63)',
  warn: 'var(--warn, #d79a1e)',
  bad: 'var(--bad, #d64545)',
  muted: 'var(--muted, #8a8f98)',
  text: 'var(--text, #1f2328)',
  grid: 'var(--border, #d8dce3)',
  surface: 'var(--surface, #ffffff)',
  onStatus: 'var(--on-status, #ffffff)',
}

const SERIES_COLORS = [
  'var(--accent, #4f8fd0)',
  'var(--series-2, #2f9e63)',
  'var(--series-3, #c26a1b)',
  'var(--series-4, #8a63d2)',
  'var(--series-5, #1f8a9a)',
  'var(--series-6, #c0457a)',
]

const STATUS_COLORS = {
  ok: C.ok,
  warn: C.warn,
  bad: C.bad,
  missing: C.muted,
  stale: C.muted,
  static: C.muted,
}

/** HTML / SVG 文本转义（& < > " '）。 */
export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function isNum(v) { return typeof v === 'number' && Number.isFinite(v) }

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

// 数值格式化：有限数；非数返回 '—'，绝不输出 NaN / undefined / Infinity。
function fmt(v, sig) {
  const s = sig || 4
  if (!isNum(v)) return '—'
  if (v === 0) return '0'
  const a = Math.abs(v)
  if (a >= 1e6 || a < 1e-3) {
    let out = v.toExponential(Math.max(0, Math.min(3, s - 1)))
    out = out.replace(/\.?0+e/, 'e').replace(/e\+?(-?)0*(\d+)/, function (_m, sign, d) {
      return 'e' + (sign || '') + d
    })
    return out
  }
  return String(Number(v.toPrecision(s)))
}

// log10 刻度的原始值标签，例如 1e-4 / 0.001 / 1 / 1000。
function pow10Label(e) {
  if (e >= -3 && e <= 3) return String(Number(Math.pow(10, e).toPrecision(6)))
  return '1e' + e
}

function truncate(s, maxChars) {
  const arr = Array.from(String(s == null ? '' : s))
  if (arr.length <= maxChars) return arr.join('')
  if (maxChars <= 1) return arr.slice(0, maxChars).join('')
  return arr.slice(0, maxChars - 1).join('') + '…'
}

function svgOpen(W, H, label) {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H +
    '" width="' + W + '" height="' + H + '" role="img" aria-label="' + esc(label || 'chart') +
    '" font-family="' + FONT + '">'
}

function textEl(x, y, s, o) {
  const opt = o || {}
  if (!isNum(x) || !isNum(y)) return ''
  let out = '<text x="' + r2(x) + '" y="' + r2(y) + '" font-size="' + (opt.size || 10) +
    '" fill="' + (opt.fill || C.text) + '"'
  if (opt.anchor) out += ' text-anchor="' + opt.anchor + '"'
  if (opt.weight) out += ' font-weight="' + opt.weight + '"'
  if (opt.opacity != null) out += ' fill-opacity="' + opt.opacity + '"'
  out += '>' + esc(s) + '</text>'
  return out
}

function rectEl(x, y, w, h, fill, o) {
  const opt = o || {}
  if (!isNum(x) || !isNum(y) || !isNum(w) || !isNum(h)) return ''
  let out = '<rect x="' + r2(x) + '" y="' + r2(y) + '" width="' + r2(Math.max(0, w)) +
    '" height="' + r2(Math.max(0, h)) + '" fill="' + fill + '"'
  if (opt.opacity != null) out += ' fill-opacity="' + opt.opacity + '"'
  if (opt.rx != null) out += ' rx="' + opt.rx + '"'
  if (opt.stroke) out += ' stroke="' + opt.stroke + '" stroke-width="' + (opt.strokeWidth || 1) + '"'
  out += '/>'
  return out
}

function lineEl(x1, y1, x2, y2, stroke, o) {
  const opt = o || {}
  if (!isNum(x1) || !isNum(y1) || !isNum(x2) || !isNum(y2)) return ''
  let out = '<line x1="' + r2(x1) + '" y1="' + r2(y1) + '" x2="' + r2(x2) + '" y2="' + r2(y2) +
    '" stroke="' + stroke + '" stroke-width="' + (opt.width || 1) + '"'
  // stroke-dasharray 不能用 var，这里写具体值
  if (opt.dash) out += ' stroke-dasharray="' + opt.dash + '"'
  if (opt.opacity != null) out += ' stroke-opacity="' + opt.opacity + '"'
  out += '/>'
  return out
}

function emptySvg(W, H, label, msg) {
  return svgOpen(W, H, label) +
    textEl(W / 2, H / 2, msg, { size: 13, fill: C.muted, anchor: 'middle' }) +
    '</svg>'
}

function niceStep(range, count) {
  if (!(range > 0) || !Number.isFinite(range)) return 1
  const raw = range / Math.max(1, count)
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / mag
  let step
  if (norm <= 1) step = 1
  else if (norm <= 2) step = 2
  else if (norm <= 2.5) step = 2.5
  else if (norm <= 5) step = 5
  else step = 10
  return step * mag
}

function clean(v) {
  if (!isNum(v)) return 0
  const r = Number(v.toPrecision(12))
  return r === 0 ? 0 : r
}

function linearTicks(min, max, count) {
  if (!isNum(min) || !isNum(max)) return []
  if (min > max) { const t = min; min = max; max = t }
  if (min === max) return [clean(min)]
  const step = niceStep(max - min, count || 5)
  if (!(step > 0) || !Number.isFinite(step)) return [clean(min), clean(max)]
  const start = Math.ceil(min / step - 1e-9) * step
  const out = []
  for (let i = 0; i < 40; i++) {
    const v = clean(start + i * step)
    if (v > max + step * 1e-6) break
    if (v >= min - step * 1e-6) out.push(v)
  }
  if (!out.length) out.push(clean(min), clean(max))
  return out
}

// ---------------- svgVariables ----------------

function parseThreshold(th) {
  if (!th || typeof th !== 'object') return null
  const op = th.op
  if (op === 'lte' || op === 'gte') {
    const ok = toNum(th.ok)
    if (ok === null) return null
    let warn = toNum(th.warn)
    if (warn === null) warn = ok
    if (op === 'lte' && warn < ok) warn = ok
    if (op === 'gte' && warn > ok) warn = ok
    return { kind: 'one-sided', op: op, ok: ok, warn: warn }
  }
  if (op === 'range') {
    let okMin = toNum(th.min)
    let okMax = toNum(th.max)
    if (okMin === null && okMax === null) {
      if (Array.isArray(th.ok)) { okMin = toNum(th.ok[0]); okMax = toNum(th.ok[1]) }
      else if (th.ok && typeof th.ok === 'object') { okMin = toNum(th.ok.min); okMax = toNum(th.ok.max) }
    }
    if (okMin === null && okMax === null) return null
    if (okMin === null) okMin = okMax
    if (okMax === null) okMax = okMin
    if (okMin > okMax) { const t = okMin; okMin = okMax; okMax = t }
    // warn 可解释为宽度余量（数字），或 { min, max } 外边界
    let warnMin = null
    let warnMax = null
    const wNum = toNum(th.warn)
    if (wNum !== null && wNum > 0) { warnMin = okMin - wNum; warnMax = okMax + wNum }
    else if (th.warn && typeof th.warn === 'object') {
      warnMin = toNum(th.warn.min)
      warnMax = toNum(th.warn.max)
      if (warnMin === null) warnMin = okMin
      if (warnMax === null) warnMax = okMax
    }
    if (warnMin === null) warnMin = okMin
    if (warnMax === null) warnMax = okMax
    if (warnMin > okMin) warnMin = okMin
    if (warnMax < okMax) warnMax = okMax
    return { kind: 'range', okMin: okMin, okMax: okMax, warnMin: warnMin, warnMax: warnMax }
  }
  return null
}

function deriveStatus(val, parsed) {
  if (val === null) return 'missing'
  if (!parsed) return 'ok'
  if (parsed.kind === 'one-sided') {
    if (parsed.op === 'lte') {
      if (val <= parsed.ok) return 'ok'
      if (val <= parsed.warn) return 'warn'
      return 'bad'
    }
    if (val >= parsed.ok) return 'ok'
    if (val >= parsed.warn) return 'warn'
    return 'bad'
  }
  if (parsed.kind === 'range') {
    if (val >= parsed.okMin && val <= parsed.okMax) return 'ok'
    if (val >= parsed.warnMin && val <= parsed.warnMax) return 'warn'
    return 'bad'
  }
  return 'ok'
}

function varDomain(parsed, val) {
  const anchors = []
  if (parsed.kind === 'one-sided') anchors.push(parsed.ok, parsed.warn)
  else anchors.push(parsed.warnMin, parsed.warnMax, parsed.okMin, parsed.okMax)
  if (val !== null) anchors.push(val)
  const vals = anchors.filter(isNum)
  if (!vals.length) return { lo: 0, hi: 1 }
  let lo = Math.min.apply(null, vals)
  let hi = Math.max.apply(null, vals)
  const span = hi - lo
  const pad = (span > 0) ? span * 0.15 : Math.max(Math.abs(hi) * 0.1, 0.5)
  lo -= pad
  hi += pad
  if (!(hi > lo)) return { lo: 0, hi: 1 }
  return { lo: lo, hi: hi }
}

const VALID_STATUS = { ok: 1, warn: 1, bad: 1, missing: 1, stale: 1, static: 1 }

/**
 * 变量阈值图（small multiples，最多 8 行）。
 * watch = { variables: [{ id, name, value, unit, status, threshold, kind }] }
 */
export function svgVariables(watch, opts = {}) {
  const W = 760
  const all = Array.isArray(watch && watch.variables) ? watch.variables : []
  const rows = all.slice(0, 8)
  const title = opts.title ? String(opts.title) : ''
  const caption = opts.caption ? String(opts.caption) : ''
  const top = title ? 32 : 14
  const rowH = 30
  const bottomPad = caption ? 18 : 8
  const H = Math.max(48, top + rows.length * rowH + bottomPad + 8)
  const label = opts.title || '变量阈值图'
  let out = svgOpen(W, H, label)
  if (title) out += textEl(10, 20, title, { size: 13, fill: C.text, weight: 600 })
  if (!rows.length) {
    out += textEl(W / 2, H / 2, '无变量数据', { size: 12, fill: C.muted, anchor: 'middle' })
    out += '</svg>'
    return out
  }

  // 无 threshold 行的相对条基准：所有无阈值行 |value| 的最大值
  let relMax = 0
  for (const v of rows) {
    if (!v || parseThreshold(v.threshold)) continue
    const n = toNum(v.value)
    if (n !== null) relMax = Math.max(relMax, Math.abs(n))
  }

  const x0 = 196
  const x1 = 566
  const trackW = x1 - x0
  const statusX = W - 10

  for (let i = 0; i < rows.length; i++) {
    const v = rows[i] && typeof rows[i] === 'object' ? rows[i] : {}
    const rowTop = top + i * rowH
    const nameRaw = v.name != null && String(v.name) !== ''
      ? String(v.name)
      : (v.id != null && String(v.id) !== '' ? String(v.id) : 'var')
    const unit = v.unit != null && String(v.unit) !== '' ? String(v.unit) : ''
    const labelText = truncate(nameRaw + (unit ? ' (' + unit + ')' : ''), 26)
    out += textEl(8, rowTop + 20, labelText, { size: 11, fill: C.text })

    const trackY = rowTop + 12
    const trackH = 12
    const val = toNum(v.value)
    let status = typeof v.status === 'string' && VALID_STATUS[v.status] ? v.status : ''
    const parsed = parseThreshold(v.threshold)
    if (!status) status = deriveStatus(val, parsed)
    const statusColor = STATUS_COLORS[status] || C.muted

    if (val === null || status === 'missing') {
      out += rectEl(x0, trackY, trackW, trackH, C.muted, { opacity: 0.18, rx: 2 })
      out += textEl((x0 + x1) / 2, trackY + trackH - 3, '无数据', { size: 9, fill: C.muted, anchor: 'middle' })
      out += textEl(statusX, rowTop + 20, status === 'missing' ? 'missing' : status, { size: 10, fill: statusColor, anchor: 'end' })
      continue
    }

    if (parsed) {
      const d = varDomain(parsed, val)
      const mapX = function (xval) {
        const t = (xval - d.lo) / (d.hi - d.lo)
        const c = Math.max(0, Math.min(1, t))
        return x0 + c * trackW
      }
      if (parsed.kind === 'one-sided') {
        if (parsed.op === 'lte') {
          const xo = mapX(parsed.ok)
          const xw = mapX(parsed.warn)
          out += rectEl(x0, trackY, xo - x0, trackH, C.ok, { opacity: 0.28 })
          out += rectEl(xo, trackY, xw - xo, trackH, C.warn, { opacity: 0.32 })
          out += rectEl(xw, trackY, x1 - xw, trackH, C.bad, { opacity: 0.24 })
        } else {
          const xo = mapX(parsed.ok)
          const xw = mapX(parsed.warn)
          out += rectEl(x0, trackY, xw - x0, trackH, C.bad, { opacity: 0.24 })
          out += rectEl(xw, trackY, xo - xw, trackH, C.warn, { opacity: 0.32 })
          out += rectEl(xo, trackY, x1 - xo, trackH, C.ok, { opacity: 0.28 })
        }
      } else {
        const xa = mapX(parsed.warnMin)
        const xb = mapX(parsed.okMin)
        const xc = mapX(parsed.okMax)
        const xd = mapX(parsed.warnMax)
        out += rectEl(x0, trackY, xa - x0, trackH, C.bad, { opacity: 0.24 })
        out += rectEl(xa, trackY, xb - xa, trackH, C.warn, { opacity: 0.32 })
        out += rectEl(xb, trackY, xc - xb, trackH, C.ok, { opacity: 0.28 })
        out += rectEl(xc, trackY, xd - xc, trackH, C.warn, { opacity: 0.32 })
        out += rectEl(xd, trackY, x1 - xd, trackH, C.bad, { opacity: 0.24 })
      }
      const vx = mapX(val)
      out += lineEl(vx, rowTop + 7, vx, rowTop + 27, C.text, { width: 1.5, opacity: 0.85 })
      out += '<polygon points="' + r2(vx) + ',' + r2(trackY + 2) + ' ' + r2(vx + 4) + ',' + r2(trackY + 6) +
        ' ' + r2(vx) + ',' + r2(trackY + 10) + ' ' + r2(vx - 4) + ',' + r2(trackY + 6) +
        '" fill="' + statusColor + '" stroke="' + C.surface + '" stroke-width="1"/>'
      let anchor = 'middle'
      let tx = vx
      if (vx < x0 + 36) { anchor = 'start'; tx = vx + 3 }
      else if (vx > x1 - 36) { anchor = 'end'; tx = vx - 3 }
      out += textEl(tx, rowTop + 9, fmt(val), { size: 9, fill: C.text, anchor: anchor })
    } else {
      // 无 threshold：相对条
      out += rectEl(x0, trackY, trackW, trackH, C.grid, { opacity: 0.35, rx: 2 })
      const frac = relMax > 0 ? Math.min(1, Math.abs(val) / relMax) : 0
      const bw = trackW * frac
      if (bw > 0) out += rectEl(x0, trackY, bw, trackH, statusColor, { opacity: 0.55, rx: 2 })
      let anchor = 'middle'
      let tx = x0 + bw
      if (tx < x0 + 36) { anchor = 'start'; tx = Math.max(tx + 3, x0 + 3) }
      else if (tx > x1 - 36) { anchor = 'end'; tx = x1 - 3 }
      out += textEl(tx, rowTop + 9, fmt(val), { size: 9, fill: C.text, anchor: anchor })
    }
    out += textEl(statusX, rowTop + 20, status, { size: 10, fill: statusColor, anchor: 'end' })
  }

  if (caption) out += textEl(10, H - 8, caption, { size: 10, fill: C.muted })
  out += '</svg>'
  return out
}

// ---------------- svgSeries ----------------

/**
 * 折线图。spec = { xLabel, yLabel, logY, series: [{ name, points }], refLines }
 */
export function svgSeries(spec, opts = {}) {
  const W = isNum(opts.width) ? opts.width : 760
  const H = isNum(opts.height) ? opts.height : 300
  const s = spec && typeof spec === 'object' ? spec : {}
  const logY = !!s.logY
  const xLabel = s.xLabel != null ? String(s.xLabel) : ''
  const yLabel = s.yLabel != null ? String(s.yLabel) : ''
  const label = opts.title || s.title || '折线图'

  const raw = Array.isArray(s.series) ? s.series : []
  const series = []
  for (let i = 0; i < raw.length; i++) {
    const ser = raw[i]
    if (!ser || typeof ser !== 'object') continue
    const pts = []
    const arr = Array.isArray(ser.points) ? ser.points : []
    for (const p of arr) {
      if (!Array.isArray(p) || p.length < 2) continue
      const x = toNum(p[0])
      const y = toNum(p[1])
      if (x === null || y === null) continue
      if (logY && y <= 0) continue
      pts.push([x, y])
    }
    if (pts.length) {
      const nm = ser.name != null && String(ser.name) !== '' ? String(ser.name) : ('series ' + (i + 1))
      series.push({ name: nm, points: pts })
    }
  }

  const refs = []
  const rawRefs = Array.isArray(s.refLines) ? s.refLines : []
  for (const r of rawRefs) {
    if (!r || typeof r !== 'object') continue
    const val = toNum(r.value)
    if (val === null) continue
    if (logY && val <= 0) continue
    refs.push({ value: val, label: r.label != null && String(r.label) !== '' ? String(r.label) : 'ref' })
  }

  const left = 64
  const right = W - 20
  const topM = series.length >= 2 ? 34 : 16
  const bottom = H - 36
  const plotW = right - left
  const plotH = bottom - topM
  let out = svgOpen(W, H, label)

  const xs = []
  const ys = []
  for (const ser of series) for (const p of ser.points) { xs.push(p[0]); ys.push(p[1]) }
  if (!xs.length) {
    return out + textEl(W / 2, H / 2, '暂无数据', { size: 13, fill: C.muted, anchor: 'middle' }) + '</svg>'
  }

  let xMin = Math.min.apply(null, xs)
  let xMax = Math.max.apply(null, xs)
  if (xMin === xMax) {
    const pad = Math.max(Math.abs(xMin) * 0.1, 0.5)
    xMin -= pad
    xMax += pad
  } else {
    const xp = (xMax - xMin) * 0.02
    xMin -= xp
    xMax += xp
  }

  const yVals = ys.slice()
  for (const r of refs) yVals.push(r.value)
  const yt = yVals.map(function (v) { return logY ? Math.log10(v) : v })
  let rawLo = Math.min.apply(null, yt)
  let rawHi = Math.max.apply(null, yt)
  if (rawLo === rawHi) {
    const pad = logY ? 0.5 : Math.max(Math.abs(rawLo) * 0.1, 0.5)
    rawLo -= pad
    rawHi += pad
  } else {
    const yp = (rawHi - rawLo) * 0.08
    rawLo -= yp
    rawHi += yp
  }

  let yLo
  let yHi
  const yTicks = []
  if (logY) {
    yLo = Math.floor(rawLo)
    yHi = Math.ceil(rawHi)
    if (!(yHi > yLo)) yHi = yLo + 1
    let stepE = 1
    if (yHi - yLo > 6) stepE = Math.ceil((yHi - yLo) / 6)
    for (let e = yLo; e <= yHi; e += stepE) yTicks.push({ t: e, label: pow10Label(e) })
    if (yTicks.length < 2) {
      yTicks.length = 0
      yTicks.push({ t: yLo, label: pow10Label(yLo) }, { t: yHi, label: pow10Label(yHi) })
    }
  } else {
    yLo = rawLo
    yHi = rawHi
    if (!(yHi > yLo)) yHi = yLo + 1
    const lt = linearTicks(yLo, yHi, 5)
    for (const v of lt) yTicks.push({ t: v, label: fmt(v) })
    if (yTicks.length < 2) {
      yTicks.length = 0
      yTicks.push({ t: yLo, label: fmt(yLo) }, { t: yHi, label: fmt(yHi) })
    }
  }

  const xTicks = linearTicks(xMin, xMax, 5)
  const mapX = function (x) { return left + ((x - xMin) / (xMax - xMin)) * plotW }
  const mapYT = function (t) { return bottom - ((t - yLo) / (yHi - yLo)) * plotH }
  const mapY = function (yv) { return mapYT(logY ? Math.log10(yv) : yv) }

  // 网格 + 刻度
  for (const tk of yTicks) {
    const y = mapYT(tk.t)
    if (!isNum(y)) continue
    out += lineEl(left, y, right, y, C.grid, { width: 1, opacity: 0.65 })
    out += textEl(left - 6, y + 3.5, tk.label, { size: 10, fill: C.muted, anchor: 'end' })
  }
  for (const xv of xTicks) {
    const x = mapX(xv)
    if (!isNum(x)) continue
    out += lineEl(x, topM, x, bottom, C.grid, { width: 1, opacity: 0.35 })
    out += textEl(x, bottom + 15, fmt(xv), { size: 10, fill: C.muted, anchor: 'middle' })
  }
  out += lineEl(left, topM, left, bottom, C.grid, { width: 1 })
  out += lineEl(left, bottom, right, bottom, C.grid, { width: 1 })

  if (xLabel) out += textEl((left + right) / 2, H - 8, xLabel, { size: 11, fill: C.text, anchor: 'middle' })
  if (yLabel) {
    out += '<text transform="translate(14 ' + r2((topM + bottom) / 2) + ') rotate(-90)" text-anchor="middle" font-size="11" fill="' +
      C.text + '">' + esc(yLabel) + '</text>'
  }

  // 参考线（虚线）
  for (const r of refs) {
    const y = mapY(r.value)
    if (!isNum(y)) continue
    const yy = Math.max(topM, Math.min(bottom, y))
    out += lineEl(left, yy, right, yy, C.muted, { width: 1.2, dash: '5 4' })
    const ly = (yy - 4 < topM + 10) ? yy + 11 : yy - 4
    out += textEl(right - 4, ly, r.label, { size: 9, fill: C.muted, anchor: 'end' })
  }

  // 序列
  for (let i = 0; i < series.length; i++) {
    const col = SERIES_COLORS[i % SERIES_COLORS.length]
    const pts = series[i].points
    const coords = []
    for (const p of pts) {
      const x = mapX(p[0])
      const y = mapY(p[1])
      if (isNum(x) && isNum(y)) coords.push([x, y])
    }
    if (!coords.length) continue
    if (coords.length > 1) {
      out += '<polyline fill="none" stroke="' + col + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="' +
        coords.map(function (c) { return r2(c[0]) + ',' + r2(c[1]) }).join(' ') + '"/>'
    }
    if (coords.length <= 300) {
      for (const c of coords) {
        out += '<circle cx="' + r2(c[0]) + '" cy="' + r2(c[1]) + '" r="' + (coords.length === 1 ? 4 : 2.2) +
          '" fill="' + col + '"/>'
      }
    }
  }

  // 多序列图例
  if (series.length >= 2) {
    let lx = left
    const ly = 17
    for (let i = 0; i < series.length; i++) {
      const col = SERIES_COLORS[i % SERIES_COLORS.length]
      const nm = truncate(series[i].name, 18)
      const estW = 26 + Array.from(nm).length * 9 + 14
      if (lx + estW > W - 8 && lx > left) break
      out += lineEl(lx, ly - 3, lx + 16, ly - 3, col, { width: 2.5 })
      out += textEl(lx + 20, ly, nm, { size: 10, fill: C.text })
      lx += estW
    }
  }

  out += '</svg>'
  return out
}

// ---------------- svgGci ----------------

/**
 * 网格无关性图。spec = { hLabel, yLabel, points, extrapolated, acceptance, gciPct }
 */
export function svgGci(spec, opts = {}) {
  const W = isNum(opts.width) ? opts.width : 760
  const H = isNum(opts.height) ? opts.height : 320
  const s = spec && typeof spec === 'object' ? spec : {}
  const label = opts.title || s.title || '网格无关性图'
  const hLabel = s.hLabel != null ? String(s.hLabel) : ''
  const yLabel = s.yLabel != null ? String(s.yLabel) : ''

  const pts = []
  const rawPts = Array.isArray(s.points) ? s.points : []
  for (const p of rawPts) {
    if (!p || typeof p !== 'object') continue
    const h = toNum(p.h)
    const value = toNum(p.value)
    if (h === null || value === null) continue
    pts.push({ h: h, value: value, label: p.label != null ? String(p.label) : '' })
  }
  const exRaw = s.extrapolated && typeof s.extrapolated === 'object' ? s.extrapolated : null
  const exH = exRaw ? toNum(exRaw.h) : null
  const exV = exRaw ? toNum(exRaw.value) : null
  const exU = exRaw ? toNum(exRaw.uncertainty) : null
  const hasEx = exH !== null && exV !== null
  const accRaw = s.acceptance && typeof s.acceptance === 'object' ? s.acceptance : null
  const accMin = accRaw ? toNum(accRaw.min) : null
  const accMax = accRaw ? toNum(accRaw.max) : null
  const hasAcc = accMin !== null && accMax !== null && accMax >= accMin

  if (!pts.length && !hasEx) return emptySvg(W, H, label, '数据不足')

  const left = 64
  const right = W - 20
  const topM = 18
  const bottom = H - 38
  const plotW = right - left
  const plotH = bottom - topM
  let out = svgOpen(W, H, label)

  const xs = pts.map(function (p) { return p.h })
  if (hasEx) xs.push(exH)
  let xMin = Math.min.apply(null, xs)
  let xMax = Math.max.apply(null, xs)
  if (xMin === xMax) {
    if (xMin >= 0) { xMin = 0; xMax = Math.max(1, xMax * 2) }
    else { const pad = Math.max(Math.abs(xMin) * 0.1, 0.5); xMin -= pad; xMax += pad }
  } else {
    const xp = (xMax - xMin) * 0.06
    const lo0 = xMin
    xMin -= xp
    xMax += xp
    if (lo0 >= 0 && xMin < 0) xMin = 0
  }

  const ys = pts.map(function (p) { return p.value })
  if (hasEx) {
    ys.push(exV)
    if (exU !== null) { ys.push(exV + exU); ys.push(exV - exU) }
  }
  if (hasAcc) { ys.push(accMin); ys.push(accMax) }
  let yMin = Math.min.apply(null, ys)
  let yMax = Math.max.apply(null, ys)
  if (yMin === yMax) {
    const pad = Math.max(Math.abs(yMin) * 0.1, 0.5)
    yMin -= pad
    yMax += pad
  } else {
    const yp = (yMax - yMin) * 0.12
    yMin -= yp
    yMax += yp
  }

  const mapX = function (x) { return left + ((x - xMin) / (xMax - xMin)) * plotW }
  const mapY = function (y) { return bottom - ((y - yMin) / (yMax - yMin)) * plotH }
  const xTicks = linearTicks(xMin, xMax, 5)
  const yTicks = linearTicks(yMin, yMax, 5)

  for (const yv of yTicks) {
    const y = mapY(yv)
    if (!isNum(y)) continue
    out += lineEl(left, y, right, y, C.grid, { width: 1, opacity: 0.65 })
    out += textEl(left - 6, y + 3.5, fmt(yv), { size: 10, fill: C.muted, anchor: 'end' })
  }
  for (const xv of xTicks) {
    const x = mapX(xv)
    if (!isNum(x)) continue
    out += lineEl(x, topM, x, bottom, C.grid, { width: 1, opacity: 0.35 })
    out += textEl(x, bottom + 15, fmt(xv), { size: 10, fill: C.muted, anchor: 'middle' })
  }
  out += lineEl(left, topM, left, bottom, C.grid, { width: 1 })
  out += lineEl(left, bottom, right, bottom, C.grid, { width: 1 })

  if (hLabel) out += textEl((left + right) / 2, H - 8, hLabel, { size: 11, fill: C.text, anchor: 'middle' })
  if (yLabel) {
    out += '<text transform="translate(14 ' + r2((topM + bottom) / 2) + ') rotate(-90)" text-anchor="middle" font-size="11" fill="' +
      C.text + '">' + esc(yLabel) + '</text>'
  }

  // 验收带
  if (hasAcc) {
    const ya = Math.max(topM, Math.min(bottom, mapY(accMax)))
    const yb = Math.max(topM, Math.min(bottom, mapY(accMin)))
    const by = Math.min(ya, yb)
    const bh = Math.abs(yb - ya)
    if (bh > 0) out += rectEl(left, by, plotW, bh, C.ok, { opacity: 0.16 })
    out += lineEl(left, ya, right, ya, C.ok, { width: 1, dash: '4 4', opacity: 0.6 })
    out += lineEl(left, yb, right, yb, C.ok, { width: 1, dash: '4 4', opacity: 0.6 })
    out += textEl(right - 4, by + 11, '验收带', { size: 9, fill: C.ok, anchor: 'end' })
  }

  // 外推点 + 误差棒
  if (hasEx) {
    const ex = mapX(exH)
    const ey = mapY(exV)
    if (!isNum(ex) || !isNum(ey)) {
      // 理论上不会到这里（域已包含外推点）；保守跳过
    } else {
      if (exU !== null && exU >= 0) {
        const uy1 = Math.max(topM, Math.min(bottom, mapY(exV + exU)))
        const uy2 = Math.max(topM, Math.min(bottom, mapY(exV - exU)))
        out += lineEl(ex, uy1, ex, uy2, C.text, { width: 1.2, opacity: 0.8 })
        out += lineEl(ex - 5, uy1, ex + 5, uy1, C.text, { width: 1.2, opacity: 0.8 })
        out += lineEl(ex - 5, uy2, ex + 5, uy2, C.text, { width: 1.2, opacity: 0.8 })
      }
      out += '<polygon points="' + r2(ex) + ',' + r2(ey - 5) + ' ' + r2(ex + 5) + ',' + r2(ey) +
        ' ' + r2(ex) + ',' + r2(ey + 5) + ' ' + r2(ex - 5) + ',' + r2(ey) +
        '" fill="' + C.warn + '" stroke="' + C.surface + '" stroke-width="1"/>'
      const exLabel = '外推 ' + fmt(exV) + (exU !== null && exU >= 0 ? ' ± ' + fmt(exU) : '')
      const anchor = ex > right - 90 ? 'end' : 'start'
      const tx = ex > right - 90 ? ex - 8 : ex + 8
      out += textEl(tx, ey - 8, exLabel, { size: 9, fill: C.text, anchor: anchor })
    }
  }

  // 数据点 + 标签
  for (const p of pts) {
    const px = mapX(p.h)
    const py = mapY(p.value)
    if (!isNum(px) || !isNum(py)) continue
    out += '<circle cx="' + r2(px) + '" cy="' + r2(py) + '" r="4" fill="' + C.accent +
      '" stroke="' + C.surface + '" stroke-width="1"/>'
    const lbl = p.label ? p.label + ' · ' + fmt(p.value) : fmt(p.value)
    const anchor = px > right - 55 ? 'end' : 'start'
    const tx = px > right - 55 ? px - 7 : px + 7
    out += textEl(tx, py - 7, lbl, { size: 9, fill: C.text, anchor: anchor })
  }

  // GCI 标注
  const gci = toNum(s.gciPct)
  if (gci !== null) {
    out += textEl(right - 6, topM + 16, 'GCI = ' + fmt(gci) + '%', {
      size: 11, fill: C.text, anchor: 'end', weight: 600,
    })
  }

  out += '</svg>'
  return out
}

// ---------------- svgCredibility ----------------

/**
 * 可信度热力矩阵。spec = { cols, rows: [{ layer, label, cells: [{ status, note }] }] }
 */
export function svgCredibility(spec, opts = {}) {
  const s = spec && typeof spec === 'object' ? spec : {}
  const cols = Array.isArray(s.cols) ? s.cols.map(function (c) { return c == null ? '' : String(c) }) : []
  const rows = Array.isArray(s.rows) ? s.rows.filter(function (r) { return r && typeof r === 'object' }) : []
  const title = opts.title ? String(opts.title) : ''
  const label = title || '可信度矩阵'
  if (!cols.length || !rows.length) return emptySvg(760, 120, label, '数据不足')

  const leftW = 190
  const minCellW = 84
  const maxCellW = 170
  const available = 760 - leftW - 16
  const cellW = Math.max(minCellW, Math.min(maxCellW, available / cols.length))
  const W = Math.max(760, Math.ceil(leftW + cols.length * cellW + 16))
  const titleH = title ? 24 : 0
  const headerH = 34
  const rowH = 38
  const legendH = 30
  const top = 12 + titleH
  const H = top + headerH + rows.length * rowH + legendH + 6
  let out = svgOpen(W, H, label)
  if (title) out += textEl(12, 20, title, { size: 13, fill: C.text, weight: 600 })

  const tableX = 12
  const gridX = leftW
  const gridY = top + headerH

  for (let c = 0; c < cols.length; c++) {
    const cx = gridX + c * cellW + cellW / 2
    const maxC = Math.max(4, Math.floor((cellW - 6) / 8))
    out += textEl(cx, top + 21, truncate(cols[c], maxC), {
      size: 10, fill: C.muted, anchor: 'middle', weight: 600,
    })
  }

  const fills = { ok: C.ok, warn: C.warn, bad: C.bad, unknown: C.muted }
  const opac = { ok: 0.82, warn: 0.85, bad: 0.82, unknown: 0.45 }

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]
    const ry = gridY + r * rowH
    const layer = row.layer != null && String(row.layer) !== '' ? String(row.layer) : ''
    const rlabel = row.label != null ? String(row.label) : ''
    const headText = truncate((layer ? layer + ' · ' : '') + rlabel, 21)
    out += textEl(tableX, ry + rowH / 2 + 4, headText, { size: 10, fill: C.text })
    const cells = Array.isArray(row.cells) ? row.cells : []
    for (let c = 0; c < cols.length; c++) {
      const cell = cells[c] && typeof cells[c] === 'object' ? cells[c] : {}
      let st = cell.status
      if (st !== 'ok' && st !== 'warn' && st !== 'bad' && st !== 'unknown') st = 'unknown'
      const note = cell.note != null ? String(cell.note) : ''
      const x = gridX + c * cellW + 2
      const y = ry + 4
      const w = cellW - 4
      const h = rowH - 8
      let cellSvg = rectEl(x, y, w, h, fills[st], { opacity: opac[st], rx: 4 })
      const fillText = st === 'unknown' ? C.text : C.onStatus
      const noteChars = Array.from(note).length
      const shortMax = Math.max(4, Math.min(14, Math.floor((w - 10) / 10)))
      if (note && noteChars <= shortMax) {
        cellSvg += textEl(x + w / 2, y + 12, st, { size: 9, fill: fillText, anchor: 'middle', weight: 600, opacity: 0.9 })
        cellSvg += textEl(x + w / 2, y + 23, note, { size: 9, fill: fillText, anchor: 'middle' })
      } else {
        cellSvg += textEl(x + w / 2, y + h / 2 + 3.5, st, { size: 10, fill: fillText, anchor: 'middle', weight: 600 })
      }
      const tip = st + (note ? ' · ' + note : '')
      cellSvg += '<title>' + esc(tip) + '</title>'
      out += '<g>' + cellSvg + '</g>'
    }
  }

  // 底部图例
  const ly = gridY + rows.length * rowH + 20
  let lx = 12
  const items = ['ok', 'warn', 'bad', 'unknown']
  for (const st of items) {
    out += rectEl(lx, ly - 10, 12, 12, fills[st], { opacity: opac[st] >= 0.6 ? 0.85 : 0.45, rx: 2 })
    out += textEl(lx + 17, ly, st, { size: 10, fill: C.muted })
    lx += 17 + st.length * 7 + 16
  }

  out += '</svg>'
  return out
}
