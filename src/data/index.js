// 数据层门面：统一出口。先派生单位属性，再锁定共享表。
import { BALANCE } from './balance.js';
import { WEAPONS } from './weapons.js';
import { HULLS } from './hulls.js';
import { FACILITIES } from './facilities.js';
import { FACTIONS, SPARE_COLORS, DUPLICATE_MARKS } from './factions.js';
import { MAPS } from './maps.js';
import { NODE_TYPES } from './nodes.js';
import { REINFORCEMENTS, ENDLESS_REINFORCEMENTS } from './reinforcements.js';
import { ENDGAMES } from './endgames.js';
import { SUPERWEAPONS } from './superweapons.js';
import { TIERS, TIER_INDEX } from './tiers.js';

// 菜单存档和对局链接共用相同的选项。
export const SIDES = { min: 2, max: 6 };          // 一局的势力数量
export const SPEEDS = [0.5, 1, 2, 4, 8];
export const validSpeed = value => SPEEDS.includes(Number(value)) ? Number(value) : 1;

// 舰体的战斗体型 cls 与旗舰标记都由档位推出，只在 tiers.js 定义一处。
function deriveHulls() {
  for (const h of Object.values(HULLS)) {
    const t = TIERS[TIER_INDEX[h.tier]];
    if (!t) throw new Error(`未知档位：${h.tier}`);
    h.cls = t.cls;
    h.flagship = h.tier === 'flagship';
  }
}
deriveHulls();

// 舰船与设施在模拟里都是「单位」，按 id 统一查。
const UNIT_DEFS = { ...HULLS, ...FACILITIES };

// 只冻结配置对象。对局的资源、耐久、进度等状态继续独立更新。
const locked = new WeakSet();
export function freezeData(value) {
  if (!value || typeof value !== 'object' || locked.has(value)) return;
  locked.add(value);
  Object.freeze(value);
  for (const child of Object.values(value)) freezeData(child);
}

freezeData({
  BALANCE, TIERS, TIER_INDEX, WEAPONS, HULLS, FACILITIES, FACTIONS, MAPS,
  NODE_TYPES, REINFORCEMENTS, ENDLESS_REINFORCEMENTS, ENDGAMES, SUPERWEAPONS,
  UNIT_DEFS, SIDES, SPEEDS, SPARE_COLORS, DUPLICATE_MARKS,
});

// 老版离线工具仍会调用此接口。整批拒绝，避免部分生效或误报实验成功。
export function applyOverrides(patch) {
  if (Object.keys(patch ?? {}).length) throw new Error('基础数值已锁定，无法覆盖数据表');
}

export { BALANCE, TIERS, TIER_INDEX, WEAPONS, HULLS, FACILITIES, FACTIONS, SPARE_COLORS, DUPLICATE_MARKS, MAPS, NODE_TYPES, REINFORCEMENTS, ENDLESS_REINFORCEMENTS, ENDGAMES, SUPERWEAPONS, UNIT_DEFS };
