import { SHIP_VIS } from './shapes.js';
// 特效：把模拟事件变成火花、闪光、冲击波、近防曳光。纯表现，可以用 Math.random。
const MAX = 3200;
const R = Math.random;

export function createEffects() {
  const parts = [];   // {k, x, y, vx, vy, t, life, size, color, x2, y2}；t < 0 表示延迟出现
  const screen = { a: 0, color: '#ffe8c8', pending: 0, kick: 0 };   // 全屏闪白（渲染器读取）与延迟的镜头震动（主循环读取）
  const add = (p) => { if (parts.length < MAX) parts.push(p); };

  const sparks = (x, y, n, speed, life, color, size = 1.6) => {
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, s = speed * (0.3 + R() * 0.9);
      add({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: life * (0.5 + R() * 0.8), size, color });
    }
  };
  const flash = (x, y, size, life, color) => add({ k: 'flash', x, y, vx: 0, vy: 0, t: 0, life, size, color });
  const ring = (x, y, size, life, color, width = 2, delay = 0) => add({ k: 'ring', x, y, vx: 0, vy: 0, t: -delay, life, size, color, w: width });
  const smoke = (x, y, size, life, color, delay = 0) => add({ k: 'smoke', x, y, vx: (R() - 0.5) * 30, vy: (R() - 0.5) * 30, t: -delay, life, size, color });
  // 碎片：飞得慢、活得久的火星，看起来像崩开的舰壳
  const debris = (x, y, n, speed, life, color) => {
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, s = speed * (0.2 + R() * 0.8);
      add({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: life * (0.6 + R() * 0.8), size: 2.2 + R() * 1.8, color });
    }
  };

  // 朝一个方向喷出的锥形火花：主炮炮口焰
  const cone = (x, y, ang, n, speed, life, color, size = 2) => {
    for (let i = 0; i < n; i++) {
      const a = ang + (R() - 0.5) * 0.7, s = speed * (0.4 + R() * 0.9);
      add({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: life * (0.5 + R() * 0.8), size, color });
    }
  };
  const pops = (x, y, n, spread, size, delay, color) => {
    for (let i = 0; i < n; i++) add({ k: 'pop', x: x + (R() - 0.5) * spread, y: y + (R() - 0.5) * spread, vx: 0, vy: 0, t: -R() * delay, life: 0.4, size: size * (0.6 + R() * 0.8), color });
  };

  // 旗舰主武器的开火特效，按弹道种类登记；返回想要的震动强度
  const SUPER_FIRE = {
    shell(e, col) {
      flash(e.x, e.y, 170, 0.32, '#fff4d8'); flash(e.x, e.y, 110, 0.5, col);
      ring(e.x, e.y, 150, 0.5, col, 4); ring(e.x, e.y, 80, 0.3, '#ffffff', 2);
      cone(e.x, e.y, e.ang, 26, 520, 0.7, '#ffe2a8', 2.4); cone(e.x, e.y, e.ang + Math.PI, 8, 160, 0.5, col);
      return 1.6;
    },
    beam(e, col) {
      // 模拟里的光束只留一瞬；这里另画一道会收束、会余晖的主束
      add({ k: 'sbeam', x: e.x, y: e.y, x2: e.tx, y2: e.ty, vx: 0, vy: 0, t: 0, life: 0.85, size: e.width, color: col });
      flash(e.x, e.y, 130, 0.45, col); ring(e.x, e.y, 90, 0.4, '#ffffff', 2);
      flash(e.tx, e.ty, 190, 0.55, '#ffffff'); flash(e.tx, e.ty, 150, 0.8, col);
      ring(e.tx, e.ty, 170, 0.6, col, 4); ring(e.tx, e.ty, 90, 0.4, '#ffffff', 2);
      sparks(e.tx, e.ty, 34, 300, 0.9, col, 2.4); sparks(e.tx, e.ty, 14, 160, 1.2, '#ffffff', 1.8);
      pops(e.tx, e.ty, 4, 90, 50, 0.35, col);
      return 2.2;
    },
    missile(e, col) {
      flash(e.x, e.y, 120, 0.4, '#ffd9b0'); ring(e.x, e.y, 110, 0.55, col, 3);
      cone(e.x, e.y, e.ang + Math.PI, 22, 260, 0.9, '#ffb070', 2.2);
      return 0.8;
    },
  };
  function superImpact(e, col) {
    const b = Math.max(e.blast, 80);
    flash(e.x, e.y, b * 3.2, 0.7, '#fff6e0'); flash(e.x, e.y, b * 2.2, 1.1, col);
    ring(e.x, e.y, b * 2.4, 0.9, col, 5); ring(e.x, e.y, b * 1.5, 0.6, '#ffffff', 3); ring(e.x, e.y, b * 3.4, 1.3, col, 1.5);
    sparks(e.x, e.y, 46, 380, 1.1, '#ffc880', 2.4); sparks(e.x, e.y, 22, 170, 1.7, col, 2.8);
    pops(e.x, e.y, 7, b * 1.6, b * 0.9, 0.5, '#ffd9a0');
    return 3 + b / 60;
  }

  // 舰船的画面尺寸比模拟半径大，爆炸按画面尺寸算
  const VIS = SHIP_VIS;
  function explode(u, color) {
    const r = u.radius * (u.isStructure ? 1 : VIS), x = u.x, y = u.y;
    if (u.isHome) return homeDown(u, color);
    if (u.cls === 'S') {
      flash(x, y, 34 + r * 2, 0.3, '#ffe2b0'); flash(x, y, 22 + r, 0.45, color);
      sparks(x, y, 9, 170, 0.5, '#ffc070'); debris(x, y, 3, 70, 0.9, color);
      return 0.3;
    }
    if (u.cls === 'M') {
      flash(x, y, r * 6, 0.45, '#fff0d0'); flash(x, y, r * 4, 0.7, color);
      ring(x, y, r * 4, 0.5, color, 2.5); ring(x, y, r * 2.2, 0.35, '#ffffff', 1.5);
      sparks(x, y, 26, 220, 0.8, '#ffc070', 2); debris(x, y, 8, 90, 1.6, color);
      pops(x, y, 3, r * 1.6, r * 1.4, 0.3, '#ffcf90');
      smoke(x, y, r * 3, 1.6, color);
      return 1.2;
    }
    const big = u.cls === 'X' ? 1.3 : u.def && u.def.flagship ? 1.6 : 1;
    flash(x, y, r * 6 * big, 0.8 * big, '#fff3dc');
    flash(x, y, r * 4.5 * big, 1.2 * big, color);
    ring(x, y, r * 5.5 * big, 0.9 * big, color, 4);
    ring(x, y, r * 3 * big, 0.55 * big, '#ffffff', 2.5);
    ring(x, y, r * 8 * big, 1.4 * big, color, 1.5, 0.15);
    sparks(x, y, 50 * big, 280, 1.3 * big, '#ffb860', 2.4);
    sparks(x, y, 26 * big, 130, 2 * big, color, 2.8);
    debris(x, y, 18 * big, 110, 2.6 * big, '#ffd2a0');
    smoke(x, y, r * 4 * big, 2.6 * big, color); smoke(x, y, r * 3 * big, 2.2 * big, '#ff9a50', 0.2);
    // 殉爆：沿舰体追加几团延迟的小爆炸
    for (let i = 0; i < 7 * big; i++) add({ k: 'pop', x: x + (R() - 0.5) * r * 2, y: y + (R() - 0.5) * r * 2, vx: 0, vy: 0, t: -R() * 0.9 * big, life: 0.4, size: r * (1 + R()), color: '#ffcf90' });
    return 6 * big;
  }

  // 母星被毁：先在星体表面接连炸开，再一记白闪和三道冲击波，最后留下一大团余烬
  function homeDown(u, color) {
    const r = u.radius, x = u.x, y = u.y;
    for (let i = 0; i < 26; i++) {
      const a = R() * 6.283, d = r * Math.sqrt(R()) * 0.95;
      add({ k: 'pop', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: 0, vy: 0, t: -R() * 1.4, life: 0.5, size: r * (0.35 + R() * 0.4), color: i % 3 ? '#ffcf90' : color });
    }
    add({ k: 'flash', x, y, vx: 0, vy: 0, t: -1.4, life: 1.4, size: r * 7, color: '#ffffff' });
    add({ k: 'flash', x, y, vx: 0, vy: 0, t: -1.4, life: 2.4, size: r * 5, color });
    ring(x, y, r * 9, 1.6, '#ffffff', 6, 1.4);
    ring(x, y, r * 14, 2.4, color, 5, 1.5);
    ring(x, y, r * 20, 3.2, color, 2.5, 1.7);
    for (let i = 0; i < 90; i++) {
      const a = R() * 6.283, sp = 200 + R() * 520;
      add({ k: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: -1.4, life: 1.6 + R() * 1.8, size: 2.5 + R() * 2.5, color: i % 2 ? '#ffb860' : color });
    }
    for (let i = 0; i < 6; i++) smoke(x + (R() - 0.5) * r, y + (R() - 0.5) * r, r * (2.5 + R() * 1.5), 5 + R() * 2, i % 2 ? color : '#ff8a40', 1.4 + R() * 0.4);
    screen.color = color; screen.a = 0; screen.pending = 1.4;
    return 8;
  }

  return {
    parts,
    // 返回值是这批事件想要的镜头震动强度
    // near(x, y)：这个位置是否在镜头附近，远处的事件不晃镜头
    onEvents(events, world, near = () => true) {
      let shake = 0;
      const jolt = (x, y, s) => { if (s > shake && near(x, y)) shake = s; };
      for (const e of events) {
        const col = e.f !== undefined && e.f >= 0 ? world.factions[e.f].color : '#ffffff';
        switch (e.t) {
          case 'pd': {
            const j = e.hit ? 0 : 14;
            add({ k: e.laser ? 'laser' : 'tracer', x: e.x1, y: e.y1, x2: e.x2 + (R() - 0.5) * j, y2: e.y2 + (R() - 0.5) * j, vx: 0, vy: 0, t: 0, life: e.laser ? 0.1 : 0.07, size: 1, color: e.laser ? col : '#ffe9b0' });
            break;
          }
          case 'impact':
            if (e.sup && !e.rock) { jolt(e.x, e.y, superImpact(e, col)); break; }
            flash(e.x, e.y, 12 + e.size * 8, 0.2, e.rock ? '#9aa4b8' : '#ffe6c0');
            if (e.blast) {
              flash(e.x, e.y, e.blast * 1.6, 0.35, '#ffb070');
              ring(e.x, e.y, e.blast * 1.4, 0.4, '#ffb070', 3); sparks(e.x, e.y, 16, 200, 0.6, '#ffb070', 2);
              smoke(e.x, e.y, e.blast, 0.9, '#ff8a40');
            } else if (e.size >= 2.5) sparks(e.x, e.y, 6, 150, 0.4, '#ffd090', 1.8);
            else sparks(e.x, e.y, 2, 90, 0.25, '#ffd090', 1.4);
            break;
          case 'hit':
            if (e.sh) ring(e.u.x, e.u.y, e.u.radius * VIS * 1.2, 0.25, '#9fe8ff', 2);
            else if (e.d >= 60) sparks(e.x, e.y, Math.min(10, 2 + e.d / 40), 140, 0.45, '#ffc880', 1.8);
            break;
          case 'intercept': flash(e.x, e.y, 16, 0.18, '#ffffff'); sparks(e.x, e.y, 4, 90, 0.3, '#ffd090', 1.2); break;
          case 'fizzle': flash(e.x, e.y, 7, 0.15, '#8892a6'); break;
          case 'fire':
            if (e.sup) jolt(e.k === 'beam' ? e.tx : e.x, e.k === 'beam' ? e.ty : e.y, SUPER_FIRE[e.k](e, col));
            else {
              // 炮口焰：大口径带一小撮朝前的火花
              flash(e.x, e.y, e.big ? 40 : 22, 0.14, '#fff0d0'); flash(e.x, e.y, e.big ? 30 : 16, 0.2, col);
              if (e.k !== 'beam' && e.ang !== undefined) cone(e.x, e.y, e.ang, e.big ? 6 : 3, 260, 0.25, '#ffe2a8', 1.6);
            }
            break;
          case 'death': {
            jolt(e.u.x, e.u.y, explode(e.u, world.factions[e.u.f].color));
            if (e.u.isHome && !near(e.u.x, e.u.y)) screen.pending = 0;   // 镜头不在那边就不闪屏
            break;
          }
          case 'built': ring(e.u.x, e.u.y, e.u.radius * 2.4, 0.5, world.factions[e.u.f].color, 1.5); break;
          case 'facilityDone': ring(e.u.x, e.u.y, e.u.radius * 2, 0.8, world.factions[e.u.f].color, 2); break;
          case 'node': ring(e.n.x, e.n.y, 220, 1.1, col, 3); break;
          case 'restored': ring(e.x, e.y, 420, 1.6, col, 5); flash(e.x, e.y, 300, 0.6, col); break;
          case 'reinforce': ring(e.x, e.y, 520, 1.4, col, 4); ring(e.x, e.y, 300, 0.9, '#ffffff', 2); flash(e.x, e.y, 260, 0.5, col); break;
        }
      }
      return shake;
    },
    screen,
    update(dt) {
      if (screen.pending > 0) { screen.pending -= dt; if (screen.pending <= 0) { screen.a = 0.75; screen.kick = 28; } }
      else screen.a *= Math.exp(-dt * 2.2);
      let k = 0;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.t += dt;
        if (p.t >= p.life) continue;
        if (p.t > 0 && p.vx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.97; p.vy *= 0.97; }
        parts[k++] = p;
      }
      parts.length = k;
    },
    clear() { parts.length = 0; screen.a = 0; screen.pending = 0; },
  };
}
