// 3D 模型注册表。没有登记的外形照旧画平面多边形。
// - MODELS：舰体外形名（同 shapes.js 的键，各势力不重名）→ 三角网
// - 建筑与炮塔按势力风格（style，取自势力的生产设施名前缀，如 helios_yard → helios）分开：同一种武器、同一种平台在各家长得不一样
// - FX：旗舰外形名 → 叠在舰体上的动画部件；ENGINES：外形名 → 引擎喷口位置
// - NODES：节点类型 → 本家的节点站（中继站、锻炉、维修坞）；STRUCTS 里的 dock / starport 是本家的前沿船台与中央星港
// - STRUCTS.home(lvl)：母星基地随势力科技等级（1…TIERS.length）长出新的结构，每级各做一个模型
// - FORTS.fort(pads, o)：本家的防御平台 / 哨戒炮台 / 星域要塞，按这座建筑的挂点现生成（pads 见 padsOf），o.kind 是 platform / battery / citadel
// 新势力：写一个导出 SHIPS / TURRETS / STRUCTS / NODES / FORTS（/ FX / ENGINES）的文件，加进 SOURCES。
import { refitHull, refitStation } from './refit.js';
import * as helios from './helios.js';
import * as veil from './veil.js';
import * as lumen from './lumen.js';
import * as ash from './ash.js';
import * as abyss from './abyss.js';
import { NEUTRAL_NODES } from './structures.js';
import { SHIP_VIS } from '../shapes.js';
import { TIERS } from '../../data/index.js';

export { shadeModel } from './shade.js';
export { asteroidModel } from './structures.js';
export { cometModel } from './comet.js';

const SOURCES = { helios, veil, lumen, ash, abyss };   // abyss：外敌入侵的入侵者（data/endgames.js 的 invader.style）

export const MODELS = {};
export const FX = {};
export const ENGINES = {};   // 外形名 → 引擎喷口（舰船与会动的工厂舰）
const STRUCTS = {}, TURRETS = {}, ANY_TURRET = {}, NODES = {}, FORTS = {};
Object.entries(SOURCES).forEach(([style, src]) => {
  for (const [shape, build] of Object.entries(src.SHIPS)) MODELS[shape] = refitHull(style,shape,build());
  Object.assign(FX, src.FX || {});
  Object.assign(ENGINES, src.ENGINES || {});
  TURRETS[style] = {};
  for (const [w, t] of Object.entries(src.TURRETS)) {
    const T = { scale: t.scale, tip: t.tip, model: t.model ? t.model() : null };
    TURRETS[style][w] = T;
    if (!ANY_TURRET[w]) ANY_TURRET[w] = T;
  }
  NODES[style] = {};
  for (const [type, build] of Object.entries(src.NODES || {})) NODES[style][type] = refitStation(style,type,build());
  FORTS[style] = src.FORTS;
  STRUCTS[style] = {};
  for (const [shape, build] of Object.entries(src.STRUCTS || {})) STRUCTS[style][shape] = shape === 'home' ? TIERS.map((_, i) => refitStation(style,shape,build(i+1),i+1)) : refitStation(style,shape,build());
});

const neutral = Object.fromEntries(Object.entries(NEUTRAL_NODES).map(([id,m])=>[id,refitStation('neutral',id,m)]));
// 这家风格下某种武器的炮塔；本家没做就借别家的
export const turretOf = (style, wid) => (TURRETS[style] && TURRETS[style][wid]) || ANY_TURRET[wid] || null;

// 节点上没有建筑时画的节点站：占领方的造型（各家 NODES），无主时用中立的废弃设施
export const nodeModel = (style, type) => (style && NODES[style] && NODES[style][type]) || neutral[type] || null;

// 炮座：每个挂点一个，坐标以建筑半径为 1；r 是这门炮塔占地的半径（按炮塔实际画出来的大小折算），d / a 是到中心的距离与方位
const TURRET_FOOT = 0.58;   // 炮塔模型的占地半径（模型单位）再放宽一点，炮座要比炮塔大一圈
function padsOf(style, def) {
  return def.mounts.map((mt) => {
    const T = turretOf(style, mt.w), r = T && T.model ? Math.min(0.32, Math.max(0.07, (T.scale * SHIP_VIS * TURRET_FOOT) / def.radius)) : 0.1;
    return { x: mt.x, y: mt.y, r, d: Math.hypot(mt.x, mt.y), a: Math.atan2(mt.y, mt.x), w: mt.w };
  });
}
const fortCache = new Map();
function fortOf(style, def, defId, kind) {
  const key = style + '|' + defId;
  if (!fortCache.has(key)) fortCache.set(key, FORTS[style] ? refitStation(style,kind,FORTS[style].fort(padsOf(style, def), { kind, lvl: def.platform || 0 })) : null);
  return fortCache.get(key);
}

// 节点建筑里与生产设施同外形、但要各家另做的：单位名 → 各家 STRUCTS 的键
const BY_DEF = { node_dock: 'dock', node_yard: 'starport' };
// 建筑模型：母星基地（各家 STRUCTS.home，按科技等级 lvl 取那一级的造型）、平台 / 炮台 / 要塞（各家 FORTS 按挂点生成）、前沿船台与中央星港（BY_DEF）、其余按外形名
export function structureOf(style, def, defId, shape, lvl = 1) {
  const S = STRUCTS[style];
  if (!S) return null;
  if (def.isHome) return S.home ? S.home[Math.max(0, Math.min(S.home.length, lvl) - 1)] : null;
  if (def.platform) return fortOf(style, def, defId, 'platform');
  if (shape === 'battery') return fortOf(style, def, defId, defId.endsWith('citadel') ? 'citadel' : 'battery');
  if (BY_DEF[defId]) return S[BY_DEF[defId]] || null;
  return S[shape] || null;
}
