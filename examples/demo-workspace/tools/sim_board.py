#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""demo-workspace 的 sim_board.py —— 演示用假数据（不读任何真实算例）。

真实工作区里这个脚本由你的仿真项目自己提供：读 var/projects.json、跑门禁、探测求解器活动，
输出看板 JSON（字段见 README「工作区根需要什么」）。
用法：python tools/sim_board.py --json | --solver-only --json
"""
import argparse
import json
import os
import sys
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _now():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _fluent(active, step, target, flow, tmax, tmin, wafer, age):
    return {
        "active": active, "stale": False,
        "runDir": "runs/prod/run%d" % target, "runTag": "run%d" % target,
        "csvFile": "monitor_history.csv", "step": step, "target": target,
        "flowTime": flow, "tmax": tmax, "tmin": tmin, "monWafer": wafer, "monOutlet": tmax,
        "mfIn": 1.0e-6, "mfOut": -1.0e-6, "contEnd": step, "divergence": 0, "nan": 0, "limited": 0,
        "secPerStep": 4.8,
        "etaHours": round((target - step) * 4.8 / 3600.0, 2) if active else 0,
        "updated": datetime.now().strftime("%Y-%m-%dT%H:%M:%S"), "ageSec": age,
        "processAlive": active, "targetSource": "demo fixture", "resumeFrom": 0,
        "residuals": {
            "iter": step * 3, "continuity": 0.0004, "xVelocity": 1.2e-5, "yVelocity": 9.8e-6,
            "zVelocity": 3.1e-5, "energy": 2.2e-8, "o2": 6.0e-4,
            "updated": datetime.now().strftime("%Y-%m-%dT%H:%M:%S"),
        },
        "trn": "demo.trn", "autosave": {"files": 2, "latest": "demo_450.cas.h5"},
    }


def solvers():
    return {
        "DemoCase_A": {"fluent": _fluent(True, 450, 1000, 450, 812.4, 300.1, 611.0, 5), "comsol": None, "openfoam": None},
        "DemoCase_B": {"fluent": _fluent(False, 500, 500, 500, 350.0, 300.0, 325.0, 7200), "comsol": None, "openfoam": None},
    }


def solver_doc():
    return {
        "generatedAt": _now(),
        "solverSummary": {"active": 1, "bySolver": {"fluent": 1, "comsol": 0, "openfoam": 0}},
        "solvers": solvers(),
    }


def board():
    sv = solvers()
    return {
        "generatedAt": _now(),
        "root": ROOT,
        "projects": [
            {
                "case": "DemoCase_A", "paper": "Demo Paper A (2026)", "ref": "demo-2026",
                "stage": "复现中",
                "state": "门禁 5/5 通过、预检 4/4；Tmax 812 K 与原文差 1.8%。下一步：做 h/2 网格并重算 G2。",
                "next": "h/2 网格无关性 + 重算入口流量",
                "gate": {"checks": 5, "fail": 0, "warn": 1, "fail_msgs": []},
                "preflight": {"checks": 4, "fail": 0},
                "evidence": [{"step": 1, "count": 2}, {"step": 2, "count": 1}, {"step": 3, "count": 1}],
                "completion": "62%", "gatesMd": True, "gatesRows": 6, "solver": sv["DemoCase_A"],
            },
            {
                "case": "DemoCase_B", "paper": "Demo Paper B (2025)", "ref": "demo-2025",
                "stage": "已结项",
                "state": "G3 能量守恒差 4.2%（容差 2%），其余通过；已记入已知偏离。",
                "next": "写交付说明：已知偏离 G3",
                "gate": {"checks": 4, "fail": 1, "warn": 0, "fail_msgs": ["G3 能量守恒：偏差 4.2% > 2%"]},
                "preflight": {"checks": 4, "fail": 0},
                "evidence": [{"step": 1, "count": 3}, {"step": 2, "count": 2}],
                "completion": "100%", "gatesMd": True, "gatesRows": 5, "solver": sv["DemoCase_B"],
            },
        ],
        "decisions": [
            {"q": "演示决策：是否把 DemoCase_A 的网格加密到 h/2 重算？", "blocks": "DemoCase_A",
             "options": "加密重算（约 2 小时） / 保持现状", "recommend": "加密重算", "cost": "约 2 小时机时"},
        ],
        "next": [],
        "dead": [
            {"what": "演示：换二阶格式重算 G2", "why": "反证失败：换格式后指标不变（该设置没起作用）"},
            {"what": "演示：按原文 3D 全尺寸建模", "why": "网格量估计 2M+，超出本机算力"},
        ],
        "git": {"dirty": 0, "last": "demo"},
        "registry": {"works": 2, "with_paper": 2},
        "audit": {"source": "docs/demo-audit.md"},
        "solverSummary": {"active": 1, "bySolver": {"fluent": 1, "comsol": 0, "openfoam": 0}},
    }


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass
    ap = argparse.ArgumentParser()
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--solver-only", action="store_true")
    args = ap.parse_args()
    d = solver_doc() if args.solver_only else board()
    print(json.dumps(d, ensure_ascii=False))


if __name__ == "__main__":
    main()
