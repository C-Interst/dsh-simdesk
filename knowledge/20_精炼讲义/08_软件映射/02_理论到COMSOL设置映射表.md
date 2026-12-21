# 理论到 COMSOL 设置映射表

> 一句话本质：COMSOL 把"离散—稳定化—耦合—容差"四件事拆得很开，好处是可控，坏处是漏设一个就静默地算出一个"看起来收敛的错解"。这张表按 COMSOL 的实际节点顺序排，逐行给出该设什么、判据是什么。
> 主要出处：COMSOL CFD Module Users Guide（6.4）§离散与稳定化、求解器、边界、多相；COMSOL Reference Manual（网格收敛、单元质量、时间步进、线性求解器）；COMSOL Programming Reference Manual（容差默认值）；COMSOL Heat Transfer Module Users Guide（共轭传热、辐射）。
> 用法：先看"理论概念/公式"判断这一行管什么，再按 COMSOL 路径落设置，最后对照"推荐值/判据"与右列 Fluent 等价项，确认两边说的是同一件事。

## 0. 先记住（≤5 条）

1. **COMSOL 的默认离散是 P1+P1**（速度与压力都用线性形函数）[CFD UG, p.90]；这在多数层流问题可用，但精度低于 P2+P2，且必须靠稳定化兜住。
2. **稳定化不是可选项**：Streamline diffusion 与 Crosswind diffusion 默认都开，等阶插值（P1+P1、P2+P2）时 Streamline diffusion **必须开** [CFD UG, p.88、p.545]。
3. **"收敛"在 COMSOL 是相对容差判据**，默认 `rtolterm = 0.001` [Programming Reference Manual, p.579]；容差达标不代表网格够、模型对——它只说明非线性迭代收住了。
4. **线性求解器默认是 GMRES + 多重网格预条件**；PARDISO 更稳但吃内存，PARDISO 不收敛通常说明模型定义有问题，而不是求解器选错 [Reference Manual, p.1375]。
5. **物理场接口选错，后面所有设置都白搭**：分层流（Level Set/Phase Field）与弥散流（Bubbly/Mixture/Euler–Euler）是两个世界 [CFD UG, p.454、p.485]。

## 1. 映射表（22 行）

| # | 理论概念/公式 | Fluent 设置路径/参数 | COMSOL 设置路径/参数 | 推荐值/判据 | 依据（手册+页码） |
|---|---|---|---|---|---|
| 1 | 解验证：加密后监测量是否收敛到稳定值 | 手工三套网格 + Report Definitions，自行算 $p_{obs}$/GCI | Study 中逐次加密网格重算，比较监测量（mesh convergence test） | 至少 3 套网格；监测量平台 + $p_{obs}$ 接近形式阶数；无其他验证手段时，收敛测试就是最低要求 | [COMSOL Reference Manual, p.216]；[Ansys CFX Reference Guide, p.139] |
| 2 | 形函数阶数（$h^p$ 里的 $p$ 由单元阶次决定） | Solution → Methods → Spatial Discretization（Second Order Upwind 等） | 物理场接口 → Discretization：P1+P1（默认）/ P2+P1 / P2+P2 / P3+P3 | 层流默认 P1+P1 可用；要高精度优先 P2+P2、P3+P3（等阶优于混合阶）；等阶必须开 Streamline diffusion | [COMSOL CFD Module Users Guide, p.90、p.584] |
| 3 | 压力离散阶次（影响压力场振荡） | Solution → Methods → Pressure 格式 | Discretization → Pressure：Linear / Quadratic / Cubic / Quartic | 与速度同阶或高一阶；不可压耦合问题优先等阶 + 稳定化 | [COMSOL CFD Module Users Guide, p.1048] |
| 4 | 对流占优时的数值振荡（Péclet 数大） | 二阶迎风/QUICK 抑制振荡 | 物理场 → Consistent stabilization：Streamline diffusion + Crosswind diffusion（默认开） | 默认都开；只有做"纯中心差分"研究时才关；关掉后必须能看到振荡 | [COMSOL CFD Module Users Guide, p.88、p.545] |
| 5 | 非线性迭代（牛顿法 + 阻尼） | Solution → Methods → Coupled（压力-速度耦合） | Study → Stationary → 全耦合、阻尼牛顿；阻尼因子自动调节 | 小模型优先全耦合；阻尼因子别手改成 1（初始全步长易发散）；不收敛再考虑伪瞬态 | [COMSOL CFD Module Users Guide, p.232]；[COMSOL Reference Manual, p.1300] |
| 6 | 分离式求解（把强非线性方程分组） | Pressure-Velocity Coupling → SIMPLE/SIMPLEC（分离式） | 分离式求解器：Navier–Stokes 一组、湍流输运方程一组；每次 NS 迭代做 3 次湍流内迭代 | 湍流问题用分离式（全耦合易病态）；不要随意减少湍流内迭代次数 | [COMSOL CFD Module Users Guide, p.315] |
| 7 | 伪瞬态/CFL（给稳态问题加伪时间项） | Pseudo Transient + Flow Courant Number | 稳态求解器 → Pseudo time stepping；CFL：Automatic（CFLCMP）/ Manual（CFLloc） | 强非线性/强耦合时开；Automatic 由 PID 调节，先别手填大 CFL | [COMSOL CFD Module Users Guide, p.169、p.604] |
| 8 | 收敛判据（非线性残差相对容差） | Monitors → Residual + 监测量 | Stationary Solver → Relative tolerance（默认 `rtolterm`=0.001） | 默认 1e-3；要更严先确认 GCI 是否需要（容差远小于离散误差是浪费） | [COMSOL Programming Reference Manual, p.579]；[COMSOL Reference Manual, p.1732] |
| 9 | 线性系统求解（直接 vs 迭代） | Solution → Methods（AMG 等） | 默认 GMRES + 多重网格预条件；可切 PARDISO | 内存够且想稳就 PARDISO；PARDISO 也不收敛 → 回头查模型定义，不要继续换求解器 | [COMSOL Reference Manual, p.1375] |
| 10 | 湍流模型选择 | Models → Viscous → Model（k-ε/k-ω/SST/RSM…） | Turbulent Flow 接口：k-ε / Realizable k-ε / k-ω / SST / Low Re k-ε / v2-f / Spalart–Allmaras | 工程默认 SST 或 k-ε；近壁要解析时用 Low Re k-ε / v2-f；粗网格用带壁面函数的接口 | [COMSOL CFD Module Users Guide, p.355、p.480]；[Ansys Fluent Users Guide, p.2140] |
| 11 | 壁面处理（$y^+$ 自适应切换） | Viscous Model → Near-Wall Treatment | Turbulence → Wall Treatment：Automatic（低 Re 与壁面函数自动切换）/ Low Re | 默认 Automatic 最稳；确定网格足够细才强制 Low Re（更准，但网格不够会错） | [COMSOL CFD Module Users Guide, p.102] |
| 12 | 边界层网格（法向堆叠层） | Mesh → Inflation | Mesh → Boundary Layer Mesh（物理场诱导默认网格） | 至少覆盖边界层厚度；层数与增长率使第一层满足目标 $y^+$；改几何后必须回读层数 | [COMSOL CFD Module Users Guide, p.46] |
| 13 | 网格质量判据 | General → Mesh → Report Quality（正交质量等） | Mesh → Statistics（最小单元质量；Optimization level：Basic 目标 0.2、Medium 0.35） | 最小单元质量别低于 0.1（经验补充）；质量差先改网格，不要靠加稳定化硬压 | [COMSOL Reference Manual, p.961] |
| 14 | 入口边界（速度 Dirichlet / 压力经应力条件） | velocity-inlet / pressure-inlet / mass-flow-inlet | Inlet：Velocity / Pressure / Mass flow；压力不能逐点给定，只能经法向应力条件 | 不可压首选 Velocity 入口；给出流量而非速度时用 Mass flow；压力入口只给"压力+少一个速度分量" | [COMSOL CFD Module Users Guide, p.208] |
| 15 | 出口边界（法向应力 + 无切应力） | pressure-outlet（Gauge Pressure） | Outlet：Pressure / Normal stress；可叠加无切向应力条件 | 出口压力过高会把回流"顶"进域内；出口离回流区太近时先延长域 | [COMSOL CFD Module Users Guide, p.209、p.215] |
| 16 | 压力基准（表压/绝压） | Setup → General → Operating Pressure | 参考压力（Reference pressure）节点 | 参考压力必须与实验口径一致；改口径等于换了一套物理（仿真作业规程口径三项之一） | [COMSOL CFD Module Users Guide, p.1048]；[Ansys Fluent Users Guide, p.1734] |
| 17 | 传热/共轭传热（流体-固体耦合） | Models → Energy（开）+ 固体域材料 | Heat Transfer in Fluids / in Solids；Conjugate Heat Transfer 多物理场耦合 | 有固体导热就用共轭传热接口，不要只在流体侧给对流系数 | [COMSOL Heat Transfer Module Users Guide, p.412、p.107] |
| 18 | 辐射（透明介质 / 参与介质） | Models → Radiation（P1/DO/S2S…） | Surface-to-Surface Radiation（透明介质，需温度场作为输入）；Radiation in Participating Media（半透明介质） | 介质不参与辐射用 S2S；参与介质用参与介质辐射；S2S 必须先有温度场 | [COMSOL Heat Transfer Module Users Guide, p.491、p.1048] |
| 19 | 多相模型选择（分层 vs 弥散） | Multiphase：VOF / Mixture / Eulerian | 分层：Two-Phase Flow, Level Set / Phase Field；弥散：Bubbly Flow / Mixture / Euler–Euler | 界面拓扑会变（射流破碎）用 Level Set/Phase Field；气泡/颗粒弥散用 Bubbly/Mixture/Euler–Euler | [COMSOL CFD Module Users Guide, p.454、p.485] |
| 20 | 时间离散与水动力（$O(\Delta t)$、CFL） | Transient Formulation + Time Step Size | Time-Dependent Solver → Time stepping：BDF / Generalized alpha；自适应步长 | 默认 BDF 即可；Generalized alpha 必须挂全耦合或分离式属性节点；改小容差前先看时间步是否够 | [COMSOL Reference Manual, p.1777、p.1779] |
| 21 | 误差估计与自适应（把网格放到误差大的地方） | Adapt → 基于梯度/误差的网格自适应 | Study → Adaptation and Error Estimates（stationary/eigenfrequency 等）；误差估计可作为结果变量 | 自适应适合"不知道热点在哪"的场合；但自适应后的网格不能直接用于 GCI 的三套等比研究 | [COMSOL Reference Manual, p.1612] |
| 22 | 不确定度量化（输入分布 → 输出分布） | 无内建（需外部脚本） | Uncertainty Quantification 接口：UQ Study；代理模型（PCE / 高斯过程）+ 蒙特卡洛；Sobol 敏感度 | 输入分布、抽样数、代理模型误差三者都要报；UQ 不替代确认（见 07 目录 03 篇） | [COMSOL Uncertainty Quantification Module Users Guide, p.45、p.70] |

## 2. 怎么用这张表（查表顺序）

1. **先定接口与物理**（行 10、17、18、19）：层流还是湍流、要不要传热、有没有辐射、单相还是多相。接口选错，后面调什么都是错的。
2. **再定离散与稳定化**（行 2–4）：P1+P1 还是 P2+P2；稳定化默认全开。改阶次要同时改网格，否则"阶次提高"会被网格噪声吃掉。
3. **再定求解器与判据**（行 5–9）：小模型全耦合、湍流分离式；容差默认 1e-3；PARDISO 只在内存允许时用。
4. **最后定边界与基准**（行 14–16）：入口/出口/参考压力，一次定清并写进 `case.json`。
5. **收尾做解验证**（行 1、21）：三套网格，或者明确写"本算例未做网格无关研究"。

## 3. 判据速查

| 现象 | 先看哪一行 | 动作 |
|---|---|---|
| 解出现非物理振荡（压力棋盘、对流尖峰） | 2、3、4 | 改等阶 + 确认稳定化开着；不要用更高阶硬压 |
| 非线性不收敛、残差震荡 | 5、6、7 | 全耦合 → 分离式 → 伪瞬态，按序试 |
| 收敛了但壁面换热明显偏低 | 11、12 | 查 $y^+$；网格不够时 Automatic 已兜底，别强设 Low Re |
| 出口出现回流/发散 | 15 | 延长计算域或改出口压力；COMSOL 出口压力过高会把回流顶进来 |
| 温度场与实验差一个常数 | 16、17 | 查参考压力与共轭传热是否真的耦合上（固体侧有没有温度场） |
| 结果对网格极敏感 | 1、13 | 先查最小单元质量，再做三套网格 |

## 4. 常见错误与后果

1. **P1+P1 但关掉 Streamline diffusion**：等阶插值失去稳定化，压力场出现棋盘振荡；手册明确要求等阶时必须开 [p.88]。
2. **把"容差 1e-3 收敛"当"网格够"**：COMSOL 的收敛只说明非线性迭代收住 [Prog Ref, p.579]；离散误差要靠行 1 的收敛测试。
3. **网格质量差就用更高稳定化硬压**：会把物理抹平（对流项被过度扩散），结果"稳定但错"。
4. **湍流用全耦合**：手册说明 RANS + 湍流输运方程全耦合会病态，应分离求解 [p.315]。
5. **壁面处理强设 Low Re 但 $y^+$ 只有 30**：低 Re 公式要求解析到粘性底层，网格不够时报的是"看起来合理"的错数。
6. **共轭传热只在流体侧设对流系数**：丢掉了固体导热与接触热阻，壁温会系统性偏移（仿真作业规程的热边界口径就是防这个）。
7. **自适应网格后直接做 GCI**：自适应网格不是等比加密，$h$ 不可比（见 07 目录 02 篇）。

## 5. 自测题（3 题）

1. 你用 P1+P1、稳定化全开，压力场仍有轻微棋盘纹。按本表先动哪一行？为什么不是先加密？
2. 湍流算例全耦合不收敛、残差在 1e-2 震荡。写出你的三步处置顺序，并说明每一步的判据。
3. 客户要求"证明网格无关"。你只有两套网格和一份自适应加密后的结果。能否交付？缺什么？

## 6. 出处（页码级）

| 结论 | 出处 |
|---|---|
| 默认 P1+P1；P2+P2/P3+P3 等阶优于混合阶；等阶需 Streamline diffusion | COMSOL CFD Module Users Guide, p.90 |
| 压力离散阶次选项（Linear/Quadratic/Cubic/Quartic） | COMSOL CFD Module Users Guide, p.1048 |
| 稳定化默认开启、等阶必须开 Streamline diffusion | COMSOL CFD Module Users Guide, p.88、p.545 |
| 稳态全耦合阻尼牛顿、阻尼因子自动调节、伪瞬态兜底 | COMSOL CFD Module Users Guide, p.232；COMSOL Reference Manual, p.1300 |
| 湍流分离式求解、每步 3 次湍流内迭代 | COMSOL CFD Module Users Guide, p.315 |
| 伪瞬态 CFL（Automatic/CFLCMP、Manual/CFLloc） | COMSOL CFD Module Users Guide, p.169、p.604 |
| 相对容差默认 0.001 | COMSOL Programming Reference Manual, p.579；COMSOL Reference Manual, p.1732 |
| GMRES+多重网格默认、PARDISO 更稳但更耗内存 | COMSOL Reference Manual, p.1375 |
| 湍流接口清单（含 Low Re k-ε、v2-f、S-A） | COMSOL CFD Module Users Guide, p.355、p.480 |
| 壁面处理 Automatic / Low Re | COMSOL CFD Module Users Guide, p.102 |
| 边界层网格定义与用途 | COMSOL CFD Module Users Guide, p.46 |
| 单元质量优化目标（Basic 0.2 / Medium 0.35）与 Statistics | COMSOL Reference Manual, p.961 |
| 入口 Velocity/Pressure/Mass flow；压力经应力条件 | COMSOL CFD Module Users Guide, p.208 |
| 出口压力/法向应力条件；出口压力过高的回流风险 | COMSOL CFD Module Users Guide, p.209、p.215 |
| 参考压力 | COMSOL CFD Module Users Guide, p.1048 |
| 共轭传热接口与耦合 | COMSOL Heat Transfer Module Users Guide, p.412、p.107 |
| 表面对表面辐射 / 参与介质辐射 | COMSOL Heat Transfer Module Users Guide, p.491、p.1048 |
| 多相接口：分层（Level Set/Phase Field）与弥散（Bubbly/Mixture/Euler–Euler） | COMSOL CFD Module Users Guide, p.454、p.485 |
| 时间步进 BDF / Generalized alpha | COMSOL Reference Manual, p.1777、p.1779 |
| 自适应与误差估计 | COMSOL Reference Manual, p.1612 |
| UQ（UQ Study、代理模型 + 蒙特卡洛、Sobol） | COMSOL Uncertainty Quantification Module Users Guide, p.45、p.70 |
| 网格收敛测试作为最低验证手段 | COMSOL Reference Manual, p.216 |
