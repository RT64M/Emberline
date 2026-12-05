// 增援条件注册表。每局开始时按种子抽出一条，全场通用、对观众公开；哪个势力满足了条件，一支增援舰队就跃迁到它的母星外侧，每家整局只来一次。
// 增援是给弱势方的翻盘机会：除了条件本身，还要求这个势力当时不是场上最强的一方。
//   kind    判定方式，对应 sim/systems/reinforce.js 的 TESTS 表
//   power   增援规模倍率：条件越惨，来的舰队越大（基数是当时全场的平均战力，见 balance.reinforce）
//   after   开局多少秒之后才开始判定
//   hold    条件要连续成立多少秒才算数
export const REINFORCEMENTS = {
  facs_gone: { name: '背水一战', text: '生产设施全部被毁', kind: 'facilities', atMost: 0, after: 60, power: 1.4 },
  home_half: { name: '母星告急', text: '母星船体低于 50%', kind: 'homeHp', below: 0.5, power: 1.1 },
  home_quarter: { name: '最后防线', text: '母星船体低于 25%', kind: 'homeHp', below: 0.25, power: 1.7 },
  outmatched: { name: '以寡敌众', text: '战力不到最强对手的四成', kind: 'strengthRatio', below: 0.4, after: 180, hold: 10, power: 1.0 },
  landless: { name: '流亡舰队', text: '连续 15 秒只剩至多一个节点', kind: 'nodes', atMost: 1, after: 150, hold: 15, power: 0.8 },
  fleet_gone: { name: '全军覆没', text: '舰队几乎打光', kind: 'ships', atMost: 2, after: 120, power: 1.2 },
  capitals_lost: { name: '复仇之师', text: '累计损失三艘主力舰', kind: 'stat', stat: 'capLost', atLeast: 3, power: 0.9 },
  besieged: { name: '解围', text: '母星连续 25 秒遭到围攻', kind: 'threat', hold: 25, power: 1.0 },
  bled: { name: '血债', text: '累计损失的舰船价值超过 3000', kind: 'stat', stat: 'valueLost', atLeast: 3000, power: 1.0 },
  nodes_taken: { name: '失地', text: '累计被夺走四个节点', kind: 'stat', stat: 'nodesLost', atLeast: 4, power: 0.8 },
  poorest: { name: '破产边缘', text: '收入不到最富一方的七成', kind: 'incomeRatio', below: 0.68, after: 210, hold: 12, power: 0.8 },
};
