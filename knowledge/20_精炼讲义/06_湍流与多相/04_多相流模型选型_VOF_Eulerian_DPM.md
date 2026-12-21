# 多相流模型选型：VOF、Mixture、Eulerian、DPM

> 一句话本质：先问"界面要不要当成界面"，再问"分散相占多少体积分数"；两个问题答完，模型基本就定了。
> 主要出处：Ansys Fluent Theory Guide p.616、p.653、p.659–660、p.671；Ansys Fluent Users Guide p.3033；COMSOL CFD Module Users Guide p.454、p.585、p.672、p.1132

## 0. 先记住（≤5 条）

1. **有明确界面**（自由液面、分层、晃动、溃坝、大气泡变形）→ VOF（Fluent）或 Level Set / Phase Field / Moving Mesh（COMSOL）。
2. **分散相体积分数 ≤10%** → DPM（拉格朗日颗粒）；**>10%** → Mixture 或 Eulerian [Ansys Fluent Theory Guide, p.660]。
3. 弥散混合、无界面：Mixture 便宜，Eulerian 最通用也最贵；分散相集中在局部用 Eulerian，粒径分布很宽用 Mixture [Ansys Fluent Theory Guide, p.660]。
4. VOF 界面锐不锐取决于网格与界面格式：差网格用 Geo-Reconstruct（最准），好网格推荐 Compressive [Ansys Fluent Users Guide, p.3033；Ansys Fluent Users Guide 2020 R2, p.2617]。
5. 相间曳力模型选错，结果直接错；球形颗粒 Schiller-Naumann 通常够用 [Ansys Fluent Theory Guide, p.660]。

## 1. 对象与核心公式

- **VOF**：同一套动量方程，追踪每相体积分数
$$\frac{\partial\alpha_q}{\partial t}+\nabla\cdot(\mathbf{U}\alpha_q)=0,\qquad\sum_q\alpha_q=1$$
表面张力以体积力（CSF）加入动量方程。
- **Mixture**：混合密度 $\rho_m=\sum_k\alpha_k\rho_k$，解一套混合动量方程，用相对（漂移）速度描述分散相。
- **Eulerian**：每相一套连续性 + 动量
$$\frac{\partial(\alpha_k\rho_k)}{\partial t}+\nabla\cdot(\alpha_k\rho_k\mathbf{U}_k)=0$$
相间动量交换以曳力为主，$K_{pq}(\mathbf{U}_p-\mathbf{U}_q)$。
- **DPM**：跟踪颗粒轨道
$$m_p\frac{d\mathbf{u}_p}{dt}=\mathbf{F}_D+\mathbf{F}_g+\cdots$$
适用性由 Stokes 数 $St=\tau_p/\tau_f$ 与体积分数共同决定。

符号表：$\alpha$ 体积分数，$\rho_m$ 混合密度，$\mathbf{U}_k$ 相速度，$K_{pq}$ 相间曳力系数，$St$ Stokes 数，$We$ Weber 数（界面破碎判据）。

## 2. 怎么选（判据表）

| 流动形态 | 要界面？ | 体积分数 | Fluent | COMSOL | 相对成本 |
|---|---|---|---|---|---|
| 分层、自由液面、晃动、溃坝 | 是 | 任意 | VOF | Level Set / Phase Field | 中 |
| 射流破碎、气泡合并、拓扑变化 | 是 | 任意 | VOF | Level Set / Phase Field（更稳） | 高 |
| 大气泡上升、单泡变形 | 是 | 低 | VOF | Level Set / Phase Field | 高 |
| 气泡群、鼓泡塔 | 否 | >10% | Eulerian | Bubbly Flow / Euler-Euler | 最高 |
| 流化床、颗粒悬浮、沉降 | 否 | 高 | Eulerian（granular） | Euler-Euler | 最高 |
| 稀疏颗粒、喷雾、粉尘 | 否 | ≤10% | DPM | Particle Tracing（反馈可忽略时） | 中 |
| 宽粒径分布、只想省算力 | 否 | >10% 或分布宽 | Mixture | Mixture Model | 低 |
| 相变/沸腾/空化 | 否 | 任意 | Mixture + 空化 / Eulerian | — | 高 |
| 微通道毛细两相 | 是 | 任意 | VOF | Level Set / Phase Field / Moving Mesh（窄通道用薄膜） | 高 |

补充判据（经验补充）：$We\gg1$ 且需要追踪破碎/合并，优先界面方法；$St\ll1$ 且颗粒随流体走，优先 Mixture/Eulerian；$St\gg1$ 且颗粒惯性主导、稀疏，优先 DPM。

**尺度判据（经验补充）**：界面方法要求界面附近至少 2–3 层网格跨过界面，气泡/液滴直径至少覆盖 5–10 个单元，否则界面厚度被网格锁死、表面张力算不准；弥散方法则要求控制体大于分散相尺度——体积平均的"小相对计算域、大相对颗粒"前提 [COMSOL CFD Module Users Guide, p.682]。先估 $d_{\text{bubble}}/\Delta x$，再决定界面还是弥散。

## 3. 怎么设

**Fluent（Setup → Models → Multiphase）**

- Model 选 VOF / Mixture / Eulerian / Wet Steam，设定 Eulerian 相数与各相材料。
- VOF：Interface Reconstruction 选 Compressive（好网格首选，基于代数信息的界面捕捉）或 Geo-Reconstruct（最准、差网格首选）[Ansys Fluent Users Guide, p.3033；好网格首选 Compressive 见 2020 R2 p.2617]；开 Surface Tension Force（CSF）；显式格式要控 Courant 数，隐式可放大时间步。
- DPM：打开 Discrete Phase Model → Interaction with Continuous Phase；设颗粒流股数、粒径分布（Rosin-Rammler 等）、壁面归宿（reflect / trap / escape）。
- Eulerian：选相间曳力（Schiller-Naumann 起步）、升力/虚拟质量/湍流弥散按需开；颗粒相开 granular 模型（颗粒温度、摩擦黏度）；压力-速度耦合用 PC-SIMPLE [Ansys Fluent Users Guide, p.3299]。
- 边界：入口给第二相体积分数；压力出口给回流体积分数；多相下限用 Solution Limits 的最小体积分数兜底 [Ansys Fluent Users Guide, p.3757]。

**COMSOL（Multiphase Flow 分支）**

- 弥散类：Bubbly Flow（气泡群，液体中气泡首选）[COMSOL CFD Module Users Guide, p.672]、Mixture Model（混合、便宜）[p.672]、Euler–Euler（两套 N-S，流化床/沉降/液滴气泡）[p.585]。
- 界面类：Level Set（默认不含表面张力，适合惯性主导的大尺度问题）、Phase Field（Cahn–Hilliard、扩散界面、更稳、可多相、可配 FSI，扩散主导问题首选）、Moving Mesh（界面最精确但不能拓扑变化）[COMSOL CFD Module Users Guide, p.454]。
- 相场方程是四阶 Cahn–Hilliard，接口内部拆成两个二阶 PDE 求解，表面张力以化学势梯度体积力加入 [COMSOL CFD Module Users Guide, p.1132]。
- 颗粒：Particle Tracing 是"先算流场、再追颗粒"，颗粒对流动的反馈可忽略时才成立 [COMSOL CFD Module Users Guide, p.236]。

## 4. 失效表现与排查

| 现象 | 机理 | 动作 |
|---|---|---|
| VOF 界面糊成一片 | 数值扩散、网格太粗 | 换 Compressive/Geo-Reconstruct；加密界面；减小时间步（控 CFL） |
| VOF 界面附近出现寄生流动 | 表面张力与网格尺度不匹配 | 加密界面 2–3 层；检查表面张力系数与曲率估计 |
| Eulerian 体积分数越界（>1 或负） | 相间耦合强、松弛过大 | 降欠松弛；用隐式体积分数；开 Solution Limits 下限 |
| Eulerian 根本收不敛 | 两相强耦合 + 湍流 | 先单相收敛再开第二相；PC-SIMPLE；降松弛 |
| DPM 颗粒轨迹不收敛、统计噪声大 | 流股太少、步长太大 | 增加颗粒流股；先稳态单相再耦合；检查壁面归宿设置 |
| Mixture 算出"没有界面" | 模型本就不追踪界面 | 分层/自由液面换 VOF 或 Level Set |
| VOF 算气泡群网格爆炸 | 每个气泡都要解析 | 换 Eulerian / Bubbly Flow |
| 总质量不守恒 | 相变源项、出口回流、体积分数越界 | 对账各相质量通量；查源项与回流设置 |

## 5. 自测题

1. 一个鼓泡塔，气相体积分数 15%，需要知道气含率分布，但不需要每个气泡形状。选什么模型？为什么不用 VOF？
2. 一个水箱注水、自由液面晃动问题，用 Mixture 会得到什么错误结果？应换成什么？
3. 喷雾冷却，液滴体积分数 3%，液滴直径 50–200 μm。选 DPM 还是 Eulerian？需要开什么耦合？

**答案要点**：1）Eulerian（或 COMSOL Bubbly Flow）。体积分数 >10% 已超出 DPM，而 VOF 要解析每个气泡、网格成本不可接受；鼓泡塔要的是相间曳力与气含率。2）Mixture 不追踪界面，会把自由液面抹成弥散混合区，得不到液面形状与晃动；换 VOF（或 Level Set/Phase Field）。3）DPM：体积分数 ≤10%、颗粒稀疏、关注轨迹与换热；开与连续相的动量/能量双向耦合（Interaction with Continuous Phase），并给粒径分布。

## 6. 出处

- Ansys Fluent Theory Guide, p.616（VOF）、p.653（Mixture）、p.659–660（模型比较与选型判据、≤10% 用 DPM、Mixture vs Eulerian）、p.671（Eulerian）。
- Ansys Fluent Users Guide, p.3033（VOF 界面重构格式）、p.3299（多相压力-速度耦合）、p.3757（解限制与最小体积分数）；2020 R2 p.2617（好网格首选 Compressive）。
- COMSOL CFD Module Users Guide, p.236（颗粒追踪的前提）、p.454（多相接口选择：Level Set/Phase Field/Moving Mesh）、p.585（Euler–Euler 适用场景）、p.672（Mixture 假设与 Bubbly Flow 优先）、p.1132（相场 Cahn–Hilliard）。
