// 增援条件注册表。每局开始时按种子抽出一条，全场通用、对观众公开；哪个势力满足了条件，一支增援舰队就跃迁到它的母星外侧，每家整局只来一次。
// 增援是给弱势方的翻盘机会：除了条件本身，还要求这个势力当时不是场上最强的一方。
//   kind    判定方式，对应 sim/systems/reinforce.js 的 TESTS 表
//   power   增援规模倍率：条件越惨，来的舰队越大（基数是当时全场的平均战力，见 balance.reinforce）
//   after   开局多少秒之后才开始判定
//   hold    条件要连续成立多少秒才算数
export const REINFORCEMENTS = {
  facs_gone: { name: { zh: '背水一战', en: 'Last Stand' }, text: { zh: '生产设施全部被毁', en: 'All production facilities destroyed' }, kind: 'facilities', atMost: 0, after: 60, power: 1.4 },
  home_half: { name: { zh: '母星告急', en: 'Home in Peril' }, text: { zh: '母星船体低于 50%', en: 'Home world hull below 50%' }, kind: 'homeHp', below: 0.5, power: 1.1 },
  home_quarter: { name: { zh: '最后防线', en: 'Final Line' }, text: { zh: '母星船体低于 25%', en: 'Home world hull below 25%' }, kind: 'homeHp', below: 0.25, power: 1.7 },
  outmatched: { name: { zh: '以寡敌众', en: 'Outmatched' }, text: { zh: '战力不到最强对手的四成', en: 'Power below 40% of the strongest rival' }, kind: 'strengthRatio', below: 0.4, after: 180, hold: 10, power: 1.0 },
  landless: { name: { zh: '流亡舰队', en: 'Landless Fleet' }, text: { zh: '连续 15 秒只剩至多一个节点', en: 'At most one node held for 15 seconds' }, kind: 'nodes', atMost: 1, after: 150, hold: 15, power: 0.8 },
  fleet_gone: { name: { zh: '全军覆没', en: 'Fleet Lost' }, text: { zh: '舰队几乎打光', en: 'Fleet all but wiped out' }, kind: 'ships', atMost: 2, after: 120, power: 1.2 },
  capitals_lost: { name: { zh: '复仇之师', en: 'Avengers' }, text: { zh: '累计损失三艘主力舰', en: 'Three capital ships lost in total' }, kind: 'stat', stat: 'capLost', atLeast: 3, power: 0.9 },
  besieged: { name: { zh: '解围', en: 'Relief' }, text: { zh: '母星连续 25 秒遭到围攻', en: 'Home world besieged for 25 seconds' }, kind: 'threat', hold: 25, power: 1.0 },
  bled: { name: { zh: '血债', en: 'Blood Debt' }, text: { zh: '累计损失的舰船价值超过 3000', en: 'Over 3000 worth of ships lost in total' }, kind: 'stat', stat: 'valueLost', atLeast: 3000, power: 1.0 },
  nodes_taken: { name: { zh: '失地', en: 'Lost Ground' }, text: { zh: '累计被夺走四个节点', en: 'Four nodes taken in total' }, kind: 'stat', stat: 'nodesLost', atLeast: 4, power: 0.8 },
  poorest: { name: { zh: '破产边缘', en: 'On the Brink' }, text: { zh: '收入不到最富一方的七成', en: 'Income below 70% of the richest side' }, kind: 'incomeRatio', below: 0.68, after: 210, hold: 12, power: 0.8 },
};

// 无间断模式（createWorld({ endless: true })）的增援条件：不抽签，三条同时常驻；任一条成立就来一支，
// 同一势力两次之间隔 balance.endless.cooldown 秒，可反复触发；场上最强的一方照旧不触发。字段含义同上。
export const ENDLESS_REINFORCEMENTS = {
  no_nodes: { name: { zh: '寸土无存', en: 'No Ground' }, text: { zh: '没有任何节点', en: 'No nodes held' }, kind: 'nodes', atMost: 0, after: 150, hold: 10, power: 0.8 },
  no_yards: { name: { zh: '背水一战', en: 'Last Stand' }, text: { zh: '生产设施全部被毁', en: 'All production facilities destroyed' }, kind: 'facilities', atMost: 0, after: 60, power: 1.4 },
  home_hurt: { name: { zh: '母星告急', en: 'Home in Peril' }, text: { zh: '母星船体低于三分之二', en: 'Home world hull below two thirds' }, kind: 'homeHp', below: 2 / 3, power: 1.1 },
};
