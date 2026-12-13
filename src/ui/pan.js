// 镜头只读取真实时间；模拟暂停和加速不改变手感。
const directions = new Map([
  ['w', [0,-1]], ['arrowup', [0,-1]], ['s', [0,1]], ['arrowdown', [0,1]],
  ['a', [-1,0]], ['arrowleft', [-1,0]], ['d', [1,0]], ['arrowright', [1,0]],
]);
export const keyOf = e => /^Key[A-Z]$/.test(e.code) ? e.code[3].toLowerCase() : e.key.toLowerCase();
const PAN = { speed:1100, fast:2.4, accel:16, decel:12, glide:0.32, friction:5 };
export function createPan(cam, director, app) {
  const keys = new Set();
  let fast = false, vx = 0, vy = 0, coast = false, glide = null, lastFocus = -Infinity;
  function reset() {
    keys.clear();
    fast = coast = false;
    vx = vy = 0;
    glide = null;
    lastFocus = -Infinity;
  }
  function manual() {
    reset();
    director.setManual();
  }
  function down(e) {
    const k = keyOf(e);
    if (k === 'shift') fast = true;
    if (!directions.has(k) || (!app.orders && k.length === 1)) return false;
    if (coast || glide || director.state.mode !== 'manual') manual();
    fast = !!e.shiftKey;
    keys.add(k);
    e.preventDefault();
    return true;
  }
  window.addEventListener('keyup', e => {
    keys.delete(keyOf(e));
    if (e.key === 'Shift') fast = false;
    if (e.key === 'Meta' || e.key === 'Control' || e.key === 'Alt') reset();
  });
  const bound = n => Math.min(app.world.size, Math.max(0, n));
  function shift(x, y) {
    cam.x = bound(cam.x + x / cam.zoom);
    cam.y = bound(cam.y + y / cam.zoom);
  }
  function glideTo({x, y}, zoom = Math.max(cam.zoom, 0.5)) {
    manual();
    glide = { x, y, zoom:cam.clampZoom(zoom), fromX:cam.x, fromY:cam.y, z:cam.zoom, t:0 };
  }
  function focus() {
    const units = app.orders?.chosen() || [];
    if (!units.length) return app.followFlagship();
    const now = performance.now();
    if (now - lastFocus < 400) {
      reset();
      director.followUnit(units.reduce((a,b) => a.value >= b.value ? a : b));
      return;
    }
    const mean = axis => units.reduce((v,u) => v + u[axis], 0) / units.length;
    const x = mean('x'), y = mean('y');
    const r = Math.max(...units.map(u => Math.hypot(u.x - x, u.y - y) + u.radius));
    const fit = Math.min(cam.vw, cam.vh) / (r * 2 + 400);
    glideTo({x,y}, Math.min(fit, Math.max(0.9, cam.zoom)));
    lastFocus = now;
  }
  function view(action) {
    if (action === 'focus') return focus();
    if (action === 'base') {
      const F = app.world.player;
      return glideTo(F.home.alive ? F.home : F.body);
    }
    manual();
    if (action === 'overview') app.overview();
    else cam.zoomAt(cam.vw/2, cam.vh/2, action === 'in' ? 1.25 : 0.8);
  }
  function fling(x,y) {
    if (keys.size || Math.hypot(x,y) < 20) return;
    const f = Math.min(1, 1800 / Math.hypot(x,y));
    vx = x * f; vy = y * f; coast = true;
  }
  // 仅星图上的鼠标悬停或框选可以推屏。越靠近边缘越快，斜向速度封顶。
  function edge(pointer, dt) {
    if (!pointer || keys.size || glide || coast || director.state.mode !== 'manual') return;
    if (pointer.x < 0 || pointer.y < 0 || pointer.x > cam.vw || pointer.y > cam.vh) return;
    const margin = 18;
    const axis = (p, size) => p < margin ? p / margin - 1 : Math.max(0, 1 - (size-p) / margin);
    const x = axis(pointer.x,cam.vw), y = axis(pointer.y,cam.vh);
    if (!x && !y) return;
    const distance = PAN.speed * Math.min(dt,0.06) / Math.max(1,Math.hypot(x,y));
    shift(x*distance, y*distance);
  }
  function update(dt) {
    if (!keys.size && !vx && !vy && !glide) return;
    if (app.world.over || director.state.mode !== 'manual') return reset();
    dt = Math.min(0.06, dt);
    if (glide) {
      const g = glide;
      g.t += dt;
      const t = 1 - (1 - Math.min(1,g.t/PAN.glide)) ** 3;
      cam.x = g.fromX + (g.x - g.fromX) * t;
      cam.y = g.fromY + (g.y - g.fromY) * t;
      cam.zoom = g.z * (g.zoom / g.z) ** t;
      if (t >= 1) glide = null;
      return;
    }
    let x = 0, y = 0;
    for (const k of keys) {
      const [dx,dy] = directions.get(k);
      x += dx; y += dy;
    }
    const speed = PAN.speed * (fast ? PAN.fast : 1) / (Math.hypot(x,y) || 1);
    const rate = coast ? PAN.friction : keys.size ? PAN.accel : PAN.decel;
    const f = 1 - Math.exp(-dt * rate);
    vx += (x * speed - vx) * f;
    vy += (y * speed - vy) * f;
    if (!keys.size && Math.hypot(vx,vy) < (coast ? 20 : 4)) { vx = vy = 0; coast = false; }
    shift(vx * dt, vy * dt);
  }
  return { down, reset, manual, edge, shift, view, glideTo, fling, update };
}
