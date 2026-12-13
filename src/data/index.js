// 数据层门面：统一出口 + 运行时覆盖入口。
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

const REGISTRIES = { balance: BALANCE, weapons: WEAPONS, hulls: HULLS, facilities: FACILITIES, factions: FACTIONS, maps: MAPS, nodes: NODE_TYPES, reinforcements: REINFORCEMENTS, endlessReinforcements: ENDLESS_REINFORCEMENTS, endgames: ENDGAMES, superweapons: SUPERWEAPONS };

function merge(dst, src) {
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && dst[k] && typeof dst[k] === 'object') merge(dst[k], v);
    else dst[k] = v;
  }
}

// 例：applyOverrides({ balance: { economy: { homeIncome: 10 } }, hulls: { helios_frigate: { hp: 500 } } })
// 必须在 createWorld 之前调用。
export function applyOverrides(patch) {
  for (const k of Object.keys(patch || {})) {
    if (!REGISTRIES[k]) throw new Error(`未知的数据表：${k}`);
    merge(REGISTRIES[k], patch[k]);
    if (k === 'hulls') deriveHulls();
    if (k === 'hulls' || k === 'facilities') Object.assign(UNIT_DEFS, HULLS, FACILITIES);
  }
}

export { BALANCE, TIERS, TIER_INDEX, WEAPONS, HULLS, FACILITIES, FACTIONS, SPARE_COLORS, DUPLICATE_MARKS, MAPS, NODE_TYPES, REINFORCEMENTS, ENDLESS_REINFORCEMENTS, ENDGAMES, SUPERWEAPONS, UNIT_DEFS };
