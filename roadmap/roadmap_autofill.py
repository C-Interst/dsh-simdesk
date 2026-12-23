#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""roadmap_autofill.py — 把 SIM-DESK AI 参谋的 state 自动映射成 roadmap_kit 的 spec（方案 A / HANDOFF §8.1）。

确定性映射，不编造：字段缺失 / 空数组 → 空字符串（roadmap_kit 会画成虚线输入口）。
CLI 在 roadmap_kit.py：
    python roadmap_kit.py autofill --state state.json --out spec.json
    python roadmap_kit.py autofill --case <case> --root <workspace> --out kit/<case>-spec.json
    python roadmap_kit.py validate spec.json --strict
"""
import json
import os
import re
import datetime

import roadmap_kit as K

HERE = os.path.dirname(os.path.abspath(__file__))

PANELS_FIXED = [
    ("blue", "问题与目标", "Problem & Goal"),
    ("purple", "建模与网格", "Geometry, Mesh & Physics"),
    ("orange", "数值求解", "Numerical Solution"),
    ("orange", "验证与可信度", "Verification & Validation"),
    ("green", "结果与研判", "Results & AI Analysis"),
    ("teal", "结论与行动", "Verdict & Action"),
]
BAR_TITLE = "AI 参谋闭环 · AI Advisor Loop"
BAR_EN = "Monitor → Trigger → Evidence → Analyze → Advise → Feedback"
BAR_TAGS = ["关键变量监控", "阈值与状态指纹", "自动 / 手动触发",
            "证据与工具（MCP · 手册 · 理论）", "L0–L5 深度分析",
            "建议与红队", "采纳 / 否决回灌"]
CHAIN_LABEL = "仿真模拟主链"


def _norm(s):
    return re.sub(r"\s+", " ", str(s if s is not None else "")).strip()


def cut(s, n):
    s = _norm(s)
    if len(s) <= n:
        return s
    if n <= 1:
        return "…"
    return s[:n - 1].rstrip("，。；、,.;: ") + "…"


def fmt_val(v):
    if v is None:
        return ""
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, int):
        return str(v)
    if isinstance(v, float):
        if v != v or v in (float("inf"), float("-inf")):
            return "—"
        a = abs(v)
        if a != 0 and (a < 1e-3 or a >= 1e6):
            return "%.3g" % v
        return "%.4g" % v
    return _norm(v)


def _src(v):
    s = v.get("source") if isinstance(v.get("source"), dict) else {}
    return (_norm(s.get("type")).lower(), _norm(s.get("locator") or s.get("path") or ""))


def _unit(u):
    s = _norm(u)
    return "" if s in ("", "1", "-", "—", "1]") else s


def var_text(v):
    val = v.get("value")
    ref = v.get("reference") if isinstance(v.get("reference"), dict) else {}
    us = _unit(v.get("unit"))
    if val is None or val == "":
        rv = _norm(ref.get("value"))
        return cut(rv, 20) if rv else ""
    s = fmt_val(val)
    if us:
        s += " " + us
    return s


def var_line(v):
    name = _norm(v.get("name") or v.get("id") or "")
    val = var_text(v)
    if name and val:
        return cut(name + "：" + val, 30)
    return cut(name or val, 30)


def _card(title, en, icon):
    return {"title": cut(title, 30), "en": cut(en, 34), "icon": icon}


def valid_case(case):
    """算例名白名单：字母数字 _ - . 开头，不允许 ./.. 或路径分隔符（--case 直接拼文件路径）。"""
    c = str(case or "")
    return bool(re.match(r"^[A-Za-z0-9_-][A-Za-z0-9_.-]*$", c)) and c not in (".", "..")


def load_state(root, case):
    """从工作区 var/simdesk/advisor 读出一条线的 state（task / watch / 最新 advice）。"""
    if not valid_case(case):
        return {"case": "", "task": {}, "watch": {}, "advice": {}}
    base = os.path.join(root, "var", "simdesk", "advisor")

    def _j(p):
        try:
            with open(p, encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return None

    task = _j(os.path.join(base, "tasks", str(case) + ".json")) or {}
    watch = _j(os.path.join(base, "watch", str(case) + ".json")) or {}
    advice = {}
    p = os.path.join(base, "advice", str(case) + ".jsonl")
    try:
        with open(p, encoding="utf-8") as f:
            lines = [l for l in f.read().splitlines() if l.strip()]
        if lines:
            advice = json.loads(lines[-1])
    except Exception:
        pass
    return {"case": case, "task": task, "watch": watch, "advice": advice}


def autofill_dict(state, opts=None):
    """state -> spec dict（确定性；缺字段留空）。"""
    opts = opts or {}
    st = state if isinstance(state, dict) else {}
    task = st.get("task") if isinstance(st.get("task"), dict) else {}
    watch = st.get("watch") if isinstance(st.get("watch"), dict) else {}
    advice = st.get("advice") if isinstance(st.get("advice"), dict) else {}
    case = _norm(st.get("case") or task.get("case") or opts.get("case") or "")

    goal = _norm(task.get("goal"))
    dc = [d for d in (task.get("doneCriteria") or []) if isinstance(d, dict)]
    ki = [d for d in (task.get("knownIssues") or []) if isinstance(d, dict)]
    cons = [_norm(c) for c in (task.get("constraints") or []) if c]
    ph = task.get("physics") if isinstance(task.get("physics"), dict) else {}
    models = [_norm(m) for m in (ph.get("models") or []) if m]
    assum = [_norm(a) for a in (ph.get("assumptions") or []) if a]
    mech = [_norm(m) for m in (ph.get("mechanisms") or []) if m]
    vars_ = [v for v in (watch.get("variables") or []) if isinstance(v, dict)]
    verdict = advice.get("verdict") if isinstance(advice.get("verdict"), dict) else {}
    conf = _norm(verdict.get("confidence") or advice.get("confidence") or "")
    findings = [f for f in (advice.get("findings") or []) if isinstance(f, dict)]
    recs = [r for r in (advice.get("recommendations") or []) if isinstance(r, dict)]
    kms = [k for k in (advice.get("keyMetrics") or []) if isinstance(k, dict)]

    today = datetime.date.today().isoformat()
    # 日期 = 本次生成日期（opts.now 或今天）；不再用 advice.at（让前一天研判的图写着前一天的日期，易误读）
    gen = (str(opts.get("now") or "") or today)[:10]

    solver_vars = [v for v in vars_ if _src(v)[0] == "solver"]
    _order = {"progress": 0, "health": 1, "target": 2, "reference": 3, "lever": 4}
    solver_vars.sort(key=lambda v: _order.get(_norm(v.get("kind")).lower(), 9))
    ref_vars = [v for v in vars_ if _norm(v.get("kind")).lower() in ("target", "reference")]
    ver_findings = [f for f in findings if _norm(f.get("layer")).upper() in ("L3", "L4")]

    # ① 问题与目标
    p1 = [
        _card(goal, "Research question", "magnifier"),
        _card("；".join(_norm(d.get("text")) for d in dc[:2] if d.get("text")), "Done criteria", "target"),
        _card(_norm(ki[0].get("what")) if ki else "",
              ("Known issue · " + _norm(ki[0].get("severity"))) if ki and ki[0].get("severity") else "Known issue", "shield"),
        _card(cons[0] if cons else "", "Constraints", "sliders"),
    ]
    # ② 建模与网格
    p2 = [
        _card(" / ".join(models), "Physics models", "cube"),
        _card("；".join(assum), "Assumptions", "droplet"),
        _card("；".join(mech), "Mechanisms", "boundary"),
        _card(_norm(ki[1].get("what")) if len(ki) > 1 else (cons[1] if len(cons) > 1 else ""), "Further notes", "mesh"),
    ]
    # ③ 数值求解（solver 变量）
    p3_icons = ["chip", "clock", "curve", "gauge"]
    p3_en = ["Solver", "Time step / transient", "Residuals", "Monitors"]
    p3 = []
    for i in range(4):
        if i < len(solver_vars):
            v = solver_vars[i]
            t, loc = _src(v)
            p3.append(_card(var_line(v), (loc or t), p3_icons[i]))
        else:
            p3.append(_card("", p3_en[i], p3_icons[i]))
    # ④ 验证与可信度
    p4_icons = ["nested", "steps", "scale", "book"]
    p4_en = ["Verification (GCI)", "Time-step / transient", "Conservation", "Benchmark"]
    p4_items = []
    for v in ref_vars:
        t, loc = _src(v)
        ref = v.get("reference") if isinstance(v.get("reference"), dict) else {}
        en = _norm(ref.get("value")) or ((t + ":" + loc) if (t or loc) else "Reference")
        p4_items.append((var_line(v), en))
    for f in ver_findings:
        p4_items.append((_norm(f.get("title")), " · ".join(x for x in [_norm(f.get("id")), _norm(f.get("severity"))] if x) or "Finding"))
    p4 = []
    for i in range(4):
        t, en = p4_items[i] if i < len(p4_items) else ("", p4_en[i])
        p4.append(_card(t, en, p4_icons[i]))
    # ⑤ 结果与研判
    p5_icons = ["curve2", "bars", "magnifier", "shield"]
    p5_items = []
    for k in kms[:3]:
        t = _norm(k.get("name")) + " " + fmt_val(k.get("value")) + ((" " + _unit(k.get("unit"))) if _unit(k.get("unit")) else "")
        en = ("target " + _norm(k.get("target"))) if k.get("target") else (_norm(k.get("status")) or "Key metric")
        p5_items.append((t, en))
    fi = 0
    while len(p5_items) < 4 and fi < len(findings):
        f = findings[fi]
        fi += 1
        layer = _norm(f.get("layer")).upper() or "L0"
        p5_items.append((_norm(f.get("title")),
                         " · ".join(x for x in [_norm(f.get("id")), layer, _norm(f.get("severity"))] if x)))
    p5 = []
    for i in range(4):
        t, en = p5_items[i] if i < len(p5_items) else ("", ["Key metric", "Finding", "Finding", "Finding"][i])
        p5.append(_card(t, en, p5_icons[i]))
    # ⑥ 结论与行动
    p6_icons = ["checksquare", "bubble", "bubble", "doc"]
    p6 = [_card(_norm(verdict.get("summary")), "Verdict" + (" · " + conf if conf else ""), p6_icons[0])]
    for i in range(3):
        if i < len(recs):
            r = recs[i]
            pr = _norm(r.get("priority")).upper()
            act = (("[" + pr + "] ") if pr else "") + _norm(r.get("action"))
            en = " · ".join(x for x in [_norm(r.get("id")), _norm(r.get("acceptance"))] if x) or "Recommendation"
            p6.append(_card(act, en, p6_icons[i + 1]))
        else:
            p6.append(_card("", "Recommendation " + str(i + 1), p6_icons[i + 1]))

    cards_all = [p1, p2, p3, p4, p5, p6]
    panels = []
    for idx, (color, zt, en) in enumerate(PANELS_FIXED):
        panels.append({"color": color, "title": zt, "en": en, "cards": cards_all[idx]})
    htitle = "技术路线图"
    if case:
        htitle = (case + " · 技术路线图") if len(case) + 6 <= 22 else case
    return {
        "columns": 3,
        "numbering": True,
        "header": {
            "title": cut(htitle, 24),
            "subtitle": cut(("SIM-DESK AI 参谋 ｜ " + goal) if goal else "SIM-DESK AI 参谋 · 自动生成", 44),
            "meta": "Technical Roadmap · " + gen,
        },
        "panels": panels,
        "chainLabel": CHAIN_LABEL,
        "bar": {"title": BAR_TITLE, "en": BAR_EN, "tags": list(BAR_TAGS)},
        "caption": cut("图 · " + (case or "算例") + " 技术路线图（AI 参谋自动生成 · 确定性渲染 · " + gen + "）", 100),
    }


def autofill_spec(state, opts=None):
    """state -> roadmap_kit.Spec。"""
    return K.Spec.from_dict(autofill_dict(state, opts))


def autofill_report(spec, state=None):
    """填字报告：已填 / 总数 / 空输入口 / 警告。"""
    slots = K.slots_json(spec)
    filled = [s for s in slots if s.get("filled")]
    empty = [s["id"] for s in slots if not s.get("filled")]
    return {"filled": len(filled), "total": len(slots), "emptySlots": empty,
            "warnings": list(spec.validate())}
