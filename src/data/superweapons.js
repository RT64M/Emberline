// Lv6 终极武器注册表：每家一种，键名与势力 id 相同（势力用 factions.<id>.superweapon 指向这里）。
// 一种武器、两种用法，开火时由 AI 选：打舰队（按 kind 的打击形状结算）或打基地（四家数值相同，见 balance.superweapon.base）。
// 研发费用与时间在势力的 research.superweapon；建造、充能、冷却、按舰级的伤害表等通用数值在 balance.superweapon。
//   structure  武器建筑（data/facilities.js）
//   kind       打舰队的打击形状，sim/systems/superweapon.js 的预估、排期与结算都按它分支：
//     lance    长条光矛：以落点为中心、沿「武器 → 落点」方向一条长 length、半宽 half 的条带，带内敌舰各挨一次
//     bloom    孢云：半径 radius 的圆，伤害分 ticks 跳、每 every 秒一跳，每跳是总量的 1 / ticks；跑出圈的少挨几跳
//     prism    棱光：半径 radius 内价值最高的 beams 艘敌舰各挨一道
//     barrage  弹幕：shells 发弹头在 dur 秒内落进半径 radius 的圆里，每发爆炸半径 blast，同一艘舰可以挨好几发
//   power      伤害倍率：一次（或一跳、一发）扣掉 balance.superweapon.hit[舰级] × power 的最大船体
export const SUPERWEAPONS = {
  helios: { name: { zh: '日冕长矛', en: 'Corona Lance' }, structure: 'helios_superweapon', kind: 'lance', length: 2800, half: 240, power: 1 },
  veil: { name: { zh: '噬星孢潮', en: 'Devouring Bloom' }, structure: 'veil_superweapon', kind: 'bloom', radius: 980, ticks: 6, every: 1, power: 1.2 },
  lumen: { name: { zh: '棱光裁决', en: 'Prism Verdict' }, structure: 'lumen_superweapon', kind: 'prism', radius: 1500, beams: 9, power: 1.7 },
  ash: { name: { zh: '焦土齐射', en: 'Scorched Salvo' }, structure: 'ash_superweapon', kind: 'barrage', radius: 1050, shells: 42, dur: 4, blast: 220, power: 0.5 },
};
