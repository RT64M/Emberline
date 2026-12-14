# 烬线 Emberline

**中文** · [English](#english)

一款运行在浏览器中的太空舰队遭遇战模拟，支持自动观战或亲自指挥一方。2 至 6 支势力各自从母星启程，在不断公转的星域中扩张、研发、建造与交锋，直至决出最后的胜者。

## 宣传片

https://github.com/user-attachments/assets/f99086c4-d3f6-4e22-93a9-a8445ace5310

## 在线观战

- **在线体验**：<https://rt64m.github.io/Emberline/>
- **离线运行**：只需保存 [offline.html](offline.html) 并双击打开。音乐、图形与程序都在这个文件内。
- **双语界面**：内置中文与英文，默认跟随浏览器语言自动切换。

## 观战与指挥

- **导演镜头**：观战时导演从全景推向出航的舰队，跟随交锋双方，切到远处战线时直接换景。开启「净屏」可隐藏全部战局面板，只留战场。
- **四档 AI**：低、中、高、Ultra 四档遵循相同的战斗与经济规则，差别只在决策。低档一支出击队直追近敌；中档按各阵营自己的风格作战；高档根据敌情调整排产，调派快舰分头占点，协调多队集火；Ultra 针对阵营和对手调整侦察、研发、舰队构成和进攻时机。
- **半托管即时战略**：选一方亲自指挥，分配科研预算、建造舰船与防御平台、框选舰队下令。经济、战略、战术可以分别交给 AI，可以全军托管，也可以只托管某几支分队，随时收回；全部交出去就回到观战。

## 四大势力

每个势力拥有独立的工业体系、战术风格、防御建筑与五档舰船谱系：

| 势力 | 风格 | 作战特点 | 旗舰主武器 |
|---|---|---|---|
| **赫利俄斯联合** `Helios Union` | 钢铁战列线 | 动能火炮与厚重装甲。依托大型船坞稳步成军，以严整的战列线正面推进。 | 新星主炮 |
| **维尔蜂群** `Veil Swarm` | 无尽的蜂潮 | 无人机、轰炸机与活体航母。多座孵化巢并行出兵，擅长多线突袭与压制敌方产线。 | 噬灭洪流 |
| **辉晶议会** `Lumen Conclave` | 光与壁垒 | 高能光束与强效护盾。星门跃迁出精锐舰队，护盾耗尽时有序后撤重整。 | 日耀晶矛 |
| **灰烬流亡者** `Ash Exiles` | 射程即真理 | 导弹与鱼雷饱和轰炸。移动工厂舰随军前推，舰队游走于射程边缘持续压制。 | 灭世鱼雷 |

### 舰船谱系

开局从小型舰起步，随科技等级逐档解锁更强大的战舰，直至每个势力独一无二的终极旗舰：

| 势力 | 小型 | 中型 | 大型 | 主力 | 旗舰 |
|---|---|---|---|---|---|
| **赫利俄斯联合** | 截击机 | 护卫舰、驱逐舰 | 巡洋舰 | 战列舰 | 旗舰 |
| **维尔蜂群** | 工蜂、刺蜂轰炸机 | 掠食者 | 巢母 | 裂巢巨兽 | 蜂后 |
| **辉晶议会** | 流萤 | 守望者 | 圣堂 | 执政官 | 至高晶柱 |
| **灰烬流亡者** | 突击艇 | 导弹艇、鱼雷舰 | 巡洋舰 | 军火库舰 | 旗舰 |

## 战场

- **动态公转星域**：母星、战略节点与小行星带均围绕星域中心公转，内圈疾驰、外圈缓行，星图格局与战略要冲随时间持续演进。
- **小行星碎裂**：炮弹和导弹打在小行星上会留下发光的烬色裂纹，打穿后大石头裂成几块碎块向外飞散，主战线附近的掩体会被一点点打掉。
- **彗星与流星雨**：星域天灾轮流来袭。彗核正面撞上的战舰，主力舰及以下当场撞毁，旗舰也会重伤；流星雨的雨带里陆续飞过上百颗小陨石，近防炮能像拦导弹一样把它们打掉。
- **战略节点**：中继站、前沿船台、锻炉、维修坞与哨戒炮台散布在星域各处，派舰进驻即可争夺，换来收入、产线、建造速度、维修或防御火力。
- **科技与轨道防线**：各方自主分配收入用于扩军或科研，逐步解锁高阶战舰与防御平台，在母星和己方节点的外圈轨道上构筑防线。
- **终极武器**：旗舰之后还有一级科技。赫利俄斯「日冕长矛」、维尔「噬星孢潮」、辉晶「棱光裁决」、灰烬「焦土齐射」，既能打击舰队，也能重创对手的母星并摧毁其周围的全部轨道建筑。
- **战局增援**：陷入劣势的势力可获得一次跃迁舰队驰援：跃迁点撕开一道裂隙，舰船拖着光迹逐艘冲出、急停到位，立即出征反击。
- **流亡与复国**：母星遭毁后，残存舰队会发起绝地反扑。在倒计时内夺回母星遗址，即可重建母星重返战局；反之则彻底覆灭。

## 终局

- **终局决战**：战局中后期恒星风暴将逐步剥离母星防护；进入终局决战后，全场经济、产线与科研全面停摆，所有幸存舰队倾巢而出，决出星域最后的归属。
- **星核争夺**：地图中心升起星核，各家争夺占领圈，先占满进度的一方直接获胜。
- **外敌入侵**：来自异次元的「深渊军团」，武器是电弧与引力。地图中心炸开一个黑洞，黑洞散去后露出深渊巢门、魔铸船坞、深渊之主和主力舰队，全场就此停火、联手迎敌。
- **无间断模式**：没有终局决战，没有任何势力会出局，战争会一直打下去。

## 本地构建

```bash
npm install
npm run build   # 生成网页版 index.html 和单文件离线版 offline.html
npm run serve   # http://localhost:5173/
```

## 许可证

[MIT](LICENSE)。音效全部由代码现场合成；背景音乐由 AI（Google Gemini）生成，来源与说明见 [CREDITS.md](CREDITS.md)。

---

<a id="english"></a>

# Emberline

A space fleet skirmish simulator with spectator and player control modes that runs in the browser. Two to six factions set out from their home planets, then expand, research, build and clash across an ever-orbiting star sector until a single victor remains.

## Trailer

https://github.com/user-attachments/assets/1bfcc7c6-c012-4f62-b36f-4fcb9f4d85d6

## Watch Online

- **Play online**: <https://rt64m.github.io/Emberline/>
- **Run offline**: save [offline.html](offline.html) and double-click it. The game, visuals and music are all in that one file.
- **Bilingual UI**: Chinese and English built in, following your browser language by default.

## Watch or Command

- **Director camera**: when you spectate, the director moves from the opening view to the departing fleet, follows both sides of an encounter and cuts directly to distant action. Cinema mode hides the whole interface and leaves only the battlefield.
- **Four AI levels**: Low, Mid, High and Ultra share the same combat and economy rules and differ only in how they decide. Low sends one strike group straight at the nearest enemy; Mid fights in each faction's own style; High adapts production to the enemy, sends fast ships to take nodes separately and coordinates several groups on one target; Ultra tunes scouting, research, fleet mix and attack timing to its faction and its opponent.
- **Semi-delegated real-time strategy**: take command of one side, set the research budget, build ships and defense platforms, and box-select fleets to give orders. Economy, strategy and tactics can each be handed to the AI, for the whole force or only for certain groups, and taken back at any time; hand over everything and you are spectating again.

## Four Factions

Each faction has its own industry, tactical style, defensive structures and five-tier ship lineup:

| Faction | Style | How it fights | Flagship main weapon |
|---|---|---|---|
| **Helios Union** | Steel battle line | Kinetic guns and heavy armor. Builds steadily from large shipyards and advances in a disciplined battle line. | Nova Cannon |
| **Veil Swarm** | The endless tide | Drones, bombers and living carriers. Several hatcheries spawn in parallel; excels at multi-front raids and choking enemy production. | Devouring Torrent |
| **Lumen Conclave** | Light and bulwark | High-energy beams and strong shields. Elite fleets warp in through star gates and fall back in good order when shields run dry. | Solar Lance |
| **Ash Exiles** | Range is truth | Saturation missile and torpedo strikes. Mobile factory ships push forward with the fleet, which keeps pressure from the edge of its range. | Doomsday Torpedo |

### Ship Lineup

Every faction starts with small ships and unlocks stronger classes as its tech level rises, culminating in its unique flagship:

| Faction | Small | Medium | Large | Capital | Flagship |
|---|---|---|---|---|---|
| **Helios Union** | Interceptor | Frigate, Destroyer | Cruiser | Battleship | Flagship |
| **Veil Swarm** | Worker, Stinger Bomber | Ravager | Broodmother | Hive Behemoth | Hive Queen |
| **Lumen Conclave** | Wisp | Sentinel | Templar | Archon | High Pillar |
| **Ash Exiles** | Gunboat | Missile Boat, Torpedo Ship | Cruiser | Arsenal Ship | Flagship |

## The Battlefield

- **Orbiting star sector**: home planets, strategic nodes and asteroid belts all orbit the sector center, fast on the inner rings and slow on the outer ones, so the map and its chokepoints keep shifting.
- **Shattering asteroids**: shells and missiles that strike an asteroid leave glowing ember cracks; once broken through, it splits into fragments that fly apart, so cover near the front line slowly gets shot away.
- **Comets and meteor showers**: sky hazards take turns sweeping the sector. A head-on comet hit destroys any warship up to capital class outright and leaves flagships badly damaged; a meteor shower is a wide band of a hundred-odd small meteors that point defence can shoot down just like missiles.
- **Strategic nodes**: Relays, Forward Docks, Forges, Repair Docks and Sentry Batteries are scattered across the sector. Send ships in to contest them for income, production lines, build speed, repairs or defensive fire.
- **Research and orbital defenses**: each faction splits its income between the fleet and research, unlocking higher-tier warships and defense platforms that anchor in orbit around its home planet and its nodes.
- **Superweapons**: one more tech level sits beyond the flagship. The Helios Corona Lance, the Veil Devouring Bloom, the Lumen Prism Verdict and the Ash Scorched Salvo can strike a fleet, or cripple a rival home planet and destroy every orbital structure around it.
- **Reinforcements**: a faction that falls behind gets a one-time warp fleet: a rift tears open and the ships streak in one by one, braking hard into position, then sortie at once as a counterattack.
- **Exile and restoration**: when a home planet is destroyed, its surviving fleet launches a last stand. Retake the ruins before the countdown ends to rebuild the home planet and rejoin the war; otherwise the faction is wiped out.

## Endgames

- **Final battle**: in the mid-to-late game a stellar storm strips away home planet protection. Once the final battle begins, economy, production and research all stop, and every surviving fleet sorties to decide who owns the sector.
- **Core Seizure**: a core rises at the center of the map and the factions fight over its circle; the first to fill its progress wins outright.
- **Incursion**: the Abyssal Legion, demons from beyond the rift, fight with arcs and gravity. The center of the map tears open into a black hole; when it fades, the Abyssal Gate, the Hellforges, the Archfiend and the main fleet stand in its place, and every side ceases fire to fight them together.
- **Endless mode**: no final battle, and no faction is ever knocked out. The war never ends.

## Local Build

```bash
npm install
npm run build   # generate the web page index.html and standalone offline.html
npm run serve   # http://localhost:5173/
```

## License

[MIT](LICENSE). Sound effects are synthesised live in code; the background music is AI-generated with Google Gemini, see [CREDITS.md](CREDITS.md).

---

## 仓库版本 · Repository Versions

- 开发版（私有）· Development version (private): [Emberline-private](https://github.com/RT64M/Emberline-private)
- 发布版（公开）· Release version (public): [Emberline](https://github.com/RT64M/Emberline)
