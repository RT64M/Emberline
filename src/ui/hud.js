// 界面：势力卡、实力对比条、事件播报、流速控制、单舰跟随面板、横幅、结算页。
import { T } from './i18n.js';
import { tr } from '../i18n/lang.js';
import { createMinimap } from './minimap.js';
import { createLookSwitch } from './lookswitch.js';
import { COMET } from '../render/comet.js';
import { ranking as invasionRanking } from '../sim/systems/invasion.js';
import { SUPERWEAPONS } from '../data/index.js';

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
  };
  if (window.ResizeObserver) { const ro = new ResizeObserver(measure); ro.observe(top); ro.observe(controls); }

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
  bNew.onclick = () => app.restart(true);
  const brk = el('i', 'brk');   // 竖屏手机上控制条在这里折成两行
  controls.append(bPause, ...speedBtns, clock, brk, bCam, bSound, bLook, bFlag, bAll, bNew);

  let world = null, egEl = null, cardEls = [], balEls = [], acc = 0, bannerT = 0, followKey = null, wRows = [];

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
      c.onclick = () => { director.setManual(); cam.x = F.home.x; cam.y = F.home.y; cam.zoom = Math.max(cam.zoom, 0.5); };
      cards.append(c);
      const q = (s) => c.querySelector(s);
      return { c, hp: q('.hp'), st: q('.st'), sh: q('.sh'), fa: q('.fa'), nd: q('.nd'), in: q('.in'), cr: q('.cr'), pops: q('.pops'), queue: [], popAge: 99, tk: q('.tk'), rf: q('.rf'), lv: q('.lv'), stance: q('.stance') };
    });
    balEls = sides(w).map((F) => { const i = el('i'); i.style.background = F.color; balance.append(i); return i; });
    // 增援条件全场通用，直接公开给观众；无间断模式把常驻的几条都列出来
    const ec = w.endless && w.cfg.endless;
    meta.innerHTML = `<span>${T.seed}</span><b>${w.seed}</b>` + (ec
      ? `<div class="rule" title="${T.endless.note(ec.cooldown)}"><span>${T.endless.rule}</span><b>${T.endless.name}</b><i>${Object.values(w.reinforce.conds).map((c) => tr(c.text)).join(T.endless.or)}</i></div>`
      : `<div class="rule" title="${T.reinforce.note}"><span>${T.reinforce.rule}</span><b>${tr(w.reinforce.cond.name)}</b><i>${tr(w.reinforce.cond.text)}</i><i>${T.reinforce.note}</i></div>`)
      + (w.endless ? '' : `<div class="rule eg"><span>${T.eg.rule}</span><b>${tr(w.endgame.def.name)}</b><i>${T.eg.text[w.endgame.id](w.endgame.def)}</i><i class="egs"></i></div>`);
    egEl = meta.querySelector('.egs');
    say(T.banner.start(sides(w).map(nm)), 3.5);
    refresh(0, true);
  }

  function say(text, secs = 4, color) {
    banner.textContent = text;
    banner.style.color = color || '';
    banner.classList.add('show');
    bannerT = secs;
  }

  function push(html) {
    const d = el('div', 'item', `<time>${fmt(world.time)}</time>${html}`);
    feed.prepend(d);
    while (feed.children.length > 7) feed.lastChild.remove();
    setTimeout(() => d.classList.add('old'), 9000);
  }

  // 每笔花费：存量数字立刻更新并跳一下，旁边飘出一个「−金额」
  function spend(e) {
    const c = cardEls[e.f];
    c.cr.textContent = Math.floor(world.factions[e.f].credits);
    c.cr.classList.remove('bump');
    void c.cr.offsetWidth;   // 强制重排，让动画能连续重放
    c.cr.classList.add('bump');
    // 跳字排队：一次只显示一条，见 tickPops
    c.queue.push(`−${Math.round(e.amount)} <u>${e.what.tech ? `${T.tech.lab} ${T.tier[e.what.tech]}` : tr(e.what)}</u>`);
    if (c.queue.length > POP.maxQueue) c.queue.shift();
  }

  // 花费跳字一次只显示一条：新的把旧的顶走，但每条至少停留 POP.min 秒；没有新的则停到 POP.max 秒后淡出。
  function tickPops(dt) {
    for (const c of cardEls) {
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
          push(T.feed.exile(tag(Fs[e.f]), e.by >= 0 ? tag(Fs[e.by]) : '', world.endless ? Infinity : world.cfg.exile.window));
          say(T.banner.exile(nm(Fs[e.f])), 5, Fs[e.f].color);
          break;
        case 'restored':
          push(T.feed.restored(tag(Fs[e.f]), e.by >= 0 ? tag(Fs[e.by]) : '', Math.round(e.amount)));
          say(T.banner.restored(nm(Fs[e.f])), 5, Fs[e.f].color);
          if (Fs[e.by]?.alive) cardEls[e.by].queue.push(`<b class="gain">+${Math.round(e.amount)}</b> <u>${T.loot}</u>`);
          if (e.amount > 0) cardEls[e.f].queue.push(`−${Math.round(e.amount)} <u>${T.loot}</u>`);
          break;
        case 'tech': push(T.feed.tech(tag(Fs[e.f]), T.tier[e.id], e.ships.map(tr))); break;
        case 'reinforce':
          push(T.feed.reinforce(tag(Fs[e.f]), tr(e.cond.text), e.ships));
          say(T.banner.reinforce(nm(Fs[e.f]), e.ships), 4, Fs[e.f].color);
          break;
        case 'bounty':
          push(T.feed.bounty(tag(Fs[e.f]), tag(Fs[e.from]), Math.round(e.amount)));
          cardEls[e.f].queue.push(`<b class="gain">+${Math.round(e.amount)}</b> <u>${T.loot}</u>`);
          break;
        case 'launch': push(T.feed.launch(tag(Fs[e.f]), e.tf >= 0 ? tag(Fs[e.tf]) : '', Math.round(e.str))); break;
        case 'node': push(T.feed.node(tag(Fs[e.f]), tr(e.n.type.name))); break;
        case 'facility': push(T.feed.newFac(tag(Fs[e.u.f]), tr(e.u.def.name))); break;
        case 'platform': push(T.feed.platform(tag(Fs[e.u.f]), tr(e.u.def.name), e.node && tr(e.node.type.name))); break;
        case 'built':
          if (e.u.cls === 'L') push(T.feed.rolled(tag(Fs[e.u.f]), tr(e.u.def.name)));
          if (e.u.def.flagship) say(T.banner.flagship(nm(Fs[e.u.f])), 4.5, Fs[e.u.f].color);
          break;
        case 'death':
          if (e.u.isHome || e.by < 0) break;
          if (e.u.prod) push(T.feed.lostFac(tag(Fs[e.u.f]), tr(e.u.def.name)));
          else if (e.u.cls === 'L') push(T.feed.lostShip(tag(Fs[e.u.f]), tr(e.u.def.name)));
          break;
        case 'eliminated':
          push(T.feed.out(tag(Fs[e.f]), e.by >= 0 ? tag(Fs[e.by]) : ''));
          say(T.banner.out(nm(Fs[e.f])), 5, Fs[e.f].color);
          break;
        case 'finaleSoon': say(T.banner.finaleSoon(e.secs), 5, '#ffb04a'); push(T.banner.finaleSoon(e.secs)); break;
        case 'cometWarn': {
          const c = e.c, dir = T.comet.dirs[(Math.round(Math.atan2(c.ey - world.cy, c.ex - world.cx) / (Math.PI / 4)) + 8) % 8];
          say(T.banner.cometSoon(dir, e.secs), 5, COMET.lane); push(T.banner.cometSoon(dir, e.secs));
          break;
        }
        case 'cometGone': push(T.feed.cometDone(e.c.wrecked, e.c.hurt, e.c.rocks)); break;
        case 'finale': say(T.banner.finale, 7, '#ff6a4a'); push(T.banner.finale); break;
        case 'homeless': say(T.banner.homeless(nm(Fs[e.f])), 5, Fs[e.f].color); push(T.banner.homeless(tag(Fs[e.f]))); break;
        case 'burn': say(T.banner.burn, 6, '#ff6a4a'); push(T.banner.burn); break;
        case 'coreSoon': say(T.banner.coreSoon(e.secs), 5, world.endgame.def.color); push(T.banner.coreSoon(e.secs)); break;
        case 'coreRise': say(T.banner.coreRise, 6, world.endgame.def.color); push(T.banner.coreRise); break;
        case 'coreProgress': push(T.banner.coreProgress(tag(Fs[e.f]), Math.round(e.p * 100))); if (e.p >= 0.75) say(T.banner.coreProgress(nm(Fs[e.f]), 75), 4, Fs[e.f].color); break;
        case 'coreSeized': say(T.banner.coreSeized(nm(Fs[e.f])), 6, Fs[e.f].color); push(T.banner.coreSeized(tag(Fs[e.f]))); break;
        // Lv6 终极武器：开工、充能、就绪只进播报，充能与开火另有横幅
        case 'swBuild': push(T.banner.swBuild(tag(Fs[e.f]), swName(Fs[e.f]))); break;
        case 'swCharge': if (e.free) say(T.banner.swCharge(nm(Fs[e.f]), swName(Fs[e.f]), e.secs, true), 4, Fs[e.f].color); push(T.banner.swCharge(tag(Fs[e.f]), swName(Fs[e.f]), e.secs, e.free)); break;
        case 'swReady': push(T.banner.swReady(tag(Fs[e.f]), swName(Fs[e.f]))); break;
        case 'swFire':
          if (e.mode === 'base') { say(T.banner.swBase(nm(Fs[e.f]), swName(Fs[e.f]), nm(Fs[e.to])), 6, Fs[e.f].color); push(T.banner.swBase(tag(Fs[e.f]), swName(Fs[e.f]), tag(Fs[e.to]))); }
          else { say(T.banner.swFleet(nm(Fs[e.f]), swName(Fs[e.f])), 5, Fs[e.f].color); push(T.banner.swFleet(tag(Fs[e.f]), swName(Fs[e.f]))); }
          break;
        case 'swLost': push(T.banner.swLost(tag(Fs[e.f]), swName(Fs[e.f]))); break;
        case 'invSoon': say(T.banner.invSoon(e.secs), 5, Fs[world.invasion.f].color); push(T.banner.invSoon(e.secs)); break;
        case 'invArrive': say(T.banner.invArrive, 6, Fs[world.invasion.f].color); push(T.banner.invArrive); break;
        case 'invWave': if (e.sq.members.some((u) => u.def.tier === 'flagship')) { say(T.banner.invMain(nm(Fs[e.goal])), 5, Fs[world.invasion.f].color); push(T.banner.invMain(tag(Fs[e.goal]))); } break;
        case 'invRage': say(T.banner.invRage(e.k), 4, '#ff6a4a'); push(T.banner.invRage(e.k)); break;
        case 'invMotherDown': { const by = e.by >= 0 && e.by < world.sides ? Fs[e.by] : null; say(T.banner.invMotherDown(by && nm(by)), 5, by?.color); push(T.banner.invMotherDown(by && tag(by))); break; }
        case 'invEnd': push(T.banner.invEnd[e.result]); break;
      }
    }
  }

  function refresh(realDt, force) {
    if (!world) return;
    tickPops(realDt);
    look.set(app.meshOn);   // 状态没变时什么也不做
    if (bannerT > 0) { bannerT -= realDt; if (bannerT <= 0) banner.classList.remove('show'); }
    acc += realDt;
    if (!force && acc < 0.2) return;
    acc = 0;

    let total = 0;
    for (const F of sides(world)) if (F.alive) total += F.strength + 60;
    sides(world).forEach((F, i) => {
      const c = cardEls[i];
      c.c.classList.toggle('dead', !F.alive);
      c.hp.style.width = (F.alive && !F.exile ? (F.home.hp / F.home.maxHp) * 100 : 0) + '%';
      c.st.textContent = Math.round(F.strength);
      c.sh.textContent = F.ships;
      // 有锻炉加成时把建造倍率跟在设施数后面
      c.fa.innerHTML = F.facs.length + (F.buildMul > 1.001 ? ` <small>×${F.buildMul.toFixed(2)}</small>` : '');
      c.nd.textContent = F.nodes;
      c.cr.textContent = Math.floor(F.credits);
      c.in.innerHTML = F.alive ? `+${F.income.toFixed(1)}<small>${T.perSec}</small>` : '';   // 单位单独包一层，迷你卡窄时可以省掉
      if (!F.alive) c.stance.innerHTML = T.eliminated;
      else if (F.exile) c.stance.innerHTML = T.exile(Math.floor(F.exile.progress * 100), Math.max(0, Math.ceil(F.exile.until - world.time)));
      else if (F.ai.stance === 'attack' && F.ai.focus >= 0) c.stance.innerHTML = `${T.stance.attack} → ${tag(world.factions[F.ai.focus])}`;
      else if (F.ai.stance === 'defend' && F.ai.threatBy >= 0) c.stance.innerHTML = `${T.stance.defend} ← ${tag(world.factions[F.ai.threatBy])}`;
      else c.stance.innerHTML = T.stance[F.ai.stance];
      const eg = egCard(F);
      if (eg && F.alive) c.stance.innerHTML = eg;
      c.stance.dataset.s = !F.alive ? 'dead' : F.exile ? 'defend' : F.ai.stance;
      // 研发：筹款阶段显示攒了多少，立项后显示研发进度
      const cur = F.tech.current;
      c.tk.textContent = !F.alive ? '' : !cur ? T.tech.done
        : cur.started ? T.tech.researching(T.tier[cur.id], Math.floor((cur.t / cur.time) * 100))
          : T.tech.funding(T.tier[cur.id], Math.floor((cur.fund / cur.cost) * 100), Math.round(F.ai.techShare * 100));
      c.tk.classList.toggle('lab', !!cur && cur.started);
      // 无间断模式：增援可反复来，冷却中显示倒计时
      const wait = world.endless ? Math.ceil(F.reinforce.at + world.cfg.endless.cooldown - world.time) : 0;
      c.rf.textContent = !F.alive ? '' : world.endless ? (wait > 0 ? T.reinforce.cooling(wait) : T.reinforce.ready) : F.reinforce.done ? T.reinforce.used : T.reinforce.ready;
      c.rf.classList.toggle('used', world.endless ? wait > 0 : F.reinforce.done);
      c.lv.textContent = `${T.level}${F.tech.level}`;
      balEls[i].style.flexGrow = F.alive ? (F.strength + 60) / total : 0;
    });

    if (egEl) egEl.innerHTML = egStatus();
    clock.textContent = fmt(world.time);
    clock.classList.toggle('danger', world.finale);
    bPause.textContent = app.paused ? '▶' : '❚❚';
    bPause.title = app.paused ? T.resume : T.pause;
    speedBtns.forEach((b, i) => b.classList.toggle('on', app.speeds[i] === app.speed));
    const mode = director.state.mode;
    bCam.textContent = mode === 'auto' ? `${T.cam.auto} · ${director.state.label}` : T.camHint;
    bCam.classList.toggle('on', mode === 'auto');
    bSound.textContent = app.soundOn ? T.sound.on : T.sound.off;

    minimap.draw(world);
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
    const W = world.factions[world.winner];
    end.classList.remove('hidden');
    end.style.setProperty('--c', W.color);
    const rows = sides(world).map((F) => {
      const s = F.stats;
      return `<tr class="${F === W ? 'win' : ''}"><td style="color:${F.color}">${nm(F)}${F.alive ? '' : `<small>✖ ${fmt(F.diedAt)}</small>`}</td><td>${s.built}</td><td>${s.lost}</td><td>${s.kills}</td><td>${s.facLost}</td><td>${s.intercepts}</td><td>${Math.round(s.dmg / 1000)}k</td></tr>`;
    }).join('');
    end.innerHTML = `<div class="panel"><div class="kicker">${tr(W.def.motto)}</div><h1>${T.end.win(nm(W))}</h1>
      <div class="sub">${world.endHow ? T.end.how(T.eg.how[world.endHow]) + '　·　' : ''}${T.end.duration} ${fmt(world.endTime)}　·　${T.seed} ${world.seed}</div>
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
      if (I.phase === 'idle') return T.eg.invIn(Math.max(0, d.arriveAt - world.time));
      let n = 0;
      for (const u of world.units) if (u.alive && u.f === I.f && u.value > 0) n++;
      return T.eg.invLeft(n) + (world.rage?.from >= 0 ? `<br>${T.eg.invRage(2 ** world.rage.step)}` : '');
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

  return { setWorld, onEvents, refresh, showEnd, say };
}
