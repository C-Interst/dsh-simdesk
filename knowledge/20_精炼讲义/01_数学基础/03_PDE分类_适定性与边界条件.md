# PDE 分类、适定性与边界条件

> 一句话本质：二阶线性 PDE 按判别式 $B^2-4AC$ 分三类，分类决定了**信息往哪传、依赖域是多大、需要几个定解条件**；边界条件配错，轻则解不唯一、重则算出一个"稳定但错误"的场。
> 主要出处：MIT 2.29 L9 p.18、p.20–23、L10 p.4–5、L13 p.8–9、p.11；Mardal p.103–105、p.115

（书简称：**MIT 2.29 Lx** = 2.29 Numerical Fluid Mechanics 第 $x$ 讲；**Mardal** = *Finite Elements in Computational Mechanics*。）

## 0. 先记住

1. 分类只看二阶项：$A u_{xx}+Bu_{xy}+Cu_{yy}+\cdots$，$B^2-4AC<0$ 椭圆、$=0$ 抛物、$>0$ 双曲；低阶项和一阶项不改变类型（MIT 2.29 L9, p.20；L10, p.4）。
2. 类型决定"依赖域"：椭圆问题任一点依赖**整个边界**，必须全场联立求解（全局解）；双曲问题信息沿特征线传播，可以逐步推进（MIT 2.29 L9, p.21；L10, p.4；L13, p.8）。
3. 定解条件数目由类型定：椭圆只要边界条件（全场都是边界条件）；抛物要**初始条件 + 边界条件**；双曲要**两个初始条件**（$u(x,0)$ 与 $u_t(x,0)$）加边界条件（MIT 2.29 L9, p.18；L13, p.9）。
4. Dirichlet 给"值"、Neumann 给"通量/梯度"、Robin 给"值与环境量的线性组合"；同一段边界上不能既给值又给通量（超定）（教材外补充）。
5. 纯 Neumann 的 Poisson 问题**不适定**：解只确定到相差一个常数，必须额外固定一点或加零均值约束（Mardal, p.105）。

## 1. 对象与核心公式

**分类。** 拟线性二阶 PDE

$$A\,\varphi_{xx}+B\,\varphi_{xy}+C\,\varphi_{yy}+D\,\varphi_x+E\,\varphi_y+F\varphi=G(\varphi)$$

判别式

$$\Delta_c=B^2-4AC\ \begin{cases}<0, & \text{椭圆（elliptic）}\\ =0, & \text{抛物（parabolic）}\\ >0, & \text{双曲（hyperbolic）}\end{cases}$$

（MIT 2.29 L9, p.20 给出 $B^2-4AC<0$ 为椭圆；L10, p.4 给出 $B^2-4AC>0$ 为双曲；抛物 $=0$ 按标准分类补，教材该处页码不在本次可引范围，标教材外补充。）

**三类原型方程。**

$$\text{椭圆：}\ -\Delta u=f\ (\text{Poisson}),\quad \Delta u=0\ (\text{Laplace}),\quad \Delta u+k^2u=0\ (\text{Helmholtz})$$

$$\text{抛物：}\ \frac{\partial T}{\partial t}=\alpha\frac{\partial^2 T}{\partial x^2},\qquad \alpha=\frac{k}{\rho c_p}$$

$$\text{双曲：}\ \frac{\partial^2 u}{\partial t^2}=c^2\frac{\partial^2 u}{\partial x^2}\ (\text{波动}),\qquad \frac{\partial u}{\partial t}+c\frac{\partial u}{\partial x}=0\ (\text{一阶对流/波动})$$

（Poisson/Laplace/Helmholtz 与"势流、板振动"的对应：MIT 2.29 L9, p.21；热传导方程与 $\alpha=k/\rho c_p$：L9, p.18；波动方程与一阶对流方程：L10, p.4–5。）

**三类边界条件（连续形式）。**

$$\text{Dirichlet:}\quad u=g\quad \text{on }\partial\Omega$$

$$\text{Neumann:}\quad \frac{\partial u}{\partial n}=g\quad\text{或通量形式}\quad -k\frac{\partial T}{\partial n}=q''$$

$$\text{Robin:}\quad k\frac{\partial T}{\partial n}+h\,(T-T_\infty)=0$$

（Dirichlet 在 Laplace 算例中的用法：MIT 2.29 L9, p.22–23；力学中的"面力"边界 $\sigma\cdot\mathbf{n}=\mathbf{g}$ 属 Neumann 型：Mardal, p.104；Robin 形式为教材外补充。）

**适定性（Hadamard 意义）**：解存在、唯一、且连续依赖数据（数据小扰动 → 解小扰动）。纯 Neumann Poisson 的三条性质被破坏的具体表现见下节（Mardal, p.105）。

| 符号 | 含义 | 单位 |
|---|---|---|
| $A,B,C$ | 二阶项系数（常数或准线性） | 无量纲（同除以同一因子） |
| $\Delta_c$ | 判别式 $B^2-4AC$ | 无量纲 |
| $u$, $T$ | 待求场（位移势/温度等） | m 或 K |
| $\mathbf{n}$ | 边界外法向单位向量 | — |
| $g$ | 边界给定值/通量 | 与场同量纲 |
| $q''$ | 热流密度 | W/m² |
| $k$ | 导热系数 | W/(m·K) |
| $\alpha$ | 热扩散率 $k/(\rho c_p)$ | m²/s |
| $c$ | 波速/对流速度 | m/s |
| $h$ | 对流换热系数 | W/(m²·K) |

## 2. 推导脉络

**（1）分类为什么只看二阶项。** 在 $(x,y)$ 平面上做坐标变换，二阶项构成一个二次型；二次型的正负惯性指数在非奇异变换下不变，所以"椭圆/抛物/双曲"是方程的内禀性质，与坐标系无关。$B^2-4AC$ 就是二次型 $A\xi^2+B\xi\eta+C\eta^2$ 判别式的翻版（MIT 2.29 L9, p.20）。

**（2）特征线从哪来。** 双曲方程的二阶项可因式分解为两个实方向 $\frac{dy}{dx}=\frac{B\pm\sqrt{B^2-4AC}}{2A}$——判别式 $>0$ 才有实特征线，信息沿它传播；判别式 $<0$ 时无实特征线，信息向各方向"扩散"，因此依赖整个边界（MIT 2.29 L10, p.4；L13, p.8）。

**（3）抛物为什么是"半个"双曲。** 热传导方程只对时间一阶、对空间二阶：空间上仍需边界条件（两端温度），时间上只需一个初始条件；时间推进是"扩散式"的，不需要特征线（MIT 2.29 L9, p.18）。

**（4）离散化后类型如何体现。** 椭圆离散得到**联立**代数方程组（每个内点一个方程，边界值已知 → 右端项），必须全场同时解（MIT 2.29 L9, p.22–23："Global Solution Required"）；抛物/双曲离散得到**推进式**格式，每步用前几步的值（MIT 2.29 L9, p.19；L13, p.10）。

**（5）适定性为什么会坏。** 对 $-\Delta u=f$ 配纯 Neumann：若 $u$ 是解，$u+C$ 也是解（$-\Delta C=0$、$\partial_n C=0$），核空间一维 → 解不唯一；进一步，还必须满足相容性 $\int_\Omega f\,dx=-\int_{\partial\Omega}g\,ds$，否则无解。修法是用 Lagrange 乘子固定这一个自由度（Mardal, p.105）。

## 3. 适用条件、失效表现、常见误区

**配错边界会怎样——按现象对号：**

| 配错方式 | 数学后果 | 软件里的表现 |
|---|---|---|
| 全 Neumann 的 Poisson/导热（没有任何 Dirichlet 或参考点） | 解不唯一（差一个常数）；不满足相容性时无解（Mardal p.105） | 残差不降、解整体漂移；每次重启结果差一个常数；COMSOL 会报"约束不足/奇异"类警告 |
| 不可压 NS 全部给速度边界（封闭腔） | 压力只确定到常数（压力泊松方程核一维） | 压力场整体偏移，需设参考压力点（教材外补充） |
| 同一段边界同时给 Dirichlet 和 Neumann | 超定，一般无解 | 残差卡在某个非零值、局部出现尖峰 |
| 入口/出口方向搞反（对流主导问题给下游 Dirichlet） | 违反特征方向，边界层/反射 | 出口出现非物理振荡、回流、发散（教材外补充） |
| 双曲问题只给一个初始条件（波动方程缺 $u_t(x,0)$） | 欠定，解的振幅/相位任意 | 结果依赖启动格式（Euler starter）的随意假设（MIT 2.29 L13, p.9） |
| 壁面给了滑移（Neumann）却当无滑移（Dirichlet） | 边界层结构完全不同 | 壁面剪切、换热系数系统性偏差（教材外补充） |

**常见误区。**

- **"多给边界条件更保险"**：超定比欠定更糟——欠定至少能算出解（附一个规范），超定直接无解或局部震荡。
- **"压力也是解，随便给个值"**：不可压压力没有绝对基准，必须固定参考点或零均值；给错只会整体平移，不改变流场，但如果同时给压力边界又给速度边界，就会与连续性方程冲突（教材外补充）。
- **"对称面 = 什么都不要"**：对称面是 Neumann（法向速度/通量为零），必须显式给，不是"省略"（教材外补充）。
- **"远场用 Dirichlet 就行"**：外流远场通常是"无反射/特征"边界，硬给 Dirichlet 会把反射波关在计算域内（教材外补充）。
- **"分类可以按经验猜"**：可压缩流的类型随马赫数改变（亚声速椭圆型、超声速双曲型），不能只按"看起来像流动"定（教材外补充）。

## 4. 与仿真软件的对应

**（1）边界条件面板的物理意义。**（教材外补充）Fluent 里 `velocity-inlet`（给速度 → Dirichlet）、`pressure-outlet`（给静压 → 混合型，兼作出口）、`wall`（无滑移 = 速度 Dirichlet；指定热流 = Neumann；对流换热 = Robin）、`symmetry`（法向分量零 = Neumann）；COMSOL 里 `Wall`、`Inlet`、`Outlet`、`Symmetry`、`Heat Flux`、`Convective Cooling` 一一对应上表。设置的合法性由"同一段边上不能既有 Dirichlet 又有 Neumann"这条规则兜底。

**（2）适定性检查的工程做法。**（教材外补充）跑之前先数自由度：纯 Neumann 问题必须有一个参考点/零均值约束；封闭腔内不可压流必须设压力参考点。COMSOL 的"约束不足"报错与 Fluent 里"压力参考点"设置就是这条数学结论的软件化身（理论基础见 Mardal p.105）。

**（3）出口边界的处置。**（教材外补充）对流主导问题的出口一般不给 Dirichlet 值，而是给"零法向梯度"（Neumann/ outflow），让信息自由流出；这与 L13 p.11 的 CFL/特征方向讨论同源——数值信息的传播方向必须与物理一致。

## 5. 自测题

**Q1** $u_{xx}+4u_{xy}+3u_{yy}=0$ 属于哪一类？特征线方向是什么？

**Q2** 一个二维稳态导热问题，四周全部给热流边界（纯 Neumann），你会预期求解器报什么？数学上怎么补救？

**Q3** 波动方程 $u_{tt}=c^2u_{xx}$ 在 $(0,L)$ 上求解，最少需要哪些定解条件？少给一个会怎样？

**答案要点**

- **A1** $A=1,B=4,C=3$，$\Delta_c=16-12=4>0$，双曲。特征方向 $\frac{dy}{dx}=\frac{B\pm\sqrt{\Delta_c}}{2A}=\frac{4\pm2}{2}=3$ 与 $1$（两条实特征线，MIT 2.29 L10, p.4 的判别式与特征线关系）。
- **A2** 解不唯一（差常数），且需相容性 $\int_\Omega f=-\int_{\partial\Omega}g$；不满足时直接无解。数学补救：加一个 Dirichlet 点或零均值约束（Lagrange 乘子），见 Mardal p.105。软件表现是残差不降/解整体漂移。
- **A3** 两个初始条件 $u(x,0)$、$u_t(x,0)$，加两端边界条件 $u(0,t)$、$u(L,t)$（MIT 2.29 L13, p.9）。缺 $u_t(x,0)$ 时二阶时间导数的起步只能靠假设（Euler starter），结果依赖假设。

## 6. 出处（页码级）

- 抛物型算例（热传导）与 $\alpha=k/\rho c_p$、初始条件 + 两端边界条件：MIT 2.29 L9 p.18
- 抛物型的显式离散（时间前向、空间中心）：MIT 2.29 L9 p.19
- 分类判别式 $B^2-4AC<0$ 椭圆、三类并列示意：MIT 2.29 L9 p.20
- Laplace 算子、Laplace/Poisson/Helmholtz 的物理对应、椭圆"依赖整个域、全局解"：MIT 2.29 L9 p.21
- Dirichlet 边界条件的 Laplace 算例与离散：MIT 2.29 L9 p.22
- "Global Solution Required" 与边界值进入右端项：MIT 2.29 L9 p.23
- 双曲型 $B^2-4AC>0$、允许非光滑解、信息沿特征线传播、依赖域 = 特征路径：MIT 2.29 L10 p.4
- 波动方程的初始条件与边界条件、"时间上是初值问题、空间上是边值问题"、隐式一般稳定：MIT 2.29 L10 p.5
- CFL 条件与"时间步小于波走过一个网格的时间"：MIT 2.29 L10 p.7
- 双曲型的特征线与依赖域（含 $x_c(t)$）：MIT 2.29 L13 p.8
- 弦振动：两个初始条件 + 两个边界条件；显式格式需 Euler/高阶 starter：MIT 2.29 L13 p.9；显式格式与稳定性要求：L13 p.10–11
- 纯 Neumann Poisson 的奇异性（解只到常数、核一维）与 Lagrange 乘子补救：Mardal p.105
- 力学中的面力边界 $\sigma\cdot\mathbf{n}=\mathbf{g}$（Neumann 型）：Mardal p.104
- 强形式配 Dirichlet 边界 $u=g$ on $\partial\Omega$：Mardal p.115

（教材外补充：抛物型判别式 $=0$、Robin 边界的具体形式、压力参考点/对称面/远场无反射边界、以及第 4 节软件面板的项名与行为，均按标准知识补充，未取自上述页码。）
