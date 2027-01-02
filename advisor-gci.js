// advisor-gci.js — F5 网格无关性（Richardson 外推 + GCI fine）纯函数；只在 ≥3 套网格时计算，不硬造数据。
export function computeGci(input) {
  const raw = Array.isArray(input && input.grids) ? input.grids : []
  const pts = raw.map((g) => ({ h: Number(g && g.h), N: Number(g && g.N), phi: Number(g && g.phi) })).filter((g) => Number.isFinite(g.h) && g.h > 0 && Number.isFinite(g.phi))
  if (pts.length < 3) return null
  // 按 h 从大到小排序：粗 → 细（1=最粗, 2=中, 3=最细）
  pts.sort((a, b) => b.h - a.h)
  const f3 = pts[pts.length - 3].phi, f2 = pts[pts.length - 2].phi, f1 = pts[pts.length - 1].phi
  const h3 = pts[pts.length - 3].h, h2 = pts[pts.length - 2].h, h1 = pts[pts.length - 1].h
  const r21 = h2 / h1, r32 = h3 / h2
  const e21 = f2 - f1, e32 = f3 - f2
  if (Math.abs(e21) < 1e-30 || Math.abs(e32) < 1e-30 || r21 <= 1 || r32 <= 1) return null
  const s = e32 * r32 / (e21) // s = (e32/r32^(p-1)? standard): r^p = e32/(r21? ) -> use log formula with sgn
  const signE = (e32 / e21 > 0) ? 1 : -1
  const q = (e32 / (e21 * (Math.pow(r32, 1) - signE)))
  const pEst = (e32 / e21 > 0) ? Math.abs(Math.log(Math.abs(e32 / e21)) / Math.log((r32 + r21) / 2)) : null
  // 非等比网格的 ASME V&V20 迭代求解 p：e32/e21 = (r32^p - 1) / (r21^p - 1) * r32? -> standard form:
  // f3-f2 = C*(h3^p - h2^p), f2-f1 = C*(h2^p - h1^p). Solve numerically for p > 0.
  let p = (input.p && Number.isFinite(Number(input.p))) ? Number(input.p) : 2
  if (!input.p) {
    const target = e32 / e21
    const gFun = (pp) => (Math.pow(h3, pp) - Math.pow(h2, pp)) / (Math.pow(h2, pp) - Math.pow(h1, pp)) - target
    let lo = 0.05, hi = 20, glo = gFun(lo), ghi = gFun(hi)
    if (glo * ghi <= 0) {
      for (let it = 0; it < 80; it++) { const mid = (lo + hi) / 2, gm = gFun(mid); if (glo * gm <= 0) { hi = mid; ghi = gm } else { lo = mid; glo = gm } }
      p = (lo + hi) / 2
    }
  }
  const phiExt = f1 + (f1 - f2) / (Math.pow(r21, p) - 1)
  const ea21 = Math.abs((f2 - f1) / (f1 || 1))
  const Fs = 1.25
  const gciFine = Fs * ea21 / (Math.pow(r21, p) - 1) * 100
  const gciCoarse = Fs * Math.abs((f3 - f2) / (f2 || 1)) / (Math.pow(r32, p) - 1) * 100
  const series = [
    { h: h3, value: f3, label: 'coarse' },
    { h: h2, value: f2, label: 'medium' },
    { h: h1, value: f1, label: 'fine' },
  ]
  const spec = {
    hLabel: input.hLabel || '特征网格尺寸 h',
    yLabel: input.yLabel || input.quantity || '关注量 phi',
    points: series,
    extrapolated: { h: 0, value: phiExt, uncertainty: Math.abs(gciFine / 100 * phiExt) },
    gciPct: Number(gciFine.toFixed(3)),
    meta: { p: Number(p.toFixed(3)), r21: Number(r21.toFixed(3)), phiExt: Number(phiExt.toPrecision(6)), gciFinePct: Number(gciFine.toFixed(3)), gciCoarsePct: Number(gciCoarse.toFixed(3)) },
  }
  return spec
}
