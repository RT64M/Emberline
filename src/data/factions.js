// 势力注册表。新增势力只需在这里加一条，并在 hulls / facilities / weapons 里补上它用到的条目。
// name / short / motto 等给人看的文字写成 { zh, en }（见 i18n/lang.js）。
// incomeMul / multiIncome：单挑和四方以上收入系数。三方取两者均值，各档 AI 和玩家共用。
// roster：[舰体, 基础排产权重]
// platforms：三级防御平台（data/facilities.js），解锁等级见 balance.platforms.unlock。
// nodeStructures：占领节点后把通用的节点建筑换成本势力的版本（见 sim/systems/nodes.js）；没写的沿用通用建筑。
// 研发节奏的意图（用户 2026-12-04 指定，只靠花费与时间实现）：开局先有一两波小型舰交火，中型舰约 70 秒登场并打上几波，
// 大型约 200 秒、主力约 350 秒、旗舰约 510 秒。
// research：各档位整档研发的 [费用, 秒数]，按 data/tiers.js 的顺序逐档解锁；第一档（小型）开局即有。
//   superweapon：旗舰之后的 Lv6 终极武器研发（不是舰船档位，见 sim/systems/research.js）；superweapon 指向 data/superweapons.js 的本家武器。
// doctrine：
//   waveValue / waveGrowth  集结到多少战力出征（及每分钟增长）
//   maxStrikes              同时在外的打击编队上限，越多越分兵
//   bias                    对四类目标的偏好
//   caution                 越大越要求优势兵力才肯打
//   breakAt                 编队剩余战力比例低于此值即撤
//   hullWeight              排产偏好倍率；仍由当前舰队构成和敌军克制关系一起决定
//   siegeStandoff           风筝舰围攻建筑时停船对准前向挂点
export const FACTIONS = {
  helios: { incomeMul: 0.96, multiIncome: 0.86,
    name: { zh: '赫利俄斯联合', en: 'Helios Union' }, short: { zh: '赫利俄斯', en: 'Helios' }, color: '#ffb23e', motto: { zh: '钢铁战列线', en: 'Line of steel' },
    home: 'helios_home', superweapon: 'helios', platforms: ['helios_platform1', 'helios_platform2', 'helios_platform3'], nodeStructures: { node_battery: 'helios_battery', node_citadel: 'helios_citadel' }, facility: 'helios_yard', facilities: 2, maxFacilities: 4,
    starter: [['helios_frigate', 2], ['helios_interceptor', 4]],
    roster: [['helios_interceptor', 1.0], ['helios_frigate', 1.6], ['helios_destroyer', 1.5], ['helios_cruiser', 1.5], ['helios_battleship', 1.2], ['helios_flagship', 3.15]],
    research: { medium: [100, 40], large: [275, 74], capital: [470, 64], flagship: [650, 90], superweapon: [950, 90] },
    doctrine: {
      waveValue: 460, waveGrowth: 95, maxStrikes: 2, multiExtraStrikes: 1,
      bias: { home: 1.25, facility: 0.95, node: 1.35, fleet: 1.35 },
      caution: 1.1, breakAt: 0.32,
      techBias: 1.3, techFloor: 0.25, capitalPatience: 2.1,
      hullWeight: { helios_interceptor: 0.3, helios_frigate: 1.4, helios_destroyer: 1.05, helios_cruiser: 1.2, helios_battleship: 1.75 },
      pdAdapt: { missileThreshold: 0.35, minPd: 1, rangeMatchFrac: 0.85, escortPdBonus: 1.65, longCapBonus: 1.5, shortCapPenalty: 0.4 },
      behaviorMap: { line: 'phalanx', orbit: 'escort' },
      // 单挑的战列舰遇到贴近艇群时用副炮距离站位，旗舰仍留在长程主炮线上。
      duelScreenGuns: { reachFrac: 0.94 },
      foothold: { share: 0.62, nearBias: 950, claimBonus: 1.35 },
      embargo: { reach: 3500, margin: 2, minRatio: 0.65, priority: 1.8 },
      lineEscort: { missileThreat: 0.35, share: 0.55, screenFrac: 0.28, launchFrac: 0.77 },
      expandGoal: { count: 3, after: 120, hold: 0.35, reserve: 1.08 },
      vanguard: { waveFrac: 0.42, multiCount: 2, nodeBonus: 2.35, multiNodeBonus: 3.0, multiFacMul: 1.2, fleetMul: 0.55, homeMul: 0.55, maxShare: 0.32, lineHomeBonus: 1.25, lineFleetBonus: 1.2 },
      defenseGuard: { senseRadius: 1950, threatScale: 1.25, homeGuardScale: 0.7, abortFinishHomeHp: 0.4, abortFinishThreat: 1.4 },
    },
  },
  veil: { incomeMul: 0.825, multiIncome: 0.96,
    // 保留六座开局孵化巢；收紧扩建上限而非把蜂群改成少量精英。
    name: { zh: '维尔蜂群', en: 'Veil Swarm' }, short: { zh: '维尔', en: 'Veil' }, color: '#c56bff', motto: { zh: '无尽的蜂潮', en: 'The endless swarm' },
    home: 'veil_home', superweapon: 'veil', platforms: ['veil_platform1', 'veil_platform2', 'veil_platform3'], nodeStructures: { node_battery: 'veil_battery', node_citadel: 'veil_citadel' }, facility: 'veil_hive', facilities: 6, maxFacilities: 8,
    starter: [['veil_drone', 6], ['veil_ravager', 1]],
    roster: [['veil_drone', 2.2], ['veil_stinger', 1.5], ['veil_ravager', 1.5], ['veil_brood', 1.0], ['veil_behemoth', 1.1], ['veil_flagship', 3.15]],
    // 孵化线会吃掉大量周转金；缩短筹款低谷，保留各档研发等待与蜂群扩张节奏。
    research: { medium: [80, 31], large: [160, 78], capital: [300, 68], flagship: [465, 81], superweapon: [950, 90] },
    doctrine: {
      waveValue: 360, waveGrowth: 90, maxStrikes: 2, multiExtraStrikes: 1,
      bias: { home: 1.05, facility: 1.85, node: 1.45, fleet: 1.1 },
      caution: 0.95, breakAt: 0.28,
      techBias: 0.85,
      hullWeight: { veil_drone: 1.1, veil_stinger: 1.8, veil_ravager: 1.65, veil_brood: 0.95, veil_behemoth: 1.15 },
      pdAdapt: { missileThreshold: 0.35, minPd: 1, rangeMatchFrac: 0.9, escortPdBonus: 1.6, longCapBonus: 1.1, shortCapPenalty: 0.4 },
      behaviorMap: { orbit: 'pounce', strafe: 'bombrun', kite: 'broodmother' },
      // 放飞的工蜂和刺蜂先离开护卫圈主动截击；追远后仍回母舰，避免无限追逐。
      // 越出 returnRadius 才回航、回到 rejoinRadius 以内才放开（中间是缓冲带，免得在圈边来回拉扯）；
      // 交战时的机动落点收在母舰 leash 以内；够不着目标或没有目标时在母舰 guardRadius 处盘旋护卫。
      hangarEscort: { returnRadius: 2800, rejoinRadius: 1700, leash: 2400, guardRadius: 240, followSpeed: 1.2, followLead: 0.6, sensorPad: 130 },
      finaleSwarm: { supportReach: 2600, supportBias: 1.8 },  // 多方决战让轻队与就近主力围同一支敌军，用数量而不是单舰硬拼。
      raidEconomy: { busy: 0.75, frontDock: 1.1, duplicate: 0.42, minCoverage: 0.8 },
      keepLines: { alertPatience: 0.8, interval: 3 },
      expandGoal: { count: 8, after: 140, hold: 0.15, reserve: 1.05 },
      vanguard: { waveFrac: 0.48, multiCount: 2, nodeBonus: 1.55, facMul: 1.6, multiNodeBonus: 2.2, multiFacMul: 1.2, fleetMul: 1.05, homeMul: 1.0, maxShare: 0.55, lineHomeBonus: 1.25, lineFleetBonus: 1.15 },
      defenseGuard: { senseRadius: 1900, threatScale: 1.2, homeGuardScale: 0.75, abortFinishHomeHp: 0.4, abortFinishThreat: 1.4, siegeStock: 9 },
    },
  },
  lumen: { incomeMul: 1, multiIncome: 0.85,
    name: { zh: '辉晶议会', en: 'Lumen Conclave' }, short: { zh: '辉晶', en: 'Lumen' }, color: '#49d6ff', motto: { zh: '光与壁垒', en: 'Light and bulwark' },
    home: 'lumen_home', superweapon: 'lumen', platforms: ['lumen_platform1', 'lumen_platform2', 'lumen_platform3'], nodeStructures: { node_battery: 'lumen_battery', node_citadel: 'lumen_citadel' }, facility: 'lumen_gate', facilities: 1, maxFacilities: 3,
    starter: [['lumen_sentinel', 2], ['lumen_wisp', 4]],
    roster: [['lumen_wisp', 0.9], ['lumen_sentinel', 1.6], ['lumen_templar', 1.6], ['lumen_archon', 1.2], ['lumen_flagship', 3.15]],
    research: { medium: [100, 40], large: [295, 80], capital: [470, 70], flagship: [700, 90], superweapon: [950, 90] },
    doctrine: {
      waveValue: 460, waveGrowth: 95, maxStrikes: 2, multiExtraStrikes: 1,
      bias: { home: 1.1, facility: 1.1, node: 1.35, fleet: 1.45 },
      caution: 1.15, breakAt: 0.32,
      techBias: 1.25, techFloor: 0.22, capitalPatience: 2.0,
      hullWeight: { lumen_wisp: 0.25, lumen_sentinel: 1.15, lumen_templar: 1.2, lumen_archon: 1.65 },
      behaviorMap: { line: 'aegis', orbit: 'spear' },
      column: { supportReach: 2450, supportShare: 0.5, supplyReach: 3000, protectedFront: 1.55, nearby: 1.25 },
      // 三方时精英舰更容易守住一条争地走廊；四方仍自由接战，避免漏掉第三路侧击。
      captureCohesion: { maxMatchSides: 3, rangeMul: 1.12, missileReach: 1000, recoverTime: 13 },
      // 两方时预判正在后撤的长程导弹舰，不让短射程光束跟着尾迹白追。
      duelBeamLead: { seconds: 1.4, missileReach: 1000 },
      convoy: { missileShare: 0.43, escortWeight: 1.72,
        routes: { interceptReach: 1550, chase: 0.28, minPressure: 0.62, yard: 1.5, ward: 1.32 } },
      shieldTactics: { startFrac: 0.16, readyFrac: 0.55, maxTime: 10, cooldown: 8, abortUnderFire: 4.5, hitGrace: 2.2, behindSquad: 280 },
      expandGoal: { count: 2, after: 110, hold: 0.45, reserve: 1.05 },
      vanguard: { waveFrac: 0.48, nodeBonus: 2.2, fleetMul: 0.7, homeMul: 0.65, maxShare: 0.3, lineHomeBonus: 1.2, lineFleetBonus: 1.15 },
      defenseGuard: { senseRadius: 1900, threatScale: 1.2, homeGuardScale: 0.75, abortFinishHomeHp: 0.4, abortFinishThreat: 1.4 },
    },
  },
  ash: { incomeMul: 1.05, multiIncome: 1.24,
    name: { zh: '灰烬流亡者', en: 'Ash Exiles' }, short: { zh: '灰烬', en: 'Ash' }, color: '#ff5d47', motto: { zh: '射程即真理', en: 'Range is truth' },
    home: 'ash_home', superweapon: 'ash', platforms: ['ash_platform1', 'ash_platform2', 'ash_platform3'], nodeStructures: { node_battery: 'ash_battery', node_citadel: 'ash_citadel' }, facility: 'ash_factory', facilities: 2, maxFacilities: 4,
    starter: [['ash_lancer', 2], ['ash_raider', 4]],
    roster: [['ash_raider', 1.1], ['ash_lancer', 1.8], ['ash_reaver', 1.3], ['ash_corsair', 1.2], ['ash_arsenal', 1.1], ['ash_flagship', 3.15]],
    // 灰烬通常在慢筹款时就被封锁；降低前两档筹款门槛，让巡洋舰能在决战前上场。
    research: { medium: [70, 29], large: [115, 60], capital: [235, 59], flagship: [520, 86], superweapon: [950, 90] },
    doctrine: {
      waveValue: 420, waveGrowth: 85, maxStrikes: 2, multiExtraStrikes: 0,   // 多方局里灰烬以远射高交换比滚雪球，不再额外多开一路攻击
      bias: { home: 1.2, facility: 1.25, node: 1.55, fleet: 1.15 },
      caution: 1.05, breakAt: 0.32,
      techBias: 0.72,
      hullWeight: { ash_raider: 0.14, ash_lancer: 1.6, ash_reaver: 1.55, ash_corsair: 1.15, ash_arsenal: 0.75 },
      siegeStandoff: true,
      behaviorMap: { kite: 'salvo' },
      keepLines: { alertPatience: 1.0, interval: 4 },
      mobileFactory: { advanceMul: 0.45, dangerRadius: 1500, minHp: 0.85, hitCooldown: 18, minStrengthRatio: 0.95, rearDist: 320 },
      expandGoal: { count: 3, after: 110, hold: 0.35, reserve: 1.08 },
      vanguard: { waveFrac: 0.42, multiCount: 1, nodeBonus: 2.35, fleetMul: 0.55, homeMul: 0.55, maxShare: 0.3, lineHomeBonus: 1.25, lineFleetBonus: 1.15 },
      defenseGuard: {
        senseRadius: 1950, threatScale: 1.25, homeGuardScale: 0.7,
        abortFinishHomeHp: 0.4, abortFinishThreat: 1.4,
      },
    },
  },
};

// 同一势力在一局里重复出现时（见 sim/world.js 的 identities）：
// 后来者依次改用这些备用色——它们与各势力本色、彼此之间都不重复，数量至少要有「一局最多几方 − 1」个；
// 名字后面按出场顺序加上这些编号。
export const SPARE_COLORS = ['#7dff9a', '#f4f4f8', '#5a8cff', '#ff8ad8', '#e2f04a', '#22c7a9'];
export const DUPLICATE_MARKS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
