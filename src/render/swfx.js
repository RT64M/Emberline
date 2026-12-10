// Lv6 终极武器的特效（事件见 sim/systems/superweapon.js）。纯表现，可以用 Math.random。
// 两种视图各一套：
//   几何视图：只用线条——多边形轮廓（gpoly）、直线与虚线（gline）、矩形框（grect），干净的矢量感
//   模型视图：火球、闪光、光斑、火花、烟团、主束（sbeam），偏写实的能量与爆炸
// 每家打舰队的形状不同（长矛条带 / 孢云 / 棱光点名 / 弹幕），打基地共用一段重创冲击，只是来袭方式各按本家风格。
// createSuperweaponFx 拿到 effects.js 里的粒子原语，返回 onEvent(e, col, world, mesh) 与每帧的 emit(world, dt, mesh)。
const TAU = Math.PI * 2;

export function createSuperweaponFx(P) {
  const { add, ring, flash, sparks, fireball, flare, chunks, smoke, cone, R } = P;
  // 几何原语
  const poly = (x, y, n, s0, size, life, color, o = {}) => add({ k: 'gpoly', x, y, vx: 0, vy: 0, t: -(o.delay || 0), life, n, s0, size, reach: Math.max(s0, size) + 300, rot: o.rot ?? 0, spin: o.spin || 0, w: o.w || 2, dash: o.dash || 0, color });
  const line = (x, y, x2, y2, life, color, o = {}) => add({ k: 'gline', x, y, x2, y2, vx: 0, vy: 0, t: -(o.delay || 0), life, w: o.w || 2, dash: o.dash || 0, color, reach: Math.hypot(x2 - x, y2 - y) + 300 });
  const rect = (x, y, ang, L, W, life, color, o = {}) => add({ k: 'grect', x, y, vx: 0, vy: 0, t: -(o.delay || 0), life, ang, L, W, w: o.w || 2, dash: o.dash || 0, color, reach: L / 2 + 300 });
  const beam = (x, y, x2, y2, life, size, color, delay = 0) => add({ k: 'sbeam', x, y, x2, y2, vx: 0, vy: 0, t: -delay, life, size, color, reach: Math.hypot(x2 - x, y2 - y) + 300 });

  // ── 打舰队 ──
  const FLEET = {
    // 日冕长矛：沿条带一道贯穿的光矛
    lance(e, col, mesh) {
      const c = Math.cos(e.ang), s = Math.sin(e.ang), L = e.length / 2;
      const ax = e.tx - c * L, ay = e.ty - s * L, bx = e.tx + c * L, by = e.ty + s * L;
      if (mesh) {
        beam(e.x, e.y, bx, by, 1.8, 70, col);
        flash(e.x, e.y, 420, 0.8, col); flare(e.x, e.y, 1400, 0.7, col);
        for (let d = -L; d <= L; d += 220) { const x = e.tx + c * d, y = e.ty + s * d; flash(x, y, 200 + R() * 120, 0.9, '#fff1c8'); sparks(x, y, 8, 260, 0.9, col, 2.4); }
        smoke(e.tx, e.ty, e.half * 2.4, 2.2, col);
      } else {
        line(e.x, e.y, ax, ay, 1.6, col, { w: 1.5, dash: 18 });
        rect(e.tx, e.ty, e.ang, e.length, e.half * 2, 1.6, col, { w: 3 });
        rect(e.tx, e.ty, e.ang, e.length, e.half * 0.5, 1.1, '#ffffff', { w: 2 });
        line(ax, ay, bx, by, 1.2, '#ffffff', { w: 3 });
        for (let d = -L; d <= L; d += 400) poly(e.tx + c * d, e.ty + s * d, 4, 10, 70, 1.1, col, { rot: e.ang, w: 2 });
      }
    },
    // 噬星孢潮：一团孢子从武器抛向落点，在圈里炸开；之后每一跳由 swPulse 接着放
    bloom(e, col, mesh) {
      if (mesh) {
        cone(e.x, e.y, Math.atan2(e.ty - e.y, e.tx - e.x), 40, 520, 1.1, col, 3);
        flash(e.x, e.y, 360, 0.8, col);
        for (let i = 0; i < 10; i++) { const a = R() * TAU, d = Math.sqrt(R()) * e.radius; smoke(e.tx + Math.cos(a) * d, e.ty + Math.sin(a) * d, 260 + R() * 200, e.dur + 1.5, R() < 0.5 ? col : '#7dff9a', R() * 0.8); }
      } else {
        line(e.x, e.y, e.tx, e.ty, 1.0, col, { w: 2, dash: 6 });
        poly(e.tx, e.ty, 24, 40, e.radius, e.dur + 1, col, { w: 3, dash: 22, spin: 0.25 });
        poly(e.tx, e.ty, 24, e.radius, e.radius, e.dur + 1, col, { w: 1.5, spin: -0.12 });
      }
    },
    // 棱光裁决：落点上空先聚起一枚三棱，再分出光束点名每一艘
    prism(e, col, mesh) {
      if (mesh) {
        beam(e.x, e.y, e.tx, e.ty, 1.2, 40, col);
        flash(e.tx, e.ty, 380, 1.2, '#ffffff'); flare(e.tx, e.ty, 1200, 1, col);
        for (const u of e.units) { beam(e.tx, e.ty, u.x, u.y, 1.1, 26, col, 0.35); flash(u.x, u.y, 160, 0.8, '#e8fbff'); sparks(u.x, u.y, 10, 240, 0.7, col, 2); }
      } else {
        line(e.x, e.y, e.tx, e.ty, 1.0, col, { w: 1.5, dash: 14 });
        poly(e.tx, e.ty, 3, 30, 140, 1.6, col, { w: 3, spin: 1.2 });
        poly(e.tx, e.ty, 3, 140, 30, 1.6, '#ffffff', { w: 2, rot: Math.PI, spin: -1.2 });
        poly(e.tx, e.ty, 6, e.radius, e.radius, 1.4, col, { w: 1, dash: 10 });
        for (const u of e.units) { line(e.tx, e.ty, u.x, u.y, 1.2, col, { w: 2, delay: 0.35 }); poly(u.x, u.y, 4, 60, 18, 1.0, '#ffffff', { w: 2, rot: Math.PI / 4, delay: 0.35 }); }
      }
    },
    // 焦土齐射：发射井齐射，落点圈出覆盖范围；每一发由 swShell 放
    barrage(e, col, mesh) {
      const a = Math.atan2(e.ty - e.y, e.tx - e.x);
      if (mesh) {
        for (let i = 0; i < 6; i++) cone(e.x + (R() - 0.5) * 120, e.y + (R() - 0.5) * 120, a + (R() - 0.5) * 0.6, 8, 480, 0.8, '#ffb060', 2.4);
        flash(e.x, e.y, 340, 0.7, '#ffd090'); smoke(e.x, e.y, 300, 2.5, '#7a7f8c');
      } else {
        for (let i = 0; i < 5; i++) line(e.x, e.y, e.tx + (R() - 0.5) * e.radius, e.ty + (R() - 0.5) * e.radius, 0.9, col, { w: 1, dash: 8, delay: i * 0.08 });
        poly(e.tx, e.ty, 32, e.radius, e.radius, e.dur + 1.2, col, { w: 2, dash: 26 });
        line(e.tx - e.radius, e.ty, e.tx + e.radius, e.ty, e.dur + 1, col, { w: 1, dash: 12 });
        line(e.tx, e.ty - e.radius, e.tx, e.ty + e.radius, e.dur + 1, col, { w: 1, dash: 12 });
      }
    },
  };

  // ── 打基地：各家的来袭方式（命中时的重创冲击见 swBase） ──
  const BASE = {
    lance(e, col, mesh) { if (mesh) { beam(e.x, e.y, e.tx, e.ty, 2.2, 110, col); flare(e.x, e.y, 1800, 0.8, col); } else { line(e.x, e.y, e.tx, e.ty, 2, col, { w: 6 }); line(e.x, e.y, e.tx, e.ty, 1.6, '#ffffff', { w: 2 }); } },
    bloom(e, col, mesh) {
      for (let i = 0; i < 6; i++) {
        const k = i / 6, x = e.x + (e.tx - e.x) * k, y = e.y + (e.ty - e.y) * k;
        if (mesh) smoke(x, y, 160, 1.6, col, k * 1.2); else poly(x, y, 8, 20, 90, 0.8, col, { w: 2, delay: k * 1.2 });
      }
    },
    prism(e, col, mesh) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU, x = e.tx + Math.cos(a) * 900, y = e.ty + Math.sin(a) * 900;
        if (mesh) { beam(x, y, e.tx, e.ty, 1.6, 40, col, 0.4); flash(x, y, 160, 0.8, col); } else { poly(x, y, 3, 10, 60, 1.4, col, { w: 2, spin: 2 }); line(x, y, e.tx, e.ty, 1.4, col, { w: 2, delay: 0.4 }); }
      }
      if (mesh) beam(e.x, e.y, e.tx, e.ty, 0.8, 30, '#ffffff'); else line(e.x, e.y, e.tx, e.ty, 0.8, '#ffffff', { w: 1, dash: 10 });
    },
    barrage(e, col, mesh) {
      for (let i = 0; i < 10; i++) {
        const x = e.tx + (R() - 0.5) * 700, y = e.ty + (R() - 0.5) * 700;
        if (mesh) beam(e.x, e.y, x, y, 0.6, 8, '#ffb060', i * 0.12); else line(e.x, e.y, x, y, 0.7, col, { w: 1, dash: 6, delay: i * 0.12 });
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
          (e.mode === 'base' ? BASE : FLEET)[e.kind]?.(e, col, mesh);
          if (mesh) { flash(e.x, e.y, 600, 1, col); flash(e.x, e.y, 240, 0.5, '#ffffff'); } else poly(e.x, e.y, 8, 100, 520, 0.9, col, { w: 4 });
          return 4;
        case 'swPulse':
          if (mesh) { for (let i = 0; i < 4; i++) { const a = R() * TAU, d = Math.sqrt(R()) * e.r; flash(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 240, 0.9, col); } sparks(e.x, e.y, 30, e.r * 0.6, 1.2, '#7dff9a', 2.2); ring(e.x, e.y, e.r, 0.9, col, 4); }
          else { poly(e.x, e.y, 24, e.r * 0.3, e.r, 0.9, col, { w: 3 }); poly(e.x, e.y, 12, e.r * 0.15, e.r * 0.6, 0.7, '#ffffff', { w: 1.5, rot: e.i * 0.4 }); }
          return 1;
        case 'swShell':
          if (mesh) { fireball(e.x, e.y, e.r * 1.1, 1.1); ring(e.x, e.y, e.r * 1.3, 0.5, '#ffb070', 3); sparks(e.x, e.y, 10, 260, 0.7, '#ffb060', 2); smoke(e.x, e.y, e.r, 1.6, '#ff8a40'); }
          else { poly(e.x, e.y, 3, 10, e.r, 0.6, col, { w: 2.5, rot: R() * TAU }); line(e.x - e.r * 0.5, e.y, e.x + e.r * 0.5, e.y, 0.4, '#ffffff', { w: 2 }); line(e.x, e.y - e.r * 0.5, e.x, e.y + e.r * 0.5, 0.4, '#ffffff', { w: 2 }); }
          return 1.2;
        case 'swBase':
          // 打基地命中：重创冲击
          if (mesh) {
            flash(e.x, e.y, 1100, 1.6, '#ffffff'); flash(e.x, e.y, 800, 2.2, col); flare(e.x, e.y, 2600, 1.4, col);
            ring(e.x, e.y, 1600, 2.4, col, 8); ring(e.x, e.y, 900, 1.4, '#ffffff', 4); fireball(e.x, e.y, 420, 2.2);
            sparks(e.x, e.y, 90, 700, 2, col, 3); chunks(e.x, e.y, 22, 420, 12, 3);
          } else {
            for (let i = 0; i < 4; i++) poly(e.x, e.y, 8, 120, 500 + i * 320, 1.6 + i * 0.2, i % 2 ? '#ffffff' : col, { w: 4 - i * 0.6, rot: i * 0.2, delay: i * 0.12 });
            for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; line(e.x + Math.cos(a) * 200, e.y + Math.sin(a) * 200, e.x + Math.cos(a) * 1400, e.y + Math.sin(a) * 1400, 1.4, col, { w: 3 }); }
          }
          return 8;
        case 'swLost': if (mesh) ring(e.x, e.y, 600, 1.2, col, 4); else poly(e.x, e.y, 6, 300, 40, 1.0, col, { w: 3, dash: 10 }); return 2;
      }
      return 0;
    },
    // 模型视图：充能中的武器四周持续有能量粒子被吸进去（几何视图的充能由 renderer 画成转动的线框）
    emit(world, dt, mesh) {
      if (!mesh) return;
      for (const F of world.factions) {
        const S = F.sw;
        if (!S || S.phase !== 'charging' || !S.u?.alive) continue;
        const k = (world.time - S.at) / Math.max(1, S.until - S.at), n = (6 + 30 * k) * dt;
        const m = Math.min(40, Math.floor(n) + (R() < n % 1 ? 1 : 0));
        for (let i = 0; i < m; i++) {
          const a = R() * TAU, d = 260 + R() * 360, sp = d / (0.7 + R() * 0.3);
          add({ k: 'spark', x: S.u.x + Math.cos(a) * d, y: S.u.y + Math.sin(a) * d, vx: -Math.cos(a) * sp, vy: -Math.sin(a) * sp, t: 0, life: 0.8, size: 2 + R() * 1.5, color: R() < 0.3 ? '#ffffff' : F.color });
        }
      }
    },
  };
}
