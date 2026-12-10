// 核对双语文案：两张界面文案表的键是否完全一致，数据表里给人看的文字是否每种语言都写了。
//   node tools/i18n-check.mjs
import { LANGS } from '../src/i18n/lang.js';
import { TEXTS as GAME } from '../src/ui/i18n.js';
import { TEXTS as SHELL } from '../src/shell/text.js';
import { UNIT_DEFS, WEAPONS, FACTIONS, NODE_TYPES, REINFORCEMENTS, MAPS, ENDGAMES, SUPERWEAPONS } from '../src/data/index.js';

const problems = [];

// 文案表：以第一种语言为准，逐层比对键与类型
function same(a, b, path, lang) {
  const kind = (v) => (Array.isArray(v) ? 'array' : typeof v);
  if (kind(a) !== kind(b)) { problems.push(`${path}：${lang} 的类型是 ${kind(b)}，应为 ${kind(a)}`); return; }
  if (kind(a) === 'array' && a.length !== b.length) problems.push(`${path}：${lang} 有 ${b.length} 项，应为 ${a.length} 项`);
  if (a && typeof a === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in b)) problems.push(`${path}.${k}：${lang} 缺这一条`);
      else if (!(k in a)) problems.push(`${path}.${k}：${lang} 多出这一条`);
      else same(a[k], b[k], `${path}.${k}`, lang);
    }
  }
}
for (const [name, table] of [['ui/i18n', GAME], ['shell/text', SHELL]]) {
  for (const lang of LANGS.slice(1)) same(table[LANGS[0]], table[lang], name, lang);
}

// 数据表：这些字段必须是每种语言都有的 { zh, en }
const FIELDS = [
  ['单位', UNIT_DEFS, ['name']], ['武器', WEAPONS, ['name']], ['势力', FACTIONS, ['name', 'short', 'motto']],
  ['节点', NODE_TYPES, ['name', 'effect']], ['援军条件', REINFORCEMENTS, ['name', 'text']], ['地图', MAPS, ['name']],
  ['终局机制', ENDGAMES, ['name']], ['Lv6 武器', SUPERWEAPONS, ['name']], ['入侵者', { invader: ENDGAMES.invasion.invader }, ['name', 'short', 'motto']],
];
for (const [what, table, fields] of FIELDS) {
  for (const [id, def] of Object.entries(table)) {
    for (const f of fields) {
      const v = def[f];
      for (const lang of LANGS) if (!v || typeof v !== 'object' || !v[lang]) problems.push(`${what} ${id}.${f}：缺 ${lang}`);
    }
  }
}

// 同一势力的舰种名在各语言下都不能重名（否则播报里分不清）
for (const [id, F] of Object.entries(FACTIONS)) {
  for (const lang of LANGS) {
    const names = F.roster.map(([h]) => UNIT_DEFS[h].name?.[lang]);
    const dup = names.find((n, i) => names.indexOf(n) !== i);
    if (dup) problems.push(`势力 ${id}：${lang} 下有两种舰都叫「${dup}」`);
  }
}

if (problems.length) { console.log(problems.join('\n')); console.log(`✘ ${problems.length} 处问题`); process.exit(1); }
console.log('✔ 双语文案齐全：界面文案键一致，数据表名称每种语言都有');
