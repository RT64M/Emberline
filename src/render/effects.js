import { SHIP_VIS } from './shapes.js';
import { COMET } from './comet.js';
import { EMBER } from './rocks.js';
import { createSuperweaponFx } from './swfx.js';
// 特效：把模拟事件变成火花、闪光、冲击波、近防曳光、护盾涟漪；另外每帧按世界状态持续喷出导弹烟迹、受损舰船的烟与火星。纯表现，可以用 Math.random。
// 粒子种类（k）与画法在 renderer.js 的特效 switch 里一一对应：新种类两边各加一项。
const MAX = 3200;
const R = Math.random;

export function createEffects() {
  const parts = [];
  let clock = 0;   // 特效自己的时钟（随模拟时间走）   // {k, x, y, vx, vy, t, life, size, color, x2, y2}；t < 0 表示延迟出现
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
  // 火球：由白热到橙红再到暗红、边胀边暗的一团（renderer 按寿命比例换色）
  const fireball = (x, y, size, life, delay = 0) => add({ k: 'fireball', x, y, vx: 0, vy: 0, t: -delay, life, size });
  // 横向的镜头光斑：大爆炸的一瞬
  const flare = (x, y, size, life, color) => add({ k: 'flare', x, y, vx: 0, vy: 0, t: 0, life, size, color });
  // 烧红的舰壳碎块：翻滚着飞出、逐渐冷却
  const chunks = (x, y, n, speed, size, life) => {
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, s = speed * (0.25 + R() * 0.75);
      add({ k: 'chunk', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: life * (0.6 + R() * 0.7), size: size * (0.5 + R()), rot: R() * 6.283, spin: (R() - 0.5) * 10, color: '#ffb060' });
    }
  };
  // Lv6 终极武器：几何 / 模型两套特效（render/swfx.js）；mesh 由主循环按渲染器当前视图设置
  let swfx = null;
  // 一缕烟（导弹尾迹、受损舰船）
  const puff = (x, y, size, life, color, vx = 0, vy = 0) => add({ k: 'puff', x, y, vx: vx + (R() - 0.5) * 8, vy: vy + (R() - 0.5) * 8, t: 0, life, size, color });
  // 冰屑 / 碎石：大多顺着方向 ang 喷出（spread 是散开的角度），翻滚着飞远、慢慢变淡
  const shards = (x, y, n, ang, spread, speed, size, life, colors) => {
    for (let i = 0; i < n; i++) {
      const a = ang + (R() - 0.5) * spread, s = speed * (0.25 + R() * 0.75);
      add({ k: 'shard', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: life * (0.5 + R() * 0.8), size: size * (0.4 + R() * 0.9), rot: R() * 6.283, spin: (R() - 0.5) * 9, color: colors[i % colors.length] });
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
      fireball(x, y, r * 2.2, 0.45);
      sparks(x, y, 9, 170, 0.5, '#ffc070'); debris(x, y, 3, 70, 0.9, color);
      chunks(x, y, 2, 80, r * 0.35, 0.9);
      return 0.3;
    }
    if (u.cls === 'M') {
      flash(x, y, r * 6, 0.45, '#fff0d0'); flash(x, y, r * 4, 0.7, color);
      ring(x, y, r * 4, 0.5, color, 2.5); ring(x, y, r * 2.2, 0.35, '#ffffff', 1.5);
      sparks(x, y, 26, 220, 0.8, '#ffc070', 2); debris(x, y, 8, 90, 1.6, color);
      pops(x, y, 3, r * 1.6, r * 1.4, 0.3, '#ffcf90');
      fireball(x, y, r * 2.6, 0.8); fireball(x + (R() - 0.5) * r, y + (R() - 0.5) * r, r * 1.8, 0.7, 0.12);
      chunks(x, y, 6, 110, r * 0.3, 1.6);
      flare(x, y, r * 7, 0.3, color);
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
    fireball(x, y, r * 3 * big, 1.2 * big);
    for (let i = 0; i < 3; i++) fireball(x + (R() - 0.5) * r * 1.6, y + (R() - 0.5) * r * 1.6, r * (1.4 + R()) * big, 0.9 * big, 0.1 + R() * 0.5);
    chunks(x, y, Math.round(12 * big), 130, r * 0.18, 2.6 * big);
    flare(x, y, r * 12 * big, 0.45 * big, color);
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
    for (let i = 0; i < 8; i++) fireball(x + (R() - 0.5) * r * 1.4, y + (R() - 0.5) * r * 1.4, r * (0.8 + R() * 0.8), 1.4, R() * 1.4);
    fireball(x, y, r * 3, 2.2, 1.4);
    for (let i = 0; i < 40; i++) { const a = R() * 6.283, sp = 60 + R() * 260; add({ k: 'chunk', x: x + Math.cos(a) * r * 0.5, y: y + Math.sin(a) * r * 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: -1.4, life: 2.5 + R() * 2.5, size: 4 + R() * 10, rot: R() * 6.283, spin: (R() - 0.5) * 6, color: '#ffb060' }); }
    flare(x, y, r * 16, 1.2, color);
    screen.color = color; screen.a = 0; screen.pending = 1.4;
    return 8;
  }

  // 跃迁进场（所有增援都走这里：reinforce 事件带着这批舰船的名单）：
  // 跃迁点先撕开一道势力色的裂隙；每艘舰错开一点时间，从舰尾方向拉出一道光迹急停到位，到位时一闪。
  // 光迹到位之前不画这艘舰（渲染器按 warp(u) 跳过），到位后舰体先沿航向拉长再缩回原形。
  const WARP = { spread: 0.9, travel: 0.34, fade: 0.55, settle: 0.4, len: 2400 };
  const warps = new Map();   // 单位 id → 到位的时刻（特效时钟）
  function warpIn(e, col) {
    const x = e.x, y = e.y, a = e.ang ?? 0;
    // 裂隙：一记白闪、势力色的光团与横向光斑，两道冲击波
    flash(x, y, 420, 0.9, col); flash(x, y, 220, 0.45, '#ffffff');
    flare(x, y, 1100, 0.7, col);
    ring(x, y, 640, 1.2, col, 5); ring(x, y, 360, 0.7, '#ffffff', 2.5); ring(x, y, 900, 1.6, col, 2, WARP.spread * 0.6);
    for (const u of e.units || []) {
      const d = R() * WARP.spread, r = u.radius * VIS, at = clock + d + WARP.travel;
      warps.set(u.id, at);
      add({ k: 'warp', x: u.x, y: u.y, ang: a, len: WARP.len * (0.7 + R() * 0.6), travel: WARP.travel, vx: 0, vy: 0, t: -d, life: WARP.travel + WARP.fade, size: Math.max(r, 6), color: col });
      // 到位：白闪 + 势力色光团 + 一圈小冲击波，往舰尾方向甩出一撮火花
      const t = -(d + WARP.travel);
      add({ k: 'flash', x: u.x, y: u.y, vx: 0, vy: 0, t, life: 0.3, size: r * 3.2 + 24, color: '#ffffff' });
      add({ k: 'flash', x: u.x, y: u.y, vx: 0, vy: 0, t, life: 0.55, size: r * 3 + 20, color: col });
      add({ k: 'ring', x: u.x, y: u.y, vx: 0, vy: 0, t, life: 0.5, size: r * 4.5 + 30, color: col, w: 2 });
      for (let i = 0; i < 6; i++) {
        const b = a + Math.PI + (R() - 0.5) * 0.5, s = 160 + R() * 260;
        add({ k: 'spark', x: u.x, y: u.y, vx: Math.cos(b) * s, vy: Math.sin(b) * s, t, life: 0.4 + R() * 0.3, size: 1.8, color: i % 2 ? '#ffffff' : col });
      }
    }
    return 1.5;
  }

  // 持续喷射：导弹每隔一小段距离留一缕烟；船体掉到六成以下的舰船按受损程度冒烟、迸火星
  const TRAIL = { gap: 0.045, life: 0.9, size: 2.8 };
  const DAMAGE = { below: 0.6, rate: 7, ember: 0.35 };
  // 彗核沿途洒下冰尘与冰屑：粒子落在世界坐标里，彗核飞走后就在航迹上留下一道闪烁的尘带
  const SHED = { dust: 110, shard: 9 };
  function shed(c, dt) {
    if (c.phase !== 'pass') return;
    const back = Math.atan2(-c.dy, -c.dx);
    for (let n = SHED.dust * dt; n > 0; n--) {
      if (n < 1 && R() > n) break;
      const a = R() * 6.283, d = c.radius * Math.sqrt(R()) * 0.9, sp = 60 + R() * 220, side = (R() - 0.5) * 140;
      add({ k: 'spark', x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, vx: Math.cos(back) * sp - c.dy * side, vy: Math.sin(back) * sp + c.dx * side, t: 0, life: 1.2 + R() * 1.8, size: 1.8 + R() * 2.2, color: R() < 0.5 ? COMET.ion : COMET.halo });
    }
    if (R() < SHED.shard * dt) shards(c.x, c.y, 1, back, 1.4, 180, c.radius * 0.09, 2.4, COMET.shard);
  }
  function emit(world, dt) {
    swfx.emit(world, dt, api.mesh);
    if (world.comet) shed(world.comet, dt);
    for (const p of world.projectiles) {
      if (!p.alive || !p.missile) continue;
      p.puffT = (p.puffT || 0) + dt;
      if (p.puffT < TRAIL.gap) continue;
      p.puffT = 0;
      const sz = Math.max(1.5, p.w.size) * TRAIL.size;
      puff(p.x - p.vx * 0.02, p.y - p.vy * 0.02, sz, TRAIL.life * (p.w.super ? 2 : 1), p.w.super ? world.factions[p.f].color : '#a6aec0');
    }
    for (const u of world.units) {
      if (!u.alive || u.isHome || u.cls === 'S' || u.building) continue;
      const k = u.hp / u.maxHp;
      if (k >= DAMAGE.below) continue;
      const hurt = 1 - k / DAMAGE.below;   // 0..1
      if (R() > DAMAGE.rate * hurt * dt * (u.radius / 20)) continue;
      // 受损点：按单位编号定下的几处，随舰体转动
      const i = Math.floor(R() * 3), a = (u.id * 2.39 + i * 2.1) % 6.283, d = u.radius * (u.isStructure ? 0.6 : VIS * 0.55);
      const lx = Math.cos(a) * d, ly = Math.sin(a) * d * 0.6, c = Math.cos(u.rot), s = Math.sin(u.rot);
      const x = u.x + lx * c - ly * s, y = u.y + lx * s + ly * c;
      puff(x, y, u.radius * (0.4 + hurt * 0.5), 1.4, '#7a7f8c', u.vx * 0.3, u.vy * 0.3);
      if (R() < DAMAGE.ember + hurt * 0.4) add({ k: 'spark', x, y, vx: (R() - 0.5) * 90 + u.vx, vy: (R() - 0.5) * 90 + u.vy, t: 0, life: 0.4 + R() * 0.4, size: 1.6, color: '#ffb060' });
    }
  }

  const api = {
    mesh: true,   // 当前是不是模型视图（主循环按 renderer.meshOn 设置），Lv6 特效据此选几何或模型的画法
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
            flash(e.x, e.y, 12 + e.size * 8, 0.2, e.comet ? COMET.coma : e.rock ? '#9aa4b8' : '#ffe6c0');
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
          case 'shield': {
            // 护盾受击：朝攻击方的那一侧泛起一道涟漪；被打穿时整个护盾碎裂
            const u = e.u, R0 = u.radius * (u.isStructure ? 1.18 : VIS * 1.22);
            const ang = Math.atan2(e.ay - u.y, e.ax - u.x);
            if (!(clock - (u.shAt ?? -9) < 0.07)) { add({ k: 'shieldhit', u, x: u.x, y: u.y, vx: 0, vy: 0, t: 0, life: 0.5, size: R0, ang }); u.shAt = clock; }   // 同一单位连挨几下时限一下频率
            if (e.broke) {
              ring(u.x, u.y, R0 * 1.5, 0.6, '#bff2ff', 3); flash(u.x, u.y, R0 * 2.2, 0.35, '#9fe8ff');
              for (let i = 0; i < 28; i++) { const a = R() * 6.283, sp = 60 + R() * 160; add({ k: 'spark', x: u.x + Math.cos(a) * R0, y: u.y + Math.sin(a) * R0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.5 + R() * 0.5, size: 1.8, color: '#bff2ff' }); }
            }
            break;
          }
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
          case 'reinforce': jolt(e.x, e.y, warpIn(e, col)); break;
          // 终局机制：入侵部队跃迁登场；星核升起与被夺取；歼星炮立项与开火
          case 'invWave': jolt(e.x, e.y, warpIn(e, col)); break;
          case 'coreRise': ring(e.x, e.y, 900, 1.8, world.endgame.def.color, 6); ring(e.x, e.y, 520, 1.1, '#ffffff', 3); flash(e.x, e.y, 520, 1, world.endgame.def.color); jolt(e.x, e.y, 2); break;
          case 'coreSeized': ring(e.x, e.y, 1200, 2.2, col, 7); flash(e.x, e.y, 700, 1.2, col); flash(e.x, e.y, 300, 0.6, '#ffffff'); flare(e.x, e.y, 1600, 1, col); jolt(e.x, e.y, 4); break;
          // Lv6 终极武器：建造、充能、开火、孢云逐跳、弹幕逐发、打基地命中（render/swfx.js）
          case 'swBuild': case 'swCharge': case 'swReady': case 'swFire': case 'swPulse': case 'swShell': case 'swBase': case 'swLost':
            jolt(e.t === 'swFire' && e.mode === 'base' ? e.tx : e.x, e.t === 'swFire' && e.mode === 'base' ? e.ty : e.y, swfx.onEvent(e, col, world, api.mesh));
            break;
          // 彗星闯进战场：边界上炸开一圈
          case 'cometEnter': {
            const c = e.c;
            ring(c.ex, c.ey, c.radius * 4.5, 1.3, COMET.coma, 6); ring(c.ex, c.ey, c.radius * 7, 1.8, COMET.halo, 2.5, 0.1);
            flash(c.ex, c.ey, c.radius * 4, 0.7, COMET.halo); flash(c.ex, c.ey, c.radius * 2.2, 0.4, '#ffffff');
            jolt(c.ex, c.ey, 3);
            break;
          }
          // 彗核撞上单位：冷白的冲击、顺着彗星飞出去的冰屑和舰壳碎片；撞毁时另有 death 事件放爆炸
          case 'cometHit': {
            const u = e.u, c = e.c, r = u.radius * (u.isStructure ? 1 : VIS), ang = Math.atan2(c.dy, c.dx);
            const hue = world.factions[u.f].color;
            flash(e.x, e.y, r * 7 + 60, 0.4, '#f4f7ff'); flash(e.x, e.y, r * 5 + 50, 0.7, COMET.halo);
            ring(e.x, e.y, r * 6 + 80, 0.7, COMET.coma, 5); ring(e.x, e.y, r * 3.5 + 40, 0.45, '#ffffff', 2.5);
            shards(e.x, e.y, 10 + Math.round(r / 3), ang, 1.6, 420, Math.max(3, r * 0.16), 1.8, [COMET.shard[0], hue, COMET.shard[1], hue]);
            sparks(e.x, e.y, 26, 340, 0.9, COMET.ion, 2.2);
            jolt(e.x, e.y, u.isStructure ? 4 : u.cls === 'L' ? 6 : u.cls === 'M' ? 3 : 1.2);
            break;
          }
          // 小行星被彗核撞碎：一大蓬碎石和尘雾，顺着彗星的方向崩出去
          case 'cometRock': {
            const c = e.c, r = e.r, ang = Math.atan2(c.dy, c.dx);
            flash(e.x, e.y, r * 3, 0.45, '#dfe6ff'); flash(e.x, e.y, r * 2, 0.8, '#7c88a8');
            ring(e.x, e.y, r * 2.6, 0.8, '#b9c4dc', 4); ring(e.x, e.y, r * 4, 1.2, COMET.halo, 1.5, 0.1);
            shards(e.x, e.y, 16 + Math.round(r / 6), ang, 2.2, 460, r * 0.16, 3.2, ['#8d97ad', '#5d667c', '#aab4c8', COMET.shard[1]]);
            shards(e.x, e.y, 10, ang + Math.PI, 6.283, 160, r * 0.1, 2.6, ['#6b7489', '#8d97ad']);
            for (let i = 0; i < 4; i++) smoke(e.x + (R() - 0.5) * r, e.y + (R() - 0.5) * r, r * (1.2 + R() * 0.8), 2.4 + R(), '#5b6680', R() * 0.2);
            sparks(e.x, e.y, 22, 300, 0.8, '#e6ecff', 2);
            jolt(e.x, e.y, 2 + r / 60);
            break;
          }
          // 小行星被打碎：橙白闪光、冲击环、碎石块与灼热碎屑、尘雾；碎石顺着来弹方向崩得更远
          case 'rockBreak': {
            const r = e.r, ang = e.ang;
            flash(e.x, e.y, r * 2.4, 0.3, '#fff1dc'); flash(e.x, e.y, r * 1.8, 0.75, EMBER.crack);
            ring(e.x, e.y, r * 2.2, 0.55, EMBER.rim, 3.5); ring(e.x, e.y, r * 3.2, 0.9, EMBER.heat, 1.5, 0.08);
            shards(e.x, e.y, 10 + Math.round(r / 8), ang, 2.6, 300, r * 0.13, 2.8, ['#6b7489', '#8d97ad', '#4f576a', '#6b7489']);
            shards(e.x, e.y, 8 + Math.round(r / 12), ang, 6.283, 220, r * 0.08, 1.6, [EMBER.core, EMBER.crack, EMBER.rim]);
            for (let i = 0; i < 3; i++) smoke(e.x + (R() - 0.5) * r, e.y + (R() - 0.5) * r, r * (1 + R() * 0.7), 2 + R(), '#4a5266', R() * 0.15);
            sparks(e.x, e.y, 18 + Math.round(r / 8), 260, 0.8, EMBER.rim, 2);
            jolt(e.x, e.y, 1 + r / 80);
            break;
          }
        }
      }
      return shake;
    },
    screen,
    // 跃迁进场的舰船现在该怎么画：-1 还在跃迁途中（不画），0..1 刚到位后的拉伸程度（1 = 刚到），0 照常画
    warp(u) {
      const at = warps.get(u.id);
      if (at === undefined) return 0;
      if (clock < at) return -1;
      return Math.max(0, 1 - (clock - at) / WARP.settle);
    },
    // world 可省：给了就按世界状态持续喷出导弹烟迹与受损舰船的烟、火星
    update(dt, world) {
      clock += dt;
      if (world && dt > 0) emit(world, dt);
      if (screen.pending > 0) { screen.pending -= dt; if (screen.pending <= 0) { screen.a = 0.75; screen.kick = 28; } }
      else screen.a *= Math.exp(-dt * 2.2);
      let k = 0;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.t += dt;
        if (p.t >= p.life) continue;
        if (p.t > 0 && p.vx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.97; p.vy *= 0.97; }
        if (p.spin) p.rot += p.spin * dt;
        parts[k++] = p;
      }
      parts.length = k;
      for (const [id, at] of warps) if (clock > at + WARP.settle) warps.delete(id);
    },
    clear() { parts.length = 0; warps.clear(); screen.a = 0; screen.pending = 0; },
  };
  swfx = createSuperweaponFx({ add, ring, flash, sparks, fireball, flare, chunks, smoke, cone, R });
  return api;
}
