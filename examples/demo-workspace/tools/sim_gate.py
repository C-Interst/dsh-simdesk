#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""demo-workspace 的 sim_gate.py —— 演示用：按 case 打印一份假的门禁结果。"""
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
if case == "DemoCase_B":
    rows = [("G1", "几何/边界与原文一致", "一致", "通过"), ("G2", "入口流量偏差 <= 2%", "0.8%", "通过"),
            ("G3", "能量守恒偏差 <= 2%", "4.2%", "未通过"), ("G4", "残差 < 1e-4", "2e-5", "通过")]
else:
    rows = [("G1", "几何/边界与原文一致", "一致", "通过"), ("G2", "入口流量偏差 <= 2%", "1.2%", "通过"),
            ("G3", "能量守恒偏差 <= 2%", "1.8%", "通过"), ("G4", "网格无关性 GCI <= 5%", "待跑", "未闭合"),
            ("G5", "残差 < 1e-4", "3e-5", "通过")]
print("== sim_gate (demo) · %s ==" % case)
fail = 0
for code, name, val, res in rows:
    ok = res == "通过"
    fail += 0 if ok else 1
    print("[%s] %s %s：%s" % ("PASS" if ok else "FAIL", code, name, val))
print("%d checks, %d FAIL" % (len(rows), fail))
