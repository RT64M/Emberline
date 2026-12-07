// 地图布局注册表。gen 对应 sim/mapgen.js 的 GENERATORS 表。
export const MAPS = {
  ring: {
    name: { zh: '环带星域', en: 'Ring Sector' }, gen: 'ring',
    homeRadius: 2000, homeRadiusPerFaction: 336,   // 母星环半径的下限 = 基础 + 每多一方加一点；节点间距要求更大时会自动外扩
    margin: 1200,                                  // 外缘留出风筝退路；再大会把多方局拖成漫长追逐
    facilityOrbit: 400,                            // 设施绕母星的轨道半径
    facilitySlots: 10,
    backyardDist: 820,                             // 集结点离母星的距离（朝中心一侧）
    // 固定出现的节点。at:'center' 是地图中心（形态由 orbits.center 随机：中继单星 / 双星 / 三星、要塞、星港或空着）；at:'backyard' 是每颗母星的卫星。
    nodes: [
      { type: 'relay', at: 'center' },
      { type: 'relay', at: 'backyard' },
    ],
    // 每家一份的节点。开局按种子打乱，随机编成单星 / 双星 / 三星，分到内圈和外圈两条轨道上。
    sector: ['repair', 'battery', 'dock', 'forge', 'relay', 'relay'],
    // 按势力复制节点时，某些类型只保留每 every 份中的一份，其余换成 to：船台太多会让产能滚雪球
    thin: { dock: { every: 2, to: 'relay' } },
    // 公转参数。所有天体绕地图中心转，母星、节点各家完全对称。
    orbits: {
      speed: [14, 24],                       // 绕中心的线速度（每秒），方向随机；母星一圈约 15–25 分钟
      // 任意两个节点之间的最小距离，以占领圈的直径为单位。地图大小、轨道半径、双星 / 三星的间距都由它推出来：
      // 中心星 → 内圈（多星系统和一部分单星）→ 母星环（带卫星）→ 外圈（其余单星），相邻两层之间至少隔这么远；
      // 同一圈上的星系等角度排开、一起转，所以无论转到哪里都不会靠近。
      nodeGap: 2.4,
      // 多方仍保留全部节点；收紧每层间距，避免节点复制把战场半径推成漫长行军。
      nodeGapBySides: { 3: 2.2, 4: 1.9, 5: 1.7, 6: 1.6 },
      // sector 的分组方式，随机取一种；每种都同时含多星系统和单星
      groupings: [[3, 1, 1, 1], [2, 2, 1, 1], [2, 1, 1, 1, 1], [3, 2, 1]],
      multiPeriod: [50, 95],                 // 双星 / 三星互转一圈的秒数
      moon: { r: 600, period: [130, 220] },  // 母星卫星的轨道
      // 中心中继更值得首波争抢，抵消大地图开局各自绕向卫星的延迟。
      // 地图中心的几种形态，随机取一种。type 不写就是 nodes 里 at:'center' 那一项的类型；count 0 表示中心空着。
      center: [
        { count: 1, value: 3 },
        { count: 2, value: 1.8 },
        { count: 3, value: 1.35 },
        { count: 1, type: 'citadel', value: 1 },   // 一座高级炮台
        { count: 1, type: 'yard', value: 1 },      // 一座双船台的星港
        { count: 0 },                              // 什么都没有
      ],
    },
    asteroids: 12, asteroidsPerFaction: 9,
    asteroidRadius: [50, 170],
  },
};
