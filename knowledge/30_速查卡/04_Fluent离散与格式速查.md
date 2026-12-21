# Fluent 离散与格式速查卡

> 用法：按 A→B→C→D→E 顺序设，F 是对症表。页码未标注者为 Ansys Fluent Users Guide（2026 R1）；TG = Theory Guide 2023 R1，TCL = Text Command List；标"经验"的无手册出处。

## A. 空间格式：选什么

| 面板项 | 选什么 | 代价/风险 | 依据 |
|---|---|---|---|
| Gradient | **Least Squares Cell Based**（默认） | 扭曲网格上与 node-based 同级精度、更便宜 | TG p.994 |
| | Green-Gauss Node Based | 最准但最贵；密度基+边界四面体需开扩展节点处理 | TG p.993 |
| | Green-Gauss Cell Based | 便宜，但偏斜/畸变网格上精度明显掉，**别当终解** | TG p.992、p.994 |
| Pressure | 一般用 Second Order；大体积力 → Body Force Weighted；Eulerian 多相默认 PRESTO!；VOF/混合 → PRESTO! 或 Modified Body Force Weighted（NITA/大体积力更稳） | 一阶压力精度低，浮力/膨胀类问题更明显 | p.3712（默认值为经验） |
| Density（可压缩） | 默认 Second Order Upwind；有激波可用 QUICK（quad/hex）或 Third-Order MUSCL（任意网格） | 一阶会抹平激波 | p.3712 |
| Momentum | Second Order Upwind（默认终解） | 稳健性与精度的平衡点 | p.3710 |
| | First Order Upwind | 最稳、假扩散最大；tri/tet 上流动永不对齐网格 → 误差大 | p.3710 |
| | 一阶→二阶切换 | 高马赫/初场差时先跑几步一阶再切二阶；也可用 0–1 混合因子（TUI） | p.3710 |
| | QUICK | 二阶迎风+中心的加权；只在 quad/hex 面上起作用，混合网格其余面退回二阶迎风；一般不会显著提升精度 | TG p.986；p.3711 |
| | Third-Order MUSCL | 任意网格可用（中心与二阶迎风混合，系数 1/3） | TG p.986 |
| 湍流 k/ε | Second Order Upwind；先一阶起步 | 一阶起步可救发散 | 经验 |
| LES | Bounded Central Differencing；要求当地 Pe<1 | 网格不够细会失真 | p.3711 |
| Gradient Limiter | 默认 cell-to-face；畸变网格可 cell-to-cell（耗散更小）；强梯度/拉伸网格用 cell-to-node（更保守） | 限幅即降阶，会削峰 | TG p.995；p.3760 |

## B. 压力-速度耦合

| 场景 | 选什么 | 代价/风险 | 依据 |
|---|---|---|---|
| 稳态（单相、无特殊） | **Coupled**（+伪瞬态） | 内存大、每步贵，但迭代次数少 | p.3719 |
| 稳态强源项/多相/反应 | SIMPLE 或 SIMPLEC | 收敛慢，需调松弛 | p.3719 |
| 瞬态、大时间步、差网格 | **Coupled** | 最稳，内存最高 | p.3719 |
| 瞬态、小时间步 | SIMPLEC / PISO / NITA | 每步便宜；PISO 多做修正 | p.3719 |
| 瞬态默认 | SIMPLE | 最稳的起步 | p.3720 |
| LES + 小时间步 | SIMPLE / SIMPLEC（**别用 PISO**） | PISO 太贵 | p.3782 |
| PISO 参数 | Skewness/Neighbor Correction 默认各 1；Skewness-Neighbor Coupling 默认开 | 默认更经济但**不够鲁棒**；只开 skewness 时压力+动量松弛和=1（0.3/0.7） | p.3721、p.3720 |
| SIMPLEC 压力松弛 | 一般设 1.0 | 高扭曲网格会失稳 → 回 0.7 或改 SIMPLE | p.3720 |
| 稳态用 PISO | 不必 | 稳态下 PISO 邻点修正相对 SIMPLE/SIMPLEC 无明显优势 | p.3720 |

## C. 欠松弛（一次只降 0.1–0.2，降完跑 ≥100 步再判）

| 变量 | 默认 | 不稳定时 |
|---|---|---|
| pressure | 0.3（SIMPLE） | 0.2 |
| momentum | 0.7 | 0.5 |
| k / ε | 0.75 | 0.5 |
| 其他标量 | — | 0.8 |

依据 p.3724：默认一般不用改；SIMPLEC 通常不必降压力松弛。

## D. 时间推进

| 面板项 | 选什么 | 说明 | 依据 |
|---|---|---|---|
| Transient Formulation | Second Order Implicit；难收敛换 Bounded Second Order Implicit | Bounded 同精度、更稳，仅压力基 | p.3782 |
| 动网格 | 不要在二阶隐式里连续改 Δt | 会引入随步长跳变减小的误差 | p.3782 |
| 密度基 CFL | 显式：默认 1.0，理论 ≤2.5，一般 ≤2.0；发散先降 0.1–0.5 | 大 CFL 快但不稳 | p.3736 |
| 密度基隐式 | 线性无条件稳定，但非线性会限死 Δt | 别把"隐式"当许可证 | p.3736 |
| 固定 Δt（显式） | 看 Fluent 的稳定限警告 | 超限即警告 | p.3794 |
| 稳态加速 | 伪时间 Courant（分离式）/ 伪瞬态 Time Scale | 本质是隐式欠松弛 | TG p.1021 |

## E. 网格与非正交

| 检查项 | 门槛 | 动作 | 依据 |
|---|---|---|---|
| 最小正交质量 | >0.01（建议远高于） | 低于门槛就重划网格 | p.1188 |
| 面偏斜 / 长宽比 | 0.99 / 10000（诊断默认） | 超阈值先修网格 | TCL p.61 |
| 高长宽比、非平面面、相邻体积差大 | — | 开 **Warped-Face Gradient Correction**（默认 fast 模式） | p.5371 |
| 左手面（left-handed） | — | WFGC **修不了**，只能用 poor mesh numerics | p.3892、p.3887 |
| 面通量算法 | Rhie-Chow 压力梯度差修正（默认） | 高阶动量 + 扭曲网格失稳时改低阶 | p.3723 |

## F. 四现象 → 动作

| 现象 | 先查 | 动作 | 依据 |
|---|---|---|---|
| **假扩散**（峰值被抹平、梯度变缓） | 是否一阶迎风；网格是否与流动对齐 | 换 Second Order Upwind；tri/tet 上必须换 | p.3710 |
| **过冲/负值**（激波、界面振铃） | 有无 limiter；是否 QUICK/二阶无限制 | 开梯度限幅（cell-to-node 更保守）；VOF 用 Compressive/HRIC | TG p.995；p.3760；p.3718 |
| **棋盘压力**（压力格间交替、连续性不降） | 面通量是否为 Rhie-Chow | 恢复默认 Rhie-Chow；高扭曲时限制压力修正梯度 | p.3723、p.3313 |
| **残差周期性增长→NaN** | CFL / Δt 是否超稳定限 | 减 Δt（对流按 Δx、扩散按 Δx²）；或改隐式 | 教材 §04 |

## G. 五条红线

1. 一阶格式只用于起步，**不当交付**（p.3710）。
2. 网格正交质量 <0.01 时，换任何格式都是止血（p.1188）。
3. 隐式不是免死金牌，非线性与源项会把 Δt 拉回（p.3736）。
4. `Green-Gauss Cell Based` 在畸变网格上不要作为终解（TG p.994）。
5. 残差达标 ≠ 收敛，守恒与监测量平台才算（见 08 卡）。
