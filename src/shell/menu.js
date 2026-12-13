// 菜单：主菜单（Begin / Arrange / Guide）与两张安静的清单页。只管界面与配置对象，开战交给调用方。
import { FACTIONS, MAPS, DUPLICATE_MARKS } from '../data/index.js';
import { tr } from '../i18n/lang.js';
import { S } from './text.js';
import { ATLAS_ENABLED, SIDES, SPEEDS, LEVELS, MODES, PRESETS, lineup, factionIds, mapIds, totalSides, randomSeed } from './config.js';

const REPO_URL = 'https://github.com/RT64M/Emberline';
const TOUCH = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;   // 触屏设备：指南里讲手势，不讲键盘
const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
// 势力与地图在外壳里一律用数据表里的名字，英文转成大写
const caps = (text) => tr(text).toUpperCase();
const facLabel = (id) => caps(FACTIONS[id].short);
const mapLabel = (id) => caps(MAPS[id].name);

// HELIOS — VEIL / HELIOS ×2 · VEIL · LUMEN（中文界面下是 赫利俄斯 — 维尔）
function lineupText(cfg) {
  const parts = factionIds().filter((id) => cfg.counts[id] > 0).map((id) => facLabel(id) + (cfg.counts[id] > 1 ? ` ×${cfg.counts[id]}` : ''));
  return parts.join(totalSides(cfg) === 2 && parts.length === 2 ? S.versus : S.sep);
}

export function createMenu(root, cfg, { onStart }) {
  const abort = new AbortController();

  // ── 主菜单 ──
  const home = el('div', 'sh-home');
  const mark = el('h1', 'sh-mark', S.wordmark);
  const nav = el('nav', 'sh-nav');
  const item = (text, act) => { const b = el('button', 'sh-link', text); b.onclick = act; nav.append(b); return b; };
  const iStart = item(S.nav.start, () => {
    if (cfg.setupConfirmed && ready()) go();
    else show('setup');
  });
  item(S.nav.setup, () => show('setup'));
  if (ATLAS_ENABLED) item(S.nav.atlas, () => {
    const q=new URLSearchParams(location.search);
    q.set('atlas','1');
    location.href=location.pathname+'?'+q;
  });
  item(S.nav.guide, () => show('guide'));
  const sides = el('div', 'sh-sides');
  home.append(mark, nav, sides);

  // ── 编排战局 ──
  const setup = el('section', 'sh-sheet hidden');
  setup.innerHTML = `<header><h2>${S.setup.title}</h2><div class="sh-presets"></div></header>
    <div class="sh-facs"></div>
    <div class="sh-count"></div>
    <div class="sh-row"><label id="sh-seat-label">${S.setup.seat}</label><div class="sh-opts sh-seats" role="group" aria-labelledby="sh-seat-label"></div></div>
    <div class="sh-row sh-difficulty"><label id="sh-level-label">${S.setup.strength}</label>
      <div class="sh-opts sh-levels" role="group" aria-labelledby="sh-level-label"></div>
    </div>
    <div class="sh-row sh-maprow"><label>${S.setup.map}</label><div class="sh-opts sh-maps"></div></div>
    <div class="sh-row"><label for="sh-seed">${S.setup.seed}</label><div class="sh-seedbox"><input id="sh-seed" inputmode="numeric" maxlength="10" autocomplete="off" spellcheck="false" placeholder="${S.setup.seedHint}"><button class="sh-link sh-dice">${S.setup.dice}</button></div></div>
    <div class="sh-row"><label>${S.setup.speed}</label><div class="sh-opts sh-speeds"></div></div>
    <div class="sh-row"><label>${S.setup.mode}</label><div class="sh-opts sh-modes"></div></div>
    <footer><button class="sh-link sh-back">${S.setup.back}</button><button class="sh-link sh-go">${S.setup.go}</button></footer>`;
  const q = (s) => setup.querySelector(s);
  const facRows = factionIds().map((id) => {
    const row = el('div', 'sh-fac');
    row.style.setProperty('--c', FACTIONS[id].color);
    row.innerHTML = `<i></i><b>${facLabel(id)}</b><span>${S.blurb[id] || ''}</span>
      <div class="sh-step"><button aria-label="fewer">−</button><output></output><button aria-label="more">+</button></div>`;
    const [minus, plus] = row.querySelectorAll('button');
    const bump = (d) => { cfg.counts[id] = Math.max(0, cfg.counts[id] + d); sync(); };
    minus.onclick = () => bump(-1);
    plus.onclick = () => { if (totalSides(cfg) < SIDES.max) bump(1); };
    q('.sh-facs').append(row);
    return { id, row, minus, plus, out: row.querySelector('output') };
  });
  for (const key of Object.keys(PRESETS)) {
    const b = el('button', 'sh-link', S.setup.presets[key] || key);
    b.onclick = () => { PRESETS[key](cfg); sync(); };
    q('.sh-presets').append(b);
  }
  const opts = (box, values, text, get, set) => values.map((v) => {
    const b = el('button', 'sh-link', text(v));
    b.onclick = () => { set(v); sync(); };
    box.append(b);
    return { b, on: () => get() === v };
  });
  const levelBtns = opts(q('.sh-levels'), LEVELS, id => S.setup.levels[id], () => cfg.level, id => { cfg.level = id; });
  levelBtns.forEach(({b}, i) => { b.title = S.setup.levelHint[LEVELS[i]]; });
  const speedBtns = opts(q('.sh-speeds'), SPEEDS, (v) => v + '×', () => cfg.speed, (v) => { cfg.speed = v; });
  const modeBtns = opts(q('.sh-modes'), MODES, (m) => S.setup.modes[m], () => cfg.mode, (m) => { cfg.mode = m; });
  modeBtns.forEach((s, i) => { s.b.title = S.setup.modeHint[MODES[i]]; });
  const mapBtns = opts(q('.sh-maps'), mapIds(), mapLabel, () => cfg.map, (id) => { cfg.map = id; });
  if (mapIds().length < 2) q('.sh-maprow').classList.add('hidden');   // 只有一张图时不占地方
  const seed = q('#sh-seed');
  seed.oninput = () => { seed.value = seed.value.replace(/\D/g, ''); cfg.seed = seed.value; };
  q('.sh-dice').onclick = () => { cfg.seed = randomSeed(); sync(); };
  q('.sh-back').onclick = () => show('home');
  const bGo = q('.sh-go');
  bGo.onclick = () => go();

  // ── 观战指南 ──
  const guide = el('section', 'sh-sheet hidden');
  guide.innerHTML = `<header><h2>${S.guide.title}</h2></header>
    <dl class="sh-keys">${(TOUCH ? S.guide.touch : S.guide.keys).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
    <p class="sh-note">${S.guide.note}</p>
    <p class="sh-src"><a href="${REPO_URL}" target="_blank" rel="noopener noreferrer">${REPO_URL.replace(/^https?:\/\//, '')}</a></p>
    <footer><button class="sh-link sh-back">${S.guide.back}</button></footer>`;
  guide.querySelector('.sh-back').onclick = () => show('home');

  root.append(home, setup, guide);

  let screen = 'home';
  const ready = () => totalSides(cfg) >= SIDES.min;

  let lastLineup = null, seats = [], keys = [], seatName = '', playerKey = null;
  function sync() {
    const ids = lineup(cfg);
    if (lastLineup !== ids.join(',')) {
      lastLineup = ids.join(',');
      const box = q('.sh-seats'), seen = {};
      box.replaceChildren();
      keys = [];
      const names = [S.setup.watch, ...ids.map(id => {
        const i = seen[id] || 0;
        seen[id] = i + 1;
        keys.push(id + '-' + i);
        return facLabel(id) + (cfg.counts[id] > 1 ? ' ' + DUPLICATE_MARKS[i] : '');
      })];
      seats = opts(box, names.map((_, i) => i), i => names[i], () => cfg.player, i => { cfg.player = i; });
      // 增减同阵营副本时，第一席会更名，仍以稳定的席位键追踪。
      if (cfg.player && playerKey) cfg.player = keys.indexOf(playerKey) + 1;
      if (cfg.player > ids.length) cfg.player = 0;
    }
    for (const option of [...seats, ...levelBtns]) option.b.setAttribute('aria-pressed', option.on());
    seatName = seats[cfg.player].b.textContent;
    playerKey = keys[cfg.player - 1];

    const total = totalSides(cfg), full = total >= SIDES.max;
    for (const r of facRows) {
      const n = cfg.counts[r.id];
      r.row.classList.toggle('on', n > 0);
      r.out.textContent = n;
      r.minus.disabled = n === 0;
      r.plus.disabled = full;
    }
    q('.sh-count').textContent = ready() ? S.setup.sides(total, SIDES.max) : S.setup.needMore(SIDES.min);
    q('.sh-count').classList.toggle('warn', !ready());
    for (const s of [...speedBtns, ...modeBtns, ...mapBtns, ...levelBtns, ...seats]) s.b.classList.toggle('on', s.on());
    if (seed.value !== cfg.seed) seed.value = cfg.seed;
    bGo.disabled = !ready();
    bGo.textContent = cfg.player ? S.setup.play + S.sep + seatName : S.setup.go;
    sides.textContent = ready() ? (cfg.player ? S.setup.play + S.sep + seatName : lineupText(cfg)) : S.setup.needMore(SIDES.min);
  }

  function show(name) {
    screen = name;
    home.inert = name !== 'home';
    setup.classList.toggle('hidden', name !== 'setup');
    guide.classList.toggle('hidden', name !== 'guide');
    root.dataset.screen = name;
    (name === 'setup' ? seats[cfg.player].b : name === 'guide' ? guide.querySelector('.sh-back') : iStart).focus({ preventScroll: true });
  }

  function go() {
    if (abort.signal.aborted || !ready()) return;
    abort.abort();
    // 淡出时释放菜单键盘焦点，避免立即按空格被开战按钮截走。
    document.activeElement?.blur?.();
    onStart(cfg);
  }

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape' && screen !== 'home') { show('home'); return; }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (screen === 'home' && step) {
      const items = [...nav.children].filter((b) => !b.disabled);
      items[(Math.max(0, items.indexOf(document.activeElement)) + step + items.length) % items.length].focus();
      e.preventDefault();
    } else if (screen === 'setup' && e.key === 'Enter' && document.activeElement.tagName !== 'BUTTON') go();
  }, { signal: abort.signal });

  sync();
  show('home');
  return { destroy: () => abort.abort() };
}
