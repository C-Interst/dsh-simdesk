#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""demo-workspace 的 sim_preflight.py —— 演示用：按 case 打印一份假的开工预检结果。"""
import argparse
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

ap = argparse.ArgumentParser()
ap.add_argument("--case", default="")
a = ap.parse_args()
case = a.case or "DemoCase_A"
rows = [("P1", "口径三项已登记（压力基准/单位与反应级数/热边界）"), ("P2", "密度口径（绝压）一致"),
        ("P3", "提交型 API 顺序正确"), ("P4", "回读检查：网格量/zone 数/finite 计数")]
print("== sim_preflight (demo) · %s ==" % case)
for code, name in rows:
    print("[PASS] %s %s" % (code, name))
print("%d checks, 0 FAIL" % len(rows))
