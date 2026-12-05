// 设施注册表：母星与生产设施。它们和舰船一样是战场上的单位（cls 为 X）。
// prod.slots：船台，坐标以设施半径为 1；prod.rate：建造速度倍率。
// cost / build：重建或扩建的造价与工期。speed > 0 的设施会移动（工厂舰）。
const PI = Math.PI;
const m = (w, x = 0, y = 0, base = 0, arc = PI) => ({ w, x, y, base, arc });
const ring = (w, n, r) => Array.from({ length: n }, (_, i) => m(w, Math.cos(i / n * 2 * PI) * r, Math.sin(i / n * 2 * PI) * r));

const home = (name, mounts) => ({
  name, cls: 'X', isHome: true, hp: 20000, armor: 11, shield: 3000, shieldRegen: 0.03, speed: 0, turn: 0, radius: 120,
  shape: 'planet', mounts,
});

// 节点炮台。scale 1 是普通哨戒炮台，2 是中心要塞；opt 里的 hp / shield 是相对倍率，用来体现各势力的防护风格。
// 要塞（scale 2）的武器翻倍，但船体与护盾只多这么多：否则根本拔不掉
const FORT_BULK = 0.4;
const fort = (name, scale, mounts, opt = {}) => ({
  name, cls: 'X', nodeStructure: true, build: 14 * scale, hp: Math.round(2800 * (1 + FORT_BULK * (scale - 1)) * (opt.hp || 1)), armor: opt.armor ?? 10,
  shield: Math.round(600 * (1 + FORT_BULK * (scale - 1)) * (opt.shield || 1)), speed: 0, turn: 0, radius: 44 + 12 * (scale - 1), shape: 'battery', mounts,
});

// 防御平台。lvl 1–3 对应三级；造价、船体、体积按等级取，opt 里的 hp / shield 是相对倍率。
// 平台自己能飞（speed），到位后由 sim/systems/platforms.js 锚定在轨道上。
const PLAT = { cost: [140, 280, 460], hp: [1500, 3000, 5200], shield: [0, 300, 700], radius: [26, 34, 44] };
const platform = (name, lvl, mounts, opt = {}) => ({
  name, cls: 'X', platform: lvl, cost: PLAT.cost[lvl - 1], hp: Math.round(PLAT.hp[lvl - 1] * (opt.hp || 1)), armor: opt.armor ?? 8,
  shield: Math.round((PLAT.shield[lvl - 1] + (opt.shieldBase || 0) * lvl) * (opt.shield || 1)), speed: 70, accel: 40, turn: 0.7, radius: PLAT.radius[lvl - 1],
  shape: 'platform', mounts,
});

export const FACILITIES = {
  helios_home: home('赫利俄斯主星', [...ring('rail_light', 4, 0.85), ...ring('flak', 4, 0.6)]),
  veil_home: home('维尔母巢', [...ring('spit', 4, 0.85), ...ring('spore_pd', 5, 0.6)]),
  lumen_home: home('辉晶圣所', [...ring('lance', 2, 0.85), ...ring('prism', 4, 0.7), ...ring('point_laser', 3, 0.5)]),
  ash_home: home('灰烬锚地', [...ring('swarm_missile', 3, 0.85), ...ring('chaingun', 5, 0.6)]),

  // 大船坞略提速以免战列线总在补员，不增加并行槽位。
  helios_yard: {
    name: '轨道船坞', cls: 'X', cost: 210, build: 40, hp: 2300, armor: 10, speed: 0, turn: 0, radius: 62, shape: 'yard',
    prod: { rate: 1.04, slots: [{ x: 0, y: -0.42 }, { x: 0, y: 0.42 }] },
    mounts: [m('flak', 0.8, 0), m('flak', -0.8, 0)],
  },
  // 孵化巢依旧多线生产，但单槽出兵率不再额外放大蜂群后期数量。
  veil_hive: {
    name: '孵化巢', cls: 'X', cost: 76, build: 18, hp: 620, armor: 3, speed: 0, turn: 0, radius: 30, shape: 'hive',
    prod: { rate: 0.91, slots: [{ x: 0, y: 0 }] },
    mounts: [m('spore_pd', 0, 0)],
  },
  lumen_gate: {
    name: '星门', cls: 'X', cost: 285, build: 46, hp: 1900, armor: 6, shield: 1900, shieldRegen: 0.04, speed: 0, turn: 0, radius: 72, shape: 'gate',
    prod: { rate: 1.82, slots: [{ x: 0, y: -0.3 }, { x: 0, y: 0.3 }] },
    mounts: [m('point_laser', 0.9, 0), m('point_laser', -0.9, 0)],
  },
  ash_factory: {
    name: '工厂舰', cls: 'X', cost: 220, build: 40, hp: 1800, armor: 8, speed: 34, accel: 14, turn: 0.25, radius: 52, shape: 'factory',
    prod: { rate: 1, slots: [{ x: 0.1, y: -0.4 }, { x: 0.1, y: 0.4 }] },
    mounts: [m('chaingun', 0.8, 0), m('chaingun', -0.8, 0)],
    mobile: { advance: 0.3 },   // 沿「母星 → 战场中心」方向前推的比例
  },

  // ── 防御平台：每个势力三级，武器沿用本势力的风格，带防空 ──
  helios_platform1: platform('哨戒平台', 1, [m('rail_light', 0.5, 0), m('rail_light', -0.5, 0), m('flak', 0, 0.6), m('flak', 0, -0.6)], { armor: 10 }),
  helios_platform2: platform('炮击平台', 2, [m('rail_heavy', 0, 0), m('rail_light', 0.6, 0), m('rail_light', -0.6, 0), ...ring('flak', 3, 0.75)], { armor: 12 }),
  helios_platform3: platform('壁垒平台', 3, [...ring('rail_heavy', 3, 0.4), ...ring('rail_light', 3, 0.7), ...ring('flak', 4, 0.9)], { armor: 14 }),
  veil_platform1: platform('孢囊浮巢', 1, [m('spit', 0.5, 0), m('spit', -0.5, 0), m('spore_pd', 0, 0.6), m('spore_pd', 0, -0.6)], { armor: 4, hp: 1.15 }),
  veil_platform2: platform('酸蚀浮巢', 2, [...ring('spit', 3, 0.4), m('lash', 0.7, 0), m('lash', -0.7, 0), ...ring('spore_pd', 3, 0.8)], { armor: 5, hp: 1.15 }),
  veil_platform3: platform('噬界浮巢', 3, [...ring('spit', 5, 0.45), ...ring('lash', 3, 0.75), ...ring('spore_pd', 4, 0.9)], { armor: 6, hp: 1.15 }),
  lumen_platform1: platform('折光浮标', 1, [m('prism', 0.5, 0), m('prism', -0.5, 0), m('point_laser', 0, 0.6), m('point_laser', 0, -0.6)], { armor: 6, hp: 0.65, shieldBase: 700 }),
  lumen_platform2: platform('晶矛浮标', 2, [m('lance', 0, 0), ...ring('prism', 3, 0.6), m('point_laser', 0, 0.85), m('point_laser', 0, -0.85)], { armor: 6, hp: 0.65, shieldBase: 700 }),
  lumen_platform3: platform('圣辉浮标', 3, [...ring('lance', 3, 0.4), ...ring('prism', 4, 0.7), ...ring('point_laser', 3, 0.9)], { armor: 7, hp: 0.65, shieldBase: 700 }),
  ash_platform1: platform('导弹浮台', 1, [m('swarm_missile', 0.5, 0), m('swarm_missile', -0.5, 0), m('chaingun', 0, 0.6), m('chaingun', 0, -0.6)], { armor: 6, hp: 0.9 }),
  ash_platform2: platform('鱼雷浮台', 2, [m('torpedo', 0, 0), ...ring('swarm_missile', 3, 0.6), ...ring('chaingun', 3, 0.85)], { armor: 7, hp: 0.9 }),
  ash_platform3: platform('焚天浮台', 3, [...ring('torpedo', 3, 0.4), ...ring('swarm_missile', 4, 0.7), ...ring('chaingun', 4, 0.9)], { armor: 8, hp: 0.9 }),

  // ── 节点建筑：不属于任何势力的科技，谁占领节点谁用 ──
  // 前沿船台仍提供额外产线，但抢到第一座不应让领先方长期甩开。
  node_dock: {
    name: '前沿船台', cls: 'X', nodeStructure: true, build: 12, hp: 2000, armor: 6, speed: 0, turn: 0, radius: 46, shape: 'yard',
    prod: { rate: 1.06, slots: [{ x: 0, y: 0 }] },
    mounts: [m('flak', 0.8, 0)],
  },
  // 通用炮台只作兜底：正常情况下由占领方的 nodeStructures 换成下面的势力版本
  node_battery: fort('哨戒炮台', 1, [m('rail_heavy', 0, 0), m('rail_light', 0.5, 0.3), m('rail_light', -0.5, -0.3)]),
  node_citadel: fort('星域要塞', 2, [m('rail_heavy', 0.3, 0), m('rail_heavy', -0.3, 0), ...ring('rail_light', 4, 0.6)]),

  // ── 势力炮台：谁占领，炮台就是谁的风格。只有对舰火力，不带防空：否则等于白送占领者一道反蜂群、反导弹的防线 ──
  helios_battery: fort('轨道炮垒', 1, [m('rail_heavy', 0.3, 0), m('rail_heavy', -0.3, 0), ...ring('rail_light', 3, 0.6), ...ring('autocannon', 3, 0.85)], { armor: 14 }),
  veil_battery: fort('孢子塔', 1, [...ring('spit', 4, 0.5), ...ring('lash', 3, 0.8), ...ring('sting', 4, 0.9)], { armor: 6, hp: 1.2 }),
  lumen_battery: fort('棱镜塔', 1, [...ring('lance', 3, 0.4), ...ring('prism', 4, 0.7)], { armor: 7, hp: 0.7, shield: 4 }),
  ash_battery: fort('导弹阵地', 1, [m('torpedo', 0.3, 0), m('torpedo', -0.3, 0), ...ring('swarm_missile', 4, 0.65)], { armor: 8, hp: 0.9 }),
  // 中心要塞：同一套风格，规模翻倍
  helios_citadel: fort('天垒要塞', 2, [...ring('rail_heavy', 4, 0.45), ...ring('rail_light', 4, 0.7), ...ring('autocannon', 4, 0.9)], { armor: 14 }),
  veil_citadel: fort('巢心尖塔', 2, [...ring('spit', 6, 0.5), ...ring('lash', 5, 0.8), ...ring('sting', 6, 0.9)], { armor: 6, hp: 1.2 }),
  lumen_citadel: fort('聚光圣塔', 2, [...ring('lance', 5, 0.45), ...ring('prism', 6, 0.75)], { armor: 7, hp: 0.7, shield: 4 }),
  ash_citadel: fort('末日阵列', 2, [...ring('torpedo', 4, 0.45), ...ring('swarm_missile', 6, 0.75)], { armor: 8, hp: 0.9 }),

  // 中心星港：两条船台的大型前沿船台
  node_yard: {
    name: '中央星港', cls: 'X', nodeStructure: true, build: 16, hp: 3600, armor: 8, speed: 0, turn: 0, radius: 60, shape: 'yard',
    prod: { rate: 1.15, slots: [{ x: 0, y: -0.4 }, { x: 0, y: 0.4 }] },
    mounts: [m('flak', 0.8, 0), m('flak', -0.8, 0)],
  },
};
