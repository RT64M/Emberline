// 界面语言：页面载入时定一次，之后不变。地址栏 ?lang=zh|en 优先，其次按浏览器的语言偏好顺序取第一个认得的；都不认得用英文。
// 数据表与文案表里凡是给人看的文字都写成 { zh, en }，显示前过一遍 tr()；模拟层只原样传递，不读它。
// 无画面运行（Node）没有地址栏，固定用第一种语言，与 tools/headless.mjs 的日志一致。
export const LANGS = ['zh', 'en'];
const FALLBACK = 'en';

const known = (tag) => LANGS.find((l) => String(tag || '').toLowerCase().split('-')[0] === l);

const loc = globalThis.location;
// 地址栏里明确指定的语言；外壳在改写地址时带着它走，免得开战或返回菜单后丢掉
export const FORCED = loc ? known(new URLSearchParams(loc.search).get('lang')) : undefined;

function detect() {
  if (!loc) return LANGS[0];
  if (FORCED) return FORCED;
  const nav = globalThis.navigator || {};
  for (const tag of nav.languages || [nav.language]) { const l = known(tag); if (l) return l; }
  return FALLBACK;
}

export const LANG = detect();

// 取当前语言的那一份；普通字符串原样返回
export const tr = (v) => (v && typeof v === 'object' ? v[LANG] ?? v[LANGS[0]] : v);
