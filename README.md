# 烬线 Emberline

**中文** · [English](#english)

一款运行在浏览器中的太空舰队遭遇战模拟，支持自动观战或亲自指挥一方。2 至 6 支势力各自从母星启程，在不断公转的星域中扩张、研发、建造与交锋，直至决出最后的胜者。

> 首次点击「开始」会进入「编排」，可在「指挥席」选择观战或亲自指挥一方。

## 宣传片

https://github.com/user-attachments/assets/f99086c4-d3f6-4e22-93a9-a8445ace5310

## 在线观战

- **在线体验**：<https://rt64m.github.io/Emberline/>
- **离线运行**：只需保存 [offline.html](offline.html) 并双击打开。音乐、图形与程序都在这个文件内。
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
- **小行星碎裂**：炮弹和导弹打在小行星上会留下发光的烬色裂纹，打穿后大石头裂成几块碎块向外飞散，碎块还能再被打碎；主战线附近的掩体会被一点点打掉。光束武器会穿过小行星，打不碎它们。
- **彗星与流星雨**：开局两分半到三分半之间来第一场星域天灾，此后每隔两分钟左右再来一场，彗星和流星雨轮流出现。入场前 8 秒播报「彗星来袭」或「流星雨！」，并在星图上标出航道。
  - 彗星：彗核正面撞上的战舰，主力舰及以下当场撞毁，旗舰也会重伤；擦边而过伤害减半，中型舰仍难幸免（小艇灵活能躲，大舰笨重难避）；建筑被削去约三分之一船体，但不会被摧毁；小行星被撞碎，飞行中的弹药被一扫而空。
  - 流星雨：一条宽阔的雨带里陆续飞过上百颗小陨石。每颗陨石造成固定伤害，先打护盾、再打船体（无视装甲），所以护盾厚的舰船扛得更多：砸中几次就扣几次：小艇一两下就毁，中型舰约两三下，大舰在雨带中间挨得越多伤得越重。近防炮能像拦导弹一样把陨石打掉。
  - 天灾不会伤到母星；终局决战预告之后不再出现（无间断模式没有决战，会一直来）。
- **五大战略节点**：派舰进入虚线圈即可争夺控制权，为势力提供关键加成：
  - **中继站**（菱形）：持续提供额外经济收入。
  - **前沿船台**（方括号）：在前线建立势力专属船台，直接扩充舰船生产线。
  - **锻炉**（六边形）：全势力建造速度 +20%，可多座叠加。
  - **维修坞**（十字）：修复生效范围内的己方舰船。
  - **哨戒炮台**（三角）：建造势力专属防御炮台（轨道炮垒、孢子塔、棱镜塔或导弹阵地），并为范围内己方舰船提供 25% 减伤。
- **科技研发与轨道防线**：各方自主分配收入用于扩军或科研，逐步解锁高阶战舰与三级防御平台。防御平台从母星起飞，可锚定在母星或己方节点外圈轨道构筑防线。
- **战局增援**：每局随机激活一条全局增援条件（显示于界面右上角）。陷入劣势的势力一旦触发条件，即可获得一次跃迁舰队驰援：跃迁点撕开一道裂隙，舰船拖着光迹逐艘冲出、急停到位。援军除了舰船，还带一笔等于舰队造价的资金，并在母星的空设施位上直接建起一座船坞（设施已满时折成资金）；援军和母星里待命的舰船合编成一支反击编队立即出征。
- **Lv6 终极武器**：旗舰之后还有一级科技。研发完成后，势力可以花 1100 在母星外侧建造本家的终极武器，建成后第一次充能免费（45 秒），之后每次充能花 250、75 秒；开火后冷却 50 秒。武器建筑本身可以被摧毁。AI 只在战线稳固、资金充足、局面僵持时才会走这一步，开火前比较两种用法哪种划算。选定目标后武器先瞄准 5 秒再开火，顶部横幅和导演镜头在这 5 秒里就到位：
  - **打舰队**：赫利俄斯「日冕长矛」沿一条 2800 长的条带贯穿；维尔「噬星孢潮」在一片孢云里分六跳持续侵蚀；辉晶「棱光裁决」点名范围内最值钱的九艘；灰烬「焦土齐射」四秒内把 42 发弹头砸进一片区域。舰级越大受伤越轻，旗舰只掉一小截。
  - **打基地**：重创对手的母星（扣掉六成船体、打空护盾，但不会低于 8%，不直接摧毁），并摧毁母星周围的全部轨道建筑：船坞、炮台、平台，连同对方的终极武器。AI 打基地的门槛比打舰队高得多，只有明显更划算时才会选。
  终极武器外面套着一圈缓缓转动的分段轨道环，场上只有它有，一眼就能认出来。环同时是充能表：充能时逐段点亮，充满后整圈呼吸。瞄准的 5 秒里环加速旋转，武器到落点拉出瞄准线，落点画出真实的打击范围，并带倒计时刻度。开火后的特效和真正命中的那一刻对齐：日冕长矛先拉出一根越来越亮的光丝，命中时主束贯穿条带，爆点从近端一路炸到远端；噬星孢潮抛出一枚孢子囊，落地炸开成一片孢云；棱光裁决在落点上空聚起三棱，再同时分光点名每一艘；焦土齐射的每一枚导弹都正好飞到它那一发的落点。几何与模型两种画面各有一套外形和特效。
- **流亡与复国**：母星遭毁后，残存舰队会发起绝地反扑。在倒计时内夺回母星遗址，即可重建母星重返战局；反之则彻底覆灭。
- **终局决战**：战局中后期恒星风暴将逐步剥离母星防护；进入终局决战后，全场经济、产线与科研全面停摆，所有幸存舰队倾巢而出，决出星域最后的归属。
- **终局抽签**：除了终局决战，每局还会按种子抽一种强制结束的方式，开局写在右上角规则栏里：
  - 全场均为低档 AI 的标准局采用独立的终局时间表，具体时间见右上角规则栏。
  - **经典**：只有终局决战。
  - **星核争夺**：6:00 地图中心升起星核（5:30 预告）。占领圈里只有一方舰船时，这一方的进度上涨，圈里舰船越值钱涨得越快；敌对双方同在圈里则冻结，空圈不回落。各家进度分开累计，先占满的一方直接获胜，终局决战期间也照样有效。
  - **外敌入侵**（仅 4 方及以上的对局会抽到；方数不够时指定它会改抽其他机制）：来自异次元的「深渊军团」，武器是电弧与引力，护盾不在船上，而是由基地和大舰向外撑开一大片力场：从圈外射来的炮弹和导弹在力场边缘就被拦下，冲进圈里开火的舰船则可以绕过它。6:00 预告，6:30 起深渊先遣队从战力最低的一家开始，每隔 14 秒在下一家母星后方登陆骚扰，一股比一股强；先遣队只骚扰，打不下任何建筑（最多打到三成船体），此时各家照常互相攻击；深渊军团从裂隙里撕开空间现身，进场方式和各家的跃迁不同；8:00 地图中心炸开一个黑洞，把附近的舰船拉向中心，掉进视界即毁，中心节点被吞没；黑洞散去后露出深渊巢门、两座魔铸船坞、深渊之主和主力舰队，全场就此停火、联手迎敌。之后每隔一段时间又会张开 2–4 道小裂隙（随方数增加），各露出一座裂隙前哨和一支小舰队。深渊舰队独占一个节点一段时间后会吞噬它（高价值中继站、锻炉，永久消失）或抽干它（一大笔钱，用来在船坞造舰）。各家局势不利时会得到额外增援：自家母星告急时各自触发，联军总战力被入侵者压过时全体再来一次。最后一道裂隙打开后入侵者逐渐狂暴。入侵没有时限，打到入侵者的舰船与建筑全灭或所有势力覆灭为止，按入侵期间的得分排名决胜：击毁小型入侵舰得 1 分、中型 3 分、大型 8 分、母舰 30 分，巢门 40 分、船坞与前哨各 15 分，按各家造成的伤害比例分摊。入侵局没有终局决战。
- **无间断模式**：在编排里把「模式」切到「无间断」。这个模式没有终局决战，也不抽终局机制，没有任何势力会出局：母星照样会陷落，但流亡不限时、复国不限次数。增援条件换成三条常驻条件：没有任何节点、生产设施全部被毁、母星船体低于三分之二。只要不是场上最强的一方，满足任一条就有一支舰队跃迁驰援，规模按最强对手的战力算，每隔 60 秒可以再来一次。战争会一直打下去。

## 战局编排与观战操作

首次选择 **开始 (`BEGIN`)** 会进入 **编排 (`ARRANGE`)**。确认开战后，再点「开始」会沿用上次的阵容与指挥席等设置，种子仍默认随机。随时可点「编排」重新配置 2–6 支参战势力（支持同势力内战，自动区分编号与配色）、指定随机种子、初始流速与模式（标准 / 无间断），或使用「对决 / 全员 / 随机」快捷预设。

### AI 强度

「编排 → AI 强度」提供低、中、高和 Ultra 四个选项。全场 AI 和玩家交给 AI 的舰队共用同一档。可只委托战术，或把战略与战术一起交给 AI。经济另设开关。

| 档位 | 行为 |
|---|---|
| 低（basic） | 一支出击队，先占两处节点，直追近敌。多人局优先就近占空点，受围时可先造负担得起的舰船。守点时限制远追。入侵先遣阶段收拢，联防后减少科研、优先迎击有价值的入侵目标。各阵营共用策略。 |
| 中（default） | 原版阵营策略，也是旧存档和未指定难度的默认值。 |
| 高（expert） | 在原版基础上，根据本局敌情趋势调整排产，估算目标抵达时间、增援和后续节点价值，调派快舰分头占点，协调多队和集火。 |
| Ultra（ultra） | 根据阵营和对手加载离线模拟选出的策略，调整侦察、研发、舰队构成和进攻时机。 |

四档遵循相同的战斗与经济规则。阵营收入系数按参战人数计算，三方取单挑和四方系数均值。对局中不会训练或写入跨局记忆。档位表示不同的决策设计，不保证具体对局的结果。

### 玩家指挥

在 **编排 → 指挥席** 选择要指挥的势力，再点「玩家指挥」开战。标准和无间断都能玩，选择「观战」就回到全自动。指挥局开局暂停，可先规划再按空格开始。

- **分配资金**：指挥舱的滑块决定每笔收入中用于科研筹款的比例，其余计入可用资金。筹满后研发计时，期间收入全额入账。可用存款一次补足差额。
- **全托管观战**　开局直接点「全托管观战」，或同时开启经济和全军战略并交还所有手动分队。游戏按当前强度使用完整 AI，显示观战界面。按 P 或点底栏时钟返回指挥舱，AI 会持续执行，直到你收回权限或改令。中途移交保留已有订单、进度和战况。观战时重开仍是全托管。
- **建造**：默认辅助建造，不接管预算或出征。关闭「仅自动建造」可攒钱，在指挥舱里造已解锁的战舰、船坞和防御平台。已下单的项目继续生产。未托管全军战略时，新舰在母星附近待命。
- **指挥**：左键点选或框选己舰，Shift 加选，右键空地移动、节点占领、敌方集火。可在小地图右键下令。鼠标移到星图屏幕边缘可连续平移，框选时也有效。也可用中键、右键或 Alt + 左键拖动平移，滚轮缩放。双击己舰选中视野内同型号舰船；舰队列表单击选整队，双击定位。触屏拖动平移，长按拖动框选，轻点下令，双指缩放；竖屏点左下角「指挥舱」打开托管、科研与建造、舰队面板。
- **拆分与托管**　点底部选中信息打开舰队面板。按 V 或点「拆分舰队」，整队交错平分，选中部分舰船时只分出所选舰船。新队自动选中，继承手动命令，从待命队或 AI 队分出时原地停舰。按 T 或点「托管选区」交出选中舰船的战略和战术。选中受托舰船再按 T 可收回并停舰，也可直接下达新命令接管。暂停时可操作，AI 在恢复推演后决策。
- **经济托管**　AI 按本局强度分配科研预算、排产和安排设施。托管时仍可手动下单。关闭后恢复之前的科研比例与「仅自动建造」偏好，已付款的项目继续。
- **战略与战术**　指挥舱顶部开关管理全军和后续新舰。「舰队」页可逐队设置，混合时显示实际托管舰数。你定目标时，战术可手动或交给 AI。AI 负责战略时也必须负责该队的战术，战术按钮锁定。收回战略后可重新调整。关闭全军战略会收回受托编队并停舰，预备队恢复集结。手动战术仍保留舰载机和自动开火。
- **视角**：WASD 或方向键平移，Shift 加速；暂停时也可移动。Home 回母星，F 定位选区，连按 F 跟随，0 看全局，C 切换导演镜头。小地图可点按或拖动。
- **快捷键**：Q 全选，X 停舰，H 回防，Esc 取消选择，空格暂停或继续，? 查看按键。对局中 N / R 请在 1.5 秒内按两次确认。舰载机和近防自动运行，流亡时自动回防。R 重开相同初始局面，不重演手动操作。

### 观战快捷键

观战时导演从全景推向出航的舰队，跟随交锋双方，切到远处战线时直接换景。选择 1× 可以多看舰船特写。点击「净屏」即可隐藏战局面板，移动指针或轻触屏幕可唤出暂停和返回按钮。拖动或选中舰船后，点「导演镜头」可继续自动观战。

| 操作 | 作用 |
|---|---|
| 拖动 / 滚轮 | 平移与缩放镜头 |
| 点击舰船或设施 | 跟随目标，并在右下角查看武器冷却与交战目标 |
| 点击顶栏势力卡 | 快速跳转至该势力母星 |
| 点击左侧战况播报 | 跳到事发位置；出击、登陆这类条目会跟随那支舰队，不是被攻击的基地 |
| `A` | 返回导演镜头，自动跟踪战局 |
| `H` / `Esc` | H 切换净屏，Esc 退出净屏 |
| `F` | 依次轮看场上旗舰与高价值主力舰 |
| `0` | 缩放至全局视野 |
| 空格 | 暂停 / 继续 |
| `1`–`5` | 切换流速（0.5× / 1× / 2× / 4× / 8×） |
| `N` / `R` | 开启新对局 / 使用同一种子重放本局 |
| `M` | 开关音效 |
| `B` | 开关背景音乐（封面左上角也有开关） |
| `G` | 切换画面风格：完整 3D 模型 / 几何图形（电脑默认模型，手机默认几何，选过一次后记住） |

### 网址参数与对局分享

在网址后附加以下参数可直接跳过封面开战，方便收藏或分享特定战局：

| 参数 | 示例 | 说明 |
|---|---|---|
| `seed` | `?seed=42` | 固定随机种子，重现完全一致的战局 |
| `factions` | `?factions=helios,veil,lumen` | 指定参战势力（`helios`、`veil`、`lumen`、`ash`，可重复） |
| `n` | `?n=4` | 指定参战势力数量（2–6） |
| `speed` | `?speed=4` | 初始流速 |
| `cinema` | `?seed=7&cinema=1` | 直接进入净屏观战，指挥席不受影响 |
| `at` | `?at=330` | 打开后先快进到第几秒再开始（只对打开时的第一局生效），方便直接看后期 |
| `player` | `?player=1` | 指挥第 1 个席位（按参战顺序从 1 起；省略为观战） |
| `mode` | `?mode=endless` | 无间断模式：没有终局决战，没有势力出局（缺省为标准模式） |
| `endgame` | `?endgame=core` | 指定终局机制（`classic`、`core`、`invasion`），缺省按种子抽 |
| `ai` | `?ai=expert` | 全场统一使用 basic（低）、default（中）、expert（高）或 ultra，缺省为中。旧混合链接取第一席。 |
| `lang` | `?lang=en` | 界面语言（`zh` 或 `en`） |
| `render` | `?render=canvas` | 改用 Canvas 2D 绘图（默认用 WebGL，设备不支持时会自动改用 Canvas 2D；画面个别异常时可试） |
| `quality` | `?quality=lite` | 默认模型模式优先画质，几何模式按负载自动调节。[低配模式](https://rt64m.github.io/Emberline/?quality=lite)锁定最低渲染档，`full` 锁定完整画质。G 键仍可切换画风。 |

示例：`https://rt64m.github.io/Emberline/?n=4&seed=7`

## 本地构建与命令行模拟

构建和命令行模拟都会检查基础数值。运行 `npm run balance:check` 可验证开局配置。游戏忽略网址中的 `data` 参数。

网页版 `index.html` 先显示菜单，再异步请求 `assets/audio/bgm_orbit.mp3`。首次交互后才会播放。关闭音乐时不会预载，下载失败也能直接开战。部署时保持 HTML 与 `assets/` 的相对位置。

桌面浏览器默认使用模型模式。导弹、旗舰主炮、护盾和引力场都有独立特效。深渊之主的奇点在坍缩前会展开吸积盘与双向喷流。按 G 切换画面，拉近镜头查看舰体。没有可用的硬件加速 WebGL 或指定 `?render=canvas` 时，游戏使用几何图形。

```bash
npm install
npm run build   # 生成网页版 index.html 和单文件离线版 offline.html
npm run serve   # 网页版 http://localhost:5173/，源码预览 /dev.html
```

无界面模拟（需 Node.js）：

```bash
node tools/headless.mjs --seed 7 --factions helios,veil --trace
node tools/headless.mjs --matrix --runs 10
node tools/headless.mjs --n 4 --endless --max 3600 --trace   # 无间断模式跑一小时
node tools/headless.mjs --n 4 --endgame invasion --trace     # 指定终局机制
```

## 编写自己的 AI

在 [策略目录](src/sim/ai/brains/) 中参考 [中档 AI](src/sim/ai/brains/medium.js) 创建自己的模块。模块可复用现有的经济、指挥和战斗逻辑，再覆盖需要调整的部分。在 [注册表](src/sim/ai/brains/index.js) 导入该模块，并将它加入 `BRAINS`，例如 `mybot: myBot`。使用 `world.rng` 生成随机数，让同一种子可以重现对局。

```bash
node tools/headless.mjs --ai mybot,default --factions helios,veil --seed 7
node tools/headless.mjs --versus mybot,default --runs 2
```

## 许可证

[MIT](LICENSE)。音效全部由代码现场合成；背景音乐由 AI（Google Gemini）生成，来源与说明见 [CREDITS.md](CREDITS.md)。

---

<a id="english"></a>

# Emberline

A space fleet skirmish simulator with spectator and player control modes that runs in the browser. Two to six factions set out from their home planets, then expand, research, build and clash across an ever-orbiting star sector until a single victor remains.

> Watch the simulation or take command of a faction.

## Trailer

https://github.com/user-attachments/assets/1bfcc7c6-c012-4f62-b36f-4fcb9f4d85d6

## Watch Online

- **Play online**: <https://rt64m.github.io/Emberline/>
- **Run offline**: save [offline.html](offline.html) and double-click it. The game, visuals and music are all in that one file.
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
- **Shattering asteroids**: shells and missiles that strike an asteroid leave glowing ember cracks; once broken through, a large asteroid splits into fragments that fly apart and can be shattered again, so cover near the front line slowly gets shot away. Beam weapons pass through asteroids and cannot break them.
- **Comets and meteor showers**: the first sky hazard arrives between two and a half and three and a half minutes in, then another every two minutes or so, comets and meteor showers taking turns. Eight seconds before it enters, "Comet incoming" or "Meteor shower!" is announced and its lane is marked on the map.
  - Comet: a head-on hit destroys any warship up to capital class outright and leaves flagships badly damaged; a glancing blow does half that, still enough to wreck medium ships (nimble small craft can dodge, big ships rarely can); structures lose about a third of their hull but are never destroyed; asteroids are smashed and shots in flight are swept away.
  - Meteor shower: a wide band of a hundred-odd small meteors. Each meteor deals fixed damage that hits shields first, then hull (ignoring armour), so heavily shielded ships hold up better: every hit counts: small craft go down in one or two hits, medium ships in two or three, and big ships caught in the thick of the band take more the longer they stay in it. Point defence can shoot meteors down just like missiles.
  - Hazards never harm a home planet, and none appears once the final battle has been announced (Endless mode has no final battle, so they keep coming).
- **Five strategic nodes**: send ships into the dashed circle to contest a node and gain a key bonus:
  - **Relay** (diamond): steady extra income.
  - **Forward Dock** (brackets): a faction-specific shipyard on the front line, adding a production line.
  - **Forge** (hexagon): +20% build speed for the whole faction; several stack.
  - **Repair Dock** (cross): repairs friendly ships in range.
  - **Sentry Battery** (triangle): builds a faction-specific defense turret (Rail Bastion, Spore Tower, Prism Tower or Missile Battery) and gives friendly ships in range 25% damage reduction.
- **Research and orbital defenses**: each faction splits its income between the fleet and research, unlocking higher-tier warships and three tiers of defense platforms. Platforms launch from the home planet and anchor in orbit around it or around friendly nodes.
- **Reinforcements**: every match activates one random global reinforcement condition (shown at the top right). A faction that falls behind and meets the condition gets a one-time warp fleet: a rift tears open and the ships streak in one by one, braking hard into position. Besides ships, reinforcements bring credits equal to the fleet's cost and build a shipyard straight onto a free facility slot at the home planet (paid out as credits when every slot is taken); the new ships join the ready ships at home and sortie at once as a counterattack.
- **Lv6 superweapons**: one more tech level sits beyond the flagship. Once it is researched, a faction can spend 1100 to build its own superweapon outside its home planet. The first charge after it is built is free (45 seconds); every later charge costs 250 and takes 75 seconds, and each shot is followed by a 50-second cooldown. The weapon itself can be destroyed. The AI only goes for it when its lines are steady, its coffers full and the war stalled, and before each shot it weighs which use pays off more. Once a target is chosen the weapon aims for 5 seconds before firing, and the top banner and the director camera arrive during those 5 seconds:
  - **Against fleets**: the Helios Corona Lance pierces a 2800-long strip; the Veil Devouring Bloom eats away at a spore cloud in six pulses; the Lumen Prism Verdict picks off the nine most valuable ships in range; the Ash Scorched Salvo drops 42 warheads on an area over four seconds. Bigger classes take less, and a flagship loses only a sliver.
  - **Against a base**: cripples a rival home planet (strips 60% of its hull and all of its shield, but never below 8%, so it does not destroy it outright) and destroys every orbital structure around it: shipyards, turrets, platforms and the rival's own superweapon. The AI holds base strikes to a much higher bar than fleet strikes and only picks one when it clearly pays off more.
  Every superweapon is ringed by a slowly turning segmented orbital ring that nothing else on the field has, so it is recognisable at a glance. The ring doubles as the charge gauge: segments light up as it charges and the whole ring breathes once it is ready. During the 5-second aim the ring spins up, an aim line runs to the target, and the real strike area is marked there with countdown ticks. The firing effects land on the exact moment of impact: the Corona Lance draws a brightening thread, then its beam pierces the strip as blasts run from end to end; the Devouring Bloom lobs a spore pod that bursts into a cloud; the Prism Verdict gathers a prism above the target and splits it into beams on every marked ship at once; and every missile of the Scorched Salvo flies to the exact spot its shell lands. The geometric and model views each have their own look and effects for every weapon.
- **Exile and restoration**: when a home planet is destroyed, its surviving fleet launches a last stand. Retake the ruins before the countdown ends to rebuild the home planet and rejoin the war; otherwise the faction is wiped out.
- **Final battle**: in the mid-to-late game a stellar storm strips away home planet protection. Once the final battle begins, economy, production and research all stop, and every surviving fleet sorties to decide who owns the sector.
- **Endgame draw**: besides the final battle, every match draws one more way to force an end from its seed, shown in the rules panel at top right:
  - Standard matches where every AI is set to Low use a separate endgame schedule. Check the rules panel for the exact times.
  - **Classic**: the final battle only.
  - **Core Seizure**: a core rises at the center of the map at 6:00 (announced at 5:30). While only one side has ships in its circle, that side's progress fills, faster the more valuable the ships inside; rivals in the circle together freeze it, and an empty circle never drains. Each side fills its own bar, the first to fill it wins outright, and the core still counts during the final battle.
  - **Incursion** (only drawn with four or more sides; asking for it with fewer draws another mechanism instead): the Abyssal Legion, demons from beyond the rift, fight with arcs and gravity; their shields are not on the hulls but spread as wide fields from their bases and big ships: shells and missiles from outside are stopped at the field's edge, while ships that push inside to fire bypass it. Announced at 6:00; from 6:30 abyssal raiders land behind one home planet every 14 seconds, weakest side first and each wave stronger than the last; they only harass and cannot take any structure (they stop at 30% hull), while the sides keep fighting each other. The Legion tears its way out of space rather than warping in like the factions; at 8:00 the center of the map tears open into a black hole that drags nearby ships in and destroys whatever crosses the event horizon, swallowing the central node. When it fades, the Abyssal Gate, two Hellforges, the Archfiend and the main fleet stand in its place, and every side ceases fire to fight them together. Later 2–4 smaller rifts open (more with more sides), each leaving a Rift Outpost and a small fleet. An abyssal fleet holding a node alone for a while devours it (rich relays and forges, gone for good) or drains it (a big sum spent at its forges). Sides in trouble get extra reinforcements: each when its home world is under threat, and all of them once more when the invaders outgun the alliance. After the last rift opens the invaders grow enraged. There is no time limit: it goes on until every invader ship and structure or every faction is gone, and the sides are ranked by score earned during the invasion — 1 for a small invader, 3 medium, 8 large, 30 for the mothership, 40 for the Gate and 15 for each forge or outpost, split by each side's share of the damage dealt. Incursion matches have no final battle.
- **Endless mode**: set Mode to Endless under Arrange. There is no final battle, no endgame draw, and no faction is ever knocked out: home planets still fall, but exile has no time limit and a faction can reclaim its home any number of times. Reinforcements switch to three standing conditions: no nodes held, all production facilities destroyed, or home planet hull below two thirds. Any side that is not the strongest gets a warp fleet as soon as one of them holds, sized against its strongest rival, and can get another every 60 seconds. The war never ends.

## Setting Up a Match and Spectating

The first time you choose **Begin**, the **Arrange** screen opens. After you confirm a match, **Begin** reuses your settings and seat with a fresh seed. Choose **Arrange** at any time to configure 2–6 factions (mirror matches are allowed, with automatic numbering and colors), set the random seed, starting speed and mode (Standard or Endless), or pick a preset: Duel, All or Random.

### AI levels

In Arrange, choose Low, Mid, High or Ultra once for all AI factions and any fleets you delegate.

Low uses a simple decision tree and direct pursuit. Mid keeps the original faction AI and is the default for old saves and links. High adds short-term tracking, arrival and reinforcement estimates, follow-up objectives, adaptive production and coordinated targeting. Ultra selects a faction-specific plan trained in offline simulations. It does not train during play. All levels share the same simulation rules. These labels describe the intended difficulty, with no guaranteed ranking.

### Player Command

Select a faction under **Arrange → Control**, then choose **Command**. Both Standard and Endless support play. Select Watch for a fully automated match. Command starts paused; press Space when ready.

- **Spectate** gives the whole seat to the selected AI and opens the spectator interface. Switching on both economy and strategy does the same once every fleet is delegated. Press P or click the clock to reopen command. The AI keeps going until you take control or issue an order. Switching mid-match preserves progress and paid orders. Restarts in this view stay automated.
- **Budget:** The slider diverts a percentage of income toward the next technology. All income goes to your balance during timed research. You may pay the remainder from savings.
- **Production:** Auto-build spends available credits, not the research fund. Turn it off to save up and place your own orders for unlocked ships, yards and platforms. Existing orders finish normally. New ships muster near home.
- **Split and delegate** — Click the selection summary to open Fleet. V splits a full group in half or detaches a selected subset. The new group stays selected and copies manual orders. Ships detached from AI or reserve hold position. T gives the selection to the AI. Groups stay separate and new ships stay in reserve unless you delegate the entire fleet. Select AI ships and press T again to take over and stop, or issue any manual order. AI decisions resume when play resumes.
- **Orders:** Click or drag to select ships, Shift to add. Right-click space to move, a node to capture or an enemy to focus. The minimap also accepts orders. Move the pointer to a screen edge to pan, including during box selection. You can also drag with the middle or right button or hold Alt while dragging. Double-click a ship to select that model in view, or select a whole group in the fleet list. On touch, drag to pan, hold and drag to select, tap to order and pinch to zoom. Tap credits to open the portrait drawer.
- **Camera:** Use WASD or arrows, even when paused. Hold Shift to speed up. Home centers on your base, F centers on the selection (twice to follow), 0 fits the field, C toggles the director. Click or drag the minimap.
- **Keys:** Q selects all, X stops, H recalls, Esc clears selection, Space pauses or resumes, ? shows shortcuts. Press N / R twice within 1.5 seconds to confirm a restart. Carrier craft and point defense are automatic. Exile forces a recall. R restarts the same initial conditions without replaying your inputs.

### Spectator Controls

The director moves from the opening view to the departing fleet, follows both sides of an encounter and cuts directly to distant action. Choose 1× for more close-ups. Select Cinema to hide the interface. Move the pointer or tap the screen to reveal the controls. After panning or following a ship, select Director to resume automatic coverage.

| Input | Action |
|---|---|
| Drag / scroll wheel | Pan and zoom the camera |
| Click a ship or structure | Follow it; the bottom right shows weapon cooldowns and targets |
| Click a faction card in the top bar | Jump to that faction's home planet |
| Click an entry in the event feed on the left | Jump to where it happened; sorties and landings follow the fleet involved, not the base it targets |
| `A` | Return to the director camera |
| `H` / `Esc` | H toggles Cinema. Esc restores the interface. |
| `F` | Cycle through flagships and high-value capital ships |
| `0` | Zoom out to the whole sector |
| Space | Pause / resume |
| `1`–`5` | Set speed (0.5× / 1× / 2× / 4× / 8×) |
| `N` / `R` | New match / replay this match with the same seed |
| `M` | Toggle sound effects |
| `B` | Toggle music (also in the cover's top-left corner) |
| `G` | Switch the look between full 3D models and geometric shapes (models by default on computers, shapes on phones; your choice is remembered) |

### URL Parameters and Sharing Matches

Add these parameters to skip the title menu and jump straight into a match, handy for bookmarking or sharing:

| Parameter | Example | Meaning |
|---|---|---|
| `seed` | `?seed=42` | Fix the random seed to reproduce the exact same match |
| `factions` | `?factions=helios,veil,lumen` | Choose the factions (`helios`, `veil`, `lumen`, `ash`; repeats allowed) |
| `n` | `?n=4` | Number of factions (2–6) |
| `speed` | `?speed=4` | Starting speed |
| `cinema` | `?seed=7&cinema=1` | Start in Cinema as a spectator. Command seats keep their interface. |
| `at` | `?at=330` | Fast-forward to this many seconds before play begins (first match only), handy for jumping to the late game |
| `player` | `?player=1` | Command the first seat (1-based, omitted for spectating) |
| `mode` | `?mode=endless` | Endless mode: no final battle and no faction is knocked out (default is standard) |
| `endgame` | `?endgame=core` | Pick the endgame (`classic`, `core`, `invasion`); drawn from the seed by default |
| `ai` | `?ai=expert` | One level for everyone. Use basic, default (Mid), expert or ultra. Legacy lists use the first value. |
| `lang` | `?lang=en` | UI language (`zh` or `en`) |
| `render` | `?render=canvas` | Draw with Canvas 2D (WebGL is the default and falls back to Canvas 2D automatically when unsupported; try this if something looks off) |
| `quality` | `?quality=lite` | Models prioritize visual detail. Shapes adapt to load by default. [Lite mode](https://rt64m.github.io/Emberline/?quality=lite) locks the lowest detail level. Use `full` for full quality. G still switches visual styles. |

Example: `https://rt64m.github.io/Emberline/?n=4&seed=7`

## Local Build and Command-Line Simulation

Builds and command-line simulations check the base values. Run `npm run balance:check` to verify match settings. The game ignores the `data` URL parameter.

The web build shows the menu before requesting `assets/audio/bgm_orbit.mp3` in the background. Playback waits for user input. Disabling music skips the download, and a failed download never blocks a match. Deploy `index.html` alongside the `assets/` directory.

Desktop browsers default to models. Missiles, flagship weapons, shields and gravity fields have distinct effects. The Archfiend’s singularity forms a glowing disk with twin jets before it collapses. Press G to switch styles and zoom in to see the hulls. The game uses shapes when hardware-accelerated WebGL is unavailable or the URL specifies `?render=canvas`.

```bash
npm install
npm run build   # generate the web page index.html and standalone offline.html
npm run serve   # open http://localhost:5173/ for the web build or /dev.html for the source preview
```

Headless simulation (requires Node.js):

```bash
node tools/headless.mjs --seed 7 --factions helios,veil --trace
node tools/headless.mjs --matrix --runs 10
node tools/headless.mjs --n 4 --endless --max 3600 --trace   # one hour of Endless mode
node tools/headless.mjs --n 4 --endgame invasion --trace     # pick the endgame
```

## Writing Your Own AI

Create a module in the [strategy directory](src/sim/ai/brains/). The [Mid strategy](src/sim/ai/brains/medium.js) shows how to reuse economy, command and combat logic while overriding individual decisions. Import the module in the [registry](src/sim/ai/brains/index.js) and add it to `BRAINS`, for example as `mybot: myBot`. Use `world.rng` for repeatable matches.

```bash
node tools/headless.mjs --ai mybot,default --factions helios,veil --seed 7
node tools/headless.mjs --versus mybot,default --runs 2
```

## License

[MIT](LICENSE). Sound effects are synthesised live in code; the background music is AI-generated with Google Gemini, see [CREDITS.md](CREDITS.md).

---

## 仓库版本 · Repository Versions

- 开发版（私有）· Development version (private): [Emberline-private](https://github.com/RT64M/Emberline-private)
- 发布版（公开）· Release version (public): [Emberline](https://github.com/RT64M/Emberline)
