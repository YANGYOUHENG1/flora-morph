<div align="center">

# FLORA // MORPH（千面之花）

**一座 100% 纯代码程序化生成的全屏交互式 3D 数字花朵艺术装置**  
*A 100% Pure-Code Procedural 3D Botanical Art Installation — Zero External Models, Textures, HDRIs, or Audio Files*

[![React 19](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-0.187-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Web Audio API](https://img.shields.io/badge/Web%20Audio-Dual%20Reverb%20Engine-7C3AED?style=flat-square)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
[![100% Procedural](https://img.shields.io/badge/Assets-100%25%20Procedural-28524A?style=flat-square)](#)

<br />

<img src="./docs/showcase/hero-gallery.png" alt="FLORA // MORPH 2x3 Exhibition Curatorial Poster" width="100%" />

<br />

> **想完整复刻或深度二次创作这座数字艺术装置？**  
> 👉 阅读 **[《FLORA // MORPH（千面之花）》完整一站式开发提示词 (`PROMPT.md`)](./PROMPT.md)**  
> 👉 零环境开箱即玩：直接下载根目录 **[`千面之花.html`](./千面之花.html)**，浏览器双击即可本地离线体验！

</div>

---

## 电影级音画演示 · Cinema Showcase

<div align="center">

<img src="./docs/showcase/flora-morph-preview.gif" alt="FLORA // MORPH Highlight Morph Loop" width="84%" />

<br />

**[▶ 观看 66 秒完整原声展示片 (`docs/showcase/flora-morph-demo.mp4`)](./docs/showcase/flora-morph-demo.mp4)**  
*完整收录全部 6 重视觉维度、8 套电影级 3D 变形过场、千面随机洗牌与 48kHz 立体声 Web Audio 原声*

</div>

---

## 六重视觉维度 · Six Visual Dimensions

整株花朵由 40 片严格遵循自然界黄金角（`137.507764°`）叶序螺旋排布的高细分雕塑花瓣（`14 × 20` 网格）、自然微弯花茎、合批花萼与 28 根 `InstancedMesh` 发光花蕊构成。所有 PBR 贴图、PMREM 影棚环境反射与深空星穹光场均在客户端毫秒级实时生成。

| 01 // CELADON · 青瓷水墨 | 02 // MERCURY · 液态水银 | 03 // TELEMETRY · 赛博点云 |
| :---: | :---: | :---: |
| <img src="./docs/showcase/01-celadon.png" alt="01 CELADON" width="100%" /> | <img src="./docs/showcase/02-mercury.png" alt="02 MERCURY" width="100%" /> | <img src="./docs/showcase/03-telemetry.png" alt="03 TELEMETRY" width="100%" /> |
| 宋窑冰裂纹釉面与淡金叶脉，宣纸留白防过曝护栏 | 瑞士名表级深石墨暗部与锐利液态钛铬流银反射 | 极坐标测绘环 + 3,900 采样点云 + 径向激光扫描 |

| 04 // PRISM · 极光琉璃 | 05 // MAGMA · 熔岩曜石 | 06 // CHIMERA · 千面融合态 |
| :---: | :---: | :---: |
| <img src="./docs/showcase/04-prism.png" alt="04 PRISM" width="100%" /> | <img src="./docs/showcase/05-magma.png" alt="05 MAGMA" width="100%" /> | <img src="./docs/showcase/06-chimera.png" alt="06 CHIMERA" width="100%" /> |
| 光学透射玻璃（IOR 1.50）与全彩薄膜虹彩干涉 | 黑曜岩龟裂肌理与地热脉冲炽炎脉络 | 40 片异色材质花瓣共栖一株，支持随时随机洗牌重组 |

---

## 八大电影级 3D 变形过场 · 8-Mode Cinema Morph Library

内置 **4 大家族 × 2 套动作 = 8 套空间轮廓截然不同的电影级 3D 变形过场**，由 **跨家族防连抽洗牌袋（Family-Aware Anti-Repeat Shuffle-Bag）** 调度，并支持点击 `MORPH` 或按 `T` 键锁定任意单一过场。任意时刻快速连点均平滑打断承接，零瞬移、零特效残留。

| 01 // ORBITAL · 星环旋涡 | 05 // SINGULARITY · 奇点超新星 | 06 // CONSTELLATION · 晶格星图 |
| :---: | :---: | :---: |
| <img src="./docs/showcase/morph-orbital.png" alt="Orbital Morph Peak" width="100%" /> | <img src="./docs/showcase/morph-singularity.png" alt="Singularity Supernova Peak" width="100%" /> | <img src="./docs/showcase/morph-constellation.png" alt="Constellation Lattice Peak" width="100%" /> |
| 40 片花瓣爆散成倾斜发光星环与螺旋丝绸光带 | 黑洞引力坍缩 → 150ms 真空静默 → 超新星炸裂 | 40 颗发光星节点构成天球晶格与经度极光弧横扫 |

| 08 // RIFT FOLD · 维度光门 | 03 // LASER PRINT · 激光切片 | 07 // PETAL CASCADE · 落樱逆流 |
| :---: | :---: | :---: |
| <img src="./docs/showcase/morph-rift.png" alt="Rift Fold Portal Peak" width="100%" /> | <img src="./docs/showcase/morph-laser.png" alt="Laser Print Slice Peak" width="100%" /> | <img src="./docs/showcase/morph-cascade.png" alt="Petal Cascade Peak" width="100%" /> |
| 中轴虫洞光门裂开 + 40 片花瓣左右双翼 180° 对折 | 全息扫描光盘自下而上解构再自上而下 3D 打印 | 40 片花瓣漫天飘零后随螺旋逆流光瀑升腾归位 |

<details>
<summary><strong>查看完整 8 套过场与 4 大动作家族映射表</strong></summary>

| 序号 | 标识 (`TransitionMode`) | 中文名 | 动作家族 | 视觉特征 |
| :---: | :--- | :--- | :---: | :--- |
| `01/08` | `orbital` | 星环旋涡 | `vortex` | 40 片花瓣径向飞散成倾斜星环并沿轨道高速旋涡重组 |
| `02/08` | `phase_burn` | 流光侵蚀 | `sweep` | 3D 能量球前沿扩散烧蚀旧材质，金缮/极光边界蔓延换装 |
| `03/08` | `laser_print` | 激光切片 | `sweep` | 水平全息激光盘上行解构为线框点云，再下行逐层重绘 |
| `04/08` | `counter_vortex` | 逆旋叠影 | `vortex` | 浑天仪式三层花瓣正反交错逆旋，三段磁浮卡扣依次锁死 |
| `05/08` | `singularity` | 奇点超新星 | `spatial` | 全体花瓣瞬间吸向花心黑洞奇点，真空停顿后超新星爆发 |
| `06/08` | `constellation` | 晶格星图 | `spatial` | 40 片花瓣悬停球面化作发光星图晶格，极光弧横扫重连 |
| `07/08` | `cascade` | 落樱逆流 | `poetic` | 诗意落花雨飘散至底部后化作螺旋光瀑逆流升腾重生 |
| `08/08` | `rift_fold` | 维度光门 | `poetic` | 中轴空间裂隙光门展开，左右花翼 180° 镜像平展对折穿越 |

</details>

---

## 去框化美术馆导览 HUD · Frameless Museum HUD

<div align="center">

<img src="./docs/showcase/hud-overview.png" alt="FLORA // MORPH Frameless Museum HUD Overview" width="92%" />

</div>

- **右上角去框化美术馆墙签**：超高对比度衬线体标题 + 动态色彩竖线 + 极克制淡水印序号 + 实时顶点/花瓣/粒子遥测 + `2.4s` 过场播报微标。
- **底部悬浮磨砂控制台**：光学游标 `BLOOM 绽放度` 刻度尺、`SHUFFLE` 千面重组、`MORPH` 8 模式切换、`SHOWCASE` 7.5 秒自动巡展、`ORBIT` 自转、`SOUND` 声景开关、独立**三段式音量微调按钮与悬浮音量面板**、`SNAP` 无损高清壁纸导出与 `ZEN` 纯净沉浸观展模式。

---

## 双混响和声锁调 Web Audio 声景引擎 · Zero-Asset Soundscape

100% 原生 Web Audio API 实时合成（[`src/scene/audio/floraAudio.ts`](./src/scene/audio/floraAudio.ts) + [`src/scene/audio/audioPrimitives.ts`](./src/scene/audio/audioPrimitives.ts)），零外部 `.mp3` / `.wav` 音频文件：

- **母带与双空间拓扑**：`28Hz` HPF → `10.5kHz` LPF → `tanh` 模拟磁带饱和 → 电影母带压缩器 → 主增益（联动 HUD 音量滑杆）；并行 **0.65s 紧致室内混响（Chamber）**、**3.4s 幽暗大教堂混响（Cathedral）** 与 **0.27s / 0.41s 立体声乒乓延迟**。
- **物理建模合成原语**：真实 **Karplus-Strong 物理波导拨弦**（竖琴/古筝）、多模态非谐金属/玉磬敲击、电影级 Sub-Bass 坠落与真实指数型反向吸气 Swell。
- **6 大和声锁调体系**：`Celadon`（D 东方五声音阶）、`Mercury`（A 小调九和弦）、`Telemetry`（C Dorian 精密音阶）、`Prism`（D Lydian 梦境增四度）、`Magma`（F# Phrygian 地热张力）、`Chimera`（D Mixolydian 宏大交响）——全部 8 套过场音效 × 6 种材质灵魂共 48 组搭配严格锁调，零杂音冲突。
- **防连点总线与 IMAX 侧链闪避**：每次切换分配独立 `TransitionBus`，连点打断时 `0.18s` 丝滑交叉淡出断开，并触发背景环境声场 IMAX 级侧链呼吸闪避（奇点模式留出 150ms 真空对比）。

---

## 快捷键速查表 · Keyboard Shortcuts

| 快捷键 | 功能说明 |
| :---: | :--- |
| `1` – `6` | 在 6 重视觉维度间无缝变形切换 |
| `T` | 循环切换过场模式（`AUTO` 跨家族防连抽 / 锁定 8 套单一过场） |
| `P` | 开启 / 暂停 `SHOWCASE` 7.5 秒电影级自动巡展（拖拽鼠标自动礼让，闲置 6 秒优雅恢复） |
| `H` | 切换 `ZEN` 纯净沉浸观展模式（隐藏 HUD） |
| `M` | 开启 / 静音 Web Audio 电影声景引擎 |
| `-` / `+` 或 `[` / `]` | 步进调节声景音量（亦可在音量按钮上滚动鼠标滚轮微调） |
| `S` | 一键导出当前视角高清纯净 PNG 壁纸（含双帘机械快门声效） |
| `R` | 在 `06 // CHIMERA` 模式下触发 40 片花瓣空中随机洗牌重组 |
| `Space` | 暂停 / 恢复花朵优雅自转 |

---

## 本地运行与构建 · Quick Start

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务器
npm run dev

# 3. TypeScript 静态类型检查 + 生产构建
npx tsc --noEmit && npm run build

# 4. 本地预览生产包
npm run preview
```

> **离线单文件版**：无需 Node.js 环境，直接双击打开仓库根目录下的 [`千面之花.html`](./千面之花.html) 即可在现代桌面浏览器中流畅体验完整 3D 装置与 Web Audio 声景。

---

## 技术栈与项目结构 · Architecture

```text
flora-morph/
├── PROMPT.md                               # 完整一站式开发复刻提示词
├── 千面之花.html                            # 零依赖单文件离线可执行版（双击即玩）
├── docs/showcase/                          # 策展海报、66s 演示视频、动图与 13 张高清图集
└── src/
    ├── App.tsx                             # 跨家族防连抽洗牌袋、自动巡展时钟与快捷键调度
    ├── components/
    │   ├── FloraCanvas.tsx                 # Three.js 容器桥接
    │   └── GalleryHud.tsx                  # 去框化美术馆墙签、光学游标与悬浮音量控制台
    └── scene/
        ├── FloraEngine.ts                  # 渲染管线、HDR 后期护栏与 8 套 3D 变形编排
        ├── audio/
        │   ├── audioPrimitives.ts          # Karplus-Strong 波导、双混响 IR 与 6 音阶库
        │   └── floraAudio.ts               # 双空间母带、侧链闪避与 8×6 同步声景引擎
        ├── config/styles.ts                # 6 重维度参数矩阵与 8 模式族谱定义
        ├── effects/shockwaveEffect.ts      # 螺旋光带、奇点黑洞、虫洞光门等 8 套过场特效
        ├── environment/
        │   ├── cosmicBackdrop.ts           # 深空星穹穹顶着色器与体积氛围背光
        │   └── studioEnvs.ts               # 6 套程序化 PMREM 影棚反射贴图
        ├── geometry/flowerGeometry.ts      # 14×20 雕塑花瓣与黄金角解剖学几何生成
        ├── materials/floraMaterials.ts     # 5 套自定义 PBR / Shader 材质与侵蚀切片注入
        ├── particles/particleSystems.ts    # 纯 GPU 着色器粒子场与 3.9K 表面点云
        └── textures/proceduralTextures.ts  # 宋窑冰裂纹、熔岩脉络等 Canvas 程序化纹理
```
