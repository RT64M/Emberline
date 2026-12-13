import { createPan, keyOf } from './pan.js';
import { selectable } from '../sim/player.js';

// 同一手势只提交一种动作：越过阈值、加指、失焦或取消后，松手都不再当作点击。
export function bindInput(canvas, cam, director, app) {
  const pan = app.camera = createPan(cam, director, app);
  const pts = new Map();
  let start, pinch, hold, lastTap, cursor, restart, hoverDt = 0;
  function reset() {
    pan.reset();
    clearTimeout(hold);
    pts.clear();
    if (start?.orders) { start.orders.box = null; start.orders.drawBox = false; }
    if (app.orders) app.orders.hover = null;
    start = pinch = lastTap = cursor = restart = null;
    canvas.style.cursor = '';
  }
  window.addEventListener('blur', reset);
  window.addEventListener('resize', reset);
  document.addEventListener('visibilitychange', reset);
  document.addEventListener('focusin', e => {
    if (e.target.matches?.('input,select,textarea,[contenteditable=true]')) reset();
  });
  const point = (x,y) => ({ x:cam.toWorldX(x), y:cam.toWorldY(y) });
  function pick(p, reach) {
    let best = null, score = Infinity;
    for (const u of app.world.units) {
      if (!u.alive) continue;
      const d = (Math.hypot(u.x-p.x, u.y-p.y)-u.radius) * cam.zoom;
      const s = d + (u.isStructure ? 30 : 0);
      if (d < reach && s < score) { score = s; best = u; }
    }
    return best;
  }
  function span() {
    const [a,b] = pts.values();
    return { x:(a.x+b.x)/2, y:(a.y+b.y)/2, d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)) };
  }
  function zoom(x, y, f) {
    if (!app.orders && director.state.mode === 'follow') cam.zoomAt(cam.vw/2,cam.vh/2,f);
    else { pan.manual(); cam.zoomAt(x,y,f); }
  }
  canvas.addEventListener('contextmenu', e => { e.preventDefault(); pan.reset(); });
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    const x = e.clientX, y = e.clientY;
    pts.set(e.pointerId, {x,y});
    cursor = null;
    clearTimeout(hold);
    if (pts.size > 1) {
      if (start.orders) { start.orders.box = null; start.orders.drawBox = false; }
      start.moved = start.multi = true;
      start.select = false;
      pinch = span();
      pan.manual();
      return;
    }
    const orders = app.orders?.active ? app.orders : null;
    const touch = e.pointerType === 'touch';
    const right = e.button === 2 || (e.ctrlKey && e.button === 0);
    const select = orders && (touch ? orders.drawBox : e.button === 0 && !right && !e.altKey);
    if (orders) {
      orders.hover = null;
      pan.manual();
    }
    start = { x,y, anchor:point(x,y), zoom:cam.zoom, orders,touch,right,select,mouse:e.pointerType === 'mouse',
      add:e.shiftKey || orders?.add, slop:touch ? 10 : 4, reach:touch ? 28 : 18,
      t:performance.now(), moved:false, multi:false };
    if (orders && touch && !select && !pick(start.anchor,start.reach)) {
      hold = setTimeout(() => {
        start.select = start.moved = true;
        orders.box = {x1:x,y1:y,x2:x,y2:y};
        globalThis.navigator?.vibrate?.(12);
      },450);
    }
  });
  canvas.addEventListener('pointermove', e => {
    const x = e.clientX, y = e.clientY, p = pts.get(e.pointerId);
    if (!p) {
      if (!pts.size && !e.buttons && e.pointerType !== 'touch') cursor = {x,y,mouse:e.pointerType === 'mouse'};
      return;
    }
    const s = start;
    if (pts.size > 1) {
      p.x = x; p.y = y;
      const g = span();
      pan.shift(pinch.x-g.x,pinch.y-g.y);
      zoom(g.x,g.y,g.d/pinch.d);
      pinch = g;
      return;
    }
    if (!s.moved && Math.hypot(x-s.x,y-s.y) < s.slop) return;
    clearTimeout(hold);
    if (!s.moved && !s.select) pan.manual();
    s.moved = true;
    if (s.select && s.orders.active) {
      s.orders.box = { x1:cam.toScreenX(s.anchor.x), y1:cam.toScreenY(s.anchor.y), x2:x, y2:y };
      return;
    }
    canvas.style.cursor = 'grabbing';
    const now = performance.now(), dt = Math.max(12,now-s.t);
    s.vx = (p.x-x)*1000/dt; s.vy = (p.y-y)*1000/dt; s.t = now;
    pan.shift(p.x-x,p.y-y);
    p.x = x; p.y = y;
  });
  canvas.addEventListener('pointerleave', () => { cursor = null; });
  function tap(s,x,y) {
    const o = s.orders, p = point(x,y), u = pick(p,s.reach);
    if (!o) {
      if (u) director.followUnit(u);
      else if (director.state.mode === 'follow') pan.manual();
      return;
    }
    const own = selectable(app.world,u);
    if (s.touch && s.select) return; // 框选开关只接受拖动，轻点不应误发移动。
    if (s.right || (s.touch && !own && o.selected.size)) {
      o.at(p.x,p.y,s.reach/cam.zoom);
    } else if (s.select || s.touch) {
      if (own) {
        const now = performance.now();
        if (lastTap?.id === u.id && now-lastTap.t < 320 && Math.hypot(x-lastTap.x,y-lastTap.y) < 8) {
          o.select(o.ships().filter(v => v.defId === u.defId &&
            Math.abs(v.x-cam.x)*cam.zoom < cam.vw/2 && Math.abs(v.y-cam.y)*cam.zoom < cam.vh/2), s.add);
          lastTap = null;
        } else {
          o.select([u],s.add,s.add);
          lastTap = { id:u.id,x,y,t:now };
        }
      } else {
        const info = u || o.intent(p.x,p.y,s.reach/cam.zoom).object;
        if (info) app.command?.inspect(info);
        else if (!s.add) o.select([]);
      }
    }
  }
  function release(e) {
    if (!pts.delete(e.pointerId)) return;
    clearTimeout(hold);
    if (pts.size) { pinch = pts.size >= 2 ? span() : null; return; }
    canvas.style.cursor = '';
    const s = start, o = s.orders;
    start = pinch = null;
    if (o && (o !== app.orders || !o.active)) { o.box = null; return; }
    const dx = cam.toScreenX(s.anchor.x)-s.x, dy = cam.toScreenY(s.anchor.y)-s.y;
    const movedView = s.viewChanged || Math.hypot(dx,dy)>24 || Math.abs(cam.zoom/s.zoom-1)>0.05;
    if (o?.box) o.rectangle(cam,o.box,s.add);
    else if (!s.moved && (!o || !movedView) && Math.hypot(e.clientX-s.x,e.clientY-s.y)<s.slop)
      tap(s,e.clientX,e.clientY);
    else if (o && s.touch && !s.multi && !s.select && s.vx != null && performance.now()-s.t < 70)
      pan.fling(s.vx,s.vy);
    if (o) {
      o.box = null;
      if (s.touch && s.select) o.drawBox = false;
    }
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', reset);
  canvas.addEventListener('lostpointercapture', e => { if (pts.has(e.pointerId)) reset(); });
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const dy = Math.max(-120,Math.min(120,e.deltaY));
    zoom(e.clientX,e.clientY,Math.exp(-dy*(e.ctrlKey ? 0.01 : 0.0016)));
  }, {passive:false});

  app.requestRestart = newSeed => {
    const now = performance.now();
    if (app.orders && !app.world.over && (restart?.newSeed !== newSeed || now-restart.t>1500)) {
      restart = {newSeed,t:now};
      app.command?.confirm(newSeed);
      return;
    }
    app.restart(newSeed);
  };
  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.defaultPrevented) return;
    const el = e.target, key = e.key.toLowerCase(), o = app.orders;
    if (el.isContentEditable || el.matches?.('input:not([type=range]):not([type=checkbox]), select, textarea')) return;
    if (el.matches?.('input[type=range]') && /^(arrow|home|end|page)/.test(key)) return;
    if (el.closest?.('button,input,summary') && (key === ' ' || key === 'enter')) return;
    if ((!start?.moved || start.select) && !app.world.over && pan.down(e)) return;
    if (e.repeat && !['+','=','-'].includes(key)) return;
    const k = app.orders ? keyOf(e) : key;
    if (!app.orders && app.world.player && keyOf(e) === 'p') {
      app.commandSeat();
    } else if (!app.orders && (k === 'h' || (k === 'escape' && app.clean))) {
      app.toggleCinema();
    } else if (k === 'escape') {
      if (start) reset();
      else if (!app.command?.close()) { pan.manual(); o?.select([]); }
    } else if (k === '?' || (e.code === 'Slash' && e.shiftKey)) app.command?.help();
    else if (o?.active && ['q','x','h','v','t'].includes(k)) {
      pan.manual();
      if (k === 'q') o.all();
      else o.send(({x:'stop',h:'return',v:'split',t:'control'})[k]);
    } else if (k === 'home' && app.orders) pan.view('base');
    else if (k === ' ') app.togglePause();
    else if (k >= '1' && k <= '5') app.setSpeed(app.speeds[+k-1]);
    else if (k === 'a' && !app.orders) director.setAuto();
    else if (k === 'c') {
      if (director.state.mode === 'auto') pan.manual();
      else director.setAuto();
    } else if (k === 'f') pan.view('focus');
    else if (k === 'm') app.toggleSound();
    else if (k === 'b') app.toggleMusic();
    else if (k === 'g') app.toggleMesh();
    else if (k === 'n' || k === 'r') app.requestRestart(k === 'n');
    else if (k === '=' || k === '+') zoom(cam.vw/2,cam.vh/2,1.25);
    else if (k === '-') zoom(cam.vw/2,cam.vh/2,0.8);
    else if (k === '0') pan.view('overview');
    else return;
    e.preventDefault();
  });
  function update(dt) {
    pan.update(dt);
    const o = app.orders;
    if (!o) return;
    if (start?.orders && !start.select) {
      const p = start.anchor;
      if (Math.hypot(cam.toScreenX(p.x)-start.x,cam.toScreenY(p.y)-start.y)>24 ||
          Math.abs(cam.zoom/start.zoom-1)>0.05) start.viewChanged = true;
    }
    if (o.active && !document.hidden) {
      const edge = start?.mouse && o.box ? {x:o.box.x2,y:o.box.y2} : cursor?.mouse ? cursor : null;
      pan.edge(edge,dt);
    }
    if (o.box && start) {
      o.box.x1 = cam.toScreenX(start.anchor.x);
      o.box.y1 = cam.toScreenY(start.anchor.y);
    }
    hoverDt += dt;
    if (!cursor || !o.active || !o.selected.size) o.hover = null;
    else if (hoverDt >= 1/30) {
      hoverDt = 0;
      const {x,y} = point(cursor.x,cursor.y);
      o.hover = { ...o.intent(x,y,18/cam.zoom), ...cursor };
    }
  }
  return { update, reset };
}
