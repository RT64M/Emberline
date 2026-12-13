// 界面：势力卡、实力对比条、事件播报、流速控制、单舰跟随面板、横幅、结算页。
import { T } from './i18n.js';
import { S } from '../shell/text.js';
import { tr } from '../i18n/lang.js';
import { playerPanel } from './player.js';
import { createMinimap } from './minimap.js';
import { createLookSwitch } from './lookswitch.js';
import { COMET } from '../render/comet.js';
import { METEOR } from '../render/meteors.js';
import { ranking as invasionRanking } from '../sim/systems/invasion.js';
import { SUPERWEAPONS } from '../data/index.js';
import { paintMusicButton } from './musicicon.js';

// 本家 Lv6 终极武器的名字（data/superweapons.js）
const swName = (F) => tr(SUPERWEAPONS[F.def.superweapon]?.name || { zh: '终极武器', en: 'superweapon' });

const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const POP = { min: 0.8, max: 3, maxQueue: 4 };   // 花费跳字：最短 / 最长停留秒数、最多排队几条
const tag = (F) => `<b style="color:${F.color}">${tr(F.short)}</b>`;
const nm = (F) => tr(F.name);
const sides = (w) => w.factions.slice(0, w.sides);   // 真实参战方；入侵者挂在势力列表末尾，不进势力卡

export function createHud(root, cam, director, app) {
  root.innerHTML = '';
  const top = el('div', 'top');
  const brand = el('div', 'brand', `<span class="t">${T.title}</span><span class="s">${T.subtitle}</span>`);
  const cards = el('div', 'cards');
  const balance = el('div', 'balance');
  const mid = el('div', 'mid');
  mid.append(cards, balance);
  const meta = el('div', 'meta');
  top.append(brand, mid, meta);

  const feed = el('div', 'feed');
  const banner = el('div', 'banner');
  const mapWrap = el('div', 'mapwrap');
  const mapCanvas = el('canvas');
  mapWrap.append(mapCanvas);
  const follow = el('div', 'follow hidden');
  const controls = el('div', 'controls');
  const help = el('div', 'help', T.help);
  const end = el('div', 'end hidden');
  root.append(top, feed, banner, mapWrap, follow, controls, help, end);

  const minimap = createMinimap(mapCanvas, cam, director, app);

  // 顶栏与控制条的实际高度交给样式（窄屏时横幅、小地图、跟随面板据此避让）
  const measure = () => {
    root.style.setProperty('--top-h', top.offsetTop + top.offsetHeight + 'px');
    root.style.setProperty('--ctl-h', controls.offsetHeight + 'px');
    root.style.setProperty('--mid-h', top.offsetTop + mid.offsetHeight + 'px');
    director.setInsets({
      top: top.offsetTop + mid.offsetHeight + 8,
      bottom: innerHeight - controls.getBoundingClientRect().top + (innerWidth > 900 ? 23 : 8),
    });
  };
  if (window.ResizeObserver) { const ro = new ResizeObserver(measure); ro.observe(top); ro.observe(mid); ro.observe(controls); }

  // ── 控制条 ──
  const bPause = el('button', 'btn icon');
  bPause.onclick = () => app.togglePause();
  const speedBtns = app.speeds.map((s) => {
    const b = el('button', 'btn sp', s + '×');
    b.onclick = () => app.setSpeed(s);
    return b;
  });
  const clock = el('div', 'clock');
  const bCam = el('button', 'btn cam');
  bCam.onclick = () => (director.state.mode === 'auto' ? director.setManual() : director.setAuto());
  const bSound = el('button', 'btn');
  bSound.onclick = () => app.toggleSound();
  const bMusic = el('button', 'btn icon music');
  bMusic.onclick = () => app.toggleMusic();
  // 画面风格分段开关：完整 3D 模型 / 几何图形（Canvas 2D 后端只有几何图形，不显示）。状态以渲染器为准，refresh 每帧对齐（G 键也立刻反映）
  const look = createLookSwitch({ text: T.look, on: app.meshOn, onChange: (on) => { if (on !== app.meshOn) app.toggleMesh(); } });
  const bLook = look.el;
  if (!app.canMesh) bLook.style.display = 'none';
  // 触屏没有键盘：F（轮看旗舰）与 0（全局）各给一个按钮，只在触屏上显示
  const bFlag = el('button', 'btn touch', T.touch.flagship);
  bFlag.onclick = () => app.followFlagship();
  const bAll = el('button', 'btn touch', T.touch.overview);
  bAll.onclick = () => app.overview();
  const bNew = el('button', 'btn', T.newGame);
  bNew.onclick = () => app.requestRestart(true);
  const brk = el('i', 'brk');   // 竖屏手机上控制条在这里折成两行
  const cinema = el('button', 'btn cinema',
    '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2 8V4h5m6 0h5v4m0 4v4h-5m-6 0H2v-4"/></svg><span>' + T.cinema.short + '</span>');
  cinema.title = T.cinema.enter;
  cinema.setAttribute('aria-label', T.cinema.enter);
  cinema.setAttribute('aria-keyshortcuts', 'H');
  const dock = el('div', 'cinema-dock');
  const showHud = el('button', 'btn', T.cinema.exit + ' <kbd>' + T.cinema.hint + '</kbd>');
  const pause = el('button', 'btn icon');
  pause.onclick = () => app.togglePause();
  const resumeAuto = el('button', 'btn resume-auto', T.cam.auto + ' <kbd>A</kbd>');
  resumeAuto.title = T.camHint;
  resumeAuto.setAttribute('aria-keyshortcuts', 'A');
  resumeAuto.onclick = () => director.setAuto();
  dock.append(pause, resumeAuto, showHud);
  root.append(dock);
  let idle;
  function reveal() {
    if (!app.clean) return;
    dock.classList.remove('idle');
    clearTimeout(idle);
    idle = setTimeout(() => dock.classList.add('idle'), 2600);
  }
  window.addEventListener('pointermove', reveal, { passive: true });
  window.addEventListener('pointerdown', reveal, { passive: true });
  window.addEventListener('keydown', reveal);
  function clean(active) {
    app.clean = active && !app.orders && !app.endShown;
    director.setClean(app.clean);
    root.classList.toggle('clean', app.clean);
    reveal();
  }
  app.toggleCinema = () => {
    const keyboard = root.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    clean(!app.clean);
    if (keyboard) (app.clean ? showHud : cinema).focus({preventScroll: true});
    else if (root.contains(document.activeElement)) document.activeElement.blur();
  };
  showHud.onclick = cinema.onclick = () => app.toggleCinema();
  controls.append(bPause, ...speedBtns, clock, brk, bCam, cinema, bSound, bMusic, bLook, bFlag, bAll, bNew);

  // 鼠标操作后空格继续控制模拟，键盘 Tab 焦点仍保留原生行为。
  root.addEventListener('click', e => {
    if (e.detail > 0) e.target.closest('button,input,summary')?.blur();
  });
  let command = null, mapDt = 0;
  let world = null, egEl = null, cardEls = [], balEls = [], acc = 0, bannerT = 0, followKey = null, wRows = [];

  // 切换指挥席时保留同一批卡片、花费跳字、事件记录和时间轴。
  function setMode(initial = false) {
    const active = !!app.orders, canReturn = !active && !!world.player;
    root.classList.toggle('commanding', active);
    root.classList.remove('watching');
    clean(app.clean);
    if (active) command ??= playerPanel(root, app, director, onEvents, egCard);
    app.command = active ? command : null;
    app.command?.reset(world);
    help.textContent = active ? T.player.hint : T.help;
    cardEls.forEach(({c}, i) => c.classList.toggle('owned', active && world.player.idx === i));
    for (const rule of meta.querySelectorAll('.rule')) {
      rule.dataset.originalTitle ??= rule.title;
      rule.title = active ? [...rule.querySelectorAll('i:not(.egs)')].map(i=>i.textContent).join(' · ')
        : rule.dataset.originalTitle;
    }
    clock.onclick = canReturn ? () => app.commandSeat() : null;
    clock.title = canReturn ? T.player.backDeck : '';
    clock.style.cursor = canReturn ? 'pointer' : '';
    if (!active && (initial || !world.tick)) say(T.banner.start(sides(world).map(nm)), 3.5);
    refresh(0, true);
    measure();
  }

  function setWorld(w) {
    world = w;
    cards.innerHTML = '';
    balance.innerHTML = '';
    feed.innerHTML = '';
    end.classList.add('hidden');
    const n = w.sides;
    cards.style.setProperty('--n', n);
    cards.style.setProperty('--cols', n <= 4 ? n : 3);   // 竖屏手机：四方以内一行，五六方两行
    cardEls = sides(w).map((F) => {
      const c = el('div', 'card');
      c.style.setProperty('--c', F.color);
      c.innerHTML = `<div class="hd"><span class="nm"><span class="nf">${nm(F)}</span><span class="ns">${tr(F.short)}</span><b class="lv"></b></span><span class="mo">${tr(F.def.motto)}</span></div>
        <div class="bar"><i class="hp"></i></div>
        <div class="row"><span><em>${T.strength}</em><b class="st"></b></span><span><em>${T.ships}</em><b class="sh"></b></span><span><em>${T.facilities}</em><b class="fa"></b></span><span><em>${T.nodes}</em><b class="nd"></b></span></div>
        <div class="eco"><em>${T.credits}</em><b class="cr"></b><span class="in"></span><span class="pops"></span></div>
        <div class="stance"></div>
        <div class="tech"><span class="tk"></span><span class="rf"></span></div>`;
      c.onclick = () => { if (app.orders) return app.camera.glideTo(F.home.alive ? F.home : F.body); director.setManual(); cam.x = F.home.x; cam.y = F.home.y; cam.zoom = Math.max(cam.zoom, 0.5); };
      cards.append(c);
      const q = (s) => c.querySelector(s);
      return { c, hp: q('.hp'), st: q('.st'), sh: q('.sh'), fa: q('.fa'), nd: q('.nd'), in: q('.in'), cr: q('.cr'), pops: q('.pops'), queue: [], popAge: 99, tk: q('.tk'), rf: q('.rf'), lv: q('.lv'), stance: q('.stance') };
    });
    balEls = sides(w).map((F) => { const i = el('i'); i.style.background = F.color; balance.append(i); return i; });
    // 增援条件全场通用，直接公开给观众；无间断模式把常驻的几条都列出来
    const ec = w.endless && w.cfg.endless;
    // 各席 AI 档位：通常全场一致；混档（复盘链接、挑战赛）时逐个列出
    const levels = [...new Set(sides(w).map((F) => F.brain.level || F.brain.id))].map((id) => S.setup.levels[id] || id).join(' / ');
    meta.innerHTML = `<span>${T.seed}</span><b>${w.seed}</b><div class="lvl"><span>${S.setup.strength}</span><b>${levels}</b></div>` + (ec
      ? `<div class="rule" title="${T.endless.note(ec.cooldown)}"><span>${T.endless.rule}</span><b>${T.endless.name}</b><i>${Object.values(w.reinforce.conds).map((c) => tr(c.text)).join(T.endless.or)}</i></div>`
      : `<div class="rule" title="${T.reinforce.note}"><span>${T.reinforce.rule}</span><b>${tr(w.reinforce.cond.name)}</b><i>${tr(w.reinforce.cond.text)}</i><i>${T.reinforce.note}</i></div>`)
      + (w.endless ? '' : `<div class="rule eg"><span>${w.endgame.def.basicPace ? T.eg.basicRule : T.eg.rule}</span><b>${tr(w.endgame.def.name)}</b><i>${T.eg.text[w.endgame.id](w.endgame.def)}</i><i class="egs"></i></div>`);
    egEl = meta.querySelector('.egs');
    banner.classList.remove('show');
    setMode(true);
  }

  function say(text, secs = 4, color) {
    banner.textContent = text;
    banner.style.color = color || '';
    banner.classList.add('show');
    bannerT = secs;
  }

  // to：点这条播报时镜头去哪——{ sq } 跟随那支编队（打不到就去它出发时的位置），{ u } 跟随那艘舰（建筑或已阵亡就看它的位置），
  // 或任何带 x / y 的东西（母星、节点、坐标）。位置在这一刻记下，目标没了也能跳到事发地。
  function push(html, to) {
    const d = el('div', 'item', `<time>${fmt(world.time)}</time>${html}`);
    if (to) {
      const src = to.sq ? to.sq.members[0] : to.u;
      const at = { sq: to.sq || null, u: to.u || null, x: to.x ?? src?.x ?? to.sq?.cx, y: to.y ?? src?.y ?? to.sq?.cy };
      if (at.x !== undefined) { d.classList.add('go'); d.onclick = () => jump(at); }
    }
    feed.prepend(d);
    while (feed.children.length > 7) feed.lastChild.remove();
    setTimeout(() => d.classList.add('old'), 9000);
  }

  function jump(at) {
    let u = null;
    if (at.sq && !at.sq.dead) for (const m of at.sq.members) if (m.alive && (!u || m.value > u.value)) u = m;
    if (!u && at.u?.alive && at.u.mobile) u = at.u;
    app.camera.reset();
    if (u) { director.followUnit(u); return; }
    if (app.orders) return app.camera.glideTo(at.u?.alive ? at.u : at);
    director.setManual();
    const p = at.u?.alive ? at.u : at;
    cam.x = p.x; cam.y = p.y; cam.zoom = Math.max(cam.zoom, 0.5);
  }

  // 每笔花费：存量数字立刻更新并跳一下，旁边飘出一个「−金额」
  function spend(e) {
    const c = cardEls[e.f];
    // 高倍速下同帧可能出现多笔花费。逐笔排队，余额与动画在下一次绘制前只更新一次。
    c.spent = true;
    // 跳字排队：一次只显示一条，见 tickPops
    c.queue.push(`−${Math.round(e.amount)} <u>${e.what.tech ? `${T.tech.lab} ${T.tier[e.what.tech]}` : tr(e.what)}</u>`);
    if (c.queue.length > POP.maxQueue) c.queue.shift();
  }

  // 花费跳字一次只显示一条：新的把旧的顶走，但每条至少停留 POP.min 秒；没有新的则停到 POP.max 秒后淡出。
  function tickPops(dt) {
    for (let i = 0; i < cardEls.length; i++) {
      const c = cardEls[i];
      if (c.spent) {
        c.spent = false;
        text(c.cr, Math.floor(world.factions[i].credits));
        // 切换同一动效的两个名字，无需强制同步布局。
        const first = c.cr.classList.toggle('bump');
        c.cr.classList.toggle('bump-again', !first);
      }
      c.popAge += dt;
      if (c.queue.length && c.popAge >= POP.min) {
        c.pops.innerHTML = '';
        c.pops.append(el('i', '', c.queue.shift()));
        c.popAge = 0;
      } else if (c.popAge >= POP.max && c.pops.firstChild) c.pops.firstChild.classList.add('out');
    }
  }

  function onEvents(events) {
    for (const e of events) {
      const Fs = world.factions;
      switch (e.t) {
        case 'spend': spend(e); break;
        case 'exile':
          push(T.feed.exile(tag(Fs[e.f]), e.by >= 0 ? tag(Fs[e.by]) : '', world.endless ? Infinity : world.cfg.exile.window), Fs[e.f].body);
          say(T.banner.exile(nm(Fs[e.f])), 5, Fs[e.f].color);
          break;
        case 'restored':
          push(T.feed.restored(tag(Fs[e.f]), e.by >= 0 ? tag(Fs[e.by]) : '', Math.round(e.amount)), Fs[e.f].home);
          say(T.banner.restored(nm(Fs[e.f])), 5, Fs[e.f].color);
          if (Fs[e.by]?.alive) cardEls[e.by].queue.push(`<b class="gain">+${Math.round(e.amount)}</b> <u>${T.loot}</u>`);
          if (e.amount > 0) cardEls[e.f].queue.push(`−${Math.round(e.amount)} <u>${T.loot}</u>`);
          break;
        case 'tech': push(T.feed.tech(tag(Fs[e.f]), T.tier[e.id], e.ships.map(tr)), Fs[e.f].home); break;
        case 'reinforce':
          push(T.feed.reinforce(tag(Fs[e.f]), tr(e.cond.text), e.ships), { u: e.units?.[0], x: e.x, y: e.y });
          say(T.banner.reinforce(nm(Fs[e.f]), e.ships), 4, Fs[e.f].color);
          break;
        case 'bounty':
        case 'loot':
          push(T.feed.bounty(tag(Fs[e.f]), tag(Fs[e.from]), Math.round(e.amount)), Fs[e.f].home);
          cardEls[e.f].queue.push(`<b class="gain">+${Math.round(e.amount)}</b> <u>${T.loot}</u>`);
          break;
        case 'launch': push(T.feed.launch(tag(Fs[e.f]), e.tf >= 0 ? tag(Fs[e.tf]) : '', Math.round(e.str)), { sq: e.sq }); break;
        case 'node': push(T.feed.node(tag(Fs[e.f]), tr(e.n.type.name)), e.n); break;
        case 'facility': push(T.feed.newFac(tag(Fs[e.u.f]), tr(e.u.def.name)), { u: e.u }); break;
        case 'platform': push(T.feed.platform(tag(Fs[e.u.f]), tr(e.u.def.name), e.node && tr(e.node.type.name)), { u: e.u }); break;
        case 'built':
          if (e.u.cls === 'L') push(T.feed.rolled(tag(Fs[e.u.f]), tr(e.u.def.name)), { u: e.u });
          if (e.u.def.flagship) say(T.banner.flagship(nm(Fs[e.u.f])), 4.5, Fs[e.u.f].color);
          break;
        case 'death':
          if (e.u.isHome || e.by < 0) break;
          if (e.u.prod) push(T.feed.lostFac(tag(Fs[e.u.f]), tr(e.u.def.name)), { x: e.u.x, y: e.u.y });
          else if (e.u.cls === 'L') push(T.feed.lostShip(tag(Fs[e.u.f]), tr(e.u.def.name)), { x: e.u.x, y: e.u.y });
          break;
        case 'eliminated':
          push(T.feed.out(tag(Fs[e.f]), e.by >= 0 ? tag(Fs[e.by]) : ''), Fs[e.f].body);
          say(T.banner.out(nm(Fs[e.f])), 5, Fs[e.f].color);
          break;
        case 'finaleSoon': say(T.banner.finaleSoon(e.secs), 5, '#ffb04a'); push(T.banner.finaleSoon(e.secs)); break;
        case 'cometWarn': {
          const c = e.c, dir = T.comet.dirs[(Math.round(Math.atan2(c.ey - world.cy, c.ex - world.cx) / (Math.PI / 4)) + 8) % 8];
          say(T.banner.cometSoon, 5, COMET.lane); push(T.banner.cometSoonFeed(dir, e.secs), { x: c.ex, y: c.ey });
          break;
        }
        case 'cometGone': push(T.feed.cometDone(e.c.wrecked, e.c.hurt, e.c.rocks)); break;
        case 'showerWarn': {
          const s = e.s, dir = T.comet.dirs[(Math.round(Math.atan2(s.ey - world.cy, s.ex - world.cx) / (Math.PI / 4)) + 8) % 8];
          say(T.banner.showerSoon, 5, METEOR.lane); push(T.banner.showerSoonFeed(dir, e.secs), { x: s.ex, y: s.ey });
          break;
        }
        case 'showerGone': push(T.feed.showerDone(e.s.hits, e.s.wrecked, e.s.shot)); break;
        case 'finale': say(T.banner.finale, 7, '#ff6a4a'); push(T.banner.finale); break;
        case 'homeless': say(T.banner.homeless(nm(Fs[e.f])), 5, Fs[e.f].color); push(T.banner.homeless(tag(Fs[e.f])), Fs[e.f].body); break;
        case 'burn': say(T.banner.burn, 6, '#ff6a4a'); push(T.banner.burn); break;
        case 'coreSoon': say(T.banner.coreSoon(e.secs), 5, world.endgame.def.color); push(T.banner.coreSoon(e.secs), { x: world.cx, y: world.cy }); break;
        case 'coreRise': say(T.banner.coreRise, 6, world.endgame.def.color); push(T.banner.coreRise, { x: world.cx, y: world.cy }); break;
        case 'coreProgress': push(T.banner.coreProgress(tag(Fs[e.f]), Math.round(e.p * 100)), { x: world.cx, y: world.cy }); if (e.p >= 0.75) say(T.banner.coreProgress(nm(Fs[e.f]), 75), 4, Fs[e.f].color); break;
        case 'coreSeized': say(T.banner.coreSeized(nm(Fs[e.f])), 6, Fs[e.f].color); push(T.banner.coreSeized(tag(Fs[e.f])), { x: world.cx, y: world.cy }); break;
        // Lv6 终极武器：开工、充能、就绪只进播报；首次充能与瞄准另有横幅
        case 'swBuild': push(T.banner.swBuild(tag(Fs[e.f]), swName(Fs[e.f])), { x: e.x, y: e.y }); break;
        case 'swCharge': if (e.free) say(T.banner.swCharge(nm(Fs[e.f]), swName(Fs[e.f]), e.secs, true), 4, Fs[e.f].color); push(T.banner.swCharge(tag(Fs[e.f]), swName(Fs[e.f]), e.secs, e.free), { x: e.x, y: e.y }); break;
        case 'swReady': push(T.banner.swReady(tag(Fs[e.f]), swName(Fs[e.f])), { x: e.x, y: e.y }); break;
        // 瞄准时就出横幅（开火前 aim 秒），给观众切过去的时间；开火那一刻只进播报
        case 'swAim': {
          const E = e.to >= 0 ? Fs[e.to] : null, w = swName(Fs[e.f]);
          if (e.mode === 'base') { say(T.banner.swAimBase(nm(Fs[e.f]), w, nm(E), e.secs), e.secs + 2, Fs[e.f].color); push(T.banner.swAimBase(tag(Fs[e.f]), w, tag(E), e.secs), { x: e.tx, y: e.ty }); }
          else { say(T.banner.swAimFleet(nm(Fs[e.f]), w, E && nm(E), e.secs), e.secs + 2, Fs[e.f].color); push(T.banner.swAimFleet(tag(Fs[e.f]), w, E && tag(E), e.secs), { sq: e.sq, x: e.tx, y: e.ty }); }
          break;
        }
        case 'swFire':
          if (e.mode === 'base') push(T.banner.swBase(tag(Fs[e.f]), swName(Fs[e.f]), tag(Fs[e.to])), { x: e.tx, y: e.ty });
          else push(T.banner.swFleet(tag(Fs[e.f]), swName(Fs[e.f])), { x: e.tx, y: e.ty });
          break;
        case 'swLost': push(T.banner.swLost(tag(Fs[e.f]), swName(Fs[e.f])), { x: e.x, y: e.y }); break;
        case 'invSoon': say(T.banner.invSoon(e.secs), 5, Fs[world.invasion.f].color); push(T.banner.invSoon(e.secs)); break;
        case 'invVanguard': say(T.banner.invVanguard(nm(Fs[e.to]), e.n, e.of), e.n === 1 ? 5 : 3.5, Fs[world.invasion.f].color); push(T.banner.invVanguard(tag(Fs[e.to]), e.n, e.of), { sq: e.sq, x: e.x, y: e.y }); break;
        case 'invRift': { const s = e.main ? T.banner.invRift : T.banner.invRiftMinor(e.n, e.of); say(s, e.main ? 6 : 4, Fs[world.invasion.f].color); push(s, { x: e.x, y: e.y }); break; }
        case 'invReveal': if (!e.main) { say(T.banner.invOutpost, 4, Fs[world.invasion.f].color); push(T.banner.invOutpost, { x: e.x, y: e.y }); } break;
        case 'invStructDown': { const by = e.by >= 0 && e.by < world.sides ? Fs[e.by] : null; const s = tr(e.u.def.name); say(T.banner.invStructDown(s, by && nm(by)), 4, by?.color); push(T.banner.invStructDown(s, by && tag(by)), { x: e.u.x, y: e.u.y }); break; }
        case 'nodeDevoured': push(T.banner.nodeDevoured(tr(e.n.type.name)), e.n); break;
        case 'nodeDrained': push(T.banner.nodeDrained(tr(e.n.type.name)), e.n); break;
        case 'invArrive': say(T.banner.invArrive, 6, Fs[world.invasion.f].color); push(T.banner.invArrive, { x: e.x, y: e.y }); break;
        case 'invWave': if (e.sq.members.some((u) => u.def.tier === 'flagship')) { say(T.banner.invMain(nm(Fs[e.goal])), 5, Fs[world.invasion.f].color); push(T.banner.invMain(tag(Fs[e.goal])), { sq: e.sq, x: e.x, y: e.y }); } break;
        case 'invRage': say(T.banner.invRage(e.k), 4, '#ff6a4a'); push(T.banner.invRage(e.k)); break;
        case 'invMotherDown': { const by = e.by >= 0 && e.by < world.sides ? Fs[e.by] : null; say(T.banner.invMotherDown(by && nm(by)), 5, by?.color); push(T.banner.invMotherDown(by && tag(by)), { x: e.x, y: e.y }); break; }
        case 'invEnd': push(T.banner.invEnd[e.result]); break;
      }
    }
  }

  // 卡片内容只由这里写入；跳过不变的字段，特别是需要重新解析的富文本。
  const markup = new WeakMap();
  function html(el, value) {
    if (markup.has(el) && markup.get(el) === value) return;
    el.innerHTML = value;
    markup.set(el, value);
  }
  function text(el, value) {
    if (!markup.has(el) && el.textContent === String(value)) return;
    markup.delete(el);
    el.textContent = value;
  }

  function refresh(realDt, force) {
    if (!world) return;
    tickPops(realDt);
    look.set(app.meshOn);   // 状态没变时什么也不做
    if (bannerT > 0) { bannerT -= realDt; if (bannerT <= 0) banner.classList.remove('show'); }
    mapDt += realDt;
    if (force || mapDt >= 1/30) {
      mapDt = 0;
      if (!app.clean) minimap.draw(world);
      app.command?.pointer();
    }
    acc += realDt;
    if (!force && acc < 0.2) return;
    acc = 0;

    let total = 0;
    for (const F of sides(world)) if (F.alive) total += F.strength + 60;
    sides(world).forEach((F, i) => {
      const c = cardEls[i];
      c.c.classList.toggle('dead', !F.alive);
      c.hp.style.width = (F.alive && !F.exile ? (F.home.hp / F.home.maxHp) * 100 : 0) + '%';
      text(c.st, Math.round(F.strength));
      text(c.sh, F.ships);
      // 有锻炉加成时把建造倍率跟在设施数后面
      html(c.fa, F.facs.length + (F.buildMul > 1.001 ? ` <small>×${F.buildMul.toFixed(2)}</small>` : ''));
      text(c.nd, F.nodes);
      text(c.cr, Math.floor(F.credits));
      html(c.in, F.alive && (!app.orders || world.tick) ? `+${F.income.toFixed(1)}<small>${T.perSec}</small>` : '');   // 单位单独包一层，迷你卡窄时可以省掉
      const eg = F.alive && egCard(F);
      if (eg) html(c.stance, eg);
      else if (!F.alive) html(c.stance, T.eliminated);
      else if (F.exile) html(c.stance, T.exile(Math.floor(F.exile.progress * 100), Math.max(0, Math.ceil(F.exile.until - world.time))));
      else if (app.orders && F === world.player) text(c.stance, world.finale ? T.player.stopped : T.player.title);
      else if (F.ai.stance === 'attack' && F.ai.focus >= 0) html(c.stance, `${T.stance.attack} → ${tag(world.factions[F.ai.focus])}`);
      else if (F.ai.stance === 'defend' && F.ai.threatBy >= 0) html(c.stance, `${T.stance.defend} ← ${tag(world.factions[F.ai.threatBy])}`);
      else html(c.stance, T.stance[F.ai.stance]);
      const stance = !F.alive ? 'dead' : F.exile ? 'defend' : F.ai.stance;
      if (c.stance.dataset.s !== stance) c.stance.dataset.s = stance;
      // 研发：筹款阶段显示攒了多少，立项后显示研发进度
      const cur = F.tech.current;
      text(c.tk, !F.alive ? '' : !cur ? T.tech.done
        : cur.started ? T.tech.researching(T.tier[cur.id], Math.floor((cur.t / cur.time) * 100))
          : T.tech.funding(T.tier[cur.id], Math.floor((cur.fund / cur.cost) * 100), Math.round(F.tech.share * 100)));
      c.tk.classList.toggle('lab', !!cur && cur.started);
      // 无间断模式：增援可反复来，冷却中显示倒计时
      const wait = world.endless ? Math.ceil(F.reinforce.at + world.cfg.endless.cooldown - world.time) : 0;
      text(c.rf, !F.alive ? '' : world.endless ? (wait > 0 ? T.reinforce.cooling(wait) : T.reinforce.ready) : F.reinforce.done ? T.reinforce.used : T.reinforce.ready);
      c.rf.classList.toggle('used', world.endless ? wait > 0 : F.reinforce.done);
      text(c.lv, `${T.level}${F.tech.level}`);
      balEls[i].style.flexGrow = F.alive ? (F.strength + 60) / total : 0;
    });

    if (egEl) html(egEl, egStatus());
    text(clock, fmt(world.time));
    clock.classList.toggle('danger', world.finale);
    bPause.textContent = app.paused ? '▶' : '❚❚';
    bPause.title = app.paused ? T.resume : T.pause;
    pause.textContent = bPause.textContent;
    pause.title = bPause.title;
    pause.setAttribute('aria-label', pause.title);
    speedBtns.forEach((b, i) => b.classList.toggle('on', app.speeds[i] === app.speed));
    const mode = director.state.mode;
    resumeAuto.classList.toggle('hidden', mode === 'auto');
    bCam.textContent = app.orders ? T.cam.auto + ' C' : mode === 'auto' ? `${T.cam.auto} · ${director.state.label}` : T.camHint;
    bCam.title = bCam.textContent;
    bCam.classList.toggle('on', mode === 'auto');
    bSound.textContent = app.soundOn ? T.sound.on : T.sound.off;
    paintMusicButton(bMusic, app.musicOn, T.music);

    app.command?.refresh();
    refreshFollow();
  }

  function refreshFollow() {
    const u = director.followed;
    if (!u || !u.alive) { follow.classList.add('hidden'); followKey = null; return; }
    const F = world.factions[u.f];
    if (followKey !== u.id) {
      followKey = u.id;
      follow.classList.remove('hidden');
      follow.style.setProperty('--c', F.color);
      follow.innerHTML = `<div class="hd"><span class="nm">${tr(u.def.name)}</span><span class="fc">${tr(F.short)} · ${u.isStructure ? T.structure : T.tier[u.def.tier]}</span></div>
        <div class="bars"><div class="bar"><i class="hp"></i></div>${u.maxShield ? '<div class="bar sh"><i class="shd"></i></div>' : ''}</div>
        <div class="sub"><span class="hpv"></span><span class="kl"></span></div>
        <div class="weps"></div>`;
      const wp = follow.querySelector('.weps');
      wRows = u.mounts.map((m) => {
        const r = el('div', 'wep', `<span class="wn">${tr(m.w.name)}</span><span class="cd"><i></i></span><span class="tg"></span>`);
        wp.append(r);
        return { r, cd: r.querySelector('.cd i'), tg: r.querySelector('.tg') };
      });
    }
    follow.querySelector('.hp').style.width = (u.hp / u.maxHp) * 100 + '%';
    const shd = follow.querySelector('.shd');
    if (shd) shd.style.width = (u.shield / u.maxShield) * 100 + '%';
    follow.querySelector('.hpv').textContent = `${T.hull} ${Math.round(u.hp)}/${u.maxHp}${u.maxShield ? `　${T.shield} ${Math.round(u.shield)}` : ''}`;
    follow.querySelector('.kl').textContent = `${T.kills} ${u.kills}`;
    u.mounts.forEach((m, i) => {
      const row = wRows[i];
      row.cd.style.width = Math.max(0, Math.min(1, 1 - m.cd / m.w.cd)) * 100 + '%';
      const t = m.tgtP || m.tgt;
      const live = t && t.alive;
      row.r.classList.toggle('firing', !!live);
      if (!live) row.tg.textContent = T.target.none;
      else if (m.tgtP) { row.tg.textContent = T.target.P; row.tg.style.color = '#e8ecf6'; }
      else { row.tg.textContent = tr(t.def.name); row.tg.style.color = world.factions[t.f].color; }
    });
  }

  function showEnd() {
    if (app.clean) clean(false);
    const W = world.factions[world.winner];
    end.classList.remove('hidden');
    end.style.setProperty('--c', W.color);
    const rows = sides(world).map((F) => {
      const s = F.stats;
      return `<tr class="${F === W ? 'win' : ''}"><td style="color:${F.color}">${nm(F)}${app.orders && F === world.player ? ' · ' + T.player.you : ''}${F.alive ? '' : `<small>✖ ${fmt(F.diedAt)}</small>`}</td><td>${s.built}</td><td>${s.lost}</td><td>${s.kills}</td><td>${s.facLost}</td><td>${s.intercepts}</td><td>${Math.round(s.dmg / 1000)}k</td></tr>`;
    }).join('');
    const me = app.orders && world.player;
    const result = me ? (me === W ? T.player.victory : T.player.defeat) : tr(W.def.motto);
    const personal = me ? [me.stats.built, me.stats.lost, me.stats.kills].map((n,i) => T.end.cols[i+1] + ' ' + n).join(' · ') : '';
    end.innerHTML = `<div class="panel"><div class="kicker">${result}</div><h1>${T.end.win(nm(W))}</h1>
      <div class="sub">${world.endHow ? T.end.how(T.eg.how[world.endHow]) + '　·　' : ''}${T.end.duration} ${fmt(world.endTime)}　·　${T.seed} ${world.seed}</div>
      ${me ? `<div class="sub">${T.player.you} · ${personal}</div>` : ''}
      ${rankTable()}<table><thead><tr>${T.end.cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>
      <div class="ct">${T.end.chart}</div><canvas class="chart"></canvas>
      <div class="acts"><button class="btn big primary">${T.newGame}</button><button class="btn big">${T.replay}</button></div></div>`;
    const [bn, br] = end.querySelectorAll('.acts .btn');
    bn.onclick = () => app.restart(true);
    br.onclick = () => app.restart(false);
    chart(end.querySelector('.chart'));
  }

  function chart(cv) {
    const w = 560, h = 130, dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = h * dpr;   // 显示尺寸交给样式：宽度随面板，等比缩放
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const tl = world.timeline;
    if (tl.length < 2) return;
    let max = 1;
    for (const p of tl) for (const v of p.s) if (v > max) max = v;
    const tEnd = tl[tl.length - 1].t;
    g.strokeStyle = 'rgba(255,255,255,0.08)';
    g.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { const y = 4 + ((h - 8) * i) / 4; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    sides(world).forEach((F, fi) => {
      g.strokeStyle = F.color;
      g.lineWidth = 2;
      g.lineJoin = 'round';
      g.beginPath();
      tl.forEach((p, i) => {
        const x = (p.t / tEnd) * w, y = h - 4 - (p.s[fi] / max) * (h - 8);
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      });
      g.stroke();
    });
  }

  // ── 终局机制 ──
  // 势力卡状态行：入侵得分；否则 Lv6 武器的建造 / 充能 / 就绪
  function egCard(F) {
    if (world.invasion?.phase === 'active') return `${T.eg.score} <b>${F.score.toFixed(1)}</b>`;
    const S = F.sw, u = S?.u;
    if (!u?.alive) return null;
    const w = swName(F);
    if (S.phase === 'building') return `<b class="egc">${T.eg.swBuilding(w, Math.floor((u.building ? u.building.t / u.building.total : 1) * 100))}</b>`;
    if (S.phase === 'charging') return `<b class="egc">${T.eg.swCharging(w, Math.floor(((world.time - S.at) / (S.until - S.at)) * 100), Math.ceil(S.until - world.time))}</b>`;
    if (S.phase === 'ready') return `<b class="egc">${T.eg.swReady(w)}</b>`;
    if (S.phase === 'aiming') return `<b class="egc">${T.eg.swAiming(w, Math.max(0, Math.ceil(S.aim.fireAt - world.time)))}</b>`;
    return null;
  }

  // 规则栏下的实时状态：星核各家进度 / 入侵倒计时与剩余兵力
  function egStatus() {
    const id = world.endgame.id, d = world.endgame.def;
    if (id === 'core') {
      const C = world.core;
      if (C.phase === 'idle') return T.eg.coreIn(Math.max(0, d.openAt - world.time));
      const head = C.holder === -2 ? T.eg.coreFrozen : C.holder >= 0 ? T.eg.coreHeld : T.eg.coreEmpty;
      const bars = sides(world).filter((F) => C.prog[F.idx] > 0).sort((a, b) => C.prog[b.idx] - C.prog[a.idx])
        .map((F) => `<span style="color:${F.color}">${tr(F.short)} ${Math.floor(C.prog[F.idx] * 100)}%</span>`).join(' · ');
      return head + (bars ? `<br>${bars}` : '');
    }
    if (id === 'invasion') {
      const I = world.invasion;
      if (I.phase === 'idle') return T.eg.invIn(Math.max(0, d.vanguard.at - world.time));
      if (I.phase === 'vanguard') return T.eg.riftIn(Math.max(0, d.arriveAt - world.time));
      if (I.phase === 'rift') return T.eg.riftOpen;
      let n = 0, s = 0;
      for (const u of world.units) if (u.alive && u.f === I.f) { if (u.isStructure) s++; else if (u.value > 0) n++; }
      const M = I.minor, next = M.opened < M.total ? `<br>${T.eg.nextRift(Math.max(0, I.revealAt + d.minor.first + M.opened * d.minor.every - world.time), M.opened + 1, M.total)}` : '';
      return T.eg.invLeft(n, s) + next + (world.rage?.from >= 0 ? `<br>${T.eg.invRage(2 ** world.rage.step)}` : '');
    }
    return '';
  }

  // 入侵局结算：按得分排名
  function rankTable() {
    if (world.endHow !== 'invasion') return '';
    const list = invasionRanking(world);
    return `<div class="ct">${T.eg.invResult[world.invasion.result]}</div><table class="rank"><thead><tr>${T.eg.rankCols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>`
      + list.map((F, i) => `<tr class="${i ? '' : 'win'}"><td>${i + 1}</td><td style="color:${F.color}">${nm(F)}</td><td>${F.score.toFixed(1)}</td><td>${F.invKills}</td></tr>`).join('')
      + '</tbody></table><div class="ct"></div>';
  }

  return { setMode, setWorld, onEvents, refresh, showEnd, say };
}
