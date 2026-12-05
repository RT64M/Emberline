// 舰船档位注册表，按科技等级从低到高排列：下标 + 1 就是等级（Lv.1 小型 … Lv.5 旗舰）。
// cls：战斗用的体型等级（S / M / L），武器索敌、克制、排产都按它算；大型、主力、旗舰同属 L。
// 每个档位整档研发：解锁后该档全部舰种都能排产；研发费用与时间写在各势力的 research 表里（data/factions.js）。
// 第一档开局即有，不用研发。新档位在这里按顺序插一项，再给各势力补上 research 与舰种。
export const TIERS = [
  { id: 'small', cls: 'S' },
  { id: 'medium', cls: 'M' },
  { id: 'large', cls: 'L' },
  { id: 'capital', cls: 'L' },
  { id: 'flagship', cls: 'L' },
];

export const TIER_INDEX = Object.fromEntries(TIERS.map((t, i) => [t.id, i]));
