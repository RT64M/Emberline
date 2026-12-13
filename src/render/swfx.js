// Lv6 终极武器的特效（事件见 sim/systems/superweapon.js）。纯表现，可以用 Math.random。
// 两种视图各一套：
//   几何视图：只用线条——多边形轮廓（gpoly）、直线与虚线（gline）、矩形框（grect），干净的矢量感
//   模型视图：火球、闪光、光斑、火花、烟团、主束（sbeam），偏写实的能量与爆炸
// 每家打舰队的形状不同（长矛条带 / 孢云 / 棱光点名 / 弹幕），打基地共用一段重创冲击，只是来袭方式各按本家风格。
// 时间对齐模拟：开火（swFire）到命中隔着 e.hitIn 秒。开火时只放蓄能、飞行体（光丝 swthread、飞行体 swbolt），
// 命中那一刻的爆发用 later() 排到 hitIn 秒后，正好落在模拟扣血的同一瞬间；孢云逐跳、弹幕逐发另有 swPulse / swShell 事件。
// createSuperweaponFx 拿到 effects.js 里的粒子原语，返回 onEvent(e, col, world, mesh) 与每帧的 emit(world, dt, mesh)。
const TAU = Math.PI * 2;

export function createSuperweaponFx(P) {
  const { add, ring, flash, sparks, fireball, flare, chunks, smoke, cone, quake, R } = P;
  // 几何原语
  const poly = (x, y, n, s0, size, life, color, o = {}) => add({ k: 'gpoly', x, y, vx: 0, vy: 0, t: -(o.delay || 0), life, n, s0, size, reach: Math.max(s0, size) + 300, rot: o.rot ?? 0, spin: o.spin || 0, w: o.w || 2, dash: o.dash || 0, color });
  const line = (x, y, x2, y2, life, color, o = {}) => add({ k: 'gline', x, y, x2, y2, vx: 0, vy: 0, t: -(o.delay || 0), life, w: o.w || 2, dash: o.dash || 0, color, reach: Math.hypot(x2 - x, y2 - y) + 300 });
  const rect = (x, y, ang, L, W, life, color, o = {}) => add({ k: 'grect', x, y, vx: 0, vy: 0, t: -(o.delay || 0), life, ang, L, W, w: o.w || 2, dash: o.dash || 0, color, reach: L / 2 + 300 });
  const beam = (x, y, x2, y2, life, size, color, delay = 0) => add({ k: 'sbeam', x, y, x2, y2, vx: 0, vy: 0, t: -delay, life, size, color, reach: Math.hypot(x2 - x, y2 - y) + 300 });
  // 飞行体：沿一条弧线（bend 是弧顶偏出的比例）从 (x, y) 飞到 (x2, y2)，life 秒正好到；style：orb 光球 / pod 孢子囊 / missile 导弹
  const bolt = (x, y, x2, y2, life, size, color, o = {}) => add({ k: 'swbolt', x, y, x2, y2, vx: 0, vy: 0, t: -(o.delay || 0), life, size, color, bend: o.bend || 0, ease: o.ease || 1, tail: o.tail || 0.18, style: o.style || 'orb', reach: Math.hypot(x2 - x, y2 - y) + 300 });
  // 蓄能光丝：越来越亮、越来越粗，life 走完正好命中
  const thread = (x, y, x2, y2, life, size, color, o = {}) => add({ k: 'swthread', x, y, x2, y2, vx: 0, vy: 0, t: 0, life, size, color, dash: o.dash || 0, reach: Math.hypot(x2 - x, y2 - y) + 300 });
  const implode = (x, y, size, life, color, w = 4) => add({ k: 'implode', x, y, vx: 0, vy: 0, t: 0, life, size, color, w });

  // 延时动作：特效自己的时钟，随模拟时间走（emit 里推进），暂停时一起停
  const queue = [];
  let clock = 0;
  const later = (sec, fn) => { if (sec <= 0) fn(); else queue.push({ at: clock + sec, fn }); };
  const disc = (x, y, r) => { const a = R() * TAU, d = Math.sqrt(R()) * r; return [x + Math.cos(a) * d, y + Math.sin(a) * d]; };
  const GREEN = '#7dff9a', PALE = '#e8fbff', HOT = '#fff1c8', FIRE = '#ffb060';

  // ── 打舰队 ──
  const FLEET = {
    // 日冕长矛：武器先拉出一根越来越亮的光丝，命中时一道主束贯穿整条条带，爆点从近端一路炸到远端
    lance(e, col, mesh) {
      const D = e.hitIn, c = Math.cos(e.ang), s = Math.sin(e.ang), L = e.length / 2;
      const ax = e.tx - c * L, ay = e.ty - s * L, bx = e.tx + c * L, by = e.ty + s * L;
      if (mesh) {
        thread(e.x, e.y, bx, by, D, 48, col);
        implode(e.x, e.y, 700, D, col, 6); cone(e.x, e.y, e.ang, 24, 420, 0.6, HOT, 2.4);
      } else {
        thread(e.x, e.y, bx, by, D, 2, col, { dash: 16 });
        rect(e.tx, e.ty, e.ang, e.length, e.half * 2, D, col, { w: 1.2, dash: 14 });
        poly(e.x, e.y, 6, 420, 60, D, col, { w: 2.5, spin: 3 });
      }
      later(D, () => {
        quake(e.tx, e.ty, 6);
        if (mesh) {
          beam(e.x, e.y, bx, by, 1.2, 46, col); beam(e.x, e.y, bx, by, 0.7, 18, '#ffffff');
          flash(e.x, e.y, 620, 0.9, col); flash(e.x, e.y, 260, 0.5, '#ffffff'); flare(e.x, e.y, 2000, 0.8, col);
          flash(e.tx, e.ty, e.half * 3, 0.8, HOT);
        } else {
          line(e.x, e.y, bx, by, 1.8, col, { w: 8 }); line(e.x, e.y, bx, by, 1.2, '#ffffff', { w: 3 });
          rect(e.tx, e.ty, e.ang, e.length, e.half * 2, 1.6, col, { w: 3 });
          rect(e.tx, e.ty, e.ang, e.length, e.half * 0.7, 1.0, '#ffffff', { w: 1.5 });
          poly(e.x, e.y, 8, 80, 560, 0.9, col, { w: 4 });
        }
        // 爆点沿条带从近端推到远端（0.5 秒），散在整条带宽里，两侧向外喷；主束收得快，爆点露出来
        const n = Math.round(e.length / 200);
        for (let i = 0; i <= n; i++) {
          const j = i / n, off = (R() - 0.5) * e.half * 1.4, x = ax + (bx - ax) * j - s * off, y = ay + (by - ay) * j + c * off;
          later(0.1 + j * 0.5, () => {
            if (mesh) {
              flash(x, y, 260 + R() * 140, 0.7, HOT); fireball(x, y, e.half * (1 + R() * 0.5), 1.4);
              cone(x, y, e.ang + Math.PI / 2, 9, 520, 1.1, col, 2.6); cone(x, y, e.ang - Math.PI / 2, 9, 520, 1.1, col, 2.6);
            } else if (i % 2 === 0) {
              poly(x, y, 3, 20, 130, 0.8, col, { rot: e.ang, w: 2.5 });
              line(x - s * e.half, y + c * e.half, x - s * e.half * 1.6, y + c * e.half * 1.6, 0.6, col, { w: 2 });
              line(x + s * e.half, y - c * e.half, x + s * e.half * 1.6, y - c * e.half * 1.6, 0.6, col, { w: 2 });
            }
          });
        }
        if (mesh) later(0.5, () => { for (let i = 0; i < 10; i++) { const j = R(); smoke(ax + (bx - ax) * j, ay + (by - ay) * j, e.half * 1.8, 3, i % 2 ? col : '#ff8a40', R() * 0.4); } ring(bx, by, 560, 0.9, col, 5); });
      });
    },
    // 噬星孢潮：一枚孢子囊划着弧线抛向落点，命中时炸开，孢云罩住整个圈并持续飘散；之后每一跳由 swPulse 接着放
    bloom(e, col, mesh) {
      const D = e.hitIn, bend = R() < 0.5 ? 0.2 : -0.2, a = Math.atan2(e.ty - e.y, e.tx - e.x), r = e.radius;
      if (mesh) { cone(e.x, e.y, a, 30, 380, 0.9, col, 2.6); flash(e.x, e.y, 320, 0.7, col); bolt(e.x, e.y, e.tx, e.ty, D, 54, col, { style: 'pod', bend, tail: 0.3 }); }
      else { bolt(e.x, e.y, e.tx, e.ty, D, 70, col, { style: 'pod', bend, tail: 0.3 }); poly(e.tx, e.ty, 24, r, r, D, col, { w: 1, dash: 10 }); }
      later(D, () => {
        quake(e.tx, e.ty, 3);
        if (mesh) {
          flash(e.tx, e.ty, r * 0.7, 1.0, col); flash(e.tx, e.ty, 260, 0.5, '#ffffff');
          ring(e.tx, e.ty, r, 1.3, col, 6); ring(e.tx, e.ty, r * 0.6, 0.9, GREEN, 3);
          sparks(e.tx, e.ty, 70, r * 0.9, 1.5, GREEN, 2.6); sparks(e.tx, e.ty, 30, r * 0.5, 1.8, col, 3);
          for (let i = 0; i < 24; i++) { const [x, y] = disc(e.tx, e.ty, r * 0.9); smoke(x, y, 300 + R() * 260, e.dur + 1.5, R() < 0.5 ? col : GREEN, R() * 0.6); }
        } else {
          poly(e.tx, e.ty, 6, 40, r, 1.0, '#ffffff', { w: 3 });
          poly(e.tx, e.ty, 24, r, r, e.dur + 1, col, { w: 2.5, dash: 22, spin: 0.25 });
          poly(e.tx, e.ty, 24, r * 0.94, r * 0.94, e.dur + 1, col, { w: 1, spin: -0.12 });
          // 孢云里的一团团细胞：六边形，慢慢转
          for (let i = 0; i < 18; i++) { const [x, y] = disc(e.tx, e.ty, r * 0.85); poly(x, y, 6, 10, 40 + R() * 50, e.dur + 0.5, R() < 0.3 ? GREEN : col, { w: 1.5, rot: R(), spin: (R() - 0.5) * 0.8, delay: R() * 0.6 }); }
        }
        // 孢子在圈里持续飘散，直到最后一跳
        if (mesh) for (let t = 0; t < e.dur; t += 0.25) later(t, () => {
          for (let i = 0; i < 8; i++) { const [x, y] = disc(e.tx, e.ty, r); add({ k: 'pop', x, y, vx: 0, vy: 0, t: 0, life: 0.8 + R() * 0.8, size: 40 + R() * 60, color: R() < 0.5 ? GREEN : col }); }
        });
      });
    },
    // 棱光裁决：落点上空三点光聚成一枚三棱，命中时三棱分光，同时点名每一艘
    prism(e, col, mesh) {
      const D = e.hitIn;
      const pts = [0, 1, 2].map(i => { const a = R() * 0.5 + (i / 3) * TAU; return [e.tx + Math.cos(a) * 640, e.ty + Math.sin(a) * 640]; });
      if (mesh) {
        thread(e.x, e.y, e.tx, e.ty, D, 12, col);
        implode(e.tx, e.ty, 520, D, col, 5);
        // 三棱在落点上空一点点亮起来
        for (const k of [0.3, 0.55, 0.75, 0.9]) later(D * k, () => flash(e.tx, e.ty, 90 + 260 * k, 0.4, k > 0.7 ? '#ffffff' : col));
        for (const [x, y] of pts) { flash(x, y, 120, D, PALE); bolt(x, y, e.tx, e.ty, D, 20, col, { ease: 2, tail: 0.5 }); }
      } else {
        thread(e.x, e.y, e.tx, e.ty, D, 1.5, col, { dash: 12 });
        poly(e.tx, e.ty, 3, 420, 70, D, col, { w: 3, spin: 2.4 });
        poly(e.tx, e.ty, 3, 420, 70, D, '#ffffff', { w: 1.5, rot: Math.PI, spin: -2.4 });
        poly(e.tx, e.ty, 6, e.radius, e.radius, D + 1, col, { w: 1, dash: 10 });
        for (const [x, y] of pts) bolt(x, y, e.tx, e.ty, D, 30, col, { ease: 2, tail: 0.5 });
        // 被点名的舰先套上锁定框
        for (const u of e.units) poly(u.x, u.y, 4, 140, 50, D, col, { w: 1.5, rot: Math.PI / 4, dash: 8 });
      }
      later(D, () => {
        quake(e.tx, e.ty, 4);
        if (mesh) { flash(e.tx, e.ty, 440, 0.9, '#ffffff'); flash(e.tx, e.ty, 300, 1.3, col); flare(e.tx, e.ty, 1500, 0.9, col); ring(e.tx, e.ty, 380, 0.7, PALE, 3); }
        else { poly(e.tx, e.ty, 3, 60, 260, 0.9, '#ffffff', { w: 3, spin: 1 }); poly(e.tx, e.ty, 6, 60, 380, 0.8, col, { w: 2 }); }
        e.units.forEach((u, i) => {
          const x = u.x, y = u.y;   // 命中这一刻的位置
          if (mesh) {
            beam(e.tx, e.ty, x, y, 1.0, 22, col); beam(e.tx, e.ty, x, y, 0.6, 8, '#ffffff');
            later(i * 0.03, () => { flash(x, y, 170, 0.8, PALE); ring(x, y, 140, 0.5, col, 3); sparks(x, y, 14, 260, 0.8, col, 2.2); });
          } else {
            line(e.tx, e.ty, x, y, 1.1, col, { w: 3 }); line(e.tx, e.ty, x, y, 0.7, '#ffffff', { w: 1 });
            poly(x, y, 4, 20, 110, 0.9, '#ffffff', { w: 2, rot: Math.PI / 4 }); poly(x, y, 4, 50, 50, 0.7, col, { w: 2, rot: Math.PI / 4 });
          }
        });
      });
    },
    // 焦土齐射：发射井一波波放出导弹，每一枚划着弧线飞到它那一发的落点，落地时刻正好对上 swShell
    barrage(e, col, mesh) {
      const D = e.hitIn, a = Math.atan2(e.ty - e.y, e.tx - e.x), r = e.radius;
      if (mesh) { flash(e.x, e.y, 340, 0.7, HOT); smoke(e.x, e.y, 320, 3, '#7a7f8c'); }
      else {
        poly(e.tx, e.ty, 32, r, r, D + e.dur + 1, col, { w: 2, dash: 26 });
        line(e.tx - r, e.ty, e.tx + r, e.ty, D + e.dur + 1, col, { w: 1, dash: 12 });
        line(e.tx, e.ty - r, e.tx, e.ty + r, D + e.dur + 1, col, { w: 1, dash: 12 });
      }
      for (const sh of e.shells || []) {
        const go = (sh.dt - D) * 0.5, fly = sh.dt - go, bend = (R() - 0.5) * 0.5;
        later(go, () => {
          const ox = e.x + (R() - 0.5) * 100, oy = e.y + (R() - 0.5) * 100;
          if (mesh) { cone(ox, oy, a + (R() - 0.5) * 0.8, 4, 300, 0.5, FIRE, 2); bolt(ox, oy, sh.x, sh.y, fly, 9, FIRE, { style: 'missile', bend, ease: 1.4, tail: 0.12 }); }
          else bolt(ox, oy, sh.x, sh.y, fly, 34, col, { style: 'missile', bend, ease: 1.4, tail: 0.1 });
        });
      }
    },
  };

  // ── 打基地：各家的来袭方式，都在 hitIn 秒后落到母星上（命中时的重创冲击见 swBase） ──
  const BASE = {
    lance(e, col, mesh) {
      const D = e.hitIn;
      if (mesh) { thread(e.x, e.y, e.tx, e.ty, D, 34, col); implode(e.x, e.y, 900, D, col, 8); }
      else { thread(e.x, e.y, e.tx, e.ty, D, 3, col, { dash: 20 }); poly(e.x, e.y, 6, 520, 60, D, col, { w: 3, spin: 3 }); }
      later(D, () => {
        if (mesh) { beam(e.x, e.y, e.tx, e.ty, 2.2, 130, col); beam(e.x, e.y, e.tx, e.ty, 1.2, 50, '#ffffff'); flare(e.x, e.y, 2200, 0.9, col); flash(e.x, e.y, 700, 1, col); }
        else { line(e.x, e.y, e.tx, e.ty, 2.2, col, { w: 10 }); line(e.x, e.y, e.tx, e.ty, 1.6, '#ffffff', { w: 3 }); }
      });
    },
    bloom(e, col, mesh) {
      const D = e.hitIn, bend = R() < 0.5 ? 0.25 : -0.25;
      bolt(e.x, e.y, e.tx, e.ty, D, mesh ? 110 : 140, col, { style: 'pod', bend, tail: 0.35 });
      if (mesh) { cone(e.x, e.y, Math.atan2(e.ty - e.y, e.tx - e.x), 40, 460, 1, col, 3); flash(e.x, e.y, 420, 0.8, col); }
    },
    prism(e, col, mesh) {
      const D = e.hitIn;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU, x = e.tx + Math.cos(a) * 1000, y = e.ty + Math.sin(a) * 1000;
        if (mesh) { flash(x, y, 180, D, PALE); bolt(x, y, e.tx, e.ty, D, 26, col, { ease: 2.4, tail: 0.6 }); later(D - 0.1, () => beam(x, y, e.tx, e.ty, 1.0, 34, col)); }
        else { poly(x, y, 3, 10, 70, D + 0.6, col, { w: 2, spin: 2 }); bolt(x, y, e.tx, e.ty, D, 40, col, { ease: 2.4, tail: 0.6 }); later(D - 0.1, () => line(x, y, e.tx, e.ty, 1.0, col, { w: 3 })); }
      }
      if (mesh) thread(e.x, e.y, e.tx, e.ty, D, 12, col); else thread(e.x, e.y, e.tx, e.ty, D, 1.5, col, { dash: 12 });
    },
    barrage(e, col, mesh) {
      const D = e.hitIn, a = Math.atan2(e.ty - e.y, e.tx - e.x);
      if (mesh) { flash(e.x, e.y, 380, 0.8, HOT); smoke(e.x, e.y, 340, 3, '#7a7f8c'); }
      for (let i = 0; i < 16; i++) {
        const go = R() * 0.5, [x, y] = disc(e.tx, e.ty, 260), bend = (R() - 0.5) * 0.6;
        later(go, () => {
          if (mesh) { cone(e.x, e.y, a + (R() - 0.5) * 0.8, 4, 300, 0.5, FIRE, 2); bolt(e.x, e.y, x, y, D - go, 12, FIRE, { style: 'missile', bend, ease: 1.4, tail: 0.12 }); }
          else bolt(e.x, e.y, x, y, D - go, 40, col, { style: 'missile', bend, ease: 1.4, tail: 0.1 });
        });
      }
    },
  };

  return {
    onEvent(e, col, world, mesh) {
      switch (e.t) {
        case 'swBuild': if (mesh) ring(e.x, e.y, 400, 1.4, col, 4); else poly(e.x, e.y, 6, 60, 380, 1.4, col, { w: 3, spin: 0.6 }); return 1;
        case 'swCharge':
          if (mesh) { ring(e.x, e.y, 700, 1.6, col, 5); flash(e.x, e.y, 360, 0.8, col); }
          else { poly(e.x, e.y, 6, 500, 140, 1.4, col, { w: 3, spin: -1 }); poly(e.x, e.y, 3, 600, 200, 1.6, '#ffffff', { w: 1.5, spin: 1.4 }); }
          return 1.5;
        case 'swReady':
          if (mesh) { flash(e.x, e.y, 520, 0.9, '#ffffff'); flare(e.x, e.y, 1500, 0.8, col); ring(e.x, e.y, 900, 1.2, col, 4); }
          else { poly(e.x, e.y, 8, 120, 700, 1.0, col, { w: 3 }); poly(e.x, e.y, 8, 700, 120, 1.0, '#ffffff', { w: 2 }); }
          return 2;
        case 'swFire':
          // 不同阵营的蓄能轨道。内环与外环相向转动，收束时间跟随事件。
          const n={lance:6,bloom:5,prism:3,barrage:4}[e.kind] || 6;
          for(const s of [-1,1])poly(e.x,e.y,n,s>0?340:230,64,e.hitIn,col,{w:mesh?3:1.75,rot:s*.21,spin:s*.61,dash:mesh?18:0});
          (e.mode === 'base' ? BASE : FLEET)[e.kind]?.(e, col, mesh);
          if (mesh) { flash(e.x, e.y, 480, 0.8, col); flash(e.x, e.y, 200, 0.4, '#ffffff'); ring(e.x, e.y, 520, 0.6, col, 4); } else poly(e.x, e.y, 8, 100, 460, 0.8, col, { w: 3 });
          return 2;
        case 'swPulse':
          // 孢云一跳：圈里几处孢子囊同时爆开，外圈往里一收一放
          if (mesh) {
            for (let i = 0; i < 6; i++) { const [x, y] = disc(e.x, e.y, e.r * 0.9); later(R() * 0.25, () => { flash(x, y, 200, 0.7, R() < 0.5 ? col : GREEN); sparks(x, y, 8, 220, 0.8, GREEN, 2.2); }); }
            implode(e.x, e.y, e.r * 1.1, 0.5, col, 4); ring(e.x, e.y, e.r, 0.9, GREEN, 2, 0.45);
          } else {
            for (let i = 0; i < 5; i++) { const [x, y] = disc(e.x, e.y, e.r * 0.85); poly(x, y, 6, 10, 100, 0.7, R() < 0.4 ? GREEN : col, { w: 2, rot: R(), delay: R() * 0.25 }); }
            poly(e.x, e.y, 24, e.r * 1.1, e.r * 0.8, 0.6, '#ffffff', { w: 1.5, rot: e.i * 0.4 });
          }
          return 1;
        case 'swShell':
          // 弹幕一发落地：火球、冲击环、四散的火星，留一团焦烟
          if (mesh) { flash(e.x, e.y, e.r * 1.4, 0.35, HOT); fireball(e.x, e.y, e.r * 1.1, 1.1); ring(e.x, e.y, e.r * 1.3, 0.5, '#ffb070', 3); sparks(e.x, e.y, 14, 300, 0.8, FIRE, 2.2); chunks(e.x, e.y, 2, 160, 6, 1.2); smoke(e.x, e.y, e.r, 2.2, '#5a4a40'); }
          else { poly(e.x, e.y, 3, 10, e.r, 0.6, col, { w: 2.5, rot: R() * TAU }); poly(e.x, e.y, 16, e.r * 0.4, e.r * 1.2, 0.5, '#ffffff', { w: 1 }); line(e.x - e.r * 0.5, e.y, e.x + e.r * 0.5, e.y, 0.4, '#ffffff', { w: 2 }); line(e.x, e.y - e.r * 0.5, e.x, e.y + e.r * 0.5, 0.4, '#ffffff', { w: 2 }); }
          return 1.2;
        case 'swBase':
          // 打基地命中：重创冲击；冲击波外圈正好推到轨道建筑全毁的那一圈（balance.superweapon.base.radius）
          if (mesh) {
            const BR = world.cfg.superweapon.base.radius;
            flash(e.x, e.y, 1100, 1.6, '#ffffff'); flash(e.x, e.y, 800, 2.2, col); flare(e.x, e.y, 2600, 1.4, col);
            ring(e.x, e.y, BR, 1.1, '#ffffff', 10); ring(e.x, e.y, BR * 1.05, 2.4, col, 8); ring(e.x, e.y, 900, 1.4, '#ffffff', 4); fireball(e.x, e.y, 420, 2.2);
            sparks(e.x, e.y, 90, 700, 2, col, 3); chunks(e.x, e.y, 22, 420, 12, 3);
          } else {
            const BR = world.cfg.superweapon.base.radius;
            for (let i = 0; i < 4; i++) poly(e.x, e.y, 8, 120, BR * (0.4 + i * 0.2), 1.6 + i * 0.2, i % 2 ? '#ffffff' : col, { w: 4 - i * 0.6, rot: i * 0.2, delay: i * 0.12 });
            poly(e.x, e.y, 48, BR, BR, 1.8, col, { w: 3, dash: 24 });
            for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; line(e.x + Math.cos(a) * 200, e.y + Math.sin(a) * 200, e.x + Math.cos(a) * 1400, e.y + Math.sin(a) * 1400, 1.4, col, { w: 3 }); }
          }
          return 8;
        case 'swLost': if (mesh) ring(e.x, e.y, 600, 1.2, col, 4); else poly(e.x, e.y, 6, 300, 40, 1.0, col, { w: 3, dash: 10 }); return 2;
      }
      return 0;
    },
    clear() { queue.length = 0; },
    // 推进延时动作；模型视图：充能、瞄准中的武器四周持续有能量粒子被吸进去（几何视图的充能由 renderer 画成转动的线框）
    emit(world, dt, mesh) {
      clock += dt;
      if (queue.length) {
        const due = [];
        for (let i = queue.length - 1; i >= 0; i--) if (queue[i].at <= clock) { due.push(queue[i]); queue.splice(i, 1); }
        due.sort((a, b) => a.at - b.at);
        for (const q of due) q.fn();
      }
      if (!mesh) return;
      for (const F of world.factions) {
        const S = F.sw;
        if (!S || (S.phase !== 'charging' && S.phase !== 'aiming') || !S.u?.alive) continue;
        // 瞄准时吸得最猛：开火前 5 秒的蓄势
        const k = S.phase === 'aiming' ? 2.5 : (world.time - S.at) / Math.max(1, S.until - S.at), n = (6 + 30 * k) * dt;
        const m = Math.min(40, Math.floor(n) + (R() < n % 1 ? 1 : 0));
        for (let i = 0; i < m; i++) {
          const a = R() * TAU, d = 260 + R() * 360, sp = d / (0.7 + R() * 0.3);
          add({ k: 'spark', x: S.u.x + Math.cos(a) * d, y: S.u.y + Math.sin(a) * d, vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, t: 0, life: 0.8, size: 2 + R() * 1.5, color: R() < 0.3 ? '#ffffff' : F.color });
        }
      }
    },
  };
}
