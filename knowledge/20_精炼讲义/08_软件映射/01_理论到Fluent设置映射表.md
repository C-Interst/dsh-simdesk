# 理论到 Fluent 设置映射表

> 一句话本质：把"误差/格式/模型/边界"这些理论词，逐条翻译成 Fluent 里**能点到的那一行**，并给出推荐值与判据，让开算例前 10 分钟能逐行核对。
> 主要出处：Ansys Fluent Users Guide（2026 R1）§37 求解器设置、§16 湍流、§7 网格、§9.15 操作压力、§17 辐射、§27 多相；Ansys Fluent Theory Guide §4 近壁、§5 辐射、§14 多相、§23 求解器族；Ansys CFX Reference Guide §6.2（误差估计）。
> 用法：先在右列"COMSOL"看等价项，确认你脑子里想的和软件里点的是一件事，再按"推荐值/判据"落设置。

## 0. 先记住（≤5 条）

1. **每一行都要能写出证据行**：属性名 ← 手册页码（工作区约定的硬规则）。写不出就不许启动求解器。
2. **格式先定、模型后定、数值最后动**。先查物理（密度、反应级数、热边界），再选湍流/多相，最后才调松弛和 Courant；顺序反了就是"拿运行当探针"。
3. **默认值不是推荐值**。Fluent 的默认是"大多数情况能跑"，不是"你的算例最优"；表里"默认"与"推荐"分开写的地方要看清。
4. **收敛看两样**：全局缩放残差 + 积分量监测量平台；手册明说没有通用判据，残差达标不等于收敛 [Ansys Fluent Users Guide, p.3884]。
5. **任何"改一个参数"的动作，必须能回读**：改完读一个数（监测量、y+ 分布、网格质量、zone 数），否则不知道它有没有生效。

## 1. 映射表（24 行）

| # | 理论概念/公式 | Fluent 设置路径/参数 | COMSOL 设置路径/参数 | 推荐值/判据 | 依据（手册+页码） |
|---|---|---|---|---|---|
| 1 | 离散误差 $\varepsilon\approx\alpha h^p$；解验证 | 无内建 GCI；手工做三套网格，用 Report Definitions 取监测量后自行算 $p_{obs}$、GCI | Study 里改网格重算，比较监测量（mesh convergence） | 3 套网格、$r=1.3\sim2$、GCI ≤ 容差；细则见 07 目录 01/02 篇 | [Ansys CFX Reference Guide, p.124–126]；[COMSOL Reference Manual, p.216] |
| 2 | 对流项离散：一阶迎风引入数值扩散（$\propto\Delta x$） | Solution → Methods → Spatial Discretization → Momentum：First Order Upwind / **Second Order Upwind** / QUICK / Third-Order MUSCL | CFD 接口 → Discretization（P1/P2/P3 形函数）+ Stabilization（Streamline/Crosswind diffusion） | 正式计算用 Second Order Upwind；一阶只用于启动或极难收敛的中间步 | [Ansys Fluent Users Guide, p.3717、p.5369]；[COMSOL CFD Module Users Guide, p.90、p.88] |
| 3 | 梯度重构（Green-Gauss vs 最小二乘） | Solution → Methods → Gradient：Least Squares Cell Based（默认）/ Green-Gauss Cell-Based / Node-Based | 无直接暴露（由离散与稳定化内部处理） | 默认 Least Squares Cell Based；扭曲/多面体网格上更稳 | [Ansys Fluent Users Guide, p.5369] |
| 4 | 压力插值（强浮力/旋流需特殊格式） | Solution → Methods → Pressure：Standard / Second Order / PRESTO! / Linear / Body Force Weighted | CFD 接口 → Discretization → Pressure：Linear / Quadratic / Cubic / Quartic | 常规 Second Order；强浮力 Body Force Weighted；强旋流 PRESTO! | [Ansys Fluent Users Guide, p.5369]；[COMSOL CFD Module Users Guide, p.1048] |
| 5 | 压力-速度耦合（SIMPLE 系 / 耦合） | Solution → Methods → Pressure-Velocity Coupling：SIMPLE / SIMPLEC / PISO / Coupled | 稳态：全耦合阻尼牛顿；湍流：Navier–Stokes 与湍流方程分离求解 | 稳态 SIMPLE 或 SIMPLEC（可加大松弛）；瞬态 PISO；强耦合问题用 Coupled | [Ansys Fluent Users Guide, p.3720、p.3299]；[COMSOL CFD Module Users Guide, p.232、p.315] |
| 6 | 欠松弛（迭代稳定性） | Solution → Controls → Under-Relaxation Factors（压力/动量/湍流/能量…） | 分离式求解器的阻尼因子；稳态全耦合为自动阻尼牛顿 | 默认通常够用；发散时压力≈0.2、动量≈0.5（手册建议区间） | [Ansys Fluent Users Guide, p.3724、p.3813]；[COMSOL CFD Module Users Guide, p.232] |
| 7 | 伪瞬态/CFL（把稳态问题当伪时间推进） | Solution → Methods → Pseudo Transient；Flow Courant Number（耦合求解器） | 稳态求解器 → Pseudo time stepping；CFL Automatic（CFLCMP）或 Manual（CFLloc） | 稳态难收敛时开；CFL 由小到大（默认值待核，界面回读） | [Ansys Fluent Users Guide, p.3720、p.5374、p.3815]；[COMSOL CFD Module Users Guide, p.169、p.604] |
| 8 | 湍流模型选择（精度 vs 成本） | Setup → Models → Viscous → Model：Spalart-Allmaras / k-epsilon（Standard·RNG·Realizable）/ k-omega（Standard·GEKO·BSL·**SST**）/ RSM / LES 等 | Turbulent Flow 接口：k-ε / Realizable k-ε / k-ω / SST / Low Re k-ε / v2-f / Spalart–Allmaras | 优先 RANS；手册建议尽量用 RANS（如默认 k-ω SST），RSM 只在确有系统性收益时用 | [Ansys Fluent Users Guide, p.2140、p.2142]；[COMSOL CFD Module Users Guide, p.355、p.480] |
| 9 | 壁面处理（$y^+$ 分区：粘性底层/缓冲层/对数律） | Viscous Model → Near-Wall Treatment：Standard Wall Functions（默认）/ Scalable / Enhanced Wall Treatment / y+-insensitive | Turbulence 节点 → Wall Treatment：Automatic（低 Re 与壁面函数自动切换）/ Low Re | 高 $y^+$ 粗网格用 Scalable（网格再密也不退化）；要解析底层用 EWT 或 Low Re，第一层 $y^+\approx1$（经验补充） | [Ansys Fluent Users Guide, p.2143]；[Ansys Fluent Theory Guide, p.195]；[COMSOL CFD Module Users Guide, p.102] |
| 10 | 边界层网格分辨率（第一层高度） | Mesh → Inflation（第一层高度/层数/增长率）；后处理 Report → y+ | Boundary Layer Mesh（边界层网格，物理场诱导默认） | 先按目标 $y^+$ 反算第一层高度，跑完回读 $y^+$ 分布；层流另按 Blasius 式 (7.3) 约束相邻单元尺寸 | [Ansys Fluent Users Guide, p.1188]；[COMSOL CFD Module Users Guide, p.46] |
| 11 | 网格质量门槛 | General → Mesh → Report Quality / Check（正交质量、长宽比、偏斜度） | Mesh → Statistics（最小单元质量；Basic 优化目标 0.2、Medium 0.35） | 最小正交质量 >0.01（平均应显著更高）；每个流通通道 ≥5 层单元 | [Ansys Fluent Users Guide, p.1188]；[COMSOL Reference Manual, p.961] |
| 12 | 入口边界（Dirichlet 型） | Setup → Boundary Conditions → velocity-inlet / mass-flow-inlet / pressure-inlet | Inlet：Velocity / Pressure / Mass flow（压力不能逐点给定，只能经应力条件） | 不可压常用"速度入口 + 压力出口"；可压/未知流量用 pressure-inlet 或 mass-flow-inlet | [Ansys Fluent Users Guide, p.1464]；[COMSOL CFD Module Users Guide, p.208] |
| 13 | 出口边界与压力基准（绝压=操作压力+表压） | Boundary Conditions → pressure-outlet（Gauge Pressure）；Setup → General → Operating Pressure | Outlet：Pressure / Normal stress；Reference pressure（参考压力） | 表压 0 时，Operating Pressure 取环境绝压；口径必须与实验/论文一致（仿真作业规程口径三项之一） | [Ansys Fluent Users Guide, p.1734]；[COMSOL CFD Module Users Guide, p.215、p.1048] |
| 14 | 求解器族（压力基 vs 密度基） | Setup → General → Solver：Pressure-Based / Density-Based | 无此分族：统一用耦合/分离求解器，可压性由物性决定 | 低速不可压/微可压用压力基；高速可压可用密度基（或压力基耦合） | [Ansys Fluent Users Guide, p.3706]；[Ansys Fluent Theory Guide, p.1031] |
| 15 | 初值（迭代收敛的起点） | Solution → Initialization → Hybrid Initialization（单相稳态默认）/ Standard | Initial Values 节点（可继承上一步解） | 单相稳态默认 Hybrid；多相/瞬态用 Standard 并 patch 关键区域 | [Ansys Fluent Users Guide, p.3770] |
| 16 | 收敛判据（缩放残差 + 监测量） | Solution → Monitors → Residual（全局缩放）；Report Definitions 取积分量 | Stationary Solver → 相对容差（默认 0.001） | 残差默认 $10^{-3}$（能量 $10^{-6}$，该页数值因 PDF 抽取丢字须界面核对）+ 监测量 100 步 <0.1% | [Ansys Fluent Users Guide, p.3884、p.3839]；[COMSOL Programming Reference Manual, p.579] |
| 17 | 能量方程（传热的前提） | Setup → Models → Energy（开）；材料里给 $c_p$、$k$、$\mu$ | Heat Transfer in Fluids / Conjugate Heat Transfer 接口 | 只要算传热就开能量方程；不开时温度场是“冻结”的 | [Ansys Fluent Tutorial Guide, p.1090]；[COMSOL Heat Transfer Module Users Guide, p.412] |
| 18 | 辐射模型选择（光学厚度 $\kappa L$） | Setup → Models → Radiation：Off / P1 / Rosseland / S2S / DTRM / DO / Monte Carlo | Surface-to-Surface Radiation（透明介质）；Radiation in Participating Media（参与介质） | $\kappa L>3$ 用 Rosseland（更省）；中等光学厚度用 P1；薄介质/局部强梯度用 DO；封闭腔、介质不参与辐射用 S2S | [Ansys Fluent Theory Guide, p.273、p.246]；[COMSOL Heat Transfer Module Users Guide, p.491] |
| 19 | DO 角离散（方向数） | Radiation → DO → Theta Divisions / Phi Divisions | 无需角离散（S2S 用视角因子；参与介质用离散坐标则另设） | 默认 2 偏粗；实际用 ≥3（可到 5） | [Ansys Fluent Users Guide, p.2269] |
| 20 | 多相模型选择（分层/弥散/颗粒） | Setup → Models → Multiphase：VOF / Mixture / Eulerian | Bubbly Flow / Mixture / Euler–Euler / Two-Phase Level Set / Phase Field | 自由面/分层流用 VOF；弥散相体积分数 >10% 用 Mixture 或 Eulerian | [Ansys Fluent Theory Guide, p.659]；[COMSOL CFD Module Users Guide, p.454] |
| 21 | VOF 形式（界面锐化 vs 稳定） | Multiphase → VOF → Formulation：Explicit / Implicit；Interface 重构 | Phase Field / Level Set（界面由辅助函数追踪） | 瞬态锐界面用 Explicit + 小 CFL；大时间步/稳态倾向 Implicit | [Ansys Fluent Users Guide, p.3126]；[COMSOL CFD Module Users Guide, p.485] |
| 22 | 瞬态时间离散（$O(\Delta t)$） | Solution → Methods → Transient Formulation（First/Second Order Implicit 等）；Run Calculation → Time Step Size / Adaptive | Time-Dependent Solver → Time stepping：BDF / Generalized alpha；自适应步长 | 有涡/波动用二阶隐式；时间步使 CFL 在 1 量级（显式）或 5–10（隐式，经验补充） | [Ansys Fluent Users Guide, p.5369]；[COMSOL Reference Manual, p.1777、p.1779] |
| 23 | 监测量/目标量（target variable） | Solution → Monitors → Report Definitions（mass flow、pressure drop、heat flux、drag） | Derived Values / Integration / Probes（点探针、积分算子） | 至少 3 个积分量：进出口流量、压降、总换热；用于收敛与 GCI | [Ansys CFX Reference Guide, p.126]；[Ansys Fluent Users Guide, p.3884] |
| 24 | 单位与尺度（几何 ×1000 的经典错误） | General → Mesh → Scale；Units（m/mm）；Report 里核对包围盒 | 几何与参数里显式单位（mm/m 混用会直接算错） | 建模后回读包围盒三个方向尺寸与设计值一致，再往下走 | 经验补充（界面可见；仿真作业规程 §2 的"几何五项回读"） |

## 2. 怎么用这张表（查表顺序）

1. **先按"物理"筛行**：有没有传热（17）、辐射（18–19）、多相（20–21）、可压（14）？先把这些开关定下来，它们决定后面所有默认值。
2. **再按"误差"筛行**：1（网格研究）、2（对流格式）、9–11（壁面与网格质量）。这四组决定结果对不对。
3. **最后才动"数值"**：5–7、15–16。收敛困难时按 6 → 7 → 5 的顺序调，不要一上来改格式。
4. **每改一行，回读一个数**，写进 `runs/<时间戳>/meta.json` 或 `notes/`；不然下次不知道哪一行起的作用。

## 3. 判据速查

| 判断 | 看哪一行 | 动作 |
|---|---|---|
| 残差降不下去，监测量还在漂 | 5、6、7、15 | 先换耦合方式，再降松弛，再开伪瞬态；不要先降格式 |
| 残差平了但监测量还在变 | 16、23 | 加迭代或加密；这是迭代误差不是离散误差 |
| 壁面换热/压降对网格极敏感 | 9、10、11 | 查 $y^+$ 分布与第一层高度；换 Scalable 或 EWT |
| 结果整体偏高/偏低一个常数比例 | 13、24 | 查表压/绝压与几何单位；这是口径错误，不是物理 |
| 自由面糊掉 | 21、22 | 换 Explicit、减时间步、查界面重构 |

## 4. 常见错误与后果

1. **一上来把格式降到一阶求"收敛"**：收敛了但解是一阶解，$p_{obs}=1$，后续所有结论作废。
2. **表压当绝压**（或反之）：密度、质量流、反应速率全错，且误差是系统性比例（仿真作业规程记录的一起典型事故就是这个）。
3. **只看残差判收敛**：手册明说没有通用判据 [p.3884]；残差 1e-4 而出口流量还在漂，等于没收敛。
4. **$y^+$ 落在缓冲层（5–30）还用标准壁面函数**：壁面剪应力与换热系数会系统性偏差；换 Scalable 或解析底层。
5. **改了参数不回读**：Fluent 有些设置在提交后才生效，改完不读一个数就以为生效了（仿真作业规程 §2 的"参数先设后执行"）。
6. **拿默认值当推荐值**：默认 DO 角离散 2 就偏粗 [p.2269]；默认壁面函数只适合高 $y^+$。

## 5. 自测题（3 题）

1. 你的算例 $y^+$ 分布 5–40，用的是 standard wall functions。结果壁面换热偏低 15%。先改哪一行？为什么不是先加密？
2. 稳态算例残差停在 1e-2 不降，监测量抖动。按本表顺序，你的前三个动作是什么？
3. 论文给的是表压 −50 Pa，你在 pressure-outlet 里填 −50 Pa、Operating Pressure 填 0。这样对吗？错在哪一行？

## 6. 出处（页码级）

| 结论 | 出处 |
|---|---|
| 空间离散格式选项（压力/动量/能量…）、梯度重构选项 | Ansys Fluent Users Guide, p.3717、p.5369 |
| 压力-速度耦合方法（SIMPLE/SIMPLEC/PISO/Coupled）与多相 PC-SIMPLE | Ansys Fluent Users Guide, p.3720、p.3299 |
| 欠松弛：默认通常够用；发散时压力/动量等降到约 0.2/0.5 | Ansys Fluent Users Guide, p.3724、p.3813 |
| 伪瞬态与 Flow Courant Number | Ansys Fluent Users Guide, p.3720、p.3815、p.5374 |
| 湍流模型层级与"优先 RANS、SST 默认"建议；Viscous Model 模型清单 | Ansys Fluent Users Guide, p.2140、p.2142 |
| 近壁处理选项（默认 standard wall functions；Scalable/EWT/y+-insensitive） | Ansys Fluent Users Guide, p.2143；Ansys Fluent Theory Guide, p.195 |
| 网格分布/边界层/通道 ≥5 层/最小正交质量 >0.01 | Ansys Fluent Users Guide, p.1188 |
| 速度入口与出口表压；操作压力/表压/绝压关系 | Ansys Fluent Users Guide, p.1464、p.1734 |
| 压力基 vs 密度基的适用历史与现状 | Ansys Fluent Users Guide, p.3706；Ansys Fluent Theory Guide, p.1031 |
| Hybrid / Standard 初始化 | Ansys Fluent Users Guide, p.3770 |
| 收敛判据（缩放残差）与"必须同时监控整体量" | Ansys Fluent Users Guide, p.3884、p.3839 |
| 辐射模型选择（光学厚度）与 Rosseland 适用条件 | Ansys Fluent Theory Guide, p.273、p.246 |
| DO 角离散默认 2 偏粗、建议 ≥3 | Ansys Fluent Users Guide, p.2269 |
| 多相模型选择准则（VOF/Mixture/Eulerian） | Ansys Fluent Theory Guide, p.659 |
| VOF 显式/隐式形式 | Ansys Fluent Users Guide, p.3126 |
| 能量方程启用（"enable the energy equation"） | Ansys Fluent Tutorial Guide, p.1090 |
| COMSOL 侧对应：离散阶次、稳定化、壁面处理、边界层网格、入口/出口/参考压力、求解器与容差、时间步进 | COMSOL CFD Module Users Guide, p.90、p.88、p.102、p.46、p.208、p.215、p.1048、p.232、p.315、p.169、p.604；COMSOL Reference Manual, p.216、p.961、p.1777、p.1779；COMSOL Programming Reference Manual, p.579 |
