# 误差 / CFL / 稳定性 · 速查卡

> 用途：算例发散或精度不达标时，5 分钟内定位到"哪个概念"。
> 出处代号：L$x$ = MIT 2.29 Numerical Fluid Mechanics 第 $x$ 讲；T = Templates。

## 表 1｜一页判据（照抄就能用）

| 判据 | 公式/阈值 | 含义 | 出处 |
|---|---|---|---|
| 机器精度 | $\varepsilon=b^{1-t}$（双精度 $t=53$，$\varepsilon\approx2.2\times10^{-16}$） | 相对误差地板 | L2 p.3 |
| 有效数字（舍入） | $\varepsilon_s=\frac{1}{2}10^{1-n}$ | $n$ 位有效数字 | L2 p.3 |
| 条件数（问题） | $K=\dfrac{x f'(x)}{f(x)}$ | $K\gg1$ 表示问题本身敏感 | L3 p.2 |
| 截断误差 | $\tau=\hat L\varphi-L\varphi=O(\Delta x^p)$ | 格式阶 $p$ | L10 p.9 |
| 稳定性 | $\|\varepsilon\|\le$ Const（与 $\Delta x$ 无关） | 误差不被放大 | L10 p.10 |
| 收敛（线性） | 一致 + 稳定（Lax 等价） | 缺一不可 | L10 p.11 |
| von Neumann | $|\xi(\beta)|\le1,\ \forall\beta$ | 严格稳定判据 | L13 p.5 |
| 显式对流（一阶迎风） | $0\le\mu=\dfrac{c\Delta t}{\Delta x}\le1$ | 与 CFL 等价 | L13 p.7 |
| CFL 物理含义 | $c\Delta t<\Delta x$ | 时间步 < 走一格时间 | L13 p.11；L10 p.7 |
| 显式扩散（1D） | $\Delta t\le\dfrac{\Delta x^2}{2\alpha}$ | 扩散稳定限制（比对流更苛刻） | 教材外补充 |
| 实测阶 | $p=\dfrac{\log\left[(u_{\Delta x}-u_{\Delta x/2})/(u_{\Delta x/2}-u_{\Delta x/4})\right]}{\log2}$ | 加密一档误差比 $2^p$ | L12 p.5 |

## 表 2｜症状 → 概念 → 动作

| 症状 | 对应概念 | 先查什么 | 动作 | 出处 |
|---|---|---|---|---|
| 网格加密后误差不降 / 降得很慢 | 一致性与阶数（实测 $p$ 低于标称） | 三套网格算 $p$；边界格式是否低阶 | 改边界离散、提高格式阶、查网格质量 | L12 p.5 |
| 加密后解"稳"但明显不对 | 稳定但收敛到修正方程（多出耗散/色散） | 与解析解/守恒量比对 | 换守恒型格式、减小步长 | 教材外补充 |
| 时间步一放大就 NaN/震荡 | 超出稳定域（$\mu>1$） | 算 $\mu=c\Delta t/\Delta x$ | 减小 $\Delta t$；或改隐式 | L13 p.7、p.11 |
| 隐式大步长"能跑但结果差" | 稳定性 ≠ 精度 | 时间步与变化尺度之比 | 减小 $\Delta t$ 或用自适应时间步 | 教材外补充 |
| 残差卡在 $10^{-6}$ 不动 | 舍入噪声地板 | 容差是否低于 $O(\varepsilon)(\|A\|\|x\|+\|b\|)$ | 容差回 $10^{-6}$，改看监测量 | T p.66 |
| 长时间积分能量漂移 | 累积误差 + 非守恒格式 | 格式是否守恒、时间积分阶 | 换守恒格式/高阶时间积分 | 教材外补充 |
| 高阶格式在激波处振荡 | 不光滑解 + 高阶色散 | 是否有激波/间断 | 用限制器/迎风，别迷信高阶 | 教材外补充 |

## 表 3｜三个"别做"

| 别做 | 为什么 | 出处 |
|---|---|---|
| 不收敛就加密网格 | $\kappa_2=O(h^{-2})$，迭代数反而按 $h^{-1}$ 涨 | T p.24 |
| 把残差容差设到机器精度以下 | 残差本身带 $O(\varepsilon)$ 噪声 | T p.66 |
| 把 von Neumann 结论当成充分条件 | 只对线性/常系数/周期边界严格成立 | L13 p.5 |

## 一阶迎风的 von Neumann 推导（背这 4 行）

$$\varphi_j^{n+1}=(1-\mu)\varphi_j^n+\mu\varphi_{j-1}^n,\qquad
\varepsilon_j^n=\xi^n e^{i\beta j\Delta x}$$

$$\Rightarrow\ \xi=1-\mu+\mu e^{-i\beta\Delta x}
\ \Rightarrow\ |\xi|^2=1-4\mu(1-\mu)\sin^2\!\Big(\frac{\beta\Delta x}{2}\Big)\le1
\ \Leftrightarrow\ 0\le\mu\le1$$

（L13 p.6–7）

## 误差预算公式（做网格无关性时用）

$$\text{总误差}\approx\underbrace{C_1 h^{p}}_{\text{截断}}+\underbrace{C_2\frac{\varepsilon}{h}}_{\text{舍入}}+\underbrace{\text{迭代/容差误差}}_{\text{求解器}}$$

两项随 $h$ 反号变化 → 存在最优 $h$；再加密只会让舍入占主导（教材外补充，理由见 L2 p.3、T p.66）。
