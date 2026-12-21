# demo-workspace — SIM-DESK 的演示工作区（**假数据**）

这个目录只是让 SIM-DESK 插件装上就能看界面：两个演示算例（`DemoCase_A` / `DemoCase_B`）、
假的门禁 / 预检 / 求解器活动 / 决策 / 已排除事项。**里面的数字全是编的**，不是真实仿真结果。

## 用法

```bash
# 方式 1：独立看板（不需要 DSH）
node ../../standalone.mjs 8765 --root .
# 打开 http://127.0.0.1:8765/api/simdesk/app

# 方式 2：DSH 里把插件 config.root 指到本目录的绝对路径（cordis.patch.yml 的 dsh-simdesk 条目）
```

## 文件

| 路径 | 作用 |
|---|---|
| `tools/sim_board.py` | 看板数据（`--json` / `--solver-only --json`）——演示版，直接打印假 JSON |
| `tools/sim_gate.py` / `tools/sim_preflight.py` | 门禁 / 预检（`--case <case>`）——演示版，打印假的 PASS/FAIL |
| `tools/chain_search.py` | 决策链检索——演示版，固定返回两条假命中 |
| `var/projects.json` | 项目登记（projects / decisions / dead） |
| `DemoCase_A/`、`DemoCase_B/` | 算例目录：`case.json` + `gates.md` |

真实工作区里这些脚本由你自己的仿真项目提供（读真实数据、跑真实门禁），字段约定见插件 README
「工作区根需要什么」。
