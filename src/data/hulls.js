// 舰体注册表。
// strafe / reverse 可分别覆盖 balance.motion.byTier 中的侧推 / 倒推系数。
// tier：档位（small / medium / large / capital / flagship，见 data/tiers.js）；战斗体型 cls 与 flagship 由档位推出（data/index.js），不在这里写。
// hangar：{ hull, cap, interval, alt } 持续放出舰载机；alt：{ hull, chance } 每次放飞有 chance 的概率换成另一种（机库越大概率越高）；spill：{ hull, count } 在战斗中被击毁时一次放出的舰载机。
// behavior：机动风格，对应 sim/ai/brains/default/ship.js 的 BEHAVIORS 表。
// hunt：单舰自主找对手时的目标等级优先级。
// counters：排产用，表示这种舰对各等级敌人的克制程度。
// 研发按档位整档进行，费用见 data/factions.js 的 research；limit：同时在场（含在建）的数量上限（旗舰为 1）。
// 挂点 m(武器, x, y, 基准朝向, 射界半角)：坐标以舰体半径为 1，x 向前；射界 π 表示全向炮塔。
const PI = Math.PI;
const m = (w, x = 0, y = 0, base = 0, arc = PI) => ({ w, x, y, base, arc });

export const HULLS = {
  // ───────── 赫利俄斯联合：动能、厚甲、战列线 ─────────
  helios_interceptor: {
    name: { zh: '截击机', en: 'Interceptor' }, tier: 'small', cost: 25, build: 6, hp: 62, armor: 1, speed: 235, accel: 420, turn: 3.2, radius: 7,
    shape: 'dart', behavior: 'strafe', prefRange: 300, hunt: ['S', 'M', 'L', 'X'], counters: { S: 1.2, M: 0.2, L: 0 },
    mounts: [m('autocannon', 0.8, 0.3, 0, 0.5), m('autocannon', 0.8, -0.3, 0, 0.5)],
  },
  // 厚甲护卫多撑一轮才能让高射火力压住蜂群，而不是让主炮也克小艇。
  helios_frigate: {
    name: { zh: '护卫舰', en: 'Frigate' }, tier: 'medium', cost: 66, build: 13, hp: 360, armor: 6, speed: 122, accel: 110, turn: 1.3, radius: 16,
    shape: 'frigate', behavior: 'orbit', prefRange: 420, hunt: ['S', 'M', 'L', 'X'], counters: { S: 1.5, M: 0.5, L: 0.1 },
    mounts: [m('autocannon', 0.5, 0), m('autocannon', -0.4, 0), m('flak', 0, 0.5), m('flak', 0, -0.5)],
  },
  helios_destroyer: {
    name: { zh: '驱逐舰', en: 'Destroyer' }, tier: 'medium', cost: 125, build: 19, hp: 610, armor: 8, speed: 100, accel: 80, turn: 0.95, radius: 20,
    shape: 'destroyer', behavior: 'orbit', prefRange: 820, hunt: ['M', 'L', 'X', 'S'], counters: { S: 0.1, M: 1.3, L: 0.6 },
    mounts: [m('rail_light', 0.5, 0), m('rail_light', -0.3, 0), m('flak', -0.7, 0)],
  },
  helios_cruiser: {
    name: { zh: '巡洋舰', en: 'Cruiser' }, tier: 'large', cost: 250, build: 28, hp: 1430, armor: 10, speed: 78, accel: 50, turn: 0.55, radius: 30,
    shape: 'cruiser', behavior: 'line', prefRange: 850, hunt: ['M', 'L', 'X', 'S'], counters: { S: 0.4, M: 1.4, L: 0.8 },
    mounts: [m('rail_light', 0.6, 0), m('rail_light', 0.15, 0), m('rail_light', -0.6, 0), m('autocannon', 0, 0.45), m('autocannon', 0, -0.45), m('flak', -0.3, 0.4), m('flak', -0.3, -0.4)],
  },
  helios_battleship: {
    name: { zh: '战列舰', en: 'Battleship' }, tier: 'capital', cost: 500, build: 50, hp: 2600, armor: 13, speed: 58, accel: 30, turn: 0.32, radius: 46,
    shape: 'battleship', behavior: 'line', prefRange: 1150, hunt: ['L', 'X', 'M', 'S'], counters: { S: 0.2, M: 1.0, L: 1.5 },
    mounts: [m('rail_heavy', 0.55, 0), m('rail_heavy', 0.2, 0), m('rail_heavy', -0.55, 0), m('rail_light', -0.1, 0.4), m('rail_light', -0.1, -0.4),
      m('autocannon', 0.35, 0.35), m('autocannon', 0.35, -0.35), m('flak', -0.4, 0.4), m('flak', -0.4, -0.4), m('flak', 0.75, 0)],
  },

  // 四家的旗舰都缩短研发和施工，仍排在各自普通主力舰之后解锁。
  helios_flagship: {
    name: { zh: '旗舰', en: 'Flagship' }, tier: 'flagship', cost: 980, build: 67, hp: 4700, armor: 16, speed: 48, accel: 24, turn: 0.26, radius: 60, limit: 1,
    shape: 'dreadnought', behavior: 'line', prefRange: 1420, hunt: ['L', 'X', 'M', 'S'], counters: { S: 0.3, M: 1.0, L: 1.6 },
    mounts: [m('nova_cannon', 0.75, 0, 0, 0.7), m('rail_heavy', 0.3, 0.3), m('rail_heavy', 0.3, -0.3), m('rail_heavy', -0.1, 0.4), m('rail_heavy', -0.1, -0.4), m('rail_light', -0.4, 0.35), m('rail_light', -0.4, -0.35),
      m('autocannon', 0.5, 0.3), m('autocannon', 0.5, -0.3), m('flak', -0.1, 0.5), m('flak', -0.1, -0.5), m('flak', -0.7, 0.3), m('flak', -0.7, -0.3)],
  },

  // ───────── 维尔蜂群：数量、无人机、航母 ─────────
  veil_drone: {
    name: { zh: '工蜂', en: 'Worker' }, tier: 'small', cost: 12, build: 3.8, hp: 30, armor: 0, speed: 265, accel: 520, turn: 4.2, radius: 5,
    shape: 'drone', behavior: 'swarm', prefRange: 160, hunt: ['S', 'M', 'L', 'X'], counters: { S: 0.9, M: 0.5, L: 0.3 },
    mounts: [m('sting', 0.6, 0)],
  },
  veil_stinger: {
    name: { zh: '刺蜂轰炸机', en: 'Stinger Bomber' }, tier: 'small', cost: 30, build: 7.1, hp: 70, armor: 0, speed: 225, accel: 380, turn: 2.7, radius: 7,
    shape: 'bomber', behavior: 'strafe', prefRange: 380, hunt: ['L', 'X', 'M', 'S'], counters: { S: 0, M: 0.7, L: 1.6 },
    mounts: [m('acid_bomb', 0.3, 0, 0, 0.7), m('sting', 0.7, 0, 0, 0.4)],
  },
  veil_ravager: {
    name: { zh: '掠食者', en: 'Ravager' }, tier: 'medium', cost: 72, build: 11.5, hp: 500, armor: 3, shield: 140, speed: 142, accel: 150, turn: 1.6, radius: 17,
    shape: 'ravager', behavior: 'orbit', prefRange: 330, hunt: ['M', 'S', 'L', 'X'], counters: { S: 0.8, M: 1.2, L: 0.5 },
    mounts: [m('lash', 0.7, 0, 0, 1.3), m('sting', 0, 0.5), m('sting', 0, -0.5), m('spore_pd', -0.6, 0)],
  },
  // 舰载工蜂仍源源补充；降低单舰同时保有量，避免多艘巢母叠出无上限的屏幕密度。
  veil_brood: {
    name: { zh: '巢母', en: 'Broodmother' }, tier: 'large', cost: 250, build: 27, hp: 1820, armor: 6, shield: 220, speed: 66, accel: 36, turn: 0.45, radius: 36,
    shape: 'brood', behavior: 'kite', prefRange: 880, hunt: ['X', 'L', 'M', 'S'], counters: { S: 0.8, M: 0.8, L: 0.9 },
    // 蜂群唯一的远程火力：四门孢子臼炮在后排轰设施和大舰。小机库派出少量蜂翼截击，成规模放蜂仍是裂巢巨兽的事
    hangar: { hull: 'veil_drone', cap: 4, interval: 3, alt: { hull: 'veil_stinger', chance: 0.25 } },
    mounts: [m('spit', 0.6, 0.25), m('spit', 0.6, -0.25), m('spit', -0.1, 0.35), m('spit', -0.1, -0.35), m('spore_pd', 0.2, 0.6), m('spore_pd', 0.2, -0.6), m('spore_pd', -0.7, 0)],
  },

  // 主力档：蜂群唯一的重甲前锋，顶在最前面撕开战列线，给蜂潮开路；慢一点、贵一点，但贴脸火力最猛。
  // 活体巢舰：自身火力很弱，靠源源不断放出的工蜂作战；被击毁时腹中的蜂群一涌而出。
  // 维尔仍然没有能硬顶战列线的大船——它把造价换成了更多的数量。
  veil_behemoth: {
    name: { zh: '裂巢巨兽', en: 'Hive Behemoth' }, tier: 'capital', cost: 420, build: 39, hp: 2780, armor: 4, shield: 250, speed: 70, accel: 38, turn: 0.45, radius: 44,
    shape: 'behemoth', behavior: 'kite', prefRange: 700, hunt: ['X', 'L', 'M', 'S'], counters: { S: 0.9, M: 0.8, L: 0.7 },
    hangar: { hull: 'veil_drone', cap: 12, interval: 1.6, alt: { hull: 'veil_stinger', chance: 0.35 } },
    spill: { hull: 'veil_drone', count: 14 },
    mounts: [m('spit', 0.6, 0), m('lash', 0.3, 0, 0, 1.4), m('spore_pd', 0, 0.5), m('spore_pd', 0, -0.5), m('spore_pd', -0.7, 0)],
  },


  veil_flagship: {
    name: { zh: '蜂后', en: 'Hive Queen' }, tier: 'flagship', cost: 880, build: 64, hp: 4900, armor: 8, shield: 850, speed: 54, accel: 28, turn: 0.34, radius: 56, limit: 1,
    shape: 'queen', behavior: 'kite', prefRange: 860, hunt: ['L', 'X', 'M', 'S'], counters: { S: 0.6, M: 1.0, L: 1.5 },
    // 最大的机库：以工蜂为主，轰炸机的比例最高（平均约六架，与原先纯轰炸机的六架相当）
    hangar: { hull: 'veil_drone', cap: 14, interval: 1.8, alt: { hull: 'veil_stinger', chance: 0.45 } },
    mounts: [m('devour_beam', 0.7, 0, 0, 1.2), m('spit', 0.1, 0.4), m('spit', 0.1, -0.4), m('sting', 0.5, 0.4), m('sting', 0.5, -0.4),
      m('spore_pd', -0.2, 0.55), m('spore_pd', -0.2, -0.55), m('spore_pd', -0.75, 0.2), m('spore_pd', -0.75, -0.2)],
  },

  // ───────── 辉晶议会：光束、护盾、精英 ─────────
  lumen_wisp: {
    name: { zh: '流萤', en: 'Wisp' }, tier: 'small', cost: 33, build: 7.5, hp: 40, armor: 0, shield: 70, shieldRegen: 0.1, speed: 245, accel: 460, turn: 3.6, radius: 6,
    shape: 'wisp', behavior: 'swarm', prefRange: 220, hunt: ['S', 'M', 'L', 'X'], counters: { S: 1.3, M: 0.4, L: 0.1 },
    mounts: [m('prism_s', 0.5, 0)],
  },
  // 略多的护盾给短射程光束舰更多穿过导弹带的机会。
  lumen_sentinel: {
    name: { zh: '守望者', en: 'Sentinel' }, tier: 'medium', cost: 95, build: 16, hp: 340, armor: 3, shield: 355, shieldRegen: 0.07, speed: 126, accel: 120, turn: 1.4, radius: 17,
    shape: 'sentinel', behavior: 'orbit', prefRange: 430, shieldRetreat: 0.06, hunt: ['M', 'S', 'L', 'X'], counters: { S: 1.0, M: 1.1, L: 0.4 },
    mounts: [m('prism', 0.5, 0), m('prism', -0.4, 0), m('point_laser', 0, 0)],
  },
  lumen_templar: {
    name: { zh: '圣堂', en: 'Templar' }, tier: 'large', cost: 220, build: 29, hp: 830, armor: 6, shield: 740, shieldRegen: 0.052, speed: 92, accel: 60, turn: 0.75, radius: 27,
    shape: 'templar', behavior: 'orbit', prefRange: 715, shieldRetreat: 0.05, hunt: ['L', 'M', 'X', 'S'], counters: { S: 0.3, M: 1.0, L: 1.3 },
    mounts: [m('lance', 0.6, 0, 0, 1.2), m('prism', 0, 0.45), m('prism', 0, -0.45), m('point_laser', -0.6, 0)],
  },
  lumen_archon: {
    name: { zh: '执政官', en: 'Archon' }, tier: 'capital', cost: 475, build: 50, hp: 1880, armor: 9, shield: 1690, shieldRegen: 0.048, speed: 64, accel: 34, turn: 0.4, radius: 44,
    shape: 'archon', behavior: 'line', prefRange: 745, shieldRetreat: 0.04, hunt: ['L', 'X', 'M', 'S'], counters: { S: 0.4, M: 1.0, L: 1.5 },
    mounts: [m('lance', 0.65, 0, 0, 1.4), m('lance', 0.1, 0.4, 0.5, 1.6), m('lance', 0.1, -0.4, -0.5, 1.6), m('prism', -0.2, 0.5), m('prism', -0.2, -0.5), m('prism', -0.7, 0),
      m('point_laser', 0.4, 0.3), m('point_laser', 0.4, -0.3)],
  },

  lumen_flagship: {
    name: { zh: '至高晶柱', en: 'High Pillar' }, tier: 'flagship', cost: 980, build: 70, hp: 2900, armor: 10, shield: 3200, shieldRegen: 0.045, speed: 50, accel: 26, turn: 0.3, radius: 58, limit: 1,
    shape: 'spire', behavior: 'line', prefRange: 1050, shieldRetreat: 0.03, hunt: ['L', 'X', 'M', 'S'], counters: { S: 0.4, M: 1.0, L: 1.6 },
    mounts: [m('sun_lance', 0.8, 0, 0, 1.0), m('lance', 0.3, 0.4, 0.5, 1.6), m('lance', 0.3, -0.4, -0.5, 1.6), m('lance', -0.1, 0.45, 0.9, 1.8), m('lance', -0.1, -0.45, -0.9, 1.8), m('prism', -0.2, 0.5), m('prism', -0.2, -0.5), m('prism', 0.45, 0.3), m('prism', 0.45, -0.3),
      m('point_laser', -0.6, 0.3), m('point_laser', -0.6, -0.3), m('point_laser', 0, 0)],
  },

  // ───────── 灰烬流亡者：导弹、鱼雷、风筝 ─────────
  ash_raider: {
    name: { zh: '突击艇', en: 'Gunboat' }, tier: 'small', cost: 28, build: 5.3, hp: 88, armor: 1, speed: 250, accel: 430, turn: 3.0, radius: 7,
    shape: 'raider', behavior: 'strafe', prefRange: 340, hunt: ['M', 'S', 'L', 'X'], counters: { S: 0.7, M: 0.8, L: 0.5 },
    mounts: [m('autocannon', 0.8, 0, 0, 0.3), m('rocket', 0.2, 0, 0, 0.5)],
  },
  // 给脆船留一点转身脱离的余地，仍保持原本的作战距离。
  ash_lancer: {
    // 保持导弹队拉开距离的本领，仍会被蜂群主力追上，近身后不靠装甲硬顶。
    name: { zh: '导弹艇', en: 'Missile Boat' }, tier: 'medium', cost: 80, build: 12, hp: 407, armor: 3, speed: 139, accel: 130, turn: 1.4, radius: 15,
    shape: 'lancer', behavior: 'kite', prefRange: 1015, hunt: ['M', 'S', 'L', 'X'], counters: { S: 0.9, M: 1.3, L: 0.5 },
    mounts: [m('swarm_missile', 0.2, 0.4), m('swarm_missile', 0.2, -0.4), m('chaingun', -0.5, 0)],
  },
  ash_reaver: {
    name: { zh: '鱼雷舰', en: 'Torpedo Ship' }, tier: 'medium', cost: 136, build: 20, hp: 480, armor: 5, speed: 120, accel: 90, turn: 1.0, radius: 20,
    shape: 'reaver', behavior: 'kite', prefRange: 1230, hunt: ['L', 'X', 'M', 'S'], counters: { S: 0, M: 0.3, L: 1.8 },
    mounts: [m('torpedo', 0.6, 0.3, 0, 1.0), m('torpedo', 0.6, -0.3, 0, 1.0), m('autocannon', -0.2, 0), m('chaingun', -0.7, 0)],
  },
  // 大型档：给脆皮导弹舰队撑伞的护航舰，链炮拦导弹、打贴上来的小艇，自己也带一轮蜂群导弹。
  // 高速导弹巡洋舰：大型舰里唯一跟得上风筝阵型的，火力全在射程上；皮薄、近防只有一门，被贴上就完。
  ash_corsair: {
    // 让风筝阵列买得到首艘巡洋舰；不靠加甲来弥补贴身时的短板。
    name: { zh: '巡洋舰', en: 'Cruiser' }, tier: 'large', cost: 200, build: 23, hp: 1230, armor: 4, speed: 124, accel: 110, turn: 1.0, radius: 26,
    shape: 'corsair', behavior: 'kite', prefRange: 1050, hunt: ['M', 'L', 'S', 'X'], counters: { S: 0.8, M: 1.3, L: 0.8 },
    mounts: [m('swarm_missile', 0.4, 0.35), m('swarm_missile', 0.4, -0.35), m('swarm_missile', -0.3, 0.4), m('swarm_missile', -0.3, -0.4),
      m('torpedo', 0.8, 0, 0, 1.0), m('chaingun', -0.7, 0)],
  },

  ash_arsenal: {
    // 让已解锁的饱和平台有机会下线，不改变它转慢、被贴近难脱身的弱点。
    name: { zh: '军火库舰', en: 'Arsenal Ship' }, tier: 'capital', cost: 355, build: 37, hp: 2180, armor: 8, speed: 60, accel: 32, turn: 0.38, radius: 42,
    shape: 'arsenal', behavior: 'kite', prefRange: 900, hunt: ['L', 'M', 'X', 'S'], counters: { S: 0.7, M: 1.2, L: 1.2 },
    // 八组蜂群导弹一次齐射 32 枚，是全场唯一能凭数量压垮近防网的单舰；比大型的逐风巡洋舰多的就是这个「量」
    mounts: [m('swarm_missile', 0.6, 0.35), m('swarm_missile', 0.6, -0.35), m('swarm_missile', 0.2, 0.45), m('swarm_missile', 0.2, -0.45),
      m('swarm_missile', -0.2, 0.45), m('swarm_missile', -0.2, -0.45), m('swarm_missile', -0.6, 0.4), m('swarm_missile', -0.6, -0.4),
      m('torpedo', 0.85, 0, 0, 1.0), m('torpedo', 0, 0, 0, 1.0), m('chaingun', 0.4, 0), m('chaingun', -0.4, 0), m('chaingun', -0.85, 0)],
  },
  ash_flagship: {
    name: { zh: '旗舰', en: 'Flagship' }, tier: 'flagship', cost: 900, build: 66, hp: 3600, armor: 10, speed: 50, accel: 26, turn: 0.3, radius: 56, limit: 1,
    shape: 'herald', behavior: 'kite', prefRange: 1420, hunt: ['X', 'L', 'M', 'S'], counters: { S: 0.5, M: 1.0, L: 1.6 },
    mounts: [m('doom_torpedo', 0.85, 0, 0, 1.0), m('torpedo', 0.4, 0.35, 0, 1.0), m('torpedo', 0.4, -0.35, 0, 1.0), m('swarm_missile', 0, 0.45), m('swarm_missile', 0, -0.45), m('swarm_missile', -0.5, 0.4), m('swarm_missile', -0.5, -0.4),
      m('chaingun', 0.6, 0.2), m('chaingun', 0.6, -0.2), m('chaingun', -0.8, 0.2), m('chaingun', -0.8, -0.2)],
  },

  // ───────── 入侵者「深渊军团」（外敌入侵，见 data/endgames.js）：异次元恶魔，能量体外罩碎裂的焦黑装甲 ─────────
  // 不属于任何参战势力，不进菜单；score：击毁一艘的得分，按各家对它造成的伤害比例分摊。
  // 舰船自己不带护盾：护盾由渊锚、深渊之主与入侵建筑向外扩散成力场（field，见 sim/systems/fields.js）。
  // 武器只有能量电弧与引力：小舰单体电弧，中舰连锁电弧，大舰引力井，母舰奇点坍缩（data/weapons.js 的「深渊」一节）。
  void_mite: {
    name: { zh: '魔仆', en: 'Imp' }, tier: 'small', cost: 22, build: 6, hp: 80, armor: 1, speed: 245, accel: 480, turn: 4.0, radius: 6, score: 1,
    shape: 'imp', behavior: 'swarm', prefRange: 200, hunt: ['S', 'M', 'L', 'X'], counters: { S: 1, M: 0.5, L: 0.3 },
    mounts: [m('fel_arc', 0.6, 0)],
  },
  void_stalker: {
    name: { zh: '怨灵', en: 'Wraith' }, tier: 'medium', cost: 115, build: 16, hp: 760, armor: 5, speed: 132, accel: 140, turn: 1.5, radius: 18, score: 3,
    shape: 'wraith', behavior: 'orbit', prefRange: 360, hunt: ['M', 'S', 'L', 'X'], counters: { S: 1.1, M: 1.1, L: 0.6 },
    mounts: [m('chain_arc', 0.7, 0, 0, 1.3), m('fel_arc', -0.1, 0.5), m('fel_arc', -0.1, -0.5)],
  },
  void_maw: {
    name: { zh: '渊锚', en: 'Gravemaw' }, tier: 'large', cost: 330, build: 34, hp: 2300, armor: 8, speed: 74, accel: 40, turn: 0.5, radius: 40, score: 8,
    shape: 'gravemaw', behavior: 'kite', prefRange: 760, hunt: ['L', 'M', 'X', 'S'], counters: { S: 0.8, M: 1.1, L: 1.0 },
    field: { radius: 420, hp: 900, regen: 0.06, delay: 4, restore: 0.4 },
    mounts: [m('grav_well', 0.55, 0.3), m('grav_well', 0.55, -0.3), m('arc_pd', -0.1, 0.55), m('arc_pd', -0.1, -0.55)],
  },
  void_mothership: {
    name: { zh: '深渊之主', en: 'Archfiend' }, tier: 'flagship', cost: 1500, hp: 13000, armor: 14, speed: 46, accel: 22, turn: 0.28, radius: 72, score: 30,
    shape: 'archfiend', behavior: 'kite', prefRange: 900, hunt: ['X', 'L', 'M', 'S'], counters: { S: 0.8, M: 1.0, L: 1.5 },
    field: { radius: 760, hp: 6000, regen: 0.03, delay: 5, restore: 0.35 },
    hangar: { hull: 'void_mite', cap: 16, interval: 1.6 },
    mounts: [m('singularity', 0.75, 0, 0, 1.0), m('chain_arc', 0.3, 0.45), m('chain_arc', 0.3, -0.45), m('grav_well', 0, 0.55), m('grav_well', 0, -0.55),
      m('arc_pd', -0.3, 0.6), m('arc_pd', -0.3, -0.6), m('arc_pd', -0.8, 0.25), m('arc_pd', -0.8, -0.25)],
  },
};
