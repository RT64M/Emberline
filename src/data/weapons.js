// 武器注册表。
// kind：shell 直射炮弹（可躲）｜missile 制导弹（有血量，可被拦截）｜beam 光束（即时）｜pd 近防（即时判定，能打导弹）
// targets：可攻击的目标等级，按优先级排序。S 小艇 / M 中型 / L 主力 / X 建筑 / P 导弹
// overload：导弹的横向过载上限，实际转向速率 = min(turnRate, overload / 当前速度)
// turn：炮塔转速（弧度/秒）；pierce：穿甲；shieldMul：对护盾的伤害倍率
export const WEAPONS = {
  // ── 动能（赫利俄斯）──
  rail_heavy: { name: { zh: '重型轨道炮', en: 'Heavy Railgun' }, kind: 'shell', range: 1500, cd: 4.9, dmg: 165, speed: 1000, spread: 0.01, turn: 0.8, targets: ['L', 'X', 'M'], pierce: 40, size: 4 },
  rail_light: { name: { zh: '轨道炮', en: 'Railgun' }, kind: 'shell', range: 1050, cd: 2.4, dmg: 50, speed: 900, spread: 0.02, turn: 1.3, targets: ['M', 'L', 'X'], pierce: 16, size: 2.6 },
  autocannon: { name: { zh: '机炮', en: 'Autocannon' }, kind: 'shell', range: 600, cd: 0.38, dmg: 9, speed: 1050, spread: 0.045, turn: 3.6, targets: ['S', 'M', 'L', 'X'], pierce: 1, size: 1.4 },
  // 高射提早接住小艇，但降低对导弹的命中率，保留灰烬的饱和窗口。
  flak: { name: { zh: '高射炮', en: 'Flak Gun' }, kind: 'pd', range: 490, cd: 0.3, dmg: 9, acc: 0.27, accShip: 0.55, turn: 7, targets: ['P', 'S'] },

  // ── 生物（维尔蜂群）──
  sting: { name: { zh: '螫针', en: 'Stinger' }, kind: 'shell', range: 360, cd: 0.3, dmg: 7.5, speed: 1100, spread: 0.06, turn: 5, targets: ['S', 'M', 'L', 'X'], pierce: 3, size: 1.1 },
  // 酸蚀弹专门威胁精英护盾舰，给蜂潮保留对光束壁垒的反制，不增加机库容量。
  acid_bomb: { name: { zh: '酸蚀弹', en: 'Acid Bomb' }, kind: 'missile', range: 460, cd: 5, dmg: 120, speed: 400, accel: 500, hp: 17, turnRate: 1.6, overload: 520, life: 3.2, targets: ['L', 'X', 'M'], pierce: 25, shieldMul: 1.25, size: 2.8 },
  lash: { name: { zh: '裂解束', en: 'Lash Beam' }, kind: 'beam', range: 400, cd: 1.5, dmg: 60, turn: 2.2, targets: ['M', 'L', 'S', 'X'], pierce: 10, width: 2.5 },
  spit: { name: { zh: '孢子臼炮', en: 'Spore Mortar' }, kind: 'shell', range: 950, cd: 3.1, dmg: 70, speed: 620, spread: 0.03, turn: 1.2, targets: ['X', 'L', 'M'], pierce: 12, size: 3 },
  spore_pd: { name: { zh: '拦截孢囊', en: 'Spore PD' }, kind: 'pd', range: 360, cd: 0.4, dmg: 7, acc: 0.34, accShip: 0.4, turn: 7, targets: ['P', 'S'] },

  // ── 能量（辉晶议会）──
  lance: { name: { zh: '晶矛', en: 'Crystal Lance' }, kind: 'beam', range: 885, cd: 3.2, dmg: 152, turn: 0.9, targets: ['L', 'X', 'M'], pierce: 30, width: 4.5 },
  prism: { name: { zh: '棱镜炮', en: 'Prism Cannon' }, kind: 'beam', range: 560, cd: 0.9, dmg: 20, turn: 3, targets: ['M', 'S', 'L', 'X'], pierce: 5, width: 1.8 },
  prism_s: { name: { zh: '微型棱镜', en: 'Micro Prism' }, kind: 'beam', range: 320, cd: 0.65, dmg: 10, turn: 5, targets: ['S', 'M', 'L', 'X'], pierce: 3, width: 1.2 },
  point_laser: { name: { zh: '点防激光', en: 'PD Laser' }, kind: 'pd', range: 425, cd: 0.48, dmg: 9, acc: 0.79, accShip: 0.62, turn: 9, targets: ['P', 'S'], laser: true },

  // ── 导弹（灰烬流亡者）──
  // 缩短一轮内的发射间隔，让集束齐射有机会压过近防，仍保留单枚可以被一发拦截的弱点。
  swarm_missile: { name: { zh: '蜂群导弹', en: 'Swarm Missiles' }, kind: 'missile', range: 1120, cd: 6.5, burst: 4, burstGap: 0.115, dmg: 24, speed: 430, accel: 380, hp: 8, turnRate: 2.6, overload: 700, life: 4.6, targets: ['M', 'S', 'L', 'X'], pierce: 6, size: 1.8 },
  torpedo: { name: { zh: '重型鱼雷', en: 'Heavy Torpedo' }, kind: 'missile', range: 1460, cd: 10.5, dmg: 250, speed: 250, accel: 120, hp: 31, turnRate: 0.75, overload: 150, life: 9, blast: 70, targets: ['L', 'X'], pierce: 45, size: 4 },
  rocket: { name: { zh: '火箭巢', en: 'Rocket Pod' }, kind: 'shell', range: 480, cd: 4.2, burst: 3, burstGap: 0.12, dmg: 26, speed: 640, spread: 0.07, turn: 3, targets: ['M', 'L', 'X'], pierce: 10, size: 1.8 },
  chaingun: { name: { zh: '链炮', en: 'Chaingun' }, kind: 'pd', range: 400, cd: 0.28, dmg: 7, acc: 0.36, accShip: 0.65, turn: 7, targets: ['P', 'S'] },

  // ── 深渊（外敌入侵的入侵者，见 data/endgames.js）：能量电弧与引力 ──
  // arc：电弧（画面画成折线闪电）；conductor：打在被引力缠绕的敌舰（导体）上的伤害倍率
  // chain：命中后跳向附近的敌人，jumps 跳、每跳 range 内、伤害乘 falloff；conductor.range / extra 见 sim/systems/weapons.js 的 chain
  // well：落点张开引力场（sim/systems/gravity.js），r 半径、pull 拉力、dps 场内持续伤害、slow 减速、life 秒；collapse 到期坍缩爆炸。不能秒杀
  fel_arc: { name: { zh: '邪能电弧', en: 'Fel Arc' }, kind: 'beam', range: 300, cd: 0.45, dmg: 11, turn: 5, targets: ['S', 'M', 'L', 'X'], pierce: 3, width: 1.3, arc: true, conductor: 1.5 },
  chain_arc: { name: { zh: '连锁电弧', en: 'Chain Arc' }, kind: 'beam', range: 440, cd: 1.6, dmg: 50, turn: 2.4, targets: ['M', 'S', 'L', 'X'], pierce: 8, width: 2.2, arc: true,
    chain: { jumps: 2, range: 230, falloff: 0.65, conductor: { range: 2, extra: 2 } } },
  grav_well: { name: { zh: '引力井', en: 'Gravity Well' }, kind: 'shell', range: 900, cd: 4.2, dmg: 40, speed: 520, spread: 0.03, turn: 1.2, targets: ['L', 'M', 'X', 'S'], pierce: 10, size: 3.2,
    well: { r: 230, pull: 70, dps: 24, slow: 0.45, life: 4.5, edge: 0.35 } },
  arc_pd: { name: { zh: '电弧近防', en: 'Arc Defense' }, kind: 'pd', range: 380, cd: 0.4, dmg: 8, acc: 0.38, accShip: 0.45, turn: 7, targets: ['P', 'S'], arc: true },

  // 旗舰提早登场后控制单次爆发与持续输出，保留四种主武器的射程和弹道差别。
  // ── 旗舰主武器：每个势力一件，威力远超常规武器，冷却也长 ──
  // super：旗舰主武器标记，开火与命中事件据此带上 sup，表现层给它单独的特效
  // judge：主炮的开火判断（见 sim/systems/weapons.js 的 pickJudged），冷却长的一炮不该随手打出去
  //   valueRef   目标造价达到它算「值得一炮」
  //   minWorth   评分低于它且附近有更好的目标将进射程时，先扣住不发
  //   holdMax    最多扣多少秒；lookahead 往射程外多看多远（倍率）
  //   dodge      弹体飞行期间目标能躲开的程度，越大越偏向打慢而大的目标（光束为 0）
  //   splash     溅射范围内其他敌舰价值计入评分的比例（无溅射为 0）
  nova_cannon: { name: { zh: '新星主炮', en: 'Nova Cannon' }, kind: 'shell', range: 2300, cd: 9.5, dmg: 540, speed: 1100, spread: 0.006, turn: 0.4, targets: ['L', 'X', 'M'], pierce: 90, blast: 90, size: 6.5, super: true,
    judge: { valueRef: 260, minWorth: 0.55, holdMax: 3, lookahead: 1.25, dodge: 0.5, splash: 0.5 } },
  devour_beam: { name: { zh: '噬灭洪流', en: 'Devouring Torrent' }, kind: 'beam', range: 1050, cd: 6, dmg: 490, turn: 0.7, targets: ['L', 'X', 'M'], pierce: 50, width: 8, super: true,
    judge: { valueRef: 220, minWorth: 0.5, holdMax: 2, lookahead: 1.3, dodge: 0, splash: 0 } },
  singularity: { name: { zh: '奇点坍缩', en: 'Singularity' }, kind: 'shell', range: 1150, cd: 9, dmg: 160, speed: 700, spread: 0.01, turn: 0.6, targets: ['L', 'X', 'M'], pierce: 50, size: 6, super: true,
    well: { r: 420, pull: 150, dps: 60, slow: 0.6, life: 2.2, edge: 0.4, collapse: { blast: 300, dmg: 420 } },
    judge: { valueRef: 240, minWorth: 0.5, holdMax: 3, lookahead: 1.25, dodge: 0.4, splash: 0.7 } },
  sun_lance: { name: { zh: '日耀晶矛', en: 'Solar Lance' }, kind: 'beam', range: 1700, cd: 9, dmg: 550, turn: 0.45, targets: ['L', 'X', 'M'], pierce: 70, width: 9, super: true,
    judge: { valueRef: 260, minWorth: 0.55, holdMax: 3, lookahead: 1.25, dodge: 0, splash: 0 } },
  doom_torpedo: { name: { zh: '灭世鱼雷', en: 'Doomsday Torpedo' }, kind: 'missile', range: 2800, cd: 15.5, dmg: 825, speed: 275, accel: 125, hp: 115, turnRate: 0.65, overload: 130, life: 16, blast: 170, targets: ['X', 'L'], pierce: 80, size: 6.5, super: true,
    judge: { valueRef: 300, minWorth: 0.6, holdMax: 4, lookahead: 1.2, dodge: 1, splash: 0.5 } },
};
