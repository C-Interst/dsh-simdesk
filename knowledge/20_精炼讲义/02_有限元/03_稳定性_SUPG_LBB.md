# 稳定性：SUPG 与 LBB

> 一句话本质：标准 Galerkin 在两类问题上会失效——对流占优时中心格式产生非物理振荡，不可压流动中速度/压力空间不满足 inf-sup 时压力出现棋盘格；前者靠沿流线加相容的人工扩散（SUPG），后者靠换单元对或加压力稳定化（PSPG 等）。
> 主要出处：Mardal p.59–70、p.73–82；COMSOL CFD Module Users Guide p.230–231。

## 0. 先记住

1. 对流扩散方程在 $|w|\gg\mu$ 时是奇异扰动问题，出流边界附近有厚度 $\sim\mu/|w|$ 的边界层（Mardal, p.59）。
2. 标准 Galerkin 的 1D 离散等价于中心差分，$w=0$ 时相邻节点解耦，出现奇偶振荡（Mardal, p.62）。
3. 迎风格式等价于加 $\epsilon=h/2$ 的人工扩散；它消除振荡，但只有一阶精度且改变原方程（Mardal, p.62–63）。
4. SUPG 用修改后的试函数 $L_j=N_j+\beta h(w\cdot\nabla N_j)$，把扩散只加在流线方向，且 $h\to0$ 时残差趋于零（强相容）（Mardal, p.66）。
5. Stokes 的矩阵是鞍点结构 $\begin{bmatrix}A&B^T\\B&0\end{bmatrix}$，可解性等价于 LBB/inf-sup 条件 $\sup_v\frac{(p,\nabla\cdot v)}{|v|_1}\ge\beta|p|_0$（Mardal, p.77–79）。
6. 等阶 $P_1$-$P_1$ 不满足 LBB，压力会振荡；Taylor–Hood $P_2$-$P_1$、$P_2$-$P_0$、Mini 元是稳定组合（Mardal, p.74、p.80–82）。

## 1. 对象与核心公式

**对流扩散强形式**（Mardal, p.59）：

$$-\mu\Delta u+w\cdot\nabla u=f\ \text{in }\Omega,\qquad u=g\ \text{on }\partial\Omega$$

当 $\mu\to0$（退化问题）时，Dirichlet 条件本应只加在入流边界 $\Gamma=\{x:\ n\cdot w<0\}$；$\mu>0$ 但很小时，出流边界附近解近似为 $\exp(\|w\|_\infty x/\mu)$ 的边界层（Mardal, p.59）。

**单元 Péclet 数**（教材外补充）：

$$Pe_h=\frac{|w|\,h}{2\mu}$$

$Pe_h>1$ 时线性 Galerkin 出现振荡；$Pe_h\le1$ 时离散最大值原理可保。

**SUPG 弱形式**（Mardal, p.66–67，式 5.7）：

$$a_{sd}(u,v)=\int_\Omega\mu\nabla u\cdot\nabla v\,dx+\int_\Omega(w\cdot\nabla u)v\,dx+\beta h\int_\Omega(w\cdot\nabla u)(w\cdot\nabla v)\,dx+\beta h\,\mu\sum_e\int_{\Omega_e}(-\Delta u)(w\cdot\nabla v)\,dx$$

$$b_{sd}(v)=\int_\Omega fv\,dx+\beta h\int_\Omega f(w\cdot\nabla v)\,dx$$

**Stokes 强形式**（Mardal, p.73）：

$$-\Delta u+\nabla p=f,\qquad \nabla\cdot u=0\ \text{in }\Omega;\qquad u=g\ \text{on }\partial\Omega_D,\qquad \frac{\partial u}{\partial n}-pn=h\ \text{on }\partial\Omega_N$$

**Stokes 弱形式与矩阵**（Mardal, p.76–77）：

$$a(u,v)+b(p,v)=f(v),\qquad b(q,u)=0,\qquad
a(u,v)=\int_\Omega\nabla u:\nabla v\,dx,\quad b(p,v)=\int_\Omega p\,\nabla\cdot v\,dx$$

$$\begin{bmatrix}A&B^T\\ B&0\end{bmatrix}\begin{bmatrix}u\\ p\end{bmatrix}=\begin{bmatrix}f\\ 0\end{bmatrix},\qquad
A_{ij}=\int_\Omega\nabla N_i:\nabla N_j\,dx,\quad B_{ij}=\int_\Omega L_i\,\nabla\cdot N_j\,dx$$

**LBB/inf-sup 条件**（Mardal, p.79，式 6.13–6.14）：

$$\sup_{v\in V}\frac{(p,\nabla\cdot v)}{|v|_1}\ge\beta\|p\|_0\ (\text{连续}),\qquad
\sup_{v\in V_h}\frac{(p,\nabla\cdot v)}{|v|_1}\ge\beta\|p\|_0\ \ \forall p\in Q_h\ (\text{离散})$$

| 符号 | 含义 | 单位 |
|---|---|---|
| $u$ | 标量（对流扩散）或速度向量（Stokes） | K / m·s⁻¹ |
| $w$ | 对流速度 | m·s⁻¹ |
| $\mu$ | 扩散系数/动力黏度 | m²/s / Pa·s |
| $\beta$ | SUPG 无量纲常数（常取 0.5） | — |
| $h$ | 单元尺寸 | m |
| $p$ | 压力（Stokes 中已吸收密度） | Pa |
| $N_i,L_i$ | 速度、压力的基函数 | — |
| $V_h,Q_h$ | 离散速度、压力空间 | — |
| $\beta$（LBB） | inf-sup 常数，与 $h$ 无关 | — |

## 2. 推导脉络（不跳步）

### 2.1 对流占优：为什么振荡

1D 模型（Mardal, p.60）：$-u_x-\mu u_{xx}=0$，$u(0)=0,u(1)=1$，精确解

$$u(x)=\frac{e^{-x/\mu}-1}{e^{-1/\mu}-1}$$

$\mu\to0$ 时除 $x\approx0$ 的边界层外 $u\approx1$。用 $P_1$ Galerkin 离散后，等价于中心差分

$$-\frac{\mu}{h^2}[u_{i+1}-2u_i+u_{i-1}]-\frac{w}{2h}[u_{i+1}-u_{i-1}]=0$$

（Mardal, p.62）。当 $\mu=0$ 时方程只耦合 $u_{i+1}$ 与 $u_{i-1}$，$u_i$ 不出现——解可以在两套子网格上独立取值，形成锯齿振荡。书中 10 单元算例出现剧烈振荡、100 单元才收敛（Mardal, p.61）。

### 2.2 两种朴素补救及其代价

**迎风**：按 $w$ 的符号取单侧差分，振荡消失但降为一阶（Mardal, p.62）。**人工扩散**：加 $\epsilon=h/2$，等价于迎风；它求解的是 $ -(\mu+\epsilon)u_{xx}+wu_x=f$，改变了原方程（Mardal, p.63）。一致性分析给出截断误差 $\tau(u)=O(h)$，$\lim_{h\to0}\tau\to0$，但**不是强相容**：对每个固定离散，$\tau(u)\ne0$（Mardal, p.65）。

### 2.3 SUPG：把扩散加在流线方向

Petrov–Galerkin 允许试函数空间 $W_h$ 与试解空间 $V_h$ 不同：

$$a(u_h,v_h)=(f,v_h)\ \ \forall v_h\in W_{h,0}$$

取 $L_j=N_j+\beta h(w\cdot\nabla N_j)$（Mardal, p.66）。代入双线性形式：

$$A_{ij}=a(N_i,L_j)=\underbrace{\int\mu\nabla N_i\cdot\nabla N_j+\int(w\cdot\nabla N_i)N_j}_{\text{标准 Galerkin}}+\underbrace{\beta h\int(w\cdot\nabla N_i)(w\cdot\nabla N_j)}_{\text{沿 }w\text{ 的人工扩散}}+\underbrace{\beta h\int\mu\nabla N_i\cdot\nabla(w\cdot\nabla N_j)}_{=0\ (\text{线性单元三阶项})}$$

右端同时变为 $b(L_j)=\int fN_j+\beta h\int f(w\cdot\nabla N_j)$。因此**方程与右端一起被修改**，这不是"加黏性"，而是"换检验函数"。

强相容性：精确解满足 $a(u,L_j)-(f,L_j)=\int(- \mu\Delta u+w\cdot\nabla u-f)L_j=0$，因为 $L_j$ 中含 $N_j$ 与 $w\cdot\nabla N_j$，残差为零。$h\to0$ 时 SUPG 项 $\beta h(\cdots)\to0$，极限方程不变（Mardal, p.65–66）。

完整的 SUPG 双线性形式见式 5.7（Mardal, p.67）。需要注意：$-\Delta u$ 项使连续问题的 Lax–Milgram 双线性形式失去有界性（$C\le\infty$），所以 SUPG 的适定性分析要在含残差权重的范数下做（Mardal, p.69；教材外补充：这是 SUPG 误差估计的标准做法）。

对 $|w|\gg\mu$，普通 Galerkin 的稳定性常数 $\frac{\mu+C_\Omega\|w\|_\infty}{\mu}$ 很大，误差估计退化（Mardal, p.69）；SUPG 正是把这个常数压回与 $h$ 无关的量级。

### 2.4 Stokes：为什么是鞍点

对方程 $-\Delta u+\nabla p=f$、$\nabla\cdot u=0$ 乘试函数并分部积分，得弱形式（Mardal, p.76）。离散后压力没有自己的"刚度"，矩阵右下角是零块，因此不是正定系统，而是鞍点系统。

用 $A^{-1}$ 消去 $u$：$u=A^{-1}f-A^{-1}B^Tp$，代入第二式得

$$BA^{-1}B^Tp=BA^{-1}f$$

（Mardal, p.77）。$BA^{-1}B^T$ 可逆 ⇔ $\ker(B^T)=0$ ⇔ 对任意 $p$ 存在 $v$ 使 $(Bv,p)\ne0$，即 inf-sup 条件（Mardal, p.78 式 6.10–6.12）。离散版 (6.14) 是 LBB（Ladyzhenskaya–Babuška–Brezzi）条件；书中强调它**不能**由连续条件 (6.13) 推出，必须逐单元对验证（Mardal, p.79）。

鞍点问题良态的四个条件（Mardal, p.79 Remark 6.1）：$a$ 有界、$b$ 有界、$a$ 在 $Z_h=\{u_h:b(u_h,q_h)=0\}$ 上强制、$b$ 的 inf-sup。前三条对 Stokes 容易验证，第四条是难点。

### 2.5 压力棋盘格与稳定单元对

等阶 $P_1$-$P_1$ 计算 Poiseuille 流：速度尚可，压力剧烈振荡（Mardal, p.74 图 6.1）；换成 $P_2$-$P_1$ 后速度、压力都正确（Mardal, p.75–76 图 6.2）。机理（教材外补充）：在规则网格上存在一类"棋盘格"压力模态，其离散梯度与所有速度基函数的散度正交，$B^Tp=0$ 但 $p\ne0$，正好落进 $\ker(B^T)$。

书中给出的单元对（Mardal, p.80–82）：

| 单元对 | 速度/压力 | 是否 LBB 稳定 | 备注 |
|---|---|---|---|
| Taylor–Hood $P_2$-$P_1$ | 二次/线性，均连续 | 是 | 误差 $O(h^2)$；$P_k$-$P_{k-1}$ 亦稳定 |
| Crouzeix–Raviart | 线性/常数 | 是 | 仅边中点连续，非协调；不能用于 $\nabla\cdot\epsilon(u)$ 形式 |
| $P_1$-$P_0$ | 线性/常数 | 否 | 常"看起来能用"，但压力可能振荡 |
| $P_2$-$P_0$ | 二次/常数 | 是 | 单元内质量守恒；压力精度低一阶，速度阶也降一阶 |
| Mini | 线性+气泡/线性 | 是 | 每单元加一个气泡自由度，速度仍一阶 |
| $P_k$-$P_{k-2}$ | 高阶/低两阶 | 是（$k\ge2$） | 压力可连续或间断，间断则质量守恒更好 |

稳定化的一般形式（Mardal, p.82）：把 $Bu=0$ 换成 $Bu-\epsilon Dp=\epsilon d$，$\epsilon$ 适当选取、$D$ 不必正定；这样右下角不再是零块，系统可解。

**PSPG（压力稳定 Petrov–Galerkin，教材外补充）。** 对等阶单元，在连续性方程中加入动量和连续方程残差的加权项：

$$\sum_e\tau_e\left(\nabla q,\ \rho(u\cdot\nabla u)+\nabla p-f-\mu\Delta u\right)_{\Omega_e}=0$$

它让压力块获得"类拉普拉斯"项，从而绕过 LBB；$\tau_e$ 与 SUPG 同量级。代价是引入与 $\tau_e$ 相关的相容性误差，且对非定常问题需注意时间步影响（教材外补充，本教材未展开）。

## 3. 适用条件、失效表现、常见误区

**适用条件。** SUPG 假设 $|w|$ 在一个单元内近似常数、$Pe_h$ 可估；$Re$ 很高而网格不足以解析边界层时，SUPG 只能抑制流线方向振荡。LBB 是"单元对 + 网格族"的性质，与方程离散细节有关；非协调单元还要验证拼装后的稳定性。

**失效表现。**

- SUPG 的 $\beta$ 取太大：解被过度抹平，边界层变厚、峰值下降；取太小：振荡残留。
- SUPG 只处理流线方向；横向（crosswind）仍有振荡，需要 crosswind diffusion（COMSOL, p.230）。
- LBB 不满足：压力出现棋盘格/锯齿，速度可能仍"好看"，容易误判为收敛。
- 用 $P_1$-$P_1$ 并加密网格：振荡不会消失，只是波长随 $h$ 变短（教材外补充）。
- 稳定化系数 $\epsilon$ 过大：连续方程被"软化"，出现质量泄漏。

**常见误区。**

- "SUPG 就是加人工黏性"——人工黏性加在所有方向且改变极限方程；SUPG 换的是检验函数，$h\to0$ 时强相容（Mardal, p.65–66）。
- "迎风最简单，直接用"——迎风是一阶、过度扩散，且在有源项/非均匀流时误差大（Mardal, p.62–63）。
- "$P_1$-$P_0$ 很多人用，所以没问题"——书中明确说它不满足 inf-sup，压力振荡可能发生（Mardal, p.80）。
- "压力振荡是边界条件设错了"——先查单元对是否 LBB 稳定，再查压力零空间（纯 Dirichlet 时压力只定到常数，Mardal, p.73）。
- "稳定化只影响收敛速度"——不一致的稳定化（如各向同性扩散）会改变解本身（COMSOL, p.230）。

## 4. 与仿真软件的对应

1. **COMSOL CFD**：动量方程被当作非线性对流扩散方程，默认启用 streamline diffusion；另有 crosswind diffusion（相容）与 isotropic diffusion（不相容，仅用于欠解析时取初值）（COMSOL CFD, p.230）。
2. **COMSOL 的等阶单元**：手册明确说不可压流受 Babuška–Brezzi 条件约束、压力基函数阶数应低于速度；启用 streamline diffusion 后才允许等阶插值，$P_1$-$P_1$ 与多重网格的线性 Lagrange 层级尤其需要（COMSOL CFD, p.231）。
3. **crosswind 的用途**：手册说明不可压流没有激波，但 crosswind diffusion 仍用于尖锐边界层/剪切层，否则要极细网格才能解析；它默认开启（COMSOL CFD, p.231）。

## 5. 自测题

**Q1.** 1D 对流扩散用 $P_1$ 中心 Galerkin，$Pe_h$ 大时为什么振荡？工程上怎么快速判断？
**Q2.** SUPG 与"加人工扩散"的本质区别是什么？
**Q3.** $P_1$-$P_1$ Stokes 把网格加密一倍，压力棋盘格会消失吗？为什么？

**答案要点。**
A1. 离散等价于中心差分，$w$ 项只耦合 $i\pm1$，出现奇偶解耦；边界层处解过冲。判断：算 $Pe_h=|w|h/(2\mu)$，大于 1 即高风险；或看压力/标量场在出流边界附近是否出现非物理过冲（Mardal, p.62；$Pe_h$ 为教材外补充）。
A2. 人工扩散加在全部方向、修改极限方程、只有 $O(h)$ 相容；SUPG 把扩散加在流线方向，且检验函数含残差，精确解代入残差为零（强相容），$h\to0$ 方程不变（Mardal, p.65–66）。
A3. 不会。LBB 是单元对的性质，与 $h$ 无关；棋盘格模态仍在 $\ker(B^T)$ 中，只是波长变短。必须换稳定单元对或加压力稳定化（Mardal, p.79–82；机理为教材外补充）。

## 6. 出处

- Mardal, p.59：对流扩散、奇异扰动、边界层。
- Mardal, p.60–61：1D 算例、精确解、10/100 单元振荡对比。
- Mardal, p.62：中心差分等价、奇偶解耦、迎风。
- Mardal, p.63：人工扩散 $\epsilon=h/2$。
- Mardal, p.64–66：SUPG 动机、Petrov–Galerkin、$L_j=N_j+\beta h(w\cdot\nabla N_j)$、矩阵分解、强相容。
- Mardal, p.67：SUPG 完整双线性形式 (5.7)。
- Mardal, p.68–69：斜对称性、强制性、稳定性常数、$-\Delta u$ 项破坏 Lax–Milgram。
- Mardal, p.70：插值估计与 Cea 引理。
- Mardal, p.73：Stokes 强形式、压力不定常数。
- Mardal, p.74–76：$P_1$-$P_1$ 压力振荡、$P_2$-$P_1$ 正确、弱形式。
- Mardal, p.77–78：鞍点矩阵、Schur 补、$\ker(B^T)=0$。
- Mardal, p.79：连续/离散 inf-sup (6.13)–(6.14)、鞍点四条件。
- Mardal, p.80–82：Taylor–Hood、Crouzeix–Raviart、$P_1$-$P_0$、$P_2$-$P_0$、Mini、稳定化。
- COMSOL CFD Module Users Guide, p.230：三种稳定化、streamline diffusion 默认开启。
- COMSOL CFD Module Users Guide, p.231：Babuška–Brezzi 条件、等阶插值与多重网格。

（本讲义页码均为 PDF 页号；“教材外补充”条目不含页码。）
