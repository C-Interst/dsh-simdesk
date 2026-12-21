#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""demo-workspace 的 chain_search.py —— 演示用：固定返回两条假命中（真实工作区接你的检索服务）。"""
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

q = sys.argv[1] if len(sys.argv) > 1 else ""
print("[1] 0.912 DemoCase_A/notes/decision-001.md :: 为什么把网格从 h 加密到 h/2")
print("    演示：G2 对网格敏感，h 与 h/2 差 4.8%，所以先加密再对账。")
print("[2] 0.844 docs/demo-audit.md :: 已知偏离 G3")
print("    演示：能量守恒差 4.2%，已记为已知偏离（查询：" + q + "）。")
print("语料：12 块")
