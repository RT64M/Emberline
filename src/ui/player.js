import { tr } from '../i18n/lang.js';
import { S } from '../shell/text.js';
import { T } from './i18n.js';
import { UNIT_DEFS, SUPERWEAPONS } from '../data/index.js';
import { fullyDelegated, autoCombat, autoTarget, canSpend, offers, purchase, setAssist, setBudget, setFleetTactics, splitSize } from '../sim/player.js';
import { orderColor } from '../app/orders.js';

const p = T.player;
const pct = n => Math.floor(n*100)+'%';
const hull = list => list.reduce((sum,u) => sum + u.hp/u.maxHp,0) / Math.max(1,list.length);
const nameOf = target => tr(target?.def?.name || target?.type?.name || '');
const title = o => p[o?.type] || p.idle;
const describe = o => {
  const name = nameOf(o?.unit || o?.node);
  return title(o) + (name ? ' → ' + name : '');
};
function letters(n) {
  return (n>=26 ? letters(Math.floor(n/26)-1) : '') + String.fromCharCode(65+n%26);
}
const button = (key,text,hotkey='') => `<button type="button" class="btn" data-act="${key}">${text}${hotkey ? '<kbd>'+hotkey+'</kbd>' : ''}</button>`;

export function playerPanel(root, app, director, onEvents, egCard) {
  const phone = matchMedia('(max-width:600px)');
  const landscape = matchMedia('(max-height:560px)');
  const viewKeys = [['base','⌂',p.base,'Home'],['focus','◎',p.focus,'F'],['overview','⛶',T.touch.overview,'0'],
    ['in','＋',p.zoomIn,'+'],['out','−',p.zoomOut,'−']];
  const panel = document.createElement('div');
  panel.className = 'cmd';
  panel.innerHTML = `
    <aside class="cmd-dock glass" aria-label="${p.dock}">
      <button class="cmd-head" data-act="fold"><strong class="name"></strong>
        <span class="funds"></span><span class="income"></span><small class="ratio"></small><b class="caret"></b>
      </button>
      <div class="cmd-scroll">
      <div class="assign">
        <div class="pair"><strong>${p.assist}</strong><small class="ai-level"></small><button class="btn watch-all" data-act="watch" title="${p.watchHint}">${p.watchAll}</button></div>
        ${Object.entries(p.roles).map(([k,[name,desc,hint]])=>
          `<button class="role" data-ai="${k}" title="${hint}" role="switch" aria-label="${name} · ${desc}">
            <b>${name}</b><small>${desc}</small><span></span><i></i>
          </button>`).join('')}
      </div>
      <nav class="tabs"><button class="btn" data-tab="0">${p.manage}</button>
        <button class="btn" data-tab="2">${p.fleet} <b class="ships-count"></b></button></nav>
      <div class="cmd-body">
        <div class="lock"></div>
        <section class="budget" data-page="0">
          <div class="pair"><b class="lab"></b><span class="industry"></span></div>
          <input type="range" min="0" max="100" step="5" aria-label="${p.balance}">
          <div class="pair"><span class="project"></span><strong class="amount"></strong></div>
          <div class="meter"><i></i></div>
          <div class="research offers"></div>
        </section>
        <section class="production" data-page="0">
          <div class="pair"><strong class="slots"></strong><label title="${p.autoHint}"><input type="checkbox"><span>${p.shipOnly}</span></label></div>
          <div class="berths"></div>
          <div class="catalog"></div>
        </section>
        <section class="fleet" data-page="2">
          <div class="pair"><strong class="coverage"></strong><small>${p.groups}</small></div>
          <div class="fleet-actions">${button('split',p.split,'V')}${button('control',p.delegate,'T')}</div>
          <small class="split-hint">${p.splitHint}</small>
          <div class="groups"></div>
        </section>
      </div>
      </div>
      <footer>${button('keys',p.keys,'?')}<span class="mode"></span></footer>
    </aside>
    <div class="cmd-view glass">${viewKeys.map(([k,icon,name,hot]) =>
      `<button class="btn" data-view="${k}" title="${name} (${hot})" aria-label="${name}">${icon}</button>`).join('')}</div>
    <div class="cmd-bar glass">
      <button class="btn wallet" data-act="fold"><span></span><small></small></button>
      <button class="summary" data-act="fleet" title="${p.fleet} · ${p.split} / ${p.control}"><strong></strong><small></small><span class="meter"><i></i></span></button>
      ${button('all',p.all,'Q')}${button('stop',p.stop,'X')}${button('return',p.home,'H')}${button('focus',p.focus,'F')}
      ${button('box',p.box)}${button('add',p.add)}<button class="btn" data-act="clear" title="${p.clear} (Esc)" aria-label="${p.clear}">×</button>
    </div>
    <div class="cmd-note glass" role="status" hidden></div>
    <div class="cmd-hint glass" hidden></div>
    <div class="cmd-state">
      <div class="brief glass">
        <div class="pair"><strong>${p.brief}</strong><button class="btn" data-act="dismiss" aria-label="${p.close}">×</button></div>
        <div class="prep">${p.prepare}</div><div class="kbd-only">${p.pan}<br>${p.hint}</div>
        <div class="touch-only">${p.touchPan}<br>${p.touch}</div>
        ${button('start','▶  '+p.paused,'Space')}
      </div>
      <button class="paused glass" data-act="start">▶　${p.planning}</button>
      <button class="alert glass" data-view="base">${p.alert}</button>
      <div class="exile glass"><strong></strong><div class="meter"><i></i></div><small>${p.remnant}</small><button class="btn" data-view="base">${p.ruins}</button></div>
    </div>
    <div class="cmd-keys glass" hidden>
      <div class="pair"><strong>${p.keys}</strong><button class="btn" data-act="keys" aria-label="${p.close}">×</button></div>
      <p>${p.pan}<br>${p.hint}<br>${p.touchPan}</p>
      ${[['Q',p.all],['X',p.stop],['H',p.home],['V',p.split],['T',p.control],['F',p.focus+' · '+p.follow],['Home',p.base],['0',T.touch.overview],
        ['C',T.cam.auto],['Space',T.pause+' / '+T.resume],['1–5','0.5× — 8×'],['Esc',p.clear],['N / R',T.newGame+' / '+T.replay]]
        .map(([k,s])=>`<div class="pair"><kbd>${k}</kbd>${s}</div>`).join('')}
    </div>`;
  root.append(panel);
  const q = s => panel.querySelector(s);
  const dock = q('.cmd-dock'), bar = q('.cmd-bar'), slider = q('[type=range]'), auto = q('[type=checkbox]');
  const note = q('.cmd-note'), tip = q('.cmd-hint'), keys = q('.cmd-keys'), brief = q('.brief');
  const switches = [...panel.querySelectorAll('button[data-ai]')];
  const buttons = new Map(), rows = new Map();
  let labels, count, folded, dismissed, timer, lastFunds, lastSlots, wasAlive;
  function notice(text, color, duration=1900) {
    clearTimeout(timer);
    note.hidden = false;
    note.textContent = text;
    note.style.color = color || '';
    timer = setTimeout(() => { note.hidden = true; },duration);
  }
  function inspect(t) {
    const F = app.world.factions[t.f ?? t.owner];
    notice([nameOf(t),F && tr(F.short),t.maxHp && pct(t.hp/t.maxHp)].filter(Boolean).join(' · '),F?.color);
  }
  function setFold(value, save=false) {
    folded = value;
    dock.classList.toggle('folded',value);
    q('.caret').textContent = value ? '+' : '−';
    for (const b of panel.querySelectorAll('[data-act=fold]')) {
      b.setAttribute('aria-expanded',String(!value));
      b.title = p.dock;
    }
    if (save && !phone.matches && !landscape.matches) {
      try { localStorage.setItem('emberline.cmdDock',value ? 'closed' : 'open'); } catch {}
    }
  }
  function defaultFold() {
    let v;
    try { v = localStorage.getItem('emberline.cmdDock'); } catch {}
    setFold(phone.matches || landscape.matches || v==='closed');
  }
  phone.addEventListener('change',defaultFold);
  landscape.addEventListener('change',defaultFold);
  function tab(i) {
    dock.dataset.page = String(i);
    for (const b of dock.querySelectorAll('[data-tab]')) {
      const current = b.dataset.tab===String(i);
      b.classList.toggle('on',current);
      b.setAttribute('aria-pressed',String(current));
    }
    q('.cmd-body').scrollTop = 0;
  }
  function help() { keys.hidden = !keys.hidden; }
  function close() {
    if (!keys.hidden) keys.hidden = true;
    else if (!brief.hidden) { dismissed = true; refresh(); }
    else if (!folded && phone.matches) setFold(true);
    else if (app.orders.drawBox || app.orders.add) { app.orders.drawBox = app.orders.add = false; refresh(); }
    else return false;
    return true;
  }
  panel.addEventListener('click',e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const o = app.orders, d = b.dataset;
    if (!o) return;
    if (d.act === 'watch') return app.watch();
    if (d.ai) {
      const w = app.world, enabled = !w.player.assist[d.ai];
      if (setAssist(w,d.ai,enabled)) {
        if (fullyDelegated(w)) return app.watch();
        if (d.ai === 'strategy') o.ping = null;
        notice(p.roles[d.ai][0]+' · '+(enabled ? p.assist : p.manual),enabled ? w.player.color : '');
      }
    }
    else if (d.view) app.camera.view(d.view);
    else if (d.tab !== undefined) tab(d.tab);
    else if (d.act === 'fold') setFold(!folded,true);
    else if (d.act === 'fleet') {
      setFold(false);
      tab(2);
      refresh();
      if (landscape.matches) q('.fleet').scrollIntoView({block:'nearest'});
    }
    else if (d.act === 'keys') help();
    else if (d.act === 'dismiss') dismissed = true;
    else if (d.act === 'start') { dismissed = true; if (app.paused) app.togglePause(); }
    else if (d.act && o.active) {
      if (d.act === 'focus') app.camera.view('focus');
      else {
        app.camera.manual();
        if (d.act === 'all') o.all();
        else if (d.act === 'clear') o.select([]);
        else if (d.act === 'add') o.add = !o.add;
        else if (d.act === 'box') o.drawBox = !o.drawBox;
        else o.send(d.act);
      }
    }
    if (app.orders) refresh();
  });
  slider.oninput = auto.onchange = () => {
    setBudget(app.world, slider.disabled ? app.world.player.tech.share : slider.valueAsNumber/100, auto.checked);
    refresh();
  };

  function showOffers(w,F) {
    const list = offers(w), ids = new Set(list.map(item => item.id));
    const ships = new Set(F.def.roster.map(([id]) => id));
    const special = SUPERWEAPONS[F.def.superweapon]?.structure;
    for (const [id,b] of buttons) if (!ids.has(id)) { b.remove(); buttons.delete(id); }
    for (const {id,cost,reason} of list) {
      const name = id === 'research' || id === 'charge' ? p[id] : tr(UNIT_DEFS[id].name);
      let b = buttons.get(id);
      if (!b) {
        b = document.createElement('button');
        b.className = 'offer';
        const group = id === 'research' ? '.research' : ships.has(id) ? '.ships' :
          id === 'charge' || id === special ? '.strategy' : '.facilities';
        b.innerHTML = '<span></span><b></b>';
        b.firstChild.textContent = name;
        b.onclick = () => {
          const start = w.events.length;
          if (purchase(w,id)) {
            onEvents(w.events.slice(start));
            notice(p.placed+' · '+name,F.color);
          } else notice(p.invalid);
        };
        q(group).append(b);
        buttons.set(id,b);
      }
      b.disabled = !!reason;
      b.classList.toggle('short',reason === 'funds');
      b.title = name+' · '+Math.ceil(cost)+(reason ? ' · '+p[reason] : '');
      b.lastChild.textContent = reason === 'funds' ? p.short(Math.ceil(cost-F.credits)) : p[reason] || '◆ '+Math.ceil(cost);
    }
    const sw = egCard(F) || '';
    q('.sw-status').innerHTML = sw;
    for (const group of q('.catalog').children) group.hidden = !group.lastElementChild.childElementCount && !(group.querySelector('.sw-status') && sw);
  }

  function economy(w,F) {
    const c = F.tech.current, share = !c || c.started ? 0 : Math.round(100*F.tech.share);
    const funds = Math.floor(F.credits);
    if (lastFunds !== funds) {
      if (lastFunds > funds) q('.funds').animate?.([{opacity:0.45},{opacity:1}],220);
      lastFunds = funds;
      q('.funds').textContent = funds.toLocaleString('en-US');
    }
    q('.wallet span').textContent = p.openDesk+(folded ? ' ▴' : ' ▾');
    q('.wallet small').textContent = '◆ '+funds;
    q('.income').textContent = w.tick ? '+'+F.income.toFixed(1)+T.perSec : '—'+T.perSec;
    q('.lock').hidden = canSpend(w);
    q('.lock').textContent = w.finale ? p.stopped : p.lostBase;
    q('.budget').hidden = q('.production').hidden = !canSpend(w);
    if (!canSpend(w) || folded) return;
    slider.disabled = F.assist.economy || !c || c.started;
    slider.step = F.assist.economy ? '1' : '5';
    if (slider.valueAsNumber !== share) slider.value = share;
    slider.style.setProperty('--share',share+'%');
    auto.disabled = F.assist.economy;
    auto.parentElement.title = F.assist.economy ? p.roles.economy[2] : p.autoHint;
    auto.nextElementSibling.textContent = F.assist.economy ? p.assist : p.shipOnly;
    auto.checked = F.autoBuild;
    q('.lab').textContent = (F.assist.economy ? 'AI · ' : '')+T.tech.lab+' '+share+'%';
    q('.industry').textContent = p.industry+' '+(100-share)+'%';
    const progress = !c ? 1 : c.started ? c.t/c.time : c.fund/c.cost;
    q('.project').textContent = !c ? T.tech.done : T.tier[c.id] + (c.started ? ' · '+p.next : '');
    q('.amount').textContent = !c || c.started ? pct(progress) : Math.floor(c.fund)+' / '+c.cost;
    q('.budget .meter i').style.width = pct(progress);
    const slots = F.facs.filter(f=>f.alive && !f.building).flatMap(f=>f.prod.slots);
    const building = F.facs.filter(f=>f.alive && f.building);
    q('.slots').textContent = p.slots(slots.filter(s=>!s.hull).length)+'/'+slots.length;
    const cells = slots.map(s => {
      if (!s.hull) return '<i></i>';
      const name = tr(UNIT_DEFS[s.hull].name);
      return `<i title="${name} ${pct(s.progress)}" style="--progress:${pct(s.progress)}">${name[0]}</i>`;
    }).join('') + building.map(f=>`<small>${nameOf(f)} ${pct(f.building.t/f.building.total)}</small>`).join('');
    if (lastSlots !== cells) q('.berths').innerHTML = lastSlots = cells;
    showOffers(w,F);
  }

  // 行按 squad 身份复用，舰队增减或改令不会吞掉第二次点击。
  function fleet(o,w,F) {
    const groups = new Map();
    const ships = o.ships();
    const assigned = ships.filter(u=>autoTarget(F,u.squad)).length;
    q('.ratio').textContent = p.activeAI(assigned);
    if (folded) return;
    const combat = ships.filter(u=>autoCombat(F,u.squad)).length;
    for (const b of switches) {
      const key = b.dataset.ai, linked = key === 'tactics' && F.assist.strategy;
      const on = linked || F.assist[key];
      const count = key === 'strategy' ? assigned : combat;
      const mixed = key !== 'economy' && count !== (on ? ships.length : 0);
      b.setAttribute('aria-checked',String(on));
      b.querySelector('span').textContent = mixed ? 'AI '+count+'/'+ships.length : linked ? p.linked : on ? 'AI' : p.manual;
      b.disabled = linked || (key === 'economy' && !canSpend(w));
    }
    q('.ships-count').textContent = ships.length;
    q('.coverage').textContent = p.coverage(assigned,ships.length);
    for (const u of ships) {
      const sq = u.squad === F.reserve ? null : u.squad;
      if (!groups.has(sq)) groups.set(sq,[]);
      groups.get(sq).push(u);
    }
    for (const [sq,row] of rows) if (!groups.has(sq)) { row.remove(); rows.delete(sq); }
    for (const [sq,list] of groups) {
      if (sq && !labels.has(sq)) labels.set(sq,letters(count++));
      let row = rows.get(sq);
      if (!row) {
        row = document.createElement('div');
        row.innerHTML = `<button class="btn"><em></em><span></span><b></b><i class="meter"><i></i></i></button>
          <button class="btn fleet-ai">${p.roles.strategy[0]}</button><button class="btn fleet-combat">${p.roles.tactics[0]}</button>
          <button class="btn" aria-label="${p.focus}" title="${p.focus}">◎</button>`;
        row.querySelector('.fleet-ai').onclick = () => {
          o.select(row.units);
          o.send('control');
        };
        row.querySelector('.fleet-combat').onclick = () => {
          const group = sq || F.reserve;
          setFleetTactics(w,group,!autoCombat(F,group));
        };
        row.firstChild.onclick = e => {
          app.camera.manual();
          o.select(row.units,e.shiftKey || o.add);
          if (e.detail === 2) app.camera.view('focus');
        };
        row.lastChild.onclick = () => {
          app.camera.manual();
          o.select(row.units);
          app.camera.view('focus');
          if (phone.matches) setFold(true);
        };
        q('.groups').append(row);
        rows.set(sq,row);
      }
      row.units = list;
      const group = sq || F.reserve, ai = autoTarget(F,group);
      const strategy = row.querySelector('.fleet-ai'), tactics = row.querySelector('.fleet-combat');
      strategy.setAttribute('aria-pressed',String(ai));
      strategy.title = ai ? p.take : p.assignFleet;
      tactics.setAttribute('aria-pressed',String(autoCombat(F,group)));
      tactics.disabled = ai;
      tactics.title = ai ? p.linked : p.roles.tactics[2];
      const label = sq ? labels.get(sq) : p.reserve;
      strategy.setAttribute('aria-label',label+' · '+p.roles.strategy[0]);
      tactics.setAttribute('aria-label',label+' · '+p.roles.tactics[0]);
      row.classList.toggle('marked',list.every(u=>o.selected.has(u.id)));
      row.querySelector('em').textContent = sq ? labels.get(sq) : '◇';
      row.querySelector('span').textContent = sq ? describe(sq.order) : F.reserve.order.type==='defend' ? p.defend : p.reserve;
      row.firstChild.title = row.querySelector('span').textContent;
      row.querySelector('b').textContent = (list.some(u=>w.time-u.lastHit<3) ? '⚠ ' : '') + list.length;
      row.querySelector('.meter i').style.width = pct(hull(list));
    }
  }
  function selection(o,w) {
    const list = o.chosen(), n = list.length;
    const kinds = new Set(list.map(u => autoTarget(w.player,u.squad) ? 'ai' : u.squad?.role === 'player' ? u.squad.order.type : 'idle'));
    const control = q('[data-act=control]'), split = q('[data-act=split]');
    control.disabled = !n;
    const label = kinds.size === 1 && kinds.has('ai') ? p.take : p.delegate;
    if (control.firstChild.textContent !== label) control.firstChild.textContent = label;
    const size = splitSize(w, list);
    split.disabled = !size;
    split.title = size ? p.splitHint : p.cannotSplit;
    const [kind] = kinds;
    const action = kinds.size > 1 ? p.mixed : kind==='ai' ? p.ai :
      (p[kind] || p.idle) + (n && list.every(u=>autoCombat(w.player,u.squad)) ? ' · '+p.combatOnly : '');
    const names = new Map();
    for (const u of list) names.set(nameOf(u),(names.get(nameOf(u)) || 0)+1);
    q('.summary strong').textContent = n ? p.selected(n)+' · '+action : p.choose;
    q('.summary small').textContent = n ? [...names].map(([s,num])=>s+' ×'+num).join('  ·  ') : p.hint;
    q('.summary .meter').hidden = !n;
    q('.summary .meter i').style.width = pct(hull(list));
    bar.classList.toggle('empty', !n);
    for (const b of bar.querySelectorAll('[data-act]')) {
      const act = b.dataset.act;
      b.disabled = !n && ['return','stop','clear','focus'].includes(act);
      if (act === 'box' || act === 'add') b.setAttribute('aria-pressed',String(act === 'box' ? o.drawBox : o.add));
    }
    q('.cmd-view [data-view=focus]').disabled = !n;
    q('.mode').textContent = director.state.mode === 'auto' ? T.cam.auto : director.followed ? nameOf(director.followed) : tr(w.player.short);
  }
  function pointer() {
    const h = app.orders?.hover;
    tip.hidden = !h || !keys.hidden;
    if (tip.hidden) return;
    const name = nameOf(h.object);
    const text = p.orders+' · '+p[h.type]+(name ? ' · '+name : '');
    if (tip.textContent !== text) tip.textContent = text;
    tip.style.color = orderColor(h.type,app.world.player);
    tip.style.left = Math.max(4,Math.min(innerWidth-tip.offsetWidth-8,h.x+18))+'px';
    tip.style.top = Math.min(innerHeight-40,h.y+16)+'px';
  }
  function refresh() {
    const w = app.world, F = w.player, o = app.orders;
    const active = o.active;
    if (!app.paused || w.tick>0 || !active || o.selected.size) dismissed = true;
    if (wasAlive && !F.alive && !w.over) director.setAuto();
    wasAlive = F.alive;
    root.classList.toggle('watching', !active);
    dock.hidden = bar.hidden = !active;
    q('.cmd-view').hidden = w.over;
    const sheet = !folded && phone.matches;
    brief.hidden = dismissed || !keys.hidden || sheet;
    q('.paused').hidden = sheet || !app.paused || !brief.hidden || w.over || !keys.hidden;
    q('.alert').hidden = !active || w.time-F.home.lastHit > 4;
    q('.exile').hidden = active || w.over;
    if (!active) {
      const ex = F.alive && F.exile;
      q('.exile strong').textContent = ex ? T.exile(Math.floor(ex.progress*100),Math.max(0,Math.ceil(ex.until-w.time))) : T.eliminated+' · '+p.watching;
      q('.exile .meter').hidden = q('.exile small').hidden = q('.exile button').hidden = !ex;
      if (ex) q('.exile .meter i').style.width = pct(ex.progress);
      q('.cmd-view [data-view=focus]').disabled = true;
      return;
    }
    economy(w,F);
    selection(o,w);
    fleet(o,w,F);
  }
  function reset(w) {
    const F = w.player;
    root.style.setProperty('--own',F.color);
    buttons.clear(); rows.clear(); labels = new WeakMap(); count = 0;
    lastSlots = lastFunds = null;
    dismissed = false; wasAlive = F.alive;
    q('.groups').replaceChildren();
    q('.research').replaceChildren();
    q('.catalog').innerHTML = [['ships',T.ships],['facilities',T.facilities],['strategy',p.strategy]].map(([key,name]) =>
      `<div><h4>${name}</h4>${key==='strategy' ? '<small class="sw-status"></small>' : ''}<div class="offers ${key}"></div></div>`).join('');
    q('.name').textContent = tr(F.short);
    const level = F.brain.level || F.brain.id;
    q('.ai-level').textContent = p.level+' · '+(S.setup.levels[level] || level);
    tip.hidden = keys.hidden = note.hidden = true;
    app.orders.feedback = (type,order) => {
      if (type === 'delegate' && fullyDelegated(w)) return app.watch();
      if (order) notice(p.selected(app.orders.selected.size)+' → '+describe(order),orderColor(type,F));
      else if (type === 'split') notice(p.splitDone(app.orders.selected.size), F.color);
      else if (type === 'delegate') notice(p.delegated(app.orders.selected.size), F.color);
      else if (type === 'take') notice(p.taken(app.orders.selected.size), F.color);
      else notice(p[type],'#ffd27a');
    };
    defaultFold();
    tab(0);
    refresh();
  }
  const confirm = newSeed => notice(p.again+' · '+(newSeed ? T.newGame : T.replay),'#ffd27a',1500);
  // 开局时把母星、船坞和集结点一起留在可见战场。之后镜头只听玩家操作。
  function frameStart(cam,F) {
    if (folded || dock.hidden) return;
    const right = dock.getBoundingClientRect().left - 28;
    const far = Math.max(F.rally.x, F.home.x+F.home.radius, ...F.facs.map(u=>u.x+u.radius));
    cam.x += Math.min(cam.vw*0.24, Math.max(0,cam.toScreenX(far)-right))/cam.zoom;
  }
  return { refresh, reset, pointer, confirm, close, help, inspect, frameStart };
}
