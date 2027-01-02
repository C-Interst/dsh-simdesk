# -*- coding: utf-8 -*-
"""roadmap_kit —— 技术路线图模块（可自由调用）。

一个模块同时给出三种用法：
  1. 空白模板   render(blank_spec())      每个文字位置都是「输入口」（虚线框），无任何文字
  2. 填字出图   render(Spec.from_dict(d)) 把数据填进输入口，得到完整技术路线图
  3. 网页填字   build_editor(spec, path)  单文件 HTML，在浏览器里直接往输入口打字

版式引擎是自适应的：面板数量 / 列数 / 每面板卡片数 / 标签数都可以变，
高度不够时先压卡片高度，再不够就长高画布（并在 report 里说明）。

文字一律交给字体渲染（本机微软雅黑 / Noto Sans SC），不存在字形臆造；
每个输入口都带 box / 字号 / 粗细 / 对齐 / 最大宽度，外部系统也能自己叠字。

CLI:
  python roadmap_kit.py blank  --out template
  python roadmap_kit.py render spec.json --out out --theme light --dpi 200
  python roadmap_kit.py slots  spec.json
  python roadmap_kit.py new    --out spec.json
"""
from __future__ import annotations
from xml.sax.saxutils import quoteattr as _quoteattr

import argparse
import json
import math
import os
import sys
from dataclasses import dataclass, field

from PIL import ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
FONT_R = "C:/Windows/Fonts/msyh.ttc"
FONT_B = "C:/Windows/Fonts/msyhbd.ttc"
FONT_STACK = ("'Microsoft YaHei','Noto Sans SC','Source Han Sans SC',"
              "'Heiti SC',sans-serif")

_fonts: dict = {}


def measure(s: str, size: float, bold: bool = False) -> float:
    """按真实字形量文本宽度（像素）。"""
    px = max(1, int(round(size)))
    key = (px, bold)
    if key not in _fonts:
        _fonts[key] = ImageFont.truetype(FONT_B if bold else FONT_R, px)
    return _fonts[key].getlength(s) * 1.02      # 2% 安全余量


_CHAR_W: dict = {}


def char_widths() -> dict:
    """按 1px 字号归一化的字符宽度表（ASCII + 常用全角），供网页端量字用。"""
    if not _CHAR_W:
        for bold in (False, True):
            f = ImageFont.truetype(FONT_B if bold else FONT_R, 200)
            tbl = {}
            for ch in [chr(c) for c in range(32, 127)] + list("·—→←↑↓｜（）「」《》、。，：；！？…×÷±≤≥"):
                tbl[ch] = round(f.getlength(ch) / 200.0, 4)
            _CHAR_W["bold" if bold else "regular"] = tbl
    return _CHAR_W


def fit(s: str, size: float, bold: bool, maxw: float, min_size: float = 9.0):
    """字号自适应：先缩字号，缩到下限还放不下就报溢出（不截断文字）。"""
    cur = size
    while cur > min_size and measure(s, cur, bold) > maxw:
        cur -= 0.5
    return cur, measure(s, cur, bold) <= maxw


# ------------------------------------------------------------------ 配色
ACCENT = {
    "blue": ("#2563eb", "#f5f9ff"),
    "purple": ("#6d4fd0", "#faf8ff"),
    "orange": ("#b86e12", "#fffaf1"),
    "green": ("#178a58", "#f3fdf8"),
    "teal": ("#0f7c7d", "#f2fcfc"),
    "gray": ("#475569", "#f8fafc"),
}
PALETTE = list(ACCENT)


def _mix(a: str, b: str, t: float) -> str:
    a, b = a.lstrip("#"), b.lstrip("#")
    out = []
    for i in (0, 2, 4):
        ca, cb = int(a[i:i + 2], 16), int(b[i:i + 2], 16)
        out.append(round(ca + (cb - ca) * t))
    return "#%02x%02x%02x" % tuple(out)


THEMES = {
    "light": dict(
        bg="#ffffff", grid="#e9eef6", text="#0f172a", sub="#64748b",
        panel="#ffffff", panelBorder="#dbe3ee", card="#ffffff",
        cardBorder="#e6ebf3", rule="#e2e8f0", bar="#f8fafc", barBorder="#dbe3ee",
        tagBg="#ffffff", tagBorder="#d5dde9", tagText="#334155",
        chain="#2563eb", loop="#0f7c7d", corner="#cbd5e1",
        port="#94a3b8", portFill="#f8fafc",
        accent={k: v[0] for k, v in ACCENT.items()},
        tint={k: v[1] for k, v in ACCENT.items()},
        badgeText="#ffffff",
    ),
    "dark": dict(
        bg="#0b1220", grid="#182235", text="#e8edf5", sub="#8fa2bd",
        panel="#101a2c", panelBorder="#243350", card="#152136",
        cardBorder="#26375a", rule="#22304a", bar="#101a2c", barBorder="#243350",
        tagBg="#162238", tagBorder="#2b3d63", tagText="#d6e0ee",
        chain="#5b9dff", loop="#35c2c3", corner="#2c3d5c",
        port="#4a5d7e", portFill="#0f1a2b",
        accent={"blue": "#5b9dff", "purple": "#a98bf5", "orange": "#eda44f",
                "green": "#3fcf93", "teal": "#35c2c3", "gray": "#9fb0c7"},
        tint={}, badgeText="#0b1220",
    ),
}
THEMES["dark"]["tint"] = {
    k: _mix(v, THEMES["dark"]["panel"], 0.80) for k, v in THEMES["dark"]["accent"].items()
}


# ------------------------------------------------------------------ 图标库（30x30 线稿）
def _arc(cx, cy, r, a0, a1, n=26):
    pts = []
    for i in range(n + 1):
        t = math.radians(a0 + (a1 - a0) * i / n)
        pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return pts


def _cubic(p0, p1, p2, p3, n=20):
    out = []
    for i in range(n + 1):
        t = i / n
        m = 1 - t
        out.append((m ** 3 * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0]
                    + t ** 3 * p3[0],
                    m ** 3 * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1]
                    + t ** 3 * p3[1]))
    return out


def _chev(x, y, dx, dy, s=2.6):
    d = math.hypot(dx, dy)
    ux, uy = dx / d, dy / d
    px, py = -uy, ux
    bx, by = x - ux * s, y - uy * s
    return [(bx + px * s * 0.8, by + py * s * 0.8), (x, y),
            (bx - px * s * 0.8, by - py * s * 0.8)]


def _L(pts):
    return ("line", pts)


def _C(cx, cy, r, fill=False):
    return ("circle", cx, cy, r, fill)


def _R(x, y, w, h, r=0.0):
    return ("rect", x, y, w, h, r)


def _build_icons():
    ic = {}
    ic["cube"] = [_L([(15, 3.5), (25.5, 9.2), (25.5, 20.8), (15, 26.5), (4.5, 20.8),
                      (4.5, 9.2), (15, 3.5)]),
                  _L([(4.5, 9.2), (15, 15), (25.5, 9.2)]), _L([(15, 15), (15, 26.5)])]
    ic["mesh"] = [_R(4.5, 4.5, 21, 21, 2), _L([(11.5, 4.5), (11.5, 25.5)]),
                  _L([(18.5, 4.5), (18.5, 25.5)]), _L([(4.5, 11.5), (25.5, 11.5)]),
                  _L([(4.5, 18.5), (25.5, 18.5)])]
    ic["droplet"] = [_L(_arc(15, 17.5, 7.5, 180, 0) + [(15, 4)]
                        + _arc(15, 17.5, 7.5, 180, 0)[:1]),
                     _L(_arc(15, 17.5, 4.2, 150, 60))]
    ic["flame"] = [_L([(15, 3.5), (19.5, 9.5), (21.5, 14), (21.5, 19.5), (18, 25.5),
                       (12, 25.5), (8.5, 19.5), (8.5, 15), (11, 11), (13, 14.5),
                       (15, 3.5)]),
                   _L(_arc(15, 20.5, 3.2, 180, 0))]
    ic["boundary"] = [_R(10, 10, 10, 10, 1.5),
                      _L([(2.5, 15), (7.5, 15)]), _L(_chev(7.5, 15, 1, 0)),
                      _L([(27.5, 15), (22.5, 15)]), _L(_chev(22.5, 15, -1, 0)),
                      _L([(15, 2.5), (15, 7.5)]), _L(_chev(15, 7.5, 0, 1)),
                      _L([(15, 27.5), (15, 22.5)]), _L(_chev(15, 22.5, 0, -1))]
    ic["chip"] = [_R(8.5, 8.5, 13, 13, 2), _R(12.5, 12.5, 5, 5, 1)] + [
        _L([(x, a), (x, b)]) for x, a, b in
        ((12, 8.5, 5), (18, 8.5, 5), (12, 21.5, 25), (18, 21.5, 25))] + [
        _L([(y, a), (y, b)]) for y, a, b in
        ((12, 8.5, 5), (18, 8.5, 5), (12, 21.5, 25), (18, 21.5, 25))]
    ic["clock"] = [_C(15, 15, 10.5), _L([(15, 8.5), (15, 15), (19.5, 18)])]
    ic["curve"] = [_L([(4.5, 4.5), (4.5, 25.5), (25.5, 25.5)]),
                   _L(_cubic((7, 8), (13, 20), (17, 22), (25, 22.5))), _C(7, 8, 1.5, True)]
    ic["curve2"] = [_L([(4.5, 4.5), (4.5, 25.5), (25.5, 25.5)]),
                    _L(_cubic((7, 22), (10, 12), (14, 12), (16, 12))
                       + _cubic((16, 12), (19, 12), (21, 8), (25, 5))[1:]),
                    _C(16, 12, 1.6, True)]
    ic["gauge"] = [_L(_arc(15, 21, 10.5, 180, 360)), _L([(15, 21), (19.5, 13.8)]),
                   _C(15, 21, 1.8, True), _L([(4.5, 21), (6.8, 21)]),
                   _L([(23.2, 21), (25.5, 21)]), _L([(15, 10.5), (15, 12.8)])]
    ic["check"] = [_C(15, 15, 10.5), _L([(9.8, 15.4), (13.4, 19), (20.2, 11.8)])]
    ic["checksquare"] = [_R(4.5, 4.5, 21, 21, 3),
                         _L([(9.5, 15.5), (13.5, 19.5), (20.5, 11.5)])]
    ic["magnifier"] = [_C(13, 13, 7.5), _L([(18.6, 18.6), (26, 26)])]
    ic["target"] = [_C(15, 15, 10.5), _C(15, 15, 5.5), _C(15, 15, 1.8, True)]
    ic["sliders"] = [_L([(4.5, 8.5), (25.5, 8.5)]), _L([(4.5, 15), (25.5, 15)]),
                     _L([(4.5, 21.5), (25.5, 21.5)]),
                     _C(11, 8.5, 2.5, "bg"), _C(19.5, 15, 2.5, "bg"),
                     _C(13.5, 21.5, 2.5, "bg")]
    ic["nested"] = [_R(4.5, 4.5, 21, 21, 2), _R(9.5, 9.5, 11, 11, 1),
                    _L([(4.5, 4.5), (9.5, 9.5)]), _L([(25.5, 4.5), (20.5, 9.5)]),
                    _L([(4.5, 25.5), (9.5, 20.5)]), _L([(25.5, 25.5), (20.5, 20.5)])]
    ic["steps"] = [_L([(4.5, 4.5), (4.5, 25.5), (25.5, 25.5)]),
                   _L([(7, 24), (11.5, 24), (11.5, 19), (16, 19), (16, 14),
                       (20.5, 14), (20.5, 9), (25, 9)])]
    ic["scale"] = [_L([(15, 6), (15, 24)]), _L([(9.5, 24), (20.5, 24)]),
                   _L([(5.5, 10), (24.5, 10)]),
                   _L([(5.5, 10), (3, 17.5), (8, 17.5), (5.5, 10)]),
                   _L([(24.5, 10), (22, 17.5), (27, 17.5), (24.5, 10)])]
    left = [(15, 8.5), (12, 6.2), (4.5, 6.8), (4.5, 22.2), (12, 21.6), (15, 23.8)]
    ic["book"] = [_L(left), _L([(30 - x, y) for x, y in left]),
                  _L([(15, 8.5), (15, 23.8)])]
    ic["bars"] = [_L([(4.5, 25.5), (25.5, 25.5)]), _R(7, 17, 4, 8.5, 0.8),
                  _R(13, 11.5, 4, 14, 0.8), _R(19, 6, 4, 19.5, 0.8)]
    ic["shield"] = [_L([(15, 4), (25, 7.5), (25, 14.5), (22.2, 21.4), (15, 25.5),
                        (7.8, 21.4), (5, 14.5), (5, 7.5), (15, 4)]),
                    _L([(11, 15.2), (14, 18.2), (19.5, 12.4)])]
    ic["bubble"] = [_L([(5, 6.5), (25, 6.5), (26.5, 8), (26.5, 18), (25, 19.5),
                        (14, 19.5), (9.5, 23.5), (9.5, 19.5), (5, 19.5), (3.5, 18),
                        (3.5, 8), (5, 6.5)]),
                    _L([(8.5, 11.5), (21.5, 11.5)]), _L([(8.5, 15.5), (16.5, 15.5)])]
    ic["eye"] = [_L(_cubic((3, 15), (8, 8), (22, 8), (27, 15))),
                 _L(_cubic((3, 15), (8, 22), (22, 22), (27, 15))), _C(15, 15, 3.5)]
    ic["doc"] = [_L([(8, 4.5), (18, 4.5), (24, 10.5), (24, 25.5), (8, 25.5), (8, 4.5)]),
                 _L([(18, 4.5), (18, 10.5), (24, 10.5)]),
                 _L([(11.5, 15), (20.5, 15)]), _L([(11.5, 19), (20.5, 19)]),
                 _L([(11.5, 23), (17, 23)])]
    ic["robot"] = [_R(6.5, 10, 17, 12.5, 3), _L([(15, 10), (15, 6.5)]),
                   _C(15, 5, 1.7, True), _C(11.5, 16, 1.6, True), _C(18.5, 16, 1.6, True),
                   _L([(12.5, 20), (17.5, 20)]), _L([(4, 14.5), (4, 18)]),
                   _L([(26, 14.5), (26, 18)])]
    ic["brain"] = [_L(_arc(15, 15, 10.5, 100, 260)), _L(_arc(15, 15, 10.5, 280, 80)),
                   _L([(15, 4.5), (15, 25.5)]), _L([(9, 10), (12.5, 13)]),
                   _L([(21, 10), (17.5, 13)]), _L([(8.5, 18), (12.5, 18)]),
                   _L([(21.5, 18), (17.5, 18)])]
    ic["arrow"] = [_L([(4.5, 15), (24, 15)]), _L([(17, 8.5), (24.5, 15), (17, 21.5)])]
    ic["loop"] = [_L(_arc(15, 15, 9.5, 40, 320)), _L([(19.5, 6.5), (22.5, 11.5),
                                                       (17.2, 11.2)])]
    return ic


ICONS = _build_icons()


# ------------------------------------------------------------------ 规格
DEFAULT_LAYOUT = dict(
    margin=41, col_gap=60, row_gap=40, bar_gap=24, title_h=56, card_h=56,
    card_gap=8, card_pad=14, card_x_pad=16, header_bottom=108, bottom_reserve=80,
    bar_pad=24, tag_h=36, tag_gap=26, tag_line_gap=10, icon=30,
)


@dataclass
class Spec:
    """一份路线图规格。字段全都可以是空字符串 —— 空就是输入口。"""
    data: dict = field(default_factory=dict)

    # ---- 便捷访问
    @property
    def panels(self):
        return self.data.get("panels", [])

    @property
    def layout(self):
        d = dict(DEFAULT_LAYOUT)
        d.update(self.data.get("layout", {}))
        return d

    @classmethod
    def from_dict(cls, d: dict) -> "Spec":
        d = json.loads(json.dumps(d))          # 深拷贝，避免改到调用方
        d.setdefault("panels", [])
        d.setdefault("header", {})
        d.setdefault("bar", {})
        d["bar"].setdefault("tags", [])
        for i, p in enumerate(d["panels"]):
            p.setdefault("color", PALETTE[i % len(PALETTE)])
            p.setdefault("cards", [])
            for c in p["cards"]:
                c.setdefault("icon", None)
        return cls(d)

    @classmethod
    def load(cls, path: str) -> "Spec":
        with open(path, encoding="utf-8") as f:
            return cls.from_dict(json.load(f))

    def to_dict(self) -> dict:
        return json.loads(json.dumps(self.data))

    # ---- 校验
    def validate(self) -> list:
        warn = []
        for i, p in enumerate(self.panels):
            if p.get("color") not in ACCENT:
                warn.append(f"panels[{i}].color={p.get('color')!r} 不在调色板，"
                            f"可选 {PALETTE}；已按 blue 处理")
            for j, c in enumerate(p.get("cards", [])):
                ic = c.get("icon")
                if ic is not None and ic not in ICONS:
                    warn.append(f"panels[{i}].cards[{j}].icon={ic!r} 不在图标库，"
                                f"已省略；可选 {sorted(ICONS)}")
        if not self.panels:
            warn.append("panels 为空：没有面板可画")
        return warn


def blank_spec(columns: int = 3, panels: int = 6, cards: int = 4,
               tags: int = 7, numbering: bool = False) -> Spec:
    """空白模板：结构齐全，文字全空 —— 每个位置都是一个输入口。

    numbering=False 时连面板序号也不画，得到完全无字的底图。
    """
    icons = ["magnifier", "target", "check", "sliders",
             "cube", "droplet", "boundary", "mesh",
             "chip", "clock", "curve", "gauge",
             "nested", "steps", "scale", "book",
             "curve2", "bars", "magnifier", "shield",
             "checksquare", "bubble", "eye", "doc"]
    ps = []
    for i in range(panels):
        ps.append(dict(
            color=PALETTE[i % len(PALETTE)], title="", en="",
            cards=[dict(title="", en="",
                        icon=icons[(i * cards + j) % len(icons)])
                   for j in range(cards)],
        ))
    return Spec.from_dict(dict(
        columns=columns, numbering=numbering,
        header=dict(title="", subtitle="", meta=""),
        panels=ps, chainLabel="",
        bar=dict(title="", en="", tags=[""] * tags),
        caption="",
    ))


def default_spec() -> Spec:
    """示例：仿真模拟技术路线图（文字齐全，可直接当模板改）。"""
    return Spec.from_dict({
        "columns": 3, "numbering": True,
        "header": {
            "title": "仿真模拟 · 技术路线图",
            "subtitle": "SIM-DESK · AI 仿真参谋 ｜ Simulation Workflow & AI Advisor",
            "meta": "Technical Roadmap · 2026-12-22",
        },
        "panels": [
            {"color": "blue", "title": "问题与目标", "en": "Problem & Goal", "cards": [
                {"title": "研究问题", "en": "Research question", "icon": "magnifier"},
                {"title": "目标", "en": "Objective", "icon": "target"},
                {"title": "完成判据", "en": "Acceptance criteria", "icon": "check"},
                {"title": "口径与约束", "en": "Definitions & constraints", "icon": "sliders"}]},
            {"color": "purple", "title": "建模与网格", "en": "Geometry, Mesh & Physics", "cards": [
                {"title": "几何建模", "en": "Geometry modeling", "icon": "cube"},
                {"title": "物理场（流动 / 传热 / 组分 / 多相）",
                 "en": "Flow / heat / species / multiphase", "icon": "droplet"},
                {"title": "边界条件与物性", "en": "Boundary conditions & properties",
                 "icon": "boundary"},
                {"title": "网格质量（y+ / 正交质量 / 边界层）",
                 "en": "y+ / orthogonality / boundary layers", "icon": "mesh"}]},
            {"color": "orange", "title": "数值求解", "en": "Numerical Solution", "cards": [
                {"title": "求解器（Fluent · COMSOL · OpenFOAM）", "en": "Solver selection",
                 "icon": "chip"},
                {"title": "稳态 / 瞬态与时间步", "en": "Steady / transient & time step",
                 "icon": "clock"},
                {"title": "迭代残差", "en": "Iteration residuals", "icon": "curve"},
                {"title": "监测量（温度 · 流量 · 组分）",
                 "en": "Monitors: temperature / flow / species", "icon": "gauge"}]},
            {"color": "orange", "title": "验证与可信度", "en": "Verification & Validation",
             "cards": [
                {"title": "网格无关性 GCI", "en": "Grid convergence index", "icon": "nested"},
                {"title": "时间步无关性", "en": "Time-step independence", "icon": "steps"},
                {"title": "守恒校核（质量 / 能量）", "en": "Mass & energy conservation",
                 "icon": "scale"},
                {"title": "与理论 / 实验 / 基准对照", "en": "Theory / experiment / benchmark",
                 "icon": "book"}]},
            {"color": "green", "title": "结果与研判", "en": "Results & AI Analysis", "cards": [
                {"title": "关键变量", "en": "Key variables", "icon": "curve2"},
                {"title": "关键数字", "en": "Key numbers", "icon": "bars"},
                {"title": "发现（数值 / 物理）", "en": "Findings: numerical / physical",
                 "icon": "magnifier"},
                {"title": "置信度与局限", "en": "Confidence & limitations", "icon": "shield"}]},
            {"color": "teal", "title": "结论与行动", "en": "Verdict & Action", "cards": [
                {"title": "结论", "en": "Verdict", "icon": "checksquare"},
                {"title": "建议（动作 + 验证判据 + 停止条件）",
                 "en": "Action + check + stop condition", "icon": "bubble"},
                {"title": "红队复核", "en": "Red-team review", "icon": "eye"},
                {"title": "导出报告 / 路线图", "en": "Export report / roadmap", "icon": "doc"}]},
        ],
        "chainLabel": "仿真模拟主链",
        "bar": {
            "title": "AI 参谋闭环 · AI Advisor Loop",
            "en": "Monitor → Trigger → Evidence → Analyze → Advise → Feedback",
            "tags": ["关键变量监控", "阈值与状态指纹", "自动 / 手动触发",
                     "证据与工具（MCP · 手册 · 理论）", "L0–L5 深度分析",
                     "建议与红队", "采纳 / 否决回灌"],
        },
        "caption": ("图 · 仿真模拟技术路线图（问题与目标 → 建模与网格 → 数值求解 → "
                    "验证与可信度 → 结果与研判 → 结论与行动 ｜ AI 参谋闭环）"),
    })


# ------------------------------------------------------------------ 输入口
@dataclass
class Slot:
    """一个文字输入口。"""
    id: str
    kind: str
    x: float
    y: float
    w: float
    h: float
    size: float
    bold: bool
    anchor: str            # start | middle | end
    color: str             # 主题键
    text: str = ""
    path: list = field(default_factory=list)
    blank_w: float = 0.0   # 文字为空时输入口的默认宽度
    port: bool = True      # 空时是否画虚线输入口
    owner: str = ""

    def box(self):
        return (self.x, self.y, self.w, self.h)

    def maxw(self):
        return max(10.0, self.w - 8.0)

    def baseline(self, size=None):
        s = size if size is not None else self.size
        return self.y + self.h / 2 + s * 0.34


# ------------------------------------------------------------------ 版式
@dataclass
class PanelGeom:
    idx: int
    col: int
    row: int
    x: float
    y: float
    w: float
    h: float
    color: str
    cards: list = field(default_factory=list)   # [(x, y, w, h)]
    title: str = ""
    en: str = ""


def _panel_h(ncards: int, L: dict) -> float:
    n = max(1, ncards)
    return (L["title_h"] + 2 * L["card_pad"] + n * L["card_h"]
            + (n - 1) * L["card_gap"])


def _tag_layout(tags, area_w, L):
    """标签排布：一行放不下就缩字号，再放不下就折成多行。"""
    n = len(tags)
    if n == 0:
        return dict(lines=[], widths=[], font=13, pad=13, tag_h=L["tag_h"],
                    line_h=L["tag_h"] + L["tag_line_gap"], arrow=0)
    blank_w = 130.0
    arrow = L["tag_gap"]

    def widths_for(font, pad):
        return [measure(t, font, True) + 2 * pad if t else blank_w for t in tags]

    for font, pad in ((13, 13), (13, 9), (12, 9), (12, 7), (11, 7), (11, 5), (10, 5)):
        ws = widths_for(font, pad)
        if sum(ws) + arrow * (n - 1) <= area_w:
            return dict(lines=[list(range(n))], widths=ws, font=font, pad=pad,
                        tag_h=L["tag_h"], line_h=L["tag_h"], arrow=arrow)
    font, pad = 12, 8
    ws = widths_for(font, pad)
    lines, cur, curw = [], [], 0.0
    for i, w in enumerate(ws):
        add = w if not cur else arrow + w
        if cur and curw + add > area_w:
            lines.append(cur)
            cur, curw = [i], w
        else:
            cur.append(i)
            curw += add
    lines.append(cur)
    return dict(lines=lines, widths=ws, font=font, pad=pad, tag_h=L["tag_h"],
                line_h=L["tag_h"] + L["tag_line_gap"], arrow=arrow)


def _gap_band_lines(panels) -> list:
    """穿过「行间空隙」的竖线 x 坐标（列内箭头 + 列间绕行的竖段）。"""
    xs = []
    for k in range(len(panels) - 1):
        a, b = panels[k], panels[k + 1]
        if a.col == b.col:
            xs.append(a.x + a.w / 2)
        else:
            xs.append(a.x + a.w + 24)
    return xs


def _place_chain_label(panels, W, M, pill_w, band_y):
    """把主链小标签放进行间空隙里最宽的一段，避开所有竖线。"""
    xs = sorted(_gap_band_lines(panels))
    cuts = [M]
    for x in xs:
        cuts += [x - 20, x + 20]
    cuts.append(W - M)
    free = [(cuts[i], cuts[i + 1]) for i in range(0, len(cuts) - 1, 2)
            if cuts[i + 1] - cuts[i] > 4]
    best = max(free, key=lambda iv: iv[1] - iv[0]) if free else (M, W - M)
    room = best[1] - best[0]
    w = min(pill_w, room)
    cx = (best[0] + best[1]) / 2
    return dict(x=cx - w / 2, y=band_y - 13, w=w, h=26, fits=pill_w <= room)


def layout(spec: Spec) -> dict:
    """把规格算成几何 + 输入口列表。高度不够先压卡片，再不够长高画布。"""
    L = spec.layout
    cv = spec.data.get("canvas", {})
    W = float(cv.get("width", 1600))
    H = float(cv.get("height", 1000))
    panels = spec.panels
    cols = max(1, int(spec.data.get("columns", 3)))
    rows = max(1, math.ceil(len(panels) / cols))
    M = L["margin"]
    colw = (W - 2 * M - (cols - 1) * L["col_gap"]) / cols
    bar_gap = max(L["bar_gap"], 40) if rows == 1 else L["bar_gap"]
    row_gap = L["row_gap"]

    # 每行卡片数最多的面板决定行高
    row_cards = [1] * rows
    for i, p in enumerate(panels):
        r = i % rows
        row_cards[r] = max(row_cards[r], len(p.get("cards", [])) or 1)

    title_area = 360.0
    bar_x, bar_w = M, W - 2 * M
    tag_area = bar_w - 64 - title_area - 22
    tags = spec.data.get("bar", {}).get("tags", [])
    tl = _tag_layout(tags, tag_area, L)
    bar_h = 2 * L["bar_pad"] + len(tl["lines"]) * tl["tag_h"] \
        + max(0, len(tl["lines"]) - 1) * L["tag_line_gap"]

    grow = 0.0
    chosen = None
    for card_h in (L["card_h"], 52, 48, 44, 40, 36):
        L2 = dict(L, card_h=card_h)
        rh = [_panel_h(n, L2) for n in row_cards]
        need = sum(rh) + (rows - 1) * row_gap + bar_gap + bar_h
        avail = H - L["header_bottom"] - L["bottom_reserve"]
        if need <= avail:
            chosen = (L2, rh)
            break
    if chosen is None:
        L2 = dict(L, card_h=36)
        rh = [_panel_h(n, L2) for n in row_cards]
        need = sum(rh) + (rows - 1) * row_gap + bar_gap + bar_h
        grow = need - (H - L["header_bottom"] - L["bottom_reserve"])
        H += grow
        chosen = (L2, rh)
    L, row_h = chosen

    # ---- 面板
    y = L["header_bottom"]
    row_y = []
    for r in range(rows):
        row_y.append(y)
        y += row_h[r] + row_gap
    bar_y = y - row_gap + bar_gap
    geoms = []
    for i, p in enumerate(panels):
        col, row = i // rows, i % rows
        px = M + col * (colw + L["col_gap"])
        py = row_y[row]
        ph = row_h[row]
        cards = []
        cw = colw - 2 * L["card_x_pad"]
        for j in range(len(p.get("cards", []))):
            cy = py + L["title_h"] + L["card_pad"] + j * (L["card_h"] + L["card_gap"])
            cards.append((px + L["card_x_pad"], cy, cw, L["card_h"]))
        geoms.append(PanelGeom(i, col, row, px, py, colw, ph,
                               p.get("color", "blue"), cards,
                               p.get("title", ""), p.get("en", "")))

    # ---- 输入口
    hd = spec.data.get("header", {})
    slots = []

    def add(sid, kind, x, y, w, h, size, bold, anchor, color, text,
            path, blank_w=0.0, port=True, owner=""):
        slots.append(Slot(sid, kind, x, y, w, h, size, bold, anchor, color,
                          text or "", path, blank_w, port, owner))

    add("header.title", "title", M + 18, 28, 430, 34, 32, True, "start", "text",
        hd.get("title", ""), ["header", "title"], 430, owner="页眉")
    add("header.subtitle", "subtitle", M + 18, 68, 660, 24, 15, False, "start", "sub",
        hd.get("subtitle", ""), ["header", "subtitle"], 660, owner="页眉")
    add("header.meta", "meta", W - M - 320, 44, 320, 24, 14, False, "end", "sub",
        hd.get("meta", ""), ["header", "meta"], 320, owner="页眉")

    for g, p in zip(geoms, panels):
        pi = g.idx
        add(f"panels[{pi}].title", "panelTitle", g.x + 60, g.y + 8,
            colw - 76, 21, 18, True, "start", f"accent:{g.color}",
            p.get("title", ""), ["panels", pi, "title"], 200, owner=f"面板{pi + 1}")
        add(f"panels[{pi}].en", "panelEn", g.x + 60, g.y + 32,
            colw - 76, 16, 12, False, "start", "sub",
            p.get("en", ""), ["panels", pi, "en"], 200, owner=f"面板{pi + 1}")
        for j, (c, (cx, cy, cw, ch)) in enumerate(zip(p.get("cards", []), g.cards)):
            # 卡片被压矮时，输入口高度与字号一起缩
            if ch >= 46:
                ts, es, th, eh = 15, 11, 22, 18
            elif ch >= 40:
                ts, es, th, eh = 13.5, 10, 19, 15
            else:
                ts, es, th, eh = 12.5, 9.5, 17, 13
            top = cy + (ch - (th + 3 + eh)) / 2
            add(f"panels[{pi}].cards[{j}].title", "cardTitle", cx + 62, top,
                cw - 74, th, ts, True, "start", "text",
                c.get("title", ""), ["panels", pi, "cards", j, "title"], 220,
                owner=f"面板{pi + 1} 卡片{j + 1}")
            add(f"panels[{pi}].cards[{j}].en", "cardEn", cx + 62, top + th + 3,
                cw - 74, eh, es, False, "start", "sub",
                c.get("en", ""), ["panels", pi, "cards", j, "en"], 200,
                owner=f"面板{pi + 1} 卡片{j + 1}")

    # 主链小标签：放进行间空隙，避开竖线
    chain_text = spec.data.get("chainLabel", "")
    chain_w = (measure(chain_text, 12, True) + 40) if chain_text else 140.0
    if rows > 1:
        band_y = row_y[0] + row_h[0] + row_gap / 2
        chain = _place_chain_label(geoms, W, M, chain_w, band_y)
    else:
        band_y = row_y[0] + row_h[0] + bar_gap / 2
        chain = dict(x=W / 2 - chain_w / 2, y=band_y - 13, w=chain_w, h=26,
                     fits=True)
    add("chainLabel", "chainLabel", chain["x"] + 24, chain["y"], chain["w"] - 28,
        chain["h"], 12, True, "middle", "chain", chain_text, ["chainLabel"], 130,
        port=False, owner="主链")

    # 底部横条（标题块在横条内垂直居中）
    bar = spec.data.get("bar", {})
    blk = 24 + 3 + 17
    btop = bar_y + (bar_h - blk) / 2
    add("bar.title", "barTitle", bar_x + 64, btop, title_area, 24, 18, True,
        "start", "accent:gray", bar.get("title", ""), ["bar", "title"], title_area,
        owner="底部横条")
    add("bar.en", "barEn", bar_x + 64, btop + 27, title_area, 17, 11, False,
        "start", "sub", bar.get("en", ""), ["bar", "en"], title_area, owner="底部横条")

    area0 = bar_x + 64 + title_area
    area1 = bar_x + bar_w - 22
    tag_boxes = {}
    for li, line in enumerate(tl["lines"]):
        lw = sum(tl["widths"][i] for i in line) + tl["arrow"] * (len(line) - 1)
        tx = area0 + (area1 - area0 - lw) / 2
        ty = bar_y + L["bar_pad"] + li * tl["line_h"]
        for i in line:
            w = tl["widths"][i]
            tag_boxes[i] = (tx, ty, w, tl["tag_h"])
            add(f"bar.tags[{i}]", "tag", tx, ty, w, tl["tag_h"], tl["font"], True,
                "middle", "tagText", tags[i], ["bar", "tags", i], 130,
                port=False, owner="底部横条")
            tx += w + tl["arrow"]

    add("caption", "caption", W / 2 - 450, H - 56, 900, 24, 13, False, "middle",
        "sub", spec.data.get("caption", ""), ["caption"], 900, owner="图注")

    tag_layout = dict(tl)
    tag_layout.update(area0=area0, area1=area1, blank_w=130.0,
                      line_gap=L["tag_line_gap"], bar_pad=L["bar_pad"],
                      bar_y=bar_y, bar_h=bar_h, bar_x=bar_x, bar_w=bar_w)
    return dict(W=W, H=H, L=L, cols=cols, rows=rows, colw=colw, row_y=row_y,
                row_h=row_h, panels=geoms, slots=slots, bar=dict(x=bar_x, y=bar_y,
                w=bar_w, h=bar_h, tags=tag_boxes, tag_layout=tag_layout),
                chain=chain, grow=grow, title_area=title_area)


# ------------------------------------------------------------------ 画布后端
def _resolve(T, key):
    if key.startswith("accent:"):
        return T["accent"].get(key.split(":", 1)[1], T["accent"]["blue"])
    return T.get(key, "#000000")


class SvgCanvas:
    def __init__(self, theme):
        self.t = THEMES[theme] if isinstance(theme, str) else theme
        self.o = []
        self._clip = 0

    def begin(self, W, H):
        self.o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:.0f}" '
                  f'height="{H:.0f}" viewBox="0 0 {W:.0f} {H:.0f}" '
                  f'font-family="{FONT_STACK}">']

    def rect(self, x, y, w, h, fill=None, stroke=None, sw=1.0, r=0.0, clip=None,
             dash=None):
        rx = f' rx="{r:.2f}"' if r else ""
        s = (f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="{h:.2f}"{rx}'
             f' fill="{fill or "none"}"'
             + (f' stroke="{stroke}" stroke-width="{sw}"' if stroke else "")
             + (f' stroke-dasharray="{dash}"' if dash else "") + "/>")
        if clip:
            self._clip += 1
            cid = f"cp{self._clip}"
            cx, cy, cw, ch, cr = clip
            self.o.append(f'<clipPath id="{cid}"><rect x="{cx:.2f}" y="{cy:.2f}" '
                          f'width="{cw:.2f}" height="{ch:.2f}" rx="{cr:.2f}"/>'
                          f'</clipPath>')
            s = s[:-2] + f' clip-path="url(#{cid})"/>'
        self.o.append(s)

    def line(self, pts, color, sw=1.0, dash=None):
        d = " ".join(f"{p[0]:.2f},{p[1]:.2f}" for p in pts)
        ds = f' stroke-dasharray="{dash}"' if dash else ""
        self.o.append(f'<polyline points="{d}" fill="none" stroke="{color}" '
                      f'stroke-width="{sw}" stroke-linecap="round" '
                      f'stroke-linejoin="round"{ds}/>')

    def poly(self, pts, fill):
        d = " ".join(f"{p[0]:.2f},{p[1]:.2f}" for p in pts)
        self.o.append(f'<polygon points="{d}" fill="{fill}"/>')

    def circle(self, cx, cy, r, fill=None, stroke=None, sw=1.0):
        self.o.append(f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r:.2f}" '
                      f'fill="{fill or "none"}"'
                      + (f' stroke="{stroke}" stroke-width="{sw}"' if stroke else "")
                      + "/>")

    def text(self, x, y, s, size, color, bold=False, anchor="start"):
        from xml.sax.saxutils import escape
        w = ' font-weight="700"' if bold else ""
        a = f' text-anchor="{anchor}"' if anchor != "start" else ""
        self.o.append(f'<text x="{x:.2f}" y="{y:.2f}" font-size="{size}" '
                      f'fill="{color}"{w}{a}>{escape(s)}</text>')

    def raw(self, s):
        self.o.append(s)

    def done(self):
        return "\n".join(self.o + ["</svg>"])


class MplCanvas:
    """坐标单位 = 像素（y 向下）；1 px = 0.72 pt。"""

    def __init__(self, theme, W, H, dpi):
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        from matplotlib import font_manager as fm
        self.plt = plt
        self.fm = fm
        self.dpi = dpi
        self.t = THEMES[theme] if isinstance(theme, str) else theme
        self.fig = plt.figure(figsize=(W / 100.0, H / 100.0), dpi=dpi)
        self.ax = self.fig.add_axes([0, 0, 1, 1])
        self.ax.set_xlim(0, W)
        self.ax.set_ylim(H, 0)
        self.ax.set_aspect("equal")
        self.ax.axis("off")

    def _pt(self, px):
        return px * 0.72

    def _path(self, x, y, w, h, r):
        from matplotlib.path import Path
        k = 0.5522847498
        r = max(0.0, min(r, w / 2, h / 2))
        if r == 0:
            return Path([(x, y), (x + w, y), (x + w, y + h), (x, y + h), (x, y)],
                        [Path.MOVETO] + [Path.LINETO] * 3 + [Path.CLOSEPOLY])
        v = [(x + r, y), (x + w - r, y),
             (x + w - r + k * r, y), (x + w, y + r - k * r), (x + w, y + r),
             (x + w, y + h - r),
             (x + w, y + h - r + k * r), (x + w - r + k * r, y + h), (x + w - r, y + h),
             (x + r, y + h),
             (x + r - k * r, y + h), (x, y + h - r + k * r), (x, y + h - r),
             (x, y + r),
             (x, y + r - k * r), (x + r - k * r, y), (x + r, y)]
        c = [Path.MOVETO, Path.LINETO, Path.CURVE4, Path.CURVE4, Path.CURVE4,
             Path.LINETO, Path.CURVE4, Path.CURVE4, Path.CURVE4, Path.LINETO,
             Path.CURVE4, Path.CURVE4, Path.CURVE4, Path.LINETO,
             Path.CURVE4, Path.CURVE4, Path.CURVE4]
        return Path(v, c)

    def rect(self, x, y, w, h, fill=None, stroke=None, sw=1.0, r=0.0, clip=None,
             dash=None):
        from matplotlib.patches import PathPatch
        p = PathPatch(self._path(x, y, w, h, r), facecolor=fill or "none",
                      edgecolor=stroke or "none",
                      linewidth=self._pt(sw) if stroke else 0, zorder=2)
        if dash and stroke:
            p.set_linestyle((0, tuple(float(v) * 0.72 for v in dash.split())))
        if clip:
            cx, cy, cw, ch, cr = clip
            cp = PathPatch(self._path(cx, cy, cw, ch, cr), facecolor="none",
                           edgecolor="none", linewidth=0)
            self.ax.add_patch(cp)
            p.set_clip_path(cp)
        self.ax.add_patch(p)

    def line(self, pts, color, sw=1.0, dash=None):
        from matplotlib.lines import Line2D
        ln = Line2D([p[0] for p in pts], [p[1] for p in pts], color=color,
                    linewidth=self._pt(sw), solid_capstyle="round",
                    solid_joinstyle="round", zorder=3)
        if dash:
            a, b = dash.split()
            ln.set_dashes([float(a) * 0.72, float(b) * 0.72])
        self.ax.add_line(ln)

    def poly(self, pts, fill):
        from matplotlib.patches import Polygon
        self.ax.add_patch(Polygon(pts, closed=True, facecolor=fill,
                                  edgecolor="none", zorder=4))

    def circle(self, cx, cy, r, fill=None, stroke=None, sw=1.0):
        from matplotlib.patches import Circle
        self.ax.add_patch(Circle((cx, cy), r, facecolor=fill or "none",
                                 edgecolor=stroke or "none",
                                 linewidth=self._pt(sw) if stroke else 0, zorder=5))

    def text(self, x, y, s, size, color, bold=False, anchor="start"):
        ha = {"start": "left", "middle": "center", "end": "right"}[anchor]
        fp = self.fm.FontProperties(fname=FONT_B if bold else FONT_R,
                                    size=self._pt(size))
        self.ax.text(x, y, s, color=color, ha=ha, va="baseline",
                     fontproperties=fp, zorder=6)

    def raw(self, s):
        pass

    def save(self, path):
        self.fig.savefig(path, dpi=self.dpi, facecolor=self.t["bg"])
        self.plt.close(self.fig)


# ------------------------------------------------------------------ 绘制
def draw_icon(cv, name, x, y, color, bg):
    for prim in ICONS[name]:
        if prim[0] == "line":
            cv.line([(x + p[0], y + p[1]) for p in prim[1]], color, sw=1.8)
        elif prim[0] == "circle":
            _, cx, cy, r, fill = prim
            if fill is True:
                cv.circle(x + cx, y + cy, r, fill=color)
            elif fill == "bg":
                cv.circle(x + cx, y + cy, r, fill=bg, stroke=color, sw=1.8)
            else:
                cv.circle(x + cx, y + cy, r, stroke=color, sw=1.8)
        elif prim[0] == "rect":
            _, rx, ry, rw, rh, rr = prim
            cv.rect(x + rx, y + ry, rw, rh, stroke=color, sw=1.8, r=rr)


def arrow(cv, pts, color, width=4.0, head=15.0, half=6.5, dash=None, dot=True):
    (x0, y0), (x1, y1) = pts[-2], pts[-1]
    dx, dy = x1 - x0, y1 - y0
    d = math.hypot(dx, dy) or 1.0
    ux, uy = dx / d, dy / d
    bx, by = x1 - ux * head, y1 - uy * head
    cv.line(pts[:-1] + [(bx, by)], color, sw=width, dash=dash)
    px, py = -uy, ux
    cv.poly([(x1, y1), (bx + px * half, by + py * half),
             (bx - px * half, by - py * half)], color)
    if dot:
        cv.circle(pts[0][0], pts[0][1], width * 0.9, fill=color)


def _slot_svg_id(sid):
    import re as _re_slot
    s = _re_slot.sub(r"[^A-Za-z0-9_.-]+", "-", str(sid))[:80]
    return "t-" + (s if s else "x")


def draw(cv, spec: Spec, G: dict) -> dict:
    """在画布上画出结构 + 输入口 / 文字。返回 report。"""
    T = cv.t
    L = G["L"]
    W, H = G["W"], G["H"]
    A, TINT = T["accent"], T["tint"]
    numbering = spec.data.get("numbering", True)
    rep = dict(slots=0, filled=0, empty=0, shrunk=[], overflow=[], grow=G["grow"])

    cv.rect(0, 0, W, H, fill=T["bg"])
    for gx in range(20, int(W), 20):
        for gy in range(20, int(H), 20):
            cv.circle(gx, gy, 0.9, fill=T["grid"])
    c = T["corner"]
    for cx, cy, sx, sy in ((16, 16, 1, 1), (W - 16, 16, -1, 1),
                           (16, H - 16, 1, -1), (W - 16, H - 16, -1, -1)):
        cv.line([(cx, cy + 14 * sy), (cx, cy), (cx + 14 * sx, cy)], c, sw=1.5)

    # ---- 页眉
    cv.rect(L["margin"], 28, 6, 42, fill=A["blue"], r=3)
    cv.rect(L["margin"], 98, W - 2 * L["margin"], 1.2, fill=T["rule"])
    cv.rect(L["margin"], 97, 96, 3, fill=A["blue"], r=1.5)

    # ---- 面板
    for g in G["panels"]:
        col, tint = A.get(g.color, A["blue"]), TINT.get(g.color, TINT["blue"])
        x, y, w, h = g.x, g.y, g.w, g.h
        cv.rect(x, y, w, h, fill=T["panel"], stroke=T["panelBorder"], sw=1.2, r=18)
        cv.rect(x, y, w, L["title_h"], fill=tint, r=18)
        cv.rect(x, y + L["title_h"] - 18, w, 18, fill=tint)
        cv.rect(x, y + L["title_h"] - 1.2, w, 1.2, fill=T["panelBorder"])
        cv.circle(x + 33, y + L["title_h"] / 2, 15, fill=col)
        if numbering:
            cv.text(x + 33, y + L["title_h"] / 2 + 6, str(g.idx + 1), 17,
                    T["badgeText"], bold=True, anchor="middle")
        p = spec.panels[g.idx]
        for j, (cx, cy, cw, ch) in enumerate(g.cards):
            cv.rect(cx, cy, cw, ch, fill=T["card"], stroke=T["cardBorder"],
                    sw=1.1, r=10)
            cv.rect(cx, cy, 4, ch, fill=col, clip=(cx, cy, cw, ch, 10))
            ic = p["cards"][j].get("icon")
            if ic in ICONS:
                draw_icon(cv, ic, cx + 18, cy + (ch - 30) / 2, col, T["card"])

    # ---- 主链箭头
    ch_col = T["chain"]
    ps = G["panels"]
    for k in range(len(ps) - 1):
        a, b = ps[k], ps[k + 1]
        if a.col == b.col:
            arrow(cv, [(a.x + a.w / 2, a.y + a.h), (b.x + b.w / 2, b.y)], ch_col)
        else:
            ys, yd = a.y + a.h / 2, b.y + b.h / 2
            xm = a.x + a.w + 24
            arrow(cv, [(a.x + a.w, ys), (xm, ys), (xm, yd), (b.x, yd)], ch_col)

    # ---- 主链小标签底板
    cn = G["chain"]
    empty_chain = not spec.data.get("chainLabel", "")
    cv.rect(cn["x"], cn["y"], cn["w"], cn["h"], fill=T["bg"], stroke=ch_col,
            sw=1.3, r=13, dash="5 4" if empty_chain else None)
    cv.circle(cn["x"] + 14, cn["y"] + cn["h"] / 2, 3, fill=ch_col)

    # ---- 底部横条
    B = G["bar"]
    is_svg = isinstance(cv, SvgCanvas)
    if is_svg:
        cv.raw('<g id="barbg">')
    cv.rect(B["x"], B["y"], B["w"], B["h"], fill=T["bar"], stroke=T["barBorder"],
            sw=1.2, r=18)
    if is_svg:
        cv.raw('</g><g id="baricon">')
    draw_icon(cv, "robot", B["x"] + 22, B["y"] + (B["h"] - 30) / 2, A["gray"],
              T["bar"])
    if is_svg:
        cv.raw("</g>")
    tl = B["tag_layout"]
    is_svg = isinstance(cv, SvgCanvas)
    for li, line in enumerate(tl["lines"]):
        for i in line:
            tx, ty, tw, th = B["tags"][i]
            empty = not spec.data["bar"]["tags"][i]
            last = (i == line[-1])
            if is_svg:
                cv.raw(f'<g class="tag" data-tag="{i}" data-line="{li}" '
                       f'data-x="{tx:.1f}" data-y="{ty:.1f}" data-w="{tw:.1f}" '
                       f'data-h="{th:.1f}">')
            cv.rect(tx, ty, tw, th, fill=T["portFill"] if empty else T["tagBg"],
                    stroke=T["port"] if empty else T["tagBorder"], sw=1.1, r=9,
                    dash="5 4" if empty else None)
            if is_svg:
                cv.raw('<g class="tagarrow"'
                       + (' display="none"' if last else "") + ">")
            if not last:
                ax0 = tx + tw + 4
                arrow(cv, [(ax0, ty + th / 2), (ax0 + tl["arrow"] - 8, ty + th / 2)],
                      A["gray"], width=2.2, head=8, half=4, dot=False)
            if is_svg:
                cv.raw("</g></g>")

    # ---- 闭环回灌（虚线）
    lp = T["loop"]
    if ps:
        p0, pl = ps[0], ps[-1]
        bm = B["y"] + B["h"] / 2
        arrow(cv, [(p0.x, p0.y + p0.h / 2), (20, p0.y + p0.h / 2),
                   (20, bm), (B["x"], bm)], lp, width=2.2, head=11, half=5,
              dash="7 6", dot=True)
        arrow(cv, [(B["x"] + B["w"], bm), (W - 20, bm),
                   (W - 20, pl.y + pl.h / 2), (pl.x + pl.w, pl.y + pl.h / 2)],
              lp, width=2.2, head=11, half=5, dash="7 6", dot=True)

    # ---- 输入口 / 文字
    for s in G["slots"]:
        rep["slots"] += 1
        color = _resolve(T, s.color)
        if s.text:
            size, ok = fit(s.text, s.size, s.bold, s.maxw())
        else:
            size, ok = s.size, True
        # 真实输入口框（编辑器点击区 / data-box / 文字定位都用它）
        x, w = s.x, s.w
        if s.anchor == "start":
            tx = x + 4
        elif s.anchor == "middle":
            tx = x + w / 2
        else:
            tx = x + w - 4
        # 虚线输入口框：空的时候可以比真实框窄（按 blank_w），只是视觉提示
        pw = min(s.blank_w or s.w, s.w)
        px = (x if s.anchor == "start" else
              x + (w - pw) / 2 if s.anchor == "middle" else x + w - pw)

        if isinstance(cv, SvgCanvas):
            cv.raw(f'<g class="slot" data-slot={_quoteattr(str(s.id))} data-kind={__import__("xml.sax.saxutils", fromlist=["quoteattr"]).quoteattr(str(s.kind))} '
                   f'data-box="{x:.1f},{s.y:.1f},{w:.1f},{s.h:.1f}" '
                   f'data-size="{size}" data-bold="{int(s.bold)}" '
                   f'data-anchor="{s.anchor}" data-maxw="{max(10.0, w - 8):.1f}">')
            if s.text:
                cv.text(tx, s.baseline(size), s.text, size, color, s.bold, s.anchor)
            else:
                cv.raw(f'<text id="{_slot_svg_id(s.id)}" x="{tx:.2f}" '
                       f'y="{s.baseline():.2f}" font-size="{s.size}" fill="{color}"'
                       + (' font-weight="700"' if s.bold else "")
                       + (f' text-anchor="{s.anchor}"' if s.anchor != "start" else "")
                       + "></text>")
                if s.port:
                    cv.rect(px, s.y, pw, s.h, fill=T["portFill"],
                            stroke=T["port"], sw=1.1, r=6, dash="5 4")
            cv.raw("</g>")
        else:
            if s.text:
                cv.text(tx, s.baseline(size), s.text, size, color, s.bold, s.anchor)
            elif s.port:
                cv.rect(px, s.y, pw, s.h, fill=T["portFill"], stroke=T["port"],
                        sw=1.1, r=6, dash="5 4")

        if s.text:
            rep["filled"] += 1
            if size < s.size:
                rep["shrunk"].append(dict(id=s.id, size=size, want=s.size))
            if not ok:
                rep["overflow"].append(dict(id=s.id, text=s.text,
                                            width=round(measure(s.text, size, s.bold), 1),
                                            maxw=round(s.maxw(), 1)))
        else:
            rep["empty"] += 1
    return rep


# ------------------------------------------------------------------ 对外 API
def render_svg(spec: Spec, theme: str = "light") -> tuple:
    G = layout(spec)
    cv = SvgCanvas(theme)
    cv.begin(G["W"], G["H"])
    rep = draw(cv, spec, G)
    return cv.done(), rep, G


def render_png(spec: Spec, path: str, theme: str = "light", dpi: int = 200) -> dict:
    G = layout(spec)
    cv = MplCanvas(theme, G["W"], G["H"], dpi)
    rep = draw(cv, spec, G)
    cv.save(path)
    return rep


def slots_json(spec: Spec) -> list:
    """输入口清单：外部系统照这个叠字即可。"""
    G = layout(spec)
    out = []
    for s in G["slots"]:
        out.append(dict(
            id=s.id, kind=s.kind, owner=s.owner, path=s.path,
            box=dict(x=round(s.x, 1), y=round(s.y, 1),
                     w=round(s.w, 1), h=round(s.h, 1)),
            baseline=round(s.baseline(), 1), size=s.size, bold=s.bold,
            anchor=s.anchor, color=s.color, maxWidth=round(s.maxw(), 1),
            text=s.text, filled=bool(s.text)))
    return out


def build_editor(spec: Spec, path: str) -> str:
    """生成单文件网页填字器：每个输入口一个可编辑框，导出 SVG / PNG / JSON。"""
    tpl_path = os.path.join(HERE, "roadmap_editor.tpl.html")
    with open(tpl_path, encoding="utf-8") as f:
        tpl = f.read()
    svg_l, _, G = render_svg(spec, "light")
    svg_d, _, _ = render_svg(spec, "dark")
    slots = slots_json(spec)
    # 「填入示例文字」用的样例值（来自 default_spec，同 id 对齐）
    ex = {s["id"]: s["text"] for s in slots_json(default_spec()) if s["text"]}
    tpl = (tpl.replace("__TITLE__", "技术路线图 · 填字器")
              .replace("__SVG_LIGHT__", svg_l)
              .replace("__SVG_DARK__", svg_d)
              .replace("__SLOTS_JSON__", json.dumps(slots, ensure_ascii=False))
              .replace("__EXAMPLE_JSON__", json.dumps(ex, ensure_ascii=False))
              .replace("__CHARW_JSON__", json.dumps(char_widths(), ensure_ascii=False))
              .replace("__TAGLAYOUT_JSON__",
                       json.dumps(G["bar"]["tag_layout"], ensure_ascii=False))
              .replace("__SPEC_JSON__", json.dumps(spec.to_dict(), ensure_ascii=False))
              .replace("__CANVAS_W__", f'{G["W"]:.0f}')
              .replace("__CANVAS_H__", f'{G["H"]:.0f}'))
    with open(path, "w", encoding="utf-8") as f:
        f.write(tpl)
    return path


def report_text(rep: dict, G: dict) -> str:
    lines = [f"画布 {G['W']:.0f}x{G['H']:.0f}，面板 {len(G['panels'])} 个"
             f"（{G['cols']} 列 x {G['rows']} 行），输入口 {rep['slots']} 个"
             f"（已填 {rep['filled']} / 空 {rep['empty']}）"]
    if rep["grow"] > 0:
        lines.append(f"注意：内容超出原画布高度，已自动长高 {rep['grow']:.0f}px")
    if rep["shrunk"]:
        lines.append("字号自适应：" + "，".join(
            f"{s['id']} {s['want']}→{s['size']}" for s in rep["shrunk"]))
    if rep["overflow"]:
        lines.append("溢出（字号已到下限，未截断）：")
        for o in rep["overflow"]:
            lines.append(f"   {o['id']}  宽 {o['width']} > 可用 {o['maxw']}  「{o['text']}」")
    return "\n".join(lines)


def validate_spec(spec: Spec, rep: dict = None, strict: bool = False) -> dict:
    """校验一份 spec：strict 时 必填为空 / 文字溢出 → 不算通过（CLI 退出码 2）。"""
    d = spec.data
    missing = []
    if not str((d.get("header") or {}).get("title") or "").strip():
        missing.append("header.title")
    if not str(d.get("caption") or "").strip():
        missing.append("caption")
    if not spec.panels:
        missing.append("panels")
    missing_cards = []
    empty_en = 0
    for i, p in enumerate(spec.panels):
        if not str(p.get("title") or "").strip():
            missing.append("panels[%d].title" % i)
        for j, c in enumerate(p.get("cards", []) or []):
            if not str(c.get("title") or "").strip():
                missing_cards.append("panels[%d].cards[%d].title" % (i, j))
            if not str(c.get("en") or "").strip():
                empty_en += 1
    overflow = []
    if rep is not None:
        overflow = [dict(id=o.get("id", ""), text=o.get("text", ""),
                         width=o.get("width"), maxw=o.get("maxw"))
                    for o in rep.get("overflow", [])]
    warnings = list(spec.validate())
    errors = []
    if strict:
        errors += [m + " 为空" for m in missing]
        errors += [m + " 为空" for m in missing_cards]
        if overflow:
            errors.append("有 %d 处文字溢出（字号已到下限，未截断）：%s" %
                          (len(overflow), ", ".join(str(o["id"]) for o in overflow)))
        if rep is not None and rep.get("grow", 0) > 0:
            warnings.append("内容超出原画布高度，已自动长高 %.0fpx" % rep["grow"])
    else:
        warnings += [m + " 为空" for m in missing]
        if missing_cards:
            warnings.append("有 %d 张卡片的标题为空（虚线输入口）" % len(missing_cards))
    if empty_en:
        warnings.append("有 %d 张卡片的 en（英文小字）为空（可选）" % empty_en)
    return dict(ok=len(errors) == 0, missing=missing, missingCards=missing_cards,
                emptyEn=empty_en, errors=errors, warnings=warnings, overflow=overflow)


# ------------------------------------------------------------------ CLI
def _write_outputs(spec: Spec, out: str, theme: str, dpi: int, png: bool,
                   editor: bool, base: str, report_mode: str = "text"):
    G = layout(spec)
    outdir = os.path.dirname(os.path.abspath(out))
    if outdir:
        os.makedirs(outdir, exist_ok=True)
    svg, rep, _ = render_svg(spec, theme)
    svg_path = f"{out}.svg"
    with open(svg_path, "w", encoding="utf-8") as f:
        f.write(svg)
    made = [svg_path]
    if png:
        p = f"{out}.png"
        render_png(spec, p, theme, dpi)
        made.append(p)
    with open(f"{out}.slots.json", "w", encoding="utf-8") as f:
        json.dump(slots_json(spec), f, ensure_ascii=False, indent=1)
    made.append(f"{out}.slots.json")
    if editor:
        made.append(build_editor(spec, f"{out}.editor.html"))
    if report_mode == "json":
        print(json.dumps(dict(
            base=base,
            files=[os.path.relpath(m, os.getcwd()) for m in made],
            report=dict(filled=rep["filled"], total=rep["slots"],
                        empty=rep["empty"], overflow=rep["overflow"],
                        grow=rep["grow"], canvasHeight=round(G["H"]),
                        canvasWidth=round(G["W"])),
            warnings=spec.validate()), ensure_ascii=False))
    else:
        print(f"[{base}] {report_text(rep, G)}")
        for w in spec.validate():
            print("   警告:", w)
        for m in made:
            print("   ->", os.path.relpath(m, os.getcwd()))
    return rep, G


def main(argv=None):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    ap = argparse.ArgumentParser(description="技术路线图模块")
    sub = ap.add_subparsers(dest="cmd", required=True)

    b = sub.add_parser("blank", help="生成无字模板（输入口版式底图）")
    b.add_argument("--out", default="roadmap-template")
    b.add_argument("--columns", type=int, default=3)
    b.add_argument("--panels", type=int, default=6)
    b.add_argument("--cards", type=int, default=4)
    b.add_argument("--tags", type=int, default=7)
    b.add_argument("--numbering", action="store_true", help="保留面板序号数字")
    b.add_argument("--themes", default="light,dark")
    b.add_argument("--dpi", type=int, default=200)
    b.add_argument("--no-png", action="store_true")
    b.add_argument("--no-editor", action="store_true")

    r = sub.add_parser("render", help="按规格填字出图")
    r.add_argument("spec")
    r.add_argument("--out", default="roadmap")
    r.add_argument("--theme", default="light")
    r.add_argument("--dpi", type=int, default=200)
    r.add_argument("--no-png", action="store_true")
    r.add_argument("--editor", action="store_true")
    r.add_argument("--report", choices=["text", "json"], default="text",
                   help="report 输出格式（json = 单行 JSON，给 CI/调用方）")

    af = sub.add_parser("autofill", help="从 AI 参谋 state 自动填 spec.json（方案 A / roadmap_autofill.py）")
    af.add_argument("--state", help="advisor state JSON 文件（GET /api/simdesk/advisor/state?case=）")
    af.add_argument("--case", help="算例名（配 --root 读 var/simdesk/advisor 文件）")
    af.add_argument("--root", default=os.path.dirname(HERE))
    af.add_argument("--out", default="roadmap-spec.json")
    af.add_argument("--render", action="store_true", help="顺手按 spec 出图")
    af.add_argument("--theme", default="light")
    af.add_argument("--dpi", type=int, default=200)
    af.add_argument("--no-png", action="store_true")
    af.add_argument("--editor", action="store_true")
    af.add_argument("--now", default=None, help="生成日期（YYYY-MM-DD 或 ISO；默认今天）")
    af.add_argument("--report", choices=["text", "json"], default="text")

    vv = sub.add_parser("validate", help="校验 spec：strict 时必填为空/文字溢出 → 退出码 2")
    vv.add_argument("spec")
    vv.add_argument("--strict", action="store_true")
    vv.add_argument("--json", action="store_true")

    s = sub.add_parser("slots", help="打印输入口清单")
    s.add_argument("spec")

    n = sub.add_parser("new", help="写一份示例规格（文字齐全）")
    n.add_argument("--out", default="roadmap-spec.json")
    n.add_argument("--blank", action="store_true", help="写空白规格")

    a = ap.parse_args(argv)

    if a.cmd == "blank":
        spec = blank_spec(a.columns, a.panels, a.cards, a.tags, a.numbering)
        for th in a.themes.split(","):
            _write_outputs(spec, f"{a.out}-{th}", th, a.dpi, not a.no_png,
                           False, f"模板/{th}")
        if not a.no_editor:
            os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
            p = build_editor(spec, f"{a.out}.editor.html")
            print("[网页填字器] ->", os.path.relpath(p, os.getcwd()))
    elif a.cmd == "render":
        spec = Spec.load(a.spec)
        _write_outputs(spec, a.out, a.theme, a.dpi, not a.no_png, a.editor, "出图",
                       getattr(a, "report", "text"))
    elif a.cmd == "autofill":
        import roadmap_autofill as AF
        if a.state:
            with open(a.state, encoding="utf-8") as f:
                st = json.load(f)
        elif a.case:
            if not AF.valid_case(a.case):
                print("autofill --case 算例名非法（只允许字母数字 _ - .，且不能是 . / ..）")
                return 2
            st = AF.load_state(a.root, a.case)
            if not (st.get("task") or st.get("watch") or st.get("advice")):
                print("找不到算例 state：" + a.case + "（检查 --root 与根下 var/simdesk/advisor 的 tasks/watch/advice）")
                return 2
        else:
            print("autofill 需要 --state <state.json> 或 --case <算例名>")
            return 2
        opts = dict(case=a.case)
        if a.now:
            opts["now"] = a.now
        spec = AF.autofill_spec(st, opts)
        outdir = os.path.dirname(os.path.abspath(a.out))
        if outdir:
            os.makedirs(outdir, exist_ok=True)
        with open(a.out, "w", encoding="utf-8") as f:
            json.dump(spec.to_dict(), f, ensure_ascii=False, indent=1)
        rep0 = AF.autofill_report(spec, st)
        if a.report == "json":
            print(json.dumps(dict(spec=os.path.relpath(a.out, os.getcwd()), **rep0),
                             ensure_ascii=False))
        else:
            print(f"[自动填字] {os.path.relpath(a.out, os.getcwd())}  已填 {rep0['filled']}/{rep0['total']}"
                  f"  空输入口 {len(rep0['emptySlots'])}")
            for w in rep0["warnings"]:
                print("   警告:", w)
        if a.render:
            base = os.path.splitext(a.out)[0]
            _write_outputs(spec, base, a.theme, a.dpi, not a.no_png, a.editor, "出图",
                           "json" if a.report == "json" else "text")
    elif a.cmd == "validate":
        spec = Spec.load(a.spec)
        _, rep, G = render_svg(spec, "light")
        res = validate_spec(spec, rep, a.strict)
        res["canvasHeight"] = round(G["H"])
        res["canvasWidth"] = round(G["W"])
        if a.json:
            print(json.dumps(res, ensure_ascii=False))
        else:
            print(("通过" if res["ok"] else "未通过") +
                  f"（strict={'on' if a.strict else 'off'}）  画布 {G['W']:.0f}x{G['H']:.0f}")
            for er in res["errors"]:
                print("   错误:", er)
            for w in res["warnings"]:
                print("   警告:", w)
            for o in res["overflow"]:
                print(f"   溢出: {o['id']} 宽 {o['width']} > {o['maxw']} 「{o['text']}」")
        return 0 if res["ok"] else 2
    elif a.cmd == "slots":
        spec = Spec.load(a.spec)
        for s in slots_json(spec):
            b = s["box"]
            print(f"{s['id']:34s} {s['kind']:11s} box=({b['x']:6.1f},{b['y']:6.1f},"
                  f"{b['w']:6.1f},{b['h']:5.1f}) size={s['size']:<5} "
                  f"{'B' if s['bold'] else ' '} {s['anchor']:6s} "
                  f"maxw={s['maxWidth']:6.1f} {'填' if s['filled'] else '空'} {s['text']}")
    elif a.cmd == "new":
        spec = blank_spec() if a.blank else default_spec()
        with open(a.out, "w", encoding="utf-8") as f:
            json.dump(spec.to_dict(), f, ensure_ascii=False, indent=1)
        print("->", a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
