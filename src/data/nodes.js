// 节点类型注册表。节点是地图上可争夺的中立目标，占领后才生效。
//   income     每秒收入（乘以节点 value 与 balance.economy.nodeIncome）
//   buildRate  全势力建造速度加成，多个可叠加
//   repair     每秒修复范围内友舰最大船体的比例
//   ward       节点建筑存活时，生效范围内己方舰船受到的伤害减少这个比例
//   structure  占领后在节点上获得的实体建筑（facilities.js 里的条目）；被毁后隔 rebuild 秒重建。
//              船台随节点易手；炮台这类有势力版本的（factions.js 的 nodeStructures）易手时拆掉，由新主人重建成自己的风格
//   weight     AI 估值：越高越愿意去抢
//   glyph      画面上的图标形状，对应 render/renderer.js 的 GLYPHS 表
// captureRadius：占领范围（不写则用 balance.nodes.radius）；range：效果的生效范围，可以比占领范围大。
// 收入、建造加成是全局效果，没有范围。
export const NODE_TYPES = {
  // 略降普通中继收益，避免外圈连胜滚成永久的出兵差。
  relay: { name: '中继站', effect: '收入', income: 1.25, weight: 1, glyph: 'diamond' },
  dock: { name: '前沿船台', effect: '额外船台', structure: 'node_dock', rebuild: 40, weight: 1.1, glyph: 'bracket' },
  forge: { name: '锻炉', effect: '建造 +20%', buildRate: 0.2, weight: 1.4, glyph: 'hex' },
  repair: { name: '维修坞', effect: '修复友舰', repair: 0.06, range: 620, weight: 0.9, glyph: 'cross' },
  // 防御节点：一座重炮台，外加一个护卫场——炮台还在时，圈内的己方舰船少受 ward 比例的伤害
  battery: { name: '哨戒炮台', effect: '炮台 · 友舰减伤 25%', structure: 'node_battery', ward: 0.25, range: 800, rebuild: 55, weight: 1.3, glyph: 'tri' },
  // ── 只出现在地图中心的高级节点（见 maps.js 的 orbits.center）──
  citadel: { name: '星域要塞', effect: '要塞 · 友舰减伤 30%', structure: 'node_citadel', ward: 0.3, range: 950, rebuild: 70, weight: 1.8, glyph: 'tri' },
  yard: { name: '中央星港', effect: '双船台', structure: 'node_yard', rebuild: 50, weight: 1.6, glyph: 'bracket' },
};
