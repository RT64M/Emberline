// 对局配置：菜单里选的东西 ⇄ 地址栏参数 ⇄ 上次的选择。
// 参数名与取值范围以 app/main.js 的解析为准（seed / factions / n / map / speed / mode / endgame / ai），这里只负责生成，不负责解析。
// 独立于对局的参数：lang（界面语言）、render=canvas（强制 Canvas 2D）和 quality=full/lite（锁定画质）。
// 单独带它们仍然先进封面；改写地址时原样带上（见 carried）。
import { FACTIONS, MAPS, SIDES, SPEEDS, validSpeed } from '../data/index.js';
import { FORCED } from '../i18n/lang.js';

export { SIDES, SPEEDS };
// 统一控制星港菜单与直达链接，关闭时旧链接按正常启动规则处理。
export const ATLAS_ENABLED = false;
// 只向编排开放内置难度，旧链接和旧存档始终默认为中档。
export const LEVELS = ['basic','default','expert','ultra'];
export const MODES = ['standard', 'endless'];     // 标准：终局决战决出胜负；无间断：没有决战、没有出局（mode=endless）
const MATCH_PARAMS = ['seed', 'factions', 'n', 'map', 'speed', 'mode', 'endgame', 'ai', 'player'];
const STORE_KEY = 'emberline.menu';

export const factionIds = () => Object.keys(FACTIONS);
export const mapIds = () => Object.keys(MAPS);

export function defaultConfig() {
  const counts = {};
  factionIds().forEach((id, i) => { counts[id] = i < 4 ? 1 : 0; });
  return { counts, seed: '', speed: 1, map: mapIds()[0], mode: MODES[0], player: 0, level: 'default', setupConfirmed: false };
}

// 把任何来源的配置（比如旧版本存下来的）收拾成当前数据表认得的样子
export function sanitize(raw) {
  const cfg = defaultConfig();
  if (!raw || typeof raw !== 'object') return cfg;
  let total = 0;
  for (const id of factionIds()) {
    const n = Math.max(0, Math.min(SIDES.max - total, Math.floor(Number(raw.counts && raw.counts[id]) || 0)));
    cfg.counts[id] = n;
    total += n;
  }
  if (total < SIDES.min) cfg.counts = defaultConfig().counts;
  // 旧存档仍带入原有设置，但不会跳过第一次编排；无效阵容也必须重新确认。
  cfg.setupConfirmed = raw.setupConfirmed === true && total >= SIDES.min;
  if (/^\d{1,10}$/.test(String(raw.seed || ''))) cfg.seed = String(raw.seed);
  cfg.speed = validSpeed(raw.speed);
  if (LEVELS.includes(raw.level)) cfg.level = raw.level;
  if (MAPS[raw.map]) cfg.map = raw.map;
  if (MODES.includes(raw.mode)) cfg.mode = raw.mode;
  if (Number.isInteger(raw.player) && raw.player > 0 && raw.player <= totalSides(cfg)) cfg.player = raw.player;
  return cfg;
}

export const totalSides = (cfg) => Object.values(cfg.counts).reduce((a, b) => a + b, 0);

// 展开成参战名单；同一势力出现多次时轮流排开，免得它们的母星挨在一起
export function lineup(cfg) {
  const left = { ...cfg.counts }, out = [];
  for (let more = true; more;) {
    more = false;
    for (const id of factionIds()) if (left[id] > 0) { out.push(id); left[id]--; more = true; }
  }
  return out;
}

export const PRESETS = {
  duel: (cfg) => { factionIds().forEach((id, i) => { cfg.counts[id] = i < 2 ? 1 : 0; }); },
  all: (cfg) => { factionIds().forEach((id, i) => { cfg.counts[id] = i < SIDES.max ? 1 : 0; }); },
  random: (cfg) => {
    const ids = factionIds();
    const n = SIDES.min + Math.floor(Math.random() * (Math.min(4, SIDES.max) - SIDES.min + 1));
    ids.forEach((id) => { cfg.counts[id] = 0; });
    for (let i = 0; i < n; i++) cfg.counts[ids[Math.floor(Math.random() * ids.length)]]++;
  },
};

export const randomSeed = () => String((Math.random() * 1e9) >>> 0);

// 地址栏里要一路带着走的非对局参数
function carried() {
  const q = new URLSearchParams();
  if (FORCED) q.set('lang', FORCED);
  if (typeof location !== 'undefined') {
    const params = new URLSearchParams(location.search);
    if (params.get('render') === 'canvas') q.set('render', 'canvas');
    const quality = params.get('quality');
    if (quality === 'lite' || quality === 'full') q.set('quality', quality);
  }
  return q;
}

export function toQuery(cfg) {
  const q = new URLSearchParams();
  q.set('factions', lineup(cfg).join(','));
  if (LEVELS.includes(cfg.level) && cfg.level !== 'default') q.set('ai', cfg.level);
  if (cfg.seed) q.set('seed', cfg.seed);
  if (cfg.speed !== 1) q.set('speed', cfg.speed);
  if (cfg.map !== mapIds()[0]) q.set('map', cfg.map);
  if (cfg.player > 0 && cfg.player <= totalSides(cfg)) q.set('player', cfg.player);
  if (cfg.mode !== MODES[0]) q.set('mode', cfg.mode);
  for (const [k, v] of carried()) q.set(k, v);
  return q.toString();
}

// 回到封面用的地址：不带对局参数，只留着要一路带着的那几个
export const menuQuery = () => { const q = carried().toString(); return q ? '?' + q : ''; };

// 地址里已经带了对局参数（分享的重放链接、刷新正在看的对局）就直接开战，不过菜单
export function hasMatchParams(search) {
  const q = new URLSearchParams(search);
  return MATCH_PARAMS.some((k) => q.has(k));
}

export function loadConfig() {
  try { return sanitize(JSON.parse(localStorage.getItem(STORE_KEY))); } catch (e) { return defaultConfig(); }
}
// 只有菜单确认开战才记录编排完成。种子不记，避免每次打开都是同一场。
export function saveConfig(cfg) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ ...cfg, seed: '', setupConfirmed: true })); } catch (e) { /* 存不了不影响开战 */ }
}
