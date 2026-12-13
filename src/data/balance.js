// 全局平衡参数由 data/index.js 在初始化后锁定。
export const BALANCE = {
  tickRate: 30,
  factionStagger: 7,        // 分势力错开的 tick 数；世界告警与 AI 思考各有独立周期
  siege: {
    checkEvery: 30, homeRadius: 1500, warningLead: 3, hitGrace: 6, criticalHp: 0.4,
    shipWeight: 6,          // 每艘威胁舰在剩余战力之外的权重，含零造价舰载机
  },

  economy: {
    startCredits: 110,
    homeIncome: 14,        // 每秒
    nodeIncome: 1.5,        // 每个中继站每秒（乘以站点 value）
    growthPerMin: 0.09,     // 收入随时间升级，推动战局越打越大
  },

  production: {
    timeMul: 1.15,           // 全局工期倍率：让产能（而非资金）成为出兵瓶颈，打掉设施才真的疼
    lookahead: 12,
    // 旗舰不该长期被便宜舰插队，但仍需要在造舰和筹款之间取舍。
    flagshipPatience: 3.1,  // 旗舰愿意多等几倍的攒钱时间
    // 解锁的新档至少应尽快有一艘下线；保护首单，不替代长期的混编排产。
    firstTier: { weight: 3.0, patience: 1.65 },
    emergencyMul: 1.2,      // 公开围困判定成立时全线赶工
    frontJoinRadius: 2600,  // 前沿船台下线的舰直接并入这个范围内最近的己方打击编队；范围内没有才回预备队
  },

  damage: {
    // 风暴暴露母星结构后，舰炮命中更有决定性；没有来敌就不会自行掉血。
    siege: { from: 240, fullAt: 480, multiplier: 10 },
    // 中盘舰炮逐步增伤，让命中能压过补员与维修；不改射程、机动，也不造成空场损血。
    engagement: { from: 300, fullAt: 540, multiplier: 1.35 },
    minHullFrac: 0.25,      // 装甲最多挡掉 75%
    shieldDelay: 4,         // 受击后多久开始回盾（秒）
    repairRadius: 520,      // 母星/设施周围的维修范围
    repairPerSec: 0.03,     // 每秒修复最大船体的比例
    repairDelay: 3,
  },

  nodes: {
    radius: 180,            // 占领范围：舰船进到这个圈里才算数；个别类型可在 nodes.js 用 captureRadius 覆盖
    captureTime: 12,        // 单舰占领秒数；多舰加速，封顶 4 倍
    refitTime: 8,           // 有势力版本的节点建筑易手后，新主人隔多久开始改建
  },

  motion: {
    // 独立朝向下，侧推和倒推的推力、极速相对常速正推的比例。舰体同名字段优先。
    byTier: {
      small:    { strafe: 0.75, reverse: 0.60 },
      medium:   { strafe: 0.60, reverse: 0.45 },
      large:    { strafe: 0.45, reverse: 0.32 },
      capital:  { strafe: 0.32, reverse: 0.24 },
      flagship: { strafe: 0.25, reverse: 0.18 },
    },
  },

  sensors: {
    // 大地图上提前发现接近的编队，留出转向与接敌时间。
    ship: 1650,             // 单舰自主索敌半径
    separation: 26,
  },

  ai: {
    thinkEvery: 30,         // 势力层思考间隔（tick）
    retargetEvery: 180,     // 编队重选目标间隔（tick）
    localRadius: 950,       // 评估目标周围守军的半径
    forceLaunchAfter: 28,   // 集结超过这么久强制出击，防止憋着不打
    retreat: { below: 0.7, outmatched: 1.6 },   // 编队战力跌破出征时的这个比例、且周围敌军超过自身这么多倍，就提前撤回预备队
    homeGuardValue: 420,    // 评估时母星自身火力折算的战力
    squadBreak: 0.3,        // 仅供旧策略读取。内置策略使用 doctrine.breakAt 与 retreat.below
    facilityReserve: 1.4,   // 资金超过设施造价这么多倍才扩建
// 研发投入：AI 每次思考按局势从这几档里选一个比例，这个比例的收入划作研发经费（见 strategic.js 的 chooseTechShare）。
    // 势力可用 doctrine.techBias 整体放大或缩小（上限 1）。
    tech: {
      defend: 0,            // 母星正挨打：一分钱都不投，全部造船
      behind: 0.1,          // 战力明显落后：少投，先把兵补上
      even: 0.25,           // 势均力敌
      ahead: 0.4,           // 战力领先：趁优势攀科技
      flush: 0.6,           // 钱花不完（船台全满、存款堆着）：大笔投入
      behindRatio: 0.7, aheadRatio: 1.2,   // 相对最强对手的战力比，低于 / 高于它算落后 / 领先
      flushCredits: 300,    // 存款超过这个数算「花不完」
    },
    invest: { rebuildHold: 0.5, siegeStock: 3, threatMargin: 200, idleStock: 3 },
    // 防御平台：钱够宽裕才修（存款 ≥ 造价 × reserve），家门口有敌情时放宽到 alertReserve；非受袭时为当前想造的大船留出 wantHold 比例的存款，避免截胡排产
    // forward：最多几座部署到己方节点的轨道上；前线有敌军（forwardDanger 以上）就不往那儿送
    fortify: { max: 4, reserve: 1.8, alertReserve: 1.1, wantHold: 0.85, interval: 30, forward: 2, homeFirst: 1, forwardDanger: 150 },
    smallCapture: 0.9,      // 编队里小型舰占比越高，越偏向去占节点：小艇快、便宜，正面打不动大舰，抢地才是它们的用处
    flagEscort: { vanKeep: 0.5 },   // 旗舰在外时，新到的快舰优先编入旗舰所在编队护航；前卫队兵力低于上限的这个比例时才补前卫
    platformTarget: 0.7,    // 敌方防御平台作为进攻目标的权重（相对生产设施）
    platformIntercept: 1.7, // 还在飞行途中的平台更值得拦：没锚定、落单、打掉就白花了造价
    relief: { commit: 45 }, // 援军合成的反击编队出征后这么多秒内不因战损撤回
    superweaponTarget: 1.6, // 敌方 Lv6 武器建筑作为进攻目标的权重（相对生产设施）；在建时打 0.4 折，充能中随进度升到满额
    openingRaid: 35,        // 先保持开局接敌节奏，再细算轨道、节点边际和编队分工
    orbit: { lookahead: 32, steer: 7, steerEvery: 12, approachRisk: 0.22, riskDistance: 1600 },
    objectives: {
      forgeRepeat: 0.3, dockRepeat: 0.65, repairFront: 0.38, repairDistance: 1400,
      duplicate: 0.6, stick: 1.38, captureStick: 0.9, switchAfter: 10,
      escortRadius: 1250, screenDanger: 550,
      openingFront: { leader: 1.65, reach: 2200 },   // 自家卫星有队伍照看后，优先把其他快队导向有共同争夺价值的内圈。
      doorstep: { radius: 900, bonus: 2.4 },
      homeSide: { until: 150, bonus: 1.8 },   // 开局这么多秒内，离自家母星比离任何敌方母星都近的空节点加权：先占自己这一侧   // 离自家母星这么近的节点（卫星）优先拿下：路最短、最好守，被别人占着等于后院起火
    },
    // 外围骚扰的召回缺口至少应占编队一定比例；母星实际受击或残血时跳过门槛。
    defense: { minRecallShare: 0.35, releaseAfter: 10, reserveShare: 0.6, finishHp: 0.4, finishDistance: 1900 },
    // joinDistance：离锚点超过此距离的成员（刚并入、还在路上的增援）不计入重心，自己追上来，不拖住前线
    cruiseContactLead: 1.5, // 按敌方对本舰可用射程与减速余量判定接敌。
    cruiseHitGrace: 4,     // 接敌或刚受击时不使用巡航，围攻继续推进也不能借巡航穿越对手射程带。
    cruise: 2.4,          // 无接战目标时加快行军，交战后恢复各舰种原有速度与风格。
    cruiseBySides: { 5: 3.75, 6: 3.75 },   // 大阵容的后续战线更远，仅压缩脱战转场，不加快交战机动。
    formation: { wingRanks: 4, rearSpacing: 58, regroupLag: 600, joinDistance: 1500 },
    missionDeviation: 240,  // 保持任务：目标中心到剩余航线的最大距离，也是阵位横移上限
    repair: { danger: 150, searchEvery: 30, radiusFrac: 0.6, switchDistance: 160 },
    // 外敌入侵停火后（sim/ai/brains/default/endgame.js）：入侵建筑的挑选倍率（越小越先打：前哨 > 船坞 > 巢门），
    // 侵蚀进度过 saveNodeAt 的节点按距离 × saveNodePref 参与挑选（越小越急着去救）
    invasion: { structPref: { void_outpost: 0.7, void_forge: 0.85, void_gate: 1.1 }, saveNodeAt: 0.25, saveNodePref: 0.6 },
    // 决战开始后所有幸存者都知道没有后援了：不再回防、不再撤退、不再占点，全军直取对手的母星与舰队
    // 离得近的舰队比远处已经停产的母星更急；清完舰队后仍会攻打建筑。
    finale: {
      homeBias: 0.55, facilityBias: 0.35, fleetBias: 8,
      contactTime: 26,      // 接敌时间折价的刻度，避免战列线横穿大图才开始交战。
      prepLead: 90,         // 临战前把收入留给生产最后一批舰船。
    },
    endgame: {
      // 争地逐渐转为围攻，保留节点收益；后期降低全场追逐领先者的冲动，优先完成近处战事。
      siegeFrom: 150, siegeFull: 390, nodeFloor: 0.2, siegeMax: 8.0, multiSiegeMax: 12.0,
      coordinate: 1, leaderRelax: 0.7, leaderRelaxBySides: { 5: 0, 6: 0 }, supportReach: 3400, supportShare: 0.6,
      focusBonus: 1150, closeThreat: 430, crossfireWeight: 0.55,
      homeTravel: 3400, commitTravel: 0.75, maxCommit: 48, marchRange: 1.05,
    },
    kiteSiegeRange: 0.9,   // 有前射武器的风筝舰在这个距离内能停船校准，而不是沿切线绕靶
    phalanx: { bowCd: 2.5, standoffMin: 0.74, holdFrac: 0.92, creepSpeed: 0.45 },  // 战列炮击风格：前射主炮就绪时对准目标，否则保持在敌方中短程光束外缘炮战
    escort: { leadTime: 0.4, closeFrac: 0.9, weaveLead: 0.35 },                   // 护航前压风格：带提前量追进防空与近炮射程，避免远距侧滑丢掉近防覆盖
    aegis: { bowCd: 2.0, closeFrac: 0.72 },                                       // 光束主力风格：前射光矛校准齐射，冷却期前压把副光束也压进射程
    spear: { bowCd: 1.4, closeFrac: 0.92, weaveLead: 0.28 },                      // 光束突击风格：切入全武器射程内小幅切线机动，保持前射光矛射界
    salvo: { snapCd: 1.6, kiteMin: 0.82, edgeMargin: 650, siegeRange: 0.96, weaveLead: 0.25,
      reactLead: 0.9, fireFrac: 0.96, wallPad: 80, wallStep: 0.6, wallSteps: 6, pathPenalty: 4, retreatStep: 600, snapSpace: 0.08 },   // 齐射风筝：始终压在射程边缘防贴脸，仅在安全距内短暂校准发射前射鱼雷，近边自动切向防卡角
    pounce: { leadTime: 0.55, closeFrac: 0.85, weaveLead: 0.28 },                 // 高速扑杀：提前量直线追击风筝舰，切入近距后窄幅绕射锁死前射光束
    bombrun: { readyCd: 1.5, firedCd: 4.1, minDist: 120, outMul: 0.95 },          // 俯冲轰炸：切入贴身打完酸蚀弹后短距拉出调头再扑，既规避贴脸集火又不断螫针输出
    broodmother: { bowCd: 1.8, kiteMin: 0.72, siegeRange: 0.9, edgeMargin: 600 }, // 航母压阵：蜂后主束就绪时正对轰击，巢母退回蜂群后侧持续放出舰载机
    // 以下只在多方局起作用
    leaderMargin: 1.25,     // 最强者的战力超过其余任何一家这么多倍，就被当成「领先者」
    containLeaderBySides: { 5: 3.0 }, // 五方需要更明确围攻已经形成净战果优势的一家，避免轮流擦伤而不完成击破。
    containLeader: 1.85,    // 压制领先者的上限；逐渐增权，避免跨阈值就全体掉头
    leaderSpan: 0.55,
    leaderFloor: 200,
    leaderProfitBySides: { 5: 0.8 }, // 五方的高效舰队不能只凭低纸面造价躲过合纵；把净战果正部计入优势。
    leaderNodeValue: 230,   // 多方压制也看停产前能转成舰队的领地收入。
    weakFirst: 0.05,         // 没有领先者时，越弱的对手越优先（0 = 不分强弱）；太高会让两家互相消耗、第三家坐收渔利
    dogpile: 1.3,
    denyRevival: 2.2,       // 对手流亡时，守住它母星遗址的目标加权           // 目标正被别人攻击时的加权：趁火打劫
  },

  // 终局决战：到点后全场停产停收，只剩现有舰队打到底；再拖下去母星开始自燃，保证一定出结果
  finale: {
    erodeFrom: 300,         // 秒；从这时起母星的装甲与护盾逐渐被恒星风暴剥掉，越拖越容易被攻破
    startAt: 780,           // 秒；决战开始：收入、生产线、研发全部停摆；母星陷落不再有复国，但舰队打光才算出局
    warn: 60,               // 提前多少秒预告
    burnDelay: 210,         // 给大图上的舰队留够交战与追击时间，自燃只作兜底。
    burnDps: 160,           // 自燃起始时每家每秒承受的固定伤害，按当前生命摊到它的舰船、设施（含节点建筑）与母星：家底越厚撑得越久
    burnDouble: 40,         // 每过这么多秒自燃速度翻倍
  },


  // 彗星过境（sim/systems/comets.js）：对局中期起周期性横穿战场的星域事件。彗尾只是画面，数值都在彗核上
  comet: {
    enabled: true,
    first: [150, 210],      // 秒；第一颗彗核越过战场边界的时刻
    interval: [100, 160],   // 秒；相邻两颗进场的间隔。终局决战预告之后不再排新的
    warn: 8,                // 进场前多少秒预告航道
    speed: 650,             // 每秒；两方局约 18 秒穿过战场
    radius: 220,            // 彗核撞击半径
    offset: 0.6,            // 航道离地图中心最远多少（占战场半径的比例），太靠边会只擦过外缘
    homeClear: 700,         // 彗核与母星中心的最小距离：彗发（画面上约 2 倍撞击半径）不压到星球上
    candidates: 16,         // 每颗彗星试这么多条航道（一半纯随机、一半瞄着随机一艘舰船），在打分最高的三条里随机取
    aimWidth: 700,          // 给航道打分时，离航道这么近的舰船算「在路上」
    react: 0.9,             // 秒；彗核这么快就要扫到时舰船才开始横向避让——小艇躲得开，慢速主力舰常躲不及
    dodge: 1.6,             // 避让推力（相对舰船自身航速）
    // 撞上舰船：固定伤害，直接打船体（护盾、装甲都不挡）。正面撞上扣满 hit，越偏离航线越少，擦边只扣 hit × glance。
    // 2700 恰好比四家主力舰的船体（1800–2600）都高：正面撞上主力舰及以下必毁，旗舰（2900–4900）重伤；擦边 1350，中型舰必毁
    hit: 2700,
    glance: 0.5,
    kick: { S: 320, M: 220, L: 130 },     // 把舰船推出航道的冲量（速度）
    tumble: { S: 9, M: 5, L: 2.2 },       // 被撞后的自转（弧度/秒），只是让翻滚看得出来
    structure: { frac: 0.35, floor: 0.1 }, // 建筑（不含母星）：扣最大生命的比例，最多扣到这个残血比例，彗星不摧毁建筑
  },

  // 流星雨（sim/systems/meteors.js）：和彗星轮流出现（排期、预告时长、间隔都用上面 comet 的），一条宽雨带里陆续飞过上百颗小陨石
  meteor: {
    enabled: true,
    count: [90, 130],       // 一场的陨石数
    dur: 8,                 // 秒；陨石在这段时间里陆续进场
    width: 1700,            // 雨带宽度
    offset: 0.5,            // 雨带中线离地图中心最远多少（占战场半径的比例）
    speed: [900, 1250],     // 每秒
    spread: 0.05,           // 方向抖动（弧度）
    size: [7, 15],          // 陨石半径
    hp: 14,                 // 耐久：近防打掉一颗要的伤害（导弹艇的蜂群导弹是 8）
    // 固定伤害（按舰级）：砸中几次扣几次，没有上限。先打护盾、再打船体（无视装甲），所以护盾厚的势力扛得更多。
    // 小艇一两下就毁；中型舰约两三下；大舰在雨带中间被砸得越多伤得越重
    hit: { small: 90, medium: 180, large: 150, capital: 120, flagship: 120 },
    rockDmg: 30,            // 砸在小行星上的伤害（按半径 10 折算）
    structureFloor: 0.1,    // 建筑（不含母星）最多被砸到这个残血比例；母星不受影响
  },

  // 小行星碎裂（sim/systems/asteroids.js）：炮弹、导弹打在石头上扣耐久，打穿后裂成碎块
  asteroid: {
    enabled: true,
    hp: 0.012,              // 耐久 = 系数 × 半径²（半径 170 的约 350，半径 50 的约 30）；实测每局碎 7 次左右，大多在主战线后方挡流弹的石头
    splitMin: 85,           // 半径不小于此才裂成碎块，否则直接粉碎
    pieces: [2, 3],         // 裂成几块
    scale: [0.42, 0.6],     // 每块的半径是原来的多少
    minPiece: 34,           // 比这小的碎块化为尘埃，不保留
    drift: 120,             // 碎块飞散的初速（单位/秒）
    carry: 0.35,            // 飞散方向里顺着来弹方向的比例
    driftDecay: 0.9,        // 飞散速度衰减的时间常数（秒）
  },

  // 无间断模式（createWorld({ endless: true })）：没有终局决战、没有出局，打到观众自己关掉为止。
  // 母星照样会陷落，但流亡不限时、复国不限次数；增援改用 data/reinforcements.js 的 ENDLESS_REINFORCEMENTS，可反复触发
  endless: {
    cooldown: 60,           // 秒；同一势力两次增援之间至少隔这么久
    rescueCostBias: { 2: 0.7 },  // 单挑落后时别把舰数上限先耗在小艇上，用同一预算送出能解围的编队。
    duelDenyRevivalMul: 0.25, // 单挑不会有人分散领先方兵力，降低一直堵遗址的收益。
    duelShare: 0.7,         // 单挑用更多预算解围，舰数上限与冷却不变。
    share: 0.5,             // 增援规模 = 最强对手的战力 × share × 条件的 power（标准模式按全场平均战力算，见 reinforce.share）
    maxShips: 60,           // 每支增援最多几艘
    growthUntil: 780,       // 秒；收入随时间的增长到这里封顶（与标准模式开打决战同一刻），免得舰船越积越多拖慢画面
  },

  // 增援舰队：每局抽一条全场通用的条件（data/reinforcements.js），谁满足谁就来一支，每家一次
  reinforce: {
    share: 0.45,            // 规模 = 场上存活势力的平均战力 × share × 条件的 power：仗打得越大，增援越大
    min: 260,               // 规模下限（舰船总造价），免得早期触发只来一两艘
    jitter: [0.85, 1.2],    // 随机浮动
    spawnDist: 900, scatter: 260,   // 跃迁点在母星背向中心一侧多远、散布半径
    maxShips: 40,
    credits: 1.0,           // 舰船之外再拨的资金 = 这支舰队造价 × credits（无间断模式同样适用）
    yard: true,             // 母星还在、设施没满时，在空设施位上立刻建好一座本家生产设施；不能建就把设施造价折进拨款
    checkEvery: 30,         // tick
  },

  // Lv6 终极武器（sim/systems/superweapon.js；各家武器见 data/superweapons.js，研发费用在势力的 research.superweapon，建筑造价在 data/facilities.js）
  superweapon: {
    slotDist: 620,          // 武器建筑离母星中心多远（背向战场中心一侧）
    charge: 45,             // 首次建成后免费充能的秒数
    recharge: 75,           // 之后每次充能的秒数：主要靠它控制开火频率
    chargeCost: 250,        // 之后每次充能的花费（用户 2026-12-11：降低花费，主要靠充能时间平衡）
    cooldown: 50,           // 开火后多少秒才能再充能
    aim: 5,                 // 瞄准：选定目标后多少秒才开火，顶部横幅与镜头在这段时间里先到（用户 2026-12-11）
    delay: 1.2,             // 打舰队：开火到命中的秒数（孢云、弹幕从这时开始逐跳、逐发）
    // 打舰队时按舰级扣最大船体的比例（再乘各家武器的 power），绕过护盾与装甲
    hit: { small: 1, medium: 0.8, large: 0.55, capital: 0.4, flagship: 0.25 },
    // 打基地：母星扣 hull 比例的船体、最低留 floor，护盾清零；母星 radius 内的轨道建筑（船坞、炮台、平台、武器建筑）全部摧毁（用户 2026-12-11）
    // worth：AI 拿打基地和打舰队比较时，把母星满额那一截折算成多少舰船价值
    base: { delay: 1.6, hull: 0.6, floor: 0.08, radius: 1300, worth: 1300 },
    // 默认 AI（ai/brains/default/superweapon.js）
    ai: {
      minRatio: 0.6, maxRatio: 1.8,   // 僵持：和最强对手的战力比在这个区间
      homeHp: 0.6,          // 母星船体不低于这个比例才算安稳
      buildReserve: 1.1,    // 存款 ≥ 建筑造价 × 这么多才开工
      chargeReserve: 1.15, chargeHomeHp: 0.3,   // 充能：存款 ≥ 充能花费 × 这么多；母星船体低于 chargeHomeHp 时先顾造船
      fleetMin: 650, fleetShare: 0.22,   // 打舰队的门槛：预估打掉的敌舰价值 ≥ max(fleetMin, 最强对手战力 × fleetShare)
      threatMul: 0.6,       // 家门口有敌情时门槛乘这个
      decayTime: 90, decayFloor: 0.5,   // 充满后等得越久门槛越低：decayTime 秒降到 decayFloor 倍
      holdMax: 30,          // 充满后等这么多秒还没有够分量的目标，就挑分量最大的打
      leaderBase: 1.3,      // 打最强对手的母星时估值乘这个：压住领先者
      baseNeed: 1.6,        // 打基地的门槛是打舰队门槛的这么多倍
      baseOver: 1.3,        // 且分量要比最好的打舰队落点高出这么多倍才选打基地（用户 2026-12-11：少打基地）
    },
  },

  // 导弹丢失目标后的再索敌
  missile: {
    seekRadius: 300,        // 只找这么近的
    seekCone: 0.9,          // 只找弹头朝向两侧这么多弧度以内的
    maxSeeks: 2,            // 最多找几次，找不到就直飞到自毁
  },

  // 攻占母星（被坍缩吞掉的不算）
  // 赏金在母星被舰队击毁的那一刻发放，与对方手里有没有钱无关：基础 + 对方科技等级 × perLevel + 对局分钟数 × perMinute。
  // 对方彻底覆灭时再缴获它剩下的存款（loot 比例）。
  conquest: { loot: 1, bounty: 380, perLevel: 100, perMinute: 30 },

  // 防御平台：母星出资建造，飞到平台轨道上的空位后锚定，此后只随轨道转动
  platforms: {
    unlock: [2, 4, 5],      // 三级平台分别在科技等级几解锁
    orbit: 950,             // 母星的平台轨道半径（在卫星与集结点之外）
    nodeOrbit: 260, nodeSlots: 2,   // 节点的平台轨道半径（在占领圈外）与位置数
    slots: 8,               // 轨道上的位置数
    spin: 0.02,             // 平台绕母星转动的角速度（弧度/秒）
    arrive: 30,             // 离空位多近算到位
  },

  // 流亡与复国：母星被舰队击毁后的翻盘窗口（见 sim/systems/exile.js）
  exile: {
    window: 40,             // 秒；这段时间内必须开始重新占领母星
    radius: 320,            // 占领范围：圈内只有自家舰船时进度才涨
    captureTime: 16,        // 单舰占满所需秒数；多舰加速，封顶 4 倍
    decay: 0.5,             // 圈内没有自家舰船时进度回落的速度（相对占领速度）
    reviveHp: 0.35,         // 复国后母星的船体比例
    tribute: 0.5,           // 复国时交给击毁者的存款比例
    maxRevivals: 1,         // 每个势力每局最多复国几次，免得没完没了
    maxRevivalsBySides: { 5: 0, 6: 0 },   // 五六方里复国会把淘汰链拖进决战，大混战一次陷落即出局
  },

  // 首波舰队在母星旁的集结点横排展开；spread 为相邻舰船的横向间距。
  deployment: { spread: 54 },

  stats: { sampleEvery: 150 },  // tick
};
