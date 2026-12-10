// 敌我关系的唯一来源：两方敌对，当且仅当它们的阵营号不同（world.team[势力下标]）。
// 平时每家自成一个阵营，与「不是同一家就是敌人」等价；入侵停火后所有参战势力并成一个阵营，只与入侵者为敌（见 systems/invasion.js）。
// 「是不是自己家」（编队、维修、占领、分隔）仍直接比较势力下标，不走这里。
export const foe = (world, a, b) => world.team[a] !== world.team[b];
