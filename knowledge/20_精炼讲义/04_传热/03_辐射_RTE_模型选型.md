# 辐射换热：从 Planck 到 RTE，以及 P1/DO/S2S 怎么选

> 一句话本质：辐射只有三件事——表面发射、空间传输、介质吸收/发射/散射；选模型也只需要两个判据：介质是否参与（光学厚度 $\kappa L$），以及是否需要方向分辨率。
> 主要出处：Lienhard p.41–44（Planck 与 Stefan-Boltzmann）、p.559–583（表面交换与灰体网络）、p.595–607（气体辐射与方程 of transfer）
> （页码为 PDF 页号）

## 0. 先记住（5 条）

1. 黑体 $e_b=\sigma T^4$，$\sigma=5.670374\times10^{-8}$ W/m²·K⁴；灰体乘 $\varepsilon$（Lienhard, p.44、p.562）。
2. 表面交换 $Q=A_1F_{1-2}\sigma(T_1^4-T_2^4)$；灰体还要串两个表面热阻 $(1-\varepsilon)/\varepsilon A$（Lienhard, p.559、p.582）。
3. 气体只在吸收带内作用：CO₂ 15 µm 与 4.3 µm，H₂O 6.3、2.7、14 µm；N₂、O₂ 等对称分子对热辐射基本透明（Lienhard, p.598）。
4. 光学厚度 $\rho\kappa_\lambda L$ 是分水岭：$\ll1$ 近乎透明（表面间模型可用），$\gg1$ 呈扩散性（P1/Rosseland 可用），$O(1)$ 必须用 DO/DTRM/Monte Carlo（Lienhard, p.600）。
5. **表面不满足“灰、漫射”时，网络法失效**：非灰要按波段拆分，非漫射面用 Monte Carlo；非等温面可以细分后仍用网络法（Lienhard, p.595）。

## 1. 对象与核心公式

**Planck 定律**（Lienhard, p.41–43）：
$$e_{b\lambda}=\frac{C_1}{\lambda^5\left[\exp\!\left(C_2/\lambda T\right)-1\right]}$$

**Stefan-Boltzmann**（Lienhard, p.44）：
$$e_b=\sigma T^4,\qquad e=\varepsilon\sigma T^4$$
后一式是灰体近似（式 10.5，p.562）。

**发射率定义**（Lienhard, p.559）：
$$\varepsilon_\lambda\equiv\frac{e_\lambda(\lambda,T)}{e_{b\lambda}(\lambda,T)},\qquad \varepsilon\equiv\frac{e(T)}{e_b(T)}=\frac{\int_0^\infty\varepsilon_\lambda e_{b\lambda}\,\mathrm{d}\lambda}{\sigma T^4}$$

**两黑体交换与视角因子**（Lienhard, p.559、p.570）：
$$Q_{net}=A_1F_{1-2}\,\sigma\!\left(T_1^4-T_2^4\right)\tag{10.1}$$
$$A_1F_{1-2}=A_2F_{2-1}\quad(\text{reciprocity}),\qquad \sum_j F_{i-j}=1\quad(\text{closure})$$
两式分别是视角因子的**互易性**与**封闭性**（封闭性要求腔体所有表面都被计入）。

**灰体网络**（Lienhard, p.582–583）：
$$Q_{net1-2}=\frac{\sigma\left(T_1^4-T_2^4\right)}{\dfrac{1-\varepsilon_1}{\varepsilon_1A_1}+\dfrac{1}{A_1F_{1-2}}+\dfrac{1-\varepsilon_2}{\varepsilon_2A_2}}\tag{10.23}$$
无限大平行板（$F_{1-2}=1$）：
$$q''_{net}=\frac{\sigma\left(T_1^4-T_2^4\right)}{\dfrac{1}{\varepsilon_1}+\dfrac{1}{\varepsilon_2}-1}\tag{10.24}$$
包体（1 被 2 包围，$F_{1-2}=1$）见式 (10.26)（Lienhard, p.583）。

**Beer 定律与气体发射率**（Lienhard, p.599–601）：
$$i_\lambda(L)=i_{\lambda0}\,e^{-\rho\kappa_\lambda L}\tag{10.48}$$
$$\varepsilon_\lambda=\alpha_\lambda=1-e^{-\rho\kappa_\lambda L}\tag{10.54}$$

**一维方程 of transfer（含发射，无散射）**（Lienhard, p.601）：
$$\frac{\mathrm{d}i_\lambda}{\mathrm{d}x}=-\rho\kappa_\lambda i_\lambda+\rho\kappa_\lambda i_{b\lambda}\tag{10.52}$$

**含散射的完整 RTE**（教材外补充，标准形式）：
$$\frac{\mathrm{d}I}{\mathrm{d}s}=-\kappa I-\sigma_s I+\kappa I_b+\frac{\sigma_s}{4\pi}\int_{4\pi}I(\hat s')\,p(\hat s\cdot\hat s')\,\mathrm{d}\Omega$$

**气体对壁面的净换热**（Lienhard, p.607）：
$$Q_{net,g\to w}=A_w\left(\varepsilon_g\sigma T_g^4-\alpha_g\sigma T_w^4\right)$$
其中 $\varepsilon_g$、$\alpha_g$ 由分压行程 $p_aL$（bar·cm）与平均射线长度 $L_0$ 查图得到（Lienhard, p.602–607）。

**符号表**：$i_\lambda$ 单色辐射强度（W/m²·µm·sr）、$\kappa_\lambda$ 单色吸收系数（m²/kg）、$\rho$ 气体密度（§2.5 的 $\rho_s$ 为表面反射率）、$L$ 行程长度、$L_0$ 几何平均射线长度、$F_{1-2}$ 视角因子、$B$ 有效辐射（radiosity）、$H$ 投入辐射（irradiance）、$\varepsilon_g$ 气体总发射率、$\alpha_g$ 气体总吸收率。

## 2. 推导脉络（不跳步）

1. **黑体谱 → 四次方**：Planck 分布对全波长积分得 $e_b=\sigma T^4$；峰值波长由 Wien 位移定律给出（Lienhard, p.43–44）。
2. **真实表面**：定义单色/总发射率；灰体近似即假设 $\varepsilon_\lambda$ 与 $\lambda$ 无关，从而 $e=\varepsilon\sigma T^4$（Lienhard, p.559–562）。
3. **Kirchhoff 定律**：同温、同波长下 $\varepsilon_\lambda=\alpha_\lambda$；这是"好吸收体必然是好发射体"的热力学结论（Lienhard, §10.2，p.565 起）。
4. **两黑体**：把表面 1 的半球发射对表面 2 所张立体角积分，几何部分打包成 $F_{1-2}$，得式 (10.1)；实际表面再加反射，用"有效发射/传输因子" $\mathcal{F}_{1-2}$ 吸收一切非理想因素（式 10.2, p.559）。
5. **灰体网络**：引入 radiosity $B=\rho_s H+\varepsilon e_b$（此处 $\rho_s$ 是**表面反射率**，不要和气体密度 $\rho$ 混用）与 irradiance $H$；由 $q_{net}=B-H$ 消去 $H$，得表面热阻 $(1-\varepsilon)/\varepsilon A$；两表面之间 $B_1-B_2$ 经几何热阻 $1/A_1F_{1-2}$ 传递 → 与电路同构（Lienhard, p.581–583）。
6. **参与介质**：穿过厚度 $\mathrm{d}x$ 的强度衰减 $\mathrm{d}i_\lambda=-\rho\kappa_\lambda i_\lambda\,\mathrm{d}x$ → 积分得 Beer 定律；再由热平衡（等温气体必须发射等量）补上发射项，得式 (10.52)；积分后得到 $\varepsilon_\lambda=1-e^{-\rho\kappa_\lambda L}$，并与 $\alpha_\lambda$ 相等（Lienhard, p.599–601）。
7. **工程化**：真实气体是"分带"的，总发射率靠 Hottel 型图谱以 $p_aL$ 为参数读取；几何用平均射线长度 $L_0$ 折算，$L_0$ 由表查（Lienhard, p.602、表 10.4 p.607）。

## 3. 适用条件与模型选型判据

| 判据 | 模型 | 适用 | 失效表现 |
|---|---|---|---|
| 无参与介质（空气/真空）、封闭腔 | **S2S** | 表面间辐射，纯视角因子 | 有烟尘/CO₂/H₂O 吸收时漏掉气体项；开放边界要补虚拟面 |
| $\kappa L\gg1$、散射弱、温度场平滑 | **P1** | 燃烧室、炉膛快速估算 | 光学薄、局部热源、强各向异性散射时严重失真 |
| $\kappa L\gg1$、只需温度场 | **Rosseland** | 玻璃、半透明固体，与导热同构 | 边界层、光学薄区；不能处理表面发射 |
| $\kappa L$ 任意、需方向/投射 | **DO** | 最通用，含散射、半透明 | 角度离散不足产生 ray effect；网格与角度都贵 |
| 中等 $\kappa L$、无散射、几何简单 | **DTRM** | 射线追踪，内存省 | 不处理散射；收敛慢 |
| 复杂几何、非灰/非漫射表面 | **Monte Carlo** | 最接近真实 | 统计噪声、算力大（Lienhard, p.595） |

**表头说明**：这张表是（教材外补充），教材只讲到方程 of transfer 与气体发射率，没有讲求解器选型；但"$\kappa L$ 决定形态"这一判据来自 Lienhard p.600–601，"Monte Carlo 处理非漫射表面"来自 p.595。

### 3.1 适用条件、失效表现、常见误区

- **灰体假设的边界**：太阳（约 5772 K，峰值在可见光）与地面物体（红外）同治会错，必须分波段；教材明确点出这个陷阱（Lienhard, p.562、p.595）。
- **视角因子**：只对黑体或漫灰、且无参与介质成立；遮挡、开放边界（必须用虚拟面封闭）、非凸腔都要小心（Lienhard, p.570–571）。
- **气体**：自变量是 $p_aL$ 而不是温度；同一温度下 $p_aL$ 变一倍，$\varepsilon_g$ 可差数倍（Lienhard, p.607 算例：$p_aL=8.11$ bar·cm 时 $\varepsilon_g\approx0.085$）。
- **散射**：Rayleigh（分子，蓝天）与 Mie（烟尘、雾滴）量级不同；多数工程气体散射可忽略，含尘/含雾时不可（Lienhard, p.596）。
- **发射率不是常数**：金属抛光与氧化后差 5–10 倍（表 10.1, p.560）；把 $\varepsilon$ 当物性常数是最常见的错误。
- **辐射与对流耦合**：高温时 $h_{rad}=4\varepsilon\sigma T^3$ 可能超过对流 $h$（Lienhard, §2.3 引入该系数，§10.1 引用）。
- **常见误区**：在光学薄气体里用 P1；用 S2S 算有吸收性烟气的炉膛；把总发射率用于"太阳+地面"两种光谱。

## 4. 与仿真软件的对应

1. **先估 $\kappa L$ 再选模型**：$L$ 用平均射线长度 $L_0$（表 10.4, p.607）或域厚度；$\kappa L<0.1$ 基本可当透明，S2S 就够；$\kappa L>3$ 且无强散射时可试 P1/Rosseland；中间区间用 DO。
2. **DO 的角度离散与网格是一对矛盾**：角度分少了会出现 ray effect（射线穿过网格的条纹伪影），分多了计算量爆炸；必须做角度无关性检查（教材外补充）。
3. **COMSOL**：表面辐射用 Surface-to-Surface，参与介质用 Radiative Beam in Absorbing Media 或 DO；用 Rosseland/P1 近似半透明介质时，务必核对 $\kappa L$ 是否落在其推导假设内（教材外补充）。

## 5. 自测题（答案要点见本节末）

**题 1**：两块无限大平行黑平板，$T_1=800$ K、$T_2=300$ K，求 $q''$；若两板 $\varepsilon=0.3$，$q''$ 变为多少？

**题 2**：1 atm、含 20% CO₂ 的烟气，$T_g=1200$ °C，通道平均射线长度 0.4 m，估算 $p_aL$ 并判断光学厚度量级。

**题 3**：为什么 P1 在光学薄的气体里会算错？

**答案要点**：
1. 黑体：$q''=\sigma(800^4-300^4)=5.67\times10^{-8}(4.096\times10^{11}-8.1\times10^{9})\approx2.28\times10^4$ W/m²；$\varepsilon=0.3$ 时串两个表面热阻，$\mathcal{F}=1/(1/0.3+1/0.3-1)=0.1765$，$q''\approx4.0\times10^3$ W/m²——降到约 1/5.7。
2. $p_a=0.2$ atm $=0.203$ bar，$L=40$ cm → $p_aL\approx8.1$ bar·cm；查图 $\varepsilon_g\approx0.08$，即光学薄，气体既不怎么吸收也不怎么发射。
3. P1 把辐射强度近似为"各向同性 + 线性各向异性"（扩散型），前提是 $\kappa L\gg1$、强度在空间上缓慢变化；光学薄时强度强烈依赖方向与边界条件，扩散假设从根上不成立。

## 6. 出处（页码级）

- Lienhard p.41–43：Planck 分布、Wien 位移；黑体谱。
- Lienhard p.44：Stefan-Boltzmann 定律与 $\sigma=5.670374\times10^{-8}$。
- Lienhard p.559：发射率定义式 (10.3)/(10.4)；$Q=A_1F_{1-2}\sigma(T_1^4-T_2^4)$ 式 (10.1)；传输因子式 (10.2)。
- Lienhard p.560：表 10.1 各类表面总发射率（金属抛光 vs 氧化）。
- Lienhard p.562：灰体近似、式 (10.5) $e=\varepsilon\sigma T^4$；太阳/地面光谱差异的警告。
- Lienhard §10.2（p.565 起）：Kirchhoff 定律。
- Lienhard p.569–570：视角因子定义、封闭性 $\sum F=1$、互易性 $A_1F_{12}=A_2F_{21}$。
- Lienhard p.581：radiosity/irradiance 定义、$B=\rho H+\varepsilon e_b$、式 (10.18)–(10.21)。
- Lienhard p.582：几何热阻 $1/A_1F_{1-2}$、灰体网络式 (10.23)。
- Lienhard p.583：无限大平行板式 (10.24)/(10.25)；包体式 (10.26)。
- Lienhard p.595：非等温面可细分；非灰时按波段计算；非漫射面用 Monte Carlo。
- Lienhard p.596：Rayleigh 散射（天空蓝）与 Mie 散射（烟尘/雾滴）。
- Lienhard p.598：CO₂ 的 15 µm、4.3 µm；H₂O 的 6.3、2.7、14 µm；N₂/O₂ 透明。
- Lienhard p.599：式 (10.47) 衰减、式 (10.48) Beer 定律、式 (10.50) $\alpha_\lambda=1-e^{-\rho\kappa_\lambda L}$。
- Lienhard p.600：光学厚度 $\rho\kappa_\lambda L$ 的定义与极限。
- Lienhard p.601：式 (10.52) 方程 of transfer；式 (10.54) $\varepsilon_\lambda=\alpha_\lambda$。
- Lienhard p.602：平均射线长度 $L_0$ 的定义（黑壁等温腔）。
- Lienhard p.607：$p_aL$ 与 $\varepsilon_g$ 的读图算例（8.11 bar·cm → 0.084）；同时给出“光学薄 → εg 小”的结论。
- Lienhard p.607：表 10.4 $L_0$；式 $Q_{net}=A_w(\varepsilon_g\sigma T_g^4-\alpha_g\sigma T_w^4)$；"光学薄 → $\varepsilon_g$ 小"的结论。
- 教材外补充（无页码）：含散射的完整 RTE、S2S/P1/Rosseland/DO/DTRM 的软件实现与失效模式。
