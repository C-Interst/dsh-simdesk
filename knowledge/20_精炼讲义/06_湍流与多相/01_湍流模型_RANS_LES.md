# 湍流模型：从 k-ε 到 LES 的选择与设置

> 一句话本质：RANS 把湍流脉动"抹平"成一个模型，你选的不是精度，而是"抹平的方式"；抹得越细越贵，也越可能算对。
> 主要出处：Ansys Fluent Theory Guide p.97–171；Ansys Fluent Users Guide p.2125–2194；COMSOL CFD Module Users Guide p.78–115

## 0. 先记住（≤5 条）

1. 常规工程稳态问题：**realizable k-ε 或 SST k-ω** 起步；standard k-ε 只在附着、无强分离的流动里可信。
2. 强旋流（旋风、燃烧室、旋转通道）与各向异性主导的二次流：**必须 RSM**，两方程模型结构性算不对 [Ansys Fluent Theory Guide, p.149]。
3. 外流、附着边界层、逆压梯度、快速评估：**Spalart-Allmaras（一方程）**，但自由剪切流（射流、尾迹）不准 [Ansys Fluent Users Guide, p.2125]。
4. 需要非定常大尺度涡结构：**SBES/IDDES**，不是"直接上 LES"；全 LES 在工业 Re 下网格与时间成本高几个量级 [Ansys Fluent Theory Guide, p.171]。
5. 湍流模型选错**不会报错**，只会让结果"看着合理但错 20–50%"；必须用监测量 + 网格无关性兜底（经验补充）。

## 1. 对象与核心公式

RANS 把瞬时速度分解为 $u_i = U_i + u_i'$，平均后多出雷诺应力 $-\rho\overline{u_i'u_j'}$。涡黏模型用 Boussinesq 假设封闭：

$$-\rho\overline{u_i'u_j'} = \mu_t\left(\frac{\partial U_i}{\partial x_j}+\frac{\partial U_j}{\partial x_i}\right)-\frac{2}{3}\rho k\,\delta_{ij}$$

- **k-ε（standard/RNG/realizable）**：$\mu_t=\rho C_\mu k^2/\varepsilon$，解 $k$ 与 $\varepsilon$ 两个方程；realizable 的 $C_\mu$ 随应变率变化，$\varepsilon$ 方程由均方涡量脉动导出 [Ansys Fluent Theory Guide, p.103]。
- **k-ω / SST**：解 $k$ 与 $\omega$；SST 用应力输运限制器
  $$\mu_t=\frac{\rho a_1 k}{\max(a_1\omega,\;S F_2)}$$
  使其在逆压梯度下不过度预测涡黏 [Ansys Fluent Theory Guide, p.116]。
- **Spalart-Allmaras**：只解一个 modified eddy viscosity $\tilde\nu$ 的输运方程，$\mu_t=\rho\tilde\nu f_{v1}$ [Ansys Fluent Theory Guide, p.92]。
- **LES**：滤波后解大涡，亚格子应力用模型封闭，如 Smagorinsky $\mu_{sgs}=\rho(C_s\Delta)^2|\bar S|$；Fluent 默认亚格子模型是 WALE [Ansys Fluent Users Guide, p.2177]。
- **DES 类**：长度尺度混合 $l_{DES}=\min(l_{RANS},\,C_{DES}\Delta)$，近壁走 RANS、远离壁面走 LES。

符号表：$k$ 湍动能，$\varepsilon$ 耗散率，$\omega$ 比耗散率，$\mu_t$ 涡黏，$S$ 应变率模，$F_2$ SST 混合函数，$\Delta$ 网格尺度，$y^+$ 无量纲壁面距离（见 02）。

## 2. 怎么选（判据表）

| 工况特征 | 首选 | 备选 | 壁面处理 / y+ | 相对成本 | 出处 |
|---|---|---|---|---|---|
| 常规内流（管、阀、换热器），附着流，关心压降/流量 | realizable k-ε | standard/RNG k-ε | 标准壁面函数，y+≈30–300 | 1× | Fluent Theory Guide p.97–103 |
| 逆压梯度、分离、翼型、透平、扩压器 | SST k-ω | BSL k-ω | y+ 不敏感（可 y+≈1，也可壁面函数） | 2× | Fluent Theory Guide p.116 |
| 强旋流、旋风、燃烧室、旋转通道、应力驱动二次流 | RSM（stress-ω 更稳） | RNG/realizable + 旋流修正（弱—中等旋流） | 壁面函数或解析到壁面 | 5–10× | Fluent Theory Guide p.149；Fluent Users Guide p.1813 |
| 外流航空、附着边界层、快速评估 | Spalart-Allmaras | SST | y+ 不敏感 | 1× | Fluent Users Guide p.2125 |
| 转捩（层流→湍流） | Transition SST（γ-Reθ） | — | y+≈1 | 3× | Fluent Users Guide p.2159 |
| 非定常大尺度分离、尾迹、燃烧 | SBES/IDDES | DDES | RANS 屏蔽区仍需 y+ 合理 | 10–100× | Fluent Users Guide p.2136；Fluent Theory Guide p.161 |
| 低 Re 全解析、自由剪切流 | LES（WALE/Smagorinsky） | ELES（仅局部嵌入 LES） | y+≈1 或壁面模型 | 100×+ | Fluent Theory Guide p.171、p.184 |

选型口诀：**先问"流场里有没有涡黏模型表达不了的东西"**——强旋转、强曲率、强浮力、转捩、大分离，有就往上加模型；没有就用最便宜的那个。

**各模型"不适用"清单（先划掉再选）**

- standard k-ε：强分离、强旋流、强浮力、强曲率——涡黏各向同性，分离区与旋流结构系统性失真；只适合附着流与薄剪切层 [Ansys Fluent Theory Guide, p.97]。
- RNG k-ε：与 standard 同族，相对标准模型的改进有限，强旋流仍需旋流修正 [Ansys Fluent Theory Guide, p.99]。
- realizable k-ε：同时含旋转区与静止区（MRF、滑移网格）时可能给出非物理涡黏 [Ansys Fluent Theory Guide, p.103]。
- k-ω/SST：对入口湍流量敏感，入口 ω 给错会污染整个外场（经验补充）；粗糙壁面要配壁面函数。
- RSM：成本 5–10×、收敛差，普通附着流不值得；压力-应变与耗散率闭合仍是主要误差源 [Ansys Fluent Theory Guide, p.148]。
- SA：射流、尾迹、混合层等自由剪切流未标定，误差大 [Ansys Fluent Users Guide, p.2125]。
- DES/LES：壁面边界层解析成本随 Re 急剧上升，工业高 Re 全 LES 不现实 [Ansys Fluent Theory Guide, p.171、p.184]。

**补充判据：Re 与可压缩性**

- Re：低 Re（转捩、层流区、小尺度器件）优先 Transition SST 或带低 Re 修正的模型，y+≈1 的代价还可接受；Re 越高，解析到壁面越贵，工业内流直接用壁面函数路线（经验补充）。
- 可压缩性：Ma>0.3 要开可压缩修正（k-ε 的 compressibility effects、k-ω 的可压缩性修正），否则湍动能耗散被低估 [Ansys Fluent Theory Guide, p.103]；激波-边界层干扰、跨声速外流优先 SST，求解器层面考虑密度基（见 03，经验补充）。

## 3. 怎么设

**Fluent（Setup → Models → Viscous）**

- k-ε：Model 选 k-epsilon，再选 Standard / RNG / Realizable；Near-Wall Treatment 下拉框有 Standard Wall Functions（默认）、Non-Equilibrium、Enhanced Wall Treatment、Scalable、User-Defined [Ansys Fluent Users Guide, p.2143]。
- k-ω：Model 选 k-omega，再选 Standard / BSL / SST；SST 打开 Low-Re Corrections 与 Shear Flow Corrections（剪切流修正）可改善自由剪切流；可压缩流打开 compressibility effects（经验补充，各选项名以对话框为准）。
- RSM：Model 选 Reynolds Stress；方程数从 2 增到 7（经验补充），先用较低欠松弛（压力 0.2、动量 0.5 一类）起步 [Ansys Fluent Users Guide, p.2129]。
- SA：Model 选 Spalart-Allmaras；近壁处理由模型自动定义，不必手选 [Ansys Fluent Users Guide, p.2143]。
- LES：Subgrid-Scale Model 默认 WALE；可选 Smagorinsky-Lilly（可开 Dynamic Stress）、WMLES S-Omega、Kinetic-Energy Transport [Ansys Fluent Users Guide, p.2177]。
- DES/SBES：在 Viscous Model 对话框选混合 RANS-LES 类模型（SDES/SBES 的具体选项名以界面为准，待核）；**新算例优先 SDES/SBES**，其对 RANS 边界层屏蔽更强、RANS→LES 过渡更快 [Ansys Fluent Users Guide, p.2136]。

推荐起步参数（经验补充）：入口湍流强度 5%（内流）/1%（外流），水力直径按入口截面；湍流方程欠松弛 0.75，发散时降到 0.5。

**COMSOL（Physics → Fluid Flow → Single-Phase Flow → Turbulent Flow）**

- 接口：k-ε、Realizable k-ε、k-ω、SST、Low Re k-ε、v2-f、Spalart-Allmaras；LES 有 Smagorinsky、RBVM、RBVMWV；DES 有 Spalart-Allmaras 与 RBVM 组合 [COMSOL CFD Module Users Guide, p.78、p.115]。
- k-ε 接口的 Wall treatment **只能设为 Wall functions** [COMSOL CFD Module Users Guide, p.94]；k-ω/SST 默认 Automatic wall treatment，可在低 Re 格式与壁面函数间切换 [COMSOL CFD Module Users Guide, p.98]。
- SST 采用 Menter 2003 版 + realizability 约束，且依赖壁面距离方程 [COMSOL CFD Module Users Guide, p.99]。

## 4. 失效表现与排查

| 现象 | 机理 | 动作 |
|---|---|---|
| 分离泡过短、再附着过早 | k-ε 涡黏在分离剪切层过大 | 换 SST；加密分离区；核对 y+（见 02） |
| 切向速度剖面太平、涡核衰减过快 | 涡黏各向同性，抹掉旋流各向异性 | 换 RSM；至少开 RNG/realizable 旋流修正 |
| 射流/尾迹扩散率明显偏大或偏小 | SA 未针对自由剪切流标定 | 换 SST 或 realizable k-ε |
| RSM 残差降不下去、出现负雷诺应力 | 七方程强耦合 + 实现性约束 | 降欠松弛、改 stress-ω、改善初值 |
| DES 结果对网格敏感、"灰色区域"耗散过大 | RANS/LES 界面屏蔽不足 | 换 SDES/SBES；加密剪切层；检查 $\Delta$ 是否落入边界层 |
| LES 统计量随采样漂移 | 采样时长不足 | 统计窗口至少覆盖 10 个涡翻转周期（经验补充） |
| 涡黏比 $\mu_t/\mu>10^5$ 或 <1 | 入口 k/ε 量级错、源项异常 | 查入口湍流参数与源项，查是否有回流带入侵 |
| 残差已达标但监测量仍漂 | 未真收敛或物理非定常 | 看监测量平台 + 守恒；必要时改瞬态 |

## 5. 自测题

1. 旋风分离器用 realizable k-ε 算出切向速度剖面偏平，最可能的结构性原因是什么？换什么模型、代价多少？
2. 一个外流翼型算例，y+ 控制在 1 附近，选 SA 与 SST 各自的取舍是什么？
3. 为什么"残差降到 1e-4"不能单独作为收敛判据？至少再给两个判据。

**答案要点**：1）涡黏各向同性，旋流各向异性被抹平；换 RSM（5–10× 成本、收敛更差），至少开旋流修正。2）SA 一方程、便宜、附着边界层好，但自由剪切流与分离精度低于 SST；SST 两方程、逆压梯度与分离更准，成本约 2×。3）残差依赖缩放与初值（连续性残差尤其），且可能"残差低而解仍在变"；需监测量（压降、流量、壁面剪切、换热系数）平台 + 全局守恒（进出质量差）。

## 6. 出处

- Ansys Fluent Theory Guide, p.92–93（SA）、p.97–103（标准/RNG/realizable k-ε）、p.116（SST）、p.148–149（RSM）、p.161（DES/IDDES）、p.171、p.184（LES 成本与限制）。
- Ansys Fluent Users Guide, p.1813（旋流判据）、p.2125（SA 适用边界）、p.2129（RSM 成本与收敛）、p.2136（SDES/SBES）、p.2143（近壁处理默认值）、p.2159（Transition SST）、p.2177（LES 亚格子模型）。
- COMSOL CFD Module Users Guide, p.78（LES/DES 接口）、p.93–94（k-ε）、p.98–99（k-ω/SST 与壁面处理）、p.102（Low Re k-ε）、p.105（v2-f）、p.115（LES Smagorinsky）。
