# 烬线 Emberline

**中文** · [English](#english)

一款运行在浏览器中的全自动太空舰队遭遇战模拟。2 至 6 支势力各自从母星启程，在不断公转的星域中扩张、研发、建造与交锋，直至决出最后的胜者。

> 无需操控，只需观战。

## 宣传片

https://github.com/user-attachments/assets/f99086c4-d3f6-4e22-93a9-a8445ace5310

## 在线观战

- **在线体验**：<https://rt64m.github.io/Emberline/>
- **离线运行**：下载仓库后直接双击打开 `index.html`，零依赖、免安装、可离线运行。
- **双语界面**：内置中文与英文，默认跟随浏览器语言自动切换，也可通过网址参数 `?lang=zh` 或 `?lang=en` 手动指定。

## 四大势力

每个势力拥有独立的工业体系、战术风格、防御建筑与五档舰船谱系：

| 势力 | 风格 | 作战特点 | 旗舰主武器 |
|---|---|---|---|
| **赫利俄斯联合** `Helios Union` | 钢铁战列线 | 动能火炮与厚重装甲。依托大型船坞稳步成军，以严整的战列线正面推进。 | 新星主炮 |
| **维尔蜂群** `Veil Swarm` | 无尽的蜂潮 | 无人机、轰炸机与活体航母。多座孵化巢并行出兵，擅长多线突袭与压制敌方产线。 | 噬灭洪流 |
| **辉晶议会** `Lumen Conclave` | 光与壁垒 | 高能光束与强效护盾。星门跃迁出精锐舰队，护盾耗尽时有序后撤重整。 | 日耀晶矛 |
| **灰烬流亡者** `Ash Exiles` | 射程即真理 | 导弹与鱼雷饱和轰炸。移动工厂舰随军前推，舰队游走于射程边缘持续压制。 | 灭世鱼雷 |

### 舰船谱系

开局从小型舰起步，随科技等级（`Lv.1`–`Lv.5`）逐档解锁更强大的战舰，直至每个势力独一无二的终极旗舰：

| 势力 | 小型 `Lv.1` | 中型 `Lv.2` | 大型 `Lv.3` | 主力 `Lv.4` | 旗舰 `Lv.5` |
|---|---|---|---|---|---|
| **赫利俄斯联合** | 截击机 | 护卫舰、驱逐舰 | 巡洋舰 | 战列舰 | 旗舰 |
| **维尔蜂群** | 工蜂、刺蜂轰炸机 | 掠食者 | 巢母 | 裂巢巨兽 | 蜂后 |
| **辉晶议会** | 流萤 | 守望者 | 圣堂 | 执政官 | 至高晶柱 |
| **灰烬流亡者** | 突击艇 | 导弹艇、鱼雷舰 | 巡洋舰 | 军火库舰 | 旗舰 |

## 战场与机制

- **动态公转星域**：母星、战略节点与小行星带均围绕星域中心公转，内圈疾驰、外圈缓行，星图格局与战略要冲随时间持续演进。每局按种子生成星域布局，中心区域可能出现高价值中继站、星域要塞或中央星港。
- **五大战略节点**：派舰进入虚线圈即可争夺控制权，为势力提供关键加成：
  - **中继站**（菱形）：持续提供额外经济收入。
  - **前沿船台**（方括号）：在前线建立势力专属船台，直接扩充舰船生产线。
  - **锻炉**（六边形）：全势力建造速度 +20%，可多座叠加。
  - **维修坞**（十字）：修复生效范围内的己方舰船。
  - **哨戒炮台**（三角）：建造势力专属防御炮台（轨道炮垒、孢子塔、棱镜塔或导弹阵地），并为范围内己方舰船提供 25% 减伤。
- **科技研发与轨道防线**：各方自主分配收入用于扩军或科研，逐步解锁高阶战舰与三级防御平台。防御平台从母星起飞，可锚定在母星或己方节点外圈轨道构筑防线。
- **战局增援**：每局随机激活一条全局增援条件（显示于界面右上角）。陷入劣势的势力一旦触发条件，即可获得一次跃迁舰队驰援。
- **流亡与复国**：母星遭毁后，残存舰队会发起绝地反扑。在倒计时内夺回母星遗址，即可重建母星重返战局；反之则彻底覆灭。
- **终局决战**：战局中后期恒星风暴将逐步剥离母星防护；进入终局决战后，全场经济、产线与科研全面停摆，所有幸存舰队倾巢而出，决出星域最后的归属。

## 战局编排与观战操作

在封面菜单中选择 **开始 (`BEGIN`)** 可按当前阵容直接开战；进入 **编排 (`ARRANGE`)** 可自由配置 2–6 支参战势力（支持同势力内战，自动区分编号与配色）、指定随机种子与初始流速，或使用「对决 / 全员 / 随机」快捷预设。

### 观战快捷键

| 操作 | 作用 |
|---|---|
| 拖动 / 滚轮 | 平移与缩放镜头 |
| 点击舰船或设施 | 跟随目标，并在右下角查看武器冷却与交战目标 |
| 点击顶栏势力卡 | 快速跳转至该势力母星 |
| `A` | 切换至导演镜头，自动追踪最激烈的交火区域 |
| `F` | 依次轮看场上旗舰与高价值主力舰 |
| `0` | 缩放至全局视野 |
| 空格 | 暂停 / 继续 |
| `1`–`5` | 切换流速（0.5× / 1× / 2× / 4× / 8×） |
| `N` / `R` | 开启新对局 / 使用同一种子重放本局 |
| `M` | 开关音效 |
| `B` | 开关背景音乐（封面右上角也有开关） |

### 网址参数与对局分享

在网址后附加以下参数可直接跳过封面开战，方便收藏或分享特定战局：

| 参数 | 示例 | 说明 |
|---|---|---|
| `seed` | `?seed=42` | 固定随机种子，重现完全一致的战局 |
| `factions` | `?factions=helios,veil,lumen` | 指定参战势力（`helios`、`veil`、`lumen`、`ash`，可重复） |
| `n` | `?n=4` | 指定参战势力数量（2–6） |
| `speed` | `?speed=4` | 初始流速 |
| `ai` | `?ai=mybot,default` | 按势力顺序指定各方使用的 AI（见下文「编写自己的 AI」），缺省为 `default` |
| `lang` | `?lang=en` | 界面语言（`zh` 或 `en`） |
| `render` | `?render=canvas` | 改用 Canvas 2D 绘图（默认用 WebGL，设备不支持时会自动改用 Canvas 2D；画面个别异常时可试） |

示例：`https://rt64m.github.io/Emberline/?n=4&seed=7`

## 本地构建与命令行模拟

如需本地预览源码、重新打包单文件 `index.html`，或以无界面模式运行批量模拟：

```bash
npm install
npm run serve   # 启动本地预览：http://localhost:5173/dev.html
npm run build   # 重新生成独立的 index.html
```

无界面模拟（需 Node.js）：

```bash
node tools/headless.mjs --seed 7 --factions helios,veil --trace
node tools/headless.mjs --matrix --runs 10
```

## 编写自己的 AI

每个势力的 AI 分为三个可独立替换的部分：

| 部分 | 负责 |
|---|---|
| `economy` 运营 | 研发投入、排产、设施重建与扩建、防御平台、工厂舰进退 |
| `command` 指挥 | 出征、为每支舰队选择目标、回防与撤退 |
| `combat` 战斗 | 编队机动、单舰选敌与机动 |

只写其中一部分也可以，没写的部分沿用默认 AI。

1. 复制 `src/sim/ai/brains/template/` 为新目录（如 `brains/mybot/`），修改其中的 `id`；
2. 在 `src/sim/ai/brains/index.js` 中注册一行；
3. 按模板注释改写你想改的部分，然后与默认 AI 对打：

```bash
node tools/headless.mjs --versus mybot,default --runs 2   # 16 种势力组合，双方轮流执掌、左右换边，统计两套 AI 各自胜场
node tools/headless.mjs --ai mybot,default --seed 7        # 单局：第一方用 mybot
```

在浏览器中观战：`dev.html?ai=mybot,default&factions=helios,veil`。

AI 只能操作自己势力的资源、单位与设施；不得使用 `Math.random`、`Date` 或浏览器接口（需要随机数请用 `world.rng`），以保证同一种子下对局可复现。

## 许可证

[MIT](LICENSE)。背景音乐与部分音效素材的来源和许可见 [CREDITS.md](CREDITS.md)。

---

<a id="english"></a>

# Emberline

A fully automated space fleet skirmish simulator that runs in the browser. Two to six factions set out from their home planets, then expand, research, build and clash across an ever-orbiting star sector until a single victor remains.

> No controls. Just watch.

## Trailer

https://github.com/user-attachments/assets/1bfcc7c6-c012-4f62-b36f-4fcb9f4d85d6

## Watch Online

- **Play online**: <https://rt64m.github.io/Emberline/>
- **Run offline**: download the repository and double-click `index.html`. No dependencies, no install, works offline.
- **Bilingual UI**: Chinese and English built in. It follows your browser language by default; force one with the URL parameter `?lang=zh` or `?lang=en`.

## Four Factions

Each faction has its own industry, tactical style, defensive structures and five-tier ship lineup:

| Faction | Style | How it fights | Flagship main weapon |
|---|---|---|---|
| **Helios Union** | Steel battle line | Kinetic guns and heavy armor. Builds steadily from large shipyards and advances in a disciplined battle line. | Nova Cannon |
| **Veil Swarm** | The endless tide | Drones, bombers and living carriers. Several hatcheries spawn in parallel; excels at multi-front raids and choking enemy production. | Devouring Torrent |
| **Lumen Conclave** | Light and bulwark | High-energy beams and strong shields. Elite fleets warp in through star gates and fall back in good order when shields run dry. | Solar Lance |
| **Ash Exiles** | Range is truth | Saturation missile and torpedo strikes. Mobile factory ships push forward with the fleet, which keeps pressure from the edge of its range. | Doomsday Torpedo |

### Ship Lineup

Every faction starts with small ships and unlocks stronger classes as its tech level rises (`Lv.1`–`Lv.5`), culminating in its unique flagship:

| Faction | Small `Lv.1` | Medium `Lv.2` | Large `Lv.3` | Capital `Lv.4` | Flagship `Lv.5` |
|---|---|---|---|---|---|
| **Helios Union** | Interceptor | Frigate, Destroyer | Cruiser | Battleship | Flagship |
| **Veil Swarm** | Worker, Stinger Bomber | Ravager | Broodmother | Hive Behemoth | Hive Queen |
| **Lumen Conclave** | Wisp | Sentinel | Templar | Archon | High Pillar |
| **Ash Exiles** | Gunboat | Missile Boat, Torpedo Ship | Cruiser | Arsenal Ship | Flagship |

## Battlefield and Mechanics

- **Orbiting star sector**: home planets, strategic nodes and asteroid belts all orbit the sector center, fast on the inner rings and slow on the outer ones, so the map and its chokepoints keep shifting. Each match generates its layout from a seed; the center may hold a high-value Relay, a Sector Citadel or a Central Starport.
- **Five strategic nodes**: send ships into the dashed circle to contest a node and gain a key bonus:
  - **Relay** (diamond): steady extra income.
  - **Forward Dock** (brackets): a faction-specific shipyard on the front line, adding a production line.
  - **Forge** (hexagon): +20% build speed for the whole faction; several stack.
  - **Repair Dock** (cross): repairs friendly ships in range.
  - **Sentry Battery** (triangle): builds a faction-specific defense turret (Rail Bastion, Spore Tower, Prism Tower or Missile Battery) and gives friendly ships in range 25% damage reduction.
- **Research and orbital defenses**: each faction splits its income between the fleet and research, unlocking higher-tier warships and three tiers of defense platforms. Platforms launch from the home planet and anchor in orbit around it or around friendly nodes.
- **Reinforcements**: every match activates one random global reinforcement condition (shown at the top right). A faction that falls behind and meets the condition gets a one-time warp fleet.
- **Exile and restoration**: when a home planet is destroyed, its surviving fleet launches a last stand. Retake the ruins before the countdown ends to rebuild the home planet and rejoin the war; otherwise the faction is wiped out.
- **Final battle**: in the mid-to-late game a stellar storm strips away home planet protection. Once the final battle begins, economy, production and research all stop, and every surviving fleet sorties to decide who owns the sector.

## Setting Up a Match and Spectating

On the title menu choose **Begin** to start with the current lineup, or **Arrange** to configure 2–6 factions (mirror matches are allowed, with automatic numbering and colors), set the random seed and starting speed, or pick a preset: Duel, All or Random.

### Spectator Controls

| Input | Action |
|---|---|
| Drag / scroll wheel | Pan and zoom the camera |
| Click a ship or structure | Follow it; the bottom right shows weapon cooldowns and targets |
| Click a faction card in the top bar | Jump to that faction's home planet |
| `A` | Director camera: automatically tracks the fiercest fighting |
| `F` | Cycle through flagships and high-value capital ships |
| `0` | Zoom out to the whole sector |
| Space | Pause / resume |
| `1`–`5` | Set speed (0.5× / 1× / 2× / 4× / 8×) |
| `N` / `R` | New match / replay this match with the same seed |
| `M` | Toggle sound effects |
| `B` | Toggle music (also in the cover's top-right corner) |

### URL Parameters and Sharing Matches

Add these parameters to skip the title menu and jump straight into a match, handy for bookmarking or sharing:

| Parameter | Example | Meaning |
|---|---|---|
| `seed` | `?seed=42` | Fix the random seed to reproduce the exact same match |
| `factions` | `?factions=helios,veil,lumen` | Choose the factions (`helios`, `veil`, `lumen`, `ash`; repeats allowed) |
| `n` | `?n=4` | Number of factions (2–6) |
| `speed` | `?speed=4` | Starting speed |
| `ai` | `?ai=mybot,default` | AI for each faction in order (see "Writing Your Own AI" below); defaults to `default` |
| `lang` | `?lang=en` | UI language (`zh` or `en`) |
| `render` | `?render=canvas` | Draw with Canvas 2D (WebGL is the default and falls back to Canvas 2D automatically when unsupported; try this if something looks off) |

Example: `https://rt64m.github.io/Emberline/?n=4&seed=7`

## Local Build and Command-Line Simulation

To preview the source locally, rebuild the single-file `index.html`, or run batch simulations headless:

```bash
npm install
npm run serve   # local preview: http://localhost:5173/dev.html
npm run build   # regenerate the standalone index.html
```

Headless simulation (requires Node.js):

```bash
node tools/headless.mjs --seed 7 --factions helios,veil --trace
node tools/headless.mjs --matrix --runs 10
```

## Writing Your Own AI

Each faction's AI has three parts that can be replaced independently:

| Part | Handles |
|---|---|
| `economy` | Research spending, production queues, rebuilding and expanding structures, defense platforms, factory ship advance and retreat |
| `command` | Launching offensives, picking each fleet's target, defending and retreating |
| `combat` | Formation movement, per-ship target selection and maneuvering |

You can write just one part; the rest falls back to the default AI.

1. Copy `src/sim/ai/brains/template/` to a new directory (e.g. `brains/mybot/`) and change its `id`.
2. Register it with one line in `src/sim/ai/brains/index.js`.
3. Rewrite the parts you want, following the template's comments, then pit it against the default AI:

```bash
node tools/headless.mjs --versus mybot,default --runs 2   # 16 faction pairings, each AI takes both sides and both seats; reports each AI's wins
node tools/headless.mjs --ai mybot,default --seed 7        # single match: the first faction uses mybot
```

Watch in the browser: `dev.html?ai=mybot,default&factions=helios,veil`.

An AI may only act on its own faction's resources, units and structures. It must not use `Math.random`, `Date` or browser APIs (use `world.rng` for randomness), so a match stays reproducible from its seed.

## License

[MIT](LICENSE). Sources and licenses of the music and sampled sound effects are listed in [CREDITS.md](CREDITS.md).

---

## 仓库版本 · Repository Versions

- 发布版（公开）· Release version (public): [Emberline](https://github.com/RT64M/Emberline)
- 开发版（私有）· Development version (private): [Emberline-private](https://github.com/RT64M/Emberline-private)
