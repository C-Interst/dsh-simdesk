# COMSOL 弱形式接口对照

> 一句话本质：COMSOL 里所有物理接口最终都被翻译成一条弱形式方程 $\sum\int W=0$；`test()` 标记试函数，弱形式 PDE 直接填 $W$，系数形式/一般形式 PDE 则由软件自动转成 $W$，三者只是同一件事的三种输入方式。
> 主要出处：COMSOL Reference Manual p.357、p.1410–1412、p.1421、p.1423–1424、p.1437、p.1440、p.1470、p.1474。

## 0. 先记住

1. 弱形式方程是"域 + 边界 + 边 + 点"贡献的总和置零：$0=\sum_i\int_{\Omega_i}W_i^3+\sum_j\int_{\partial\Omega_j}W_j^2+\cdots$（COMSOL, p.1423 式 16-9）。
2. 每一项必须含 `test()`，且 `test()` 只能线性出现；不含 `test()` 的项被**忽略**，非线性出现则报错（COMSOL, p.1424）。
3. `test()` 是线性微分算子：`test(F(u,∇u))` 会按链式法则展成 $\sum_i test(u_i)\partial F/\partial u_i+test(\nabla u_i)\cdot\partial F/\partial\nabla u_i$（COMSOL, p.1424）。
4. 一般形式的域内弱贡献是 $W=\Gamma\cdot\nabla test(u)+F\,test(u)$，边界贡献是 $W=test(u)\,G$（COMSOL, p.1423 式 16-8、p.1424）。
5. 系数形式只是一般形式的特例：$\Gamma=-c\nabla u-\alpha u+\gamma$，$F=f-\beta\cdot\nabla u-au$（COMSOL, p.1411 式 16-3）。
6. Dirichlet 是本质边界条件（改试空间），Neumann/Flux 是自然边界条件（进弱形式边界项）；弱形式接口默认的 `Zero Flux` 就是"什么都不写 = 零通量"（COMSOL, p.1410、p.1437）。

## 1. 对象与核心公式

三种 PDE 接口最终都归结到同一条弱形式；区别只在"你填什么"。

### 1.1 一般形式（General Form PDE）

$$\nabla\cdot\Gamma=F\ \text{in }\Omega;\qquad -n\cdot\Gamma=g-qu+h^T\mu\ \text{on }\partial\Omega$$

（COMSOL, p.1410）。对稳态情形，乘 $test(u)$、分部积分得（COMSOL, p.1423 式 16-8）：

$$-\int_\Omega\nabla test(u)\cdot\Gamma\,dV=\int_\Omega test(u)F\,dV+\int_{\partial\Omega}test(u)G\,dA$$

把全部移到一边即 COMSOL 实际求解的 $W=\Gamma\cdot\nabla test(u)+F\,test(u)$（域）、$W=G\,test(u)$（边界）。p.1423 明确写出 $W_1^3=\nabla v\cdot\Gamma+vf$、$W_1^2=vG$。

### 1.2 系数形式（Coefficient Form PDE）

$$e_a\frac{\partial^2u}{\partial t^2}+d_a\frac{\partial u}{\partial t}+\nabla\cdot(-c\nabla u-\alpha u+\gamma)+\beta\cdot\nabla u+au=f$$

（COMSOL, p.1411 式 16-2）。边界通量条件为 $n\cdot(c\nabla u+\alpha u-\gamma)=g-qu+h^T\mu$。系数含义（COMSOL, p.1412）：$e_a$ 质量、$d_a$ 阻尼/质量、$c$ 扩散、$\alpha$ 守恒对流、$\beta$ 对流、$a$ 吸收、$\gamma$ 守恒通量源、$f$ 源项、$g$ 边界源、$q$ 边界吸收。

与一般形式的换算（COMSOL, p.1411 式 16-3）：$\Gamma=-c\nabla u-\alpha u+\gamma$，$F=f-\beta\cdot\nabla u-au$。手册强调两者"没有性能差异"。

### 1.3 弱形式（Weak Form PDE）

不定义任何系数，直接给每个几何层级的 $W$（COMSOL, p.1423 式 16-9）。手册说明：所有物理接口本身就是弱形式方程，可在 `Equation View` 中查看和修改；系数形式/一般形式在求解前也被转成弱形式（COMSOL, p.1421）。弱形式 PDE 接口默认附带 `Weak Form PDE`、`Zero Flux`、`Initial Values` 三个节点（COMSOL, p.1437）。

### 1.4 三种接口对照

| 项目 | 系数形式 PDE | 一般形式 PDE | 弱形式 PDE |
|---|---|---|---|
| 输入 | $c,\alpha,\gamma,\beta,a,f,e_a,d_a$ | $\Gamma,F$（及边界 $g,q$） | 每个层级的 $W$ |
| 方程 | 式 16-2（p.1411） | 式 16-1（p.1410） | 式 16-9（p.1423） |
| 灵活性 | 低（限二阶） | 中 | 最高 |
| 典型用途 | 标准扩散/对流/波动 | 守恒律、非线性材料 | 非标准耦合、约束、自定义方程 |
| 边界条件 | Dirichlet/Flux/Zero Flux | 同左 | 同左（默认 Zero Flux） |
| 能否混合使用 | 可在其中再加 `Weak Form PDE` 节点（p.1440） | 同左 | — |

| 符号 | 含义 | 单位（示例：传热） |
|---|---|---|
| $u$ | 因变量（标量或向量） | K |
| $\Gamma$ | 通量向量 | W/m² |
| $F$ | 源/汇（一般形式） | W/m³ |
| $G$ | 边界通量（一般形式） | W/m² |
| $c$ | 扩散系数 | W/(m·K) |
| $\alpha$ | 守恒对流系数 | W/(m²·K) |
| $\beta$ | 对流速度 | m/s |
| $a$ | 吸收系数 | W/(m³·K) |
| $e_a,d_a$ | 二阶/一阶时间系数 | — |

## 2. 推导脉络：`test()` 与逐项写法

### 2.1 `test()` 算子

`test()` 为所作用的变量生成试函数；例如 `ux*test(u)` 表示 $u_x$ 乘 $u$ 的试函数（COMSOL, p.357）。

**三条硬规则（COMSOL, p.1424）：**

1. `test()` 在每个弱贡献中必须线性出现；
2. 不含 `test()` 的项被忽略（写了也等于没写）；
3. 对 `test()` 非线性（如 `test(u)^2`、`test(u)*test(v)`）视为错误。

**链式法则。** 把非线性表达式放进 `test()` 时，它按线性微分算子作用（COMSOL, p.1424）：

$$test(F(u,\nabla u))=\sum_i test(u_i)\frac{\partial F}{\partial u_i}+test(\nabla u_i)\cdot\frac{\partial F}{\partial\nabla u_i}$$

因此热方程也可写成 `q*test(u) - 0.5*k*test(ux^2+uy^2)`，与标准弱形式完全等价（COMSOL, p.1424）。

**默认表达式。** 2D 单变量 Poisson 的默认域弱表达式是

`-test(ux)*ux - test(uy)*uy + 1[m^-2]*test(u)`

（COMSOL, p.1440）。验证：默认 $\Gamma=(-\nabla u)$、$F=1$，代入 $W=\Gamma\cdot\nabla test(u)+F\,test(u)$ 正好得到它。这说明"默认弱形式 = 默认通量 $\Gamma$ + 源项"，不是随意拼的。整体符号 $W=0$ 与 $-W=0$ 等价，只要整条方程一致即可。

### 2.2 常见方程的逐项写法

设 2D、标量 $u$，记 `test(u)` 为 $v$、`test(ux)` 为 $v_x$。下表按 $a(u,v)=L(v)$ 归类：含未知量的归 $a$，只含已知数据的归 $L$。

| 物理项 | 强形式 | 弱形式（归 $a$ / 归 $L$） | 备注 |
|---|---|---|---|
| 扩散/传导 | $-\nabla\cdot(c\nabla u)$ | $+c\,(u_x v_x+u_y v_y)$（归 $a$） | 系数形式取 $c$ |
| 源项 | $f$ | $+f\,v$（归 $L$） | 系数形式取 $f$ |
| 一阶时间项 | $d_a u_t$ | $+d_a u_t\,v$（归 $a$） | 需 Time Dependent 研究 |
| 二阶时间项 | $e_a u_{tt}$ | $+e_a u_{tt}\,v$（归 $a$） | — |
| 非守恒对流 | $\beta\cdot\nabla u$ | $+(\beta_xu_x+\beta_yu_y)v$（归 $a$） | 系数形式取 $\beta$ |
| 守恒对流 | $-\nabla\cdot(\alpha u)$ | $+\alpha u\,v_x+\alpha u\,v_y$（归 $a$） | 系数形式取 $\alpha$；与上者不可混用 |
| 吸收/反应 | $au$ | $+a u\,v$（归 $a$） | 系数形式取 $a$ |
| Neumann 通量 | $-n\cdot\Gamma=g$ | $+g\,v$（边界，归 $L$） | 即 `test(u)*g`（p.1424） |
| Robin | $-n\cdot\Gamma=g-qu$ | $+(g-q u)v$（边界，归 $L$） | $q$ 为边界吸收 |
| 线弹性 | $-\nabla\cdot\sigma=f$ | $+\sigma(u):\epsilon(v)$（归 $a$）；$+f\cdot v$（归 $L$） | 向量 $u$；建议从 `Equation View` 抄 |

> 符号提示：把 $L$ 项移到左边即 $a-L=0$。COMSOL 的默认表达式常整体取反（例如 Poisson 默认 `-test(ux)*ux - test(uy)*uy + 1[m^-2]*test(u)`，见 p.1440），整体乘 $-1$ 与原式等价。

### 2.3 约束的写法

需要把某个约束 $R=0$ 以弱形式施加时，用 `Weak Constraint`，其反应项可通过 `test(R)` 生成；COMSOL 手册给的形式是 `test(2*u1-3*u2)` 这类（COMSOL, p.1474）。这属于进阶用法，先用 `Pointwise Constraint` 验证约束本身再加弱形式。

## 3. 适用条件、失效表现、常见误区

### 3.1 边界条件怎么进弱形式

| 类型 | COMSOL 节点 | 数学身份 | 是否出现在 $W$ 里 |
|---|---|---|---|
| Dirichlet（$u=r$） | `Dirichlet Boundary Condition` | 本质边界条件 | 否；它修改试解空间 |
| 通量/Neumann（$-n\cdot\Gamma=G$） | `Flux/Source`、`Heat Flux` 等 | 自然边界条件 | 是；边界 $W=G\,test(u)$ |
| 零通量（默认） | `Zero Flux` | 自然边界条件（$G=0$） | 是；贡献为 0 |
| 一般约束（$R=0$） | `Constraint` / `Weak Constraint` | 本质边界条件（弱约束时以 Lagrange 乘子进入弱形式） | 弱约束时进 $W$ |

手册对"自然"的解释是：Neumann 条件"does not occur explicitly in the weak form"（COMSOL, p.1410）；反过来说，弱形式里不写它，就等于默认零通量。这就是为什么弱形式接口新建后会自动带一个 `Zero Flux` 节点（COMSOL, p.1437）——它在提醒你"这里默认不漏通量"。

### 3.2 常见误区

- **写了常数项但没写 `test()`**：该项被静默忽略，方程看起来"加了东西"，实际没加（COMSOL, p.1424）。这是最常见的"设置了但没生效"。
- **`test(u)*test(u)`**：直接报错，因为对 `test()` 非线性（COMSOL, p.1424）。
- **漏掉边界 `Zero Flux`**：在出流/换热边界上默认绝热/零通量，结果偏热或偏保守；必须显式给 Flux（COMSOL, p.1437、p.1410）。
- **把 Neumann 写成 Dirichlet**：过约束；在角点可能与另一段边界冲突。
- **一般形式里 $\Gamma$ 符号弄反**：默认 $\Gamma=-\nabla u$，手改成 $+\nabla u$ 相当于解 $+\Delta u=f$，会把扩散方向反过来（COMSOL, p.1440 的默认值可作参照）。
- **以为系数形式"更低级"**：手册明确说两者无性能差异，选顺手的即可（COMSOL, p.1411）。
- **在物理接口上直接改弱形式却不知道自己在改什么**：所有物理接口都是弱形式，改动会直接进方程；改之前先看 `Equation View`（COMSOL, p.1421）。

## 4. 与仿真软件的对应

1. **接口选择**：标准二阶方程优先用 `Coefficient Form PDE`（填 $c,a,f$ 即可，p.1411–1412）；非标准项或自定义耦合用 `Weak Contribution` 加到现有物理接口上（p.1470），或直接建 `Weak Form PDE`（p.1437）。
2. **改物理接口前先看 `Equation View`**：所有物理接口都是弱形式，改的是方程本身（p.1421）。线弹性/传热的应力、热流写法可直接从那里对照，不要凭记忆手写。
3. **边界节点映射**：Dirichlet 用 `Dirichlet Boundary Condition`，通量用 `Flux/Source`；弱形式接口默认的 `Zero Flux` 要显式检查，它是"零通量"假设而不是"无边界"（p.1410、p.1437）。

## 5. 自测题

**Q1.** 写出 Poisson 方程 $-\nabla\cdot(c\nabla u)=f$ 在 COMSOL 弱形式 PDE 中的域表达式（2D）。
**Q2.** 为什么"只写 `f` 不写 `f*test(u)`"不会改变方程？
**Q3.** 一个边界既不设 Dirichlet 也不设 Flux，弱形式实际施加了什么条件？在 COMSOL 里由哪个节点体现？

**答案要点。**
A1. `-c*(ux*test(ux)+uy*test(uy)) + f*test(u)`（整体符号可反）；$c$ 为常数时可写 `-c*(ux*test(ux)+uy*test(uy))`（COMSOL, p.1440 的默认形式、p.1423 的 $W=\Gamma\cdot\nabla v+Fv$）。
A2. 弱形式只收集含 `test()` 的项；不含 `test()` 的项被忽略（COMSOL, p.1424），所以 `f` 单独写等于没写。
A3. 零通量（$-n\cdot\Gamma=0$，自然边界条件）；COMSOL 弱形式接口默认的 `Zero Flux` 节点即此（COMSOL, p.1437、p.1410）。

## 6. 出处

- COMSOL Reference Manual, p.357：`test()` 生成试函数、`ux*test(u)` 示例。
- COMSOL Reference Manual, p.1410：一般形式方程、自然/本质边界条件、约束与 Lagrange 乘子。
- COMSOL Reference Manual, p.1411：系数形式 (16-2)、与一般形式换算 (16-3)、无性能差异。
- COMSOL Reference Manual, p.1412：系数名称与物理含义。
- COMSOL Reference Manual, p.1421：所有物理接口都是弱形式、Equation View、系数/一般形式自动转弱形式。
- COMSOL Reference Manual, p.1423：一般形式弱形式 (16-7)–(16-8)、弱形式 PDE 总方程 (16-9)、$W_1^3$、$W_1^2$。
- COMSOL Reference Manual, p.1424：`test()` 三条规则、链式法则、域/边界表达式、边界条件总式。
- COMSOL Reference Manual, p.1437：Weak Form PDE 接口、默认节点（Weak Form PDE/Zero Flux/Initial Values）。
- COMSOL Reference Manual, p.1440：默认弱表达式、`Weak Form PDE` 节点可加到其他接口。
- COMSOL Reference Manual, p.1470：`Weak Contribution` 节点、可作用于任意因变量。
- COMSOL Reference Manual, p.1474：约束反应项与 `test(R)` 写法。

（本讲义页码均为 PDF 页号。）
