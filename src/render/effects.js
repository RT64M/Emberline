import { SHIP_VIS } from './shapes.js';
import { COMET } from './comet.js';
import { METEOR } from './meteors.js';
import { EMBER } from './rocks.js';
import { createSuperweaponFx } from './swfx.js';
// 特效：把模拟事件变成火花、闪光、冲击波、近防曳光、护盾涟漪；另外每帧按世界状态持续喷出导弹烟迹、受损舰船的烟与火星。纯表现，可以用 Math.random。
// 粒子种类（k）与画法在 renderer.js 的特效 switch 里一一对应：新种类两边各加一项。
const MAX = 3200;
// 电弧（3D 画风）：连锁每一跳晚多少秒亮、命中后舰体上的小电弧留多久、同一目标至少隔多久再留一次
export const ARC = { hop: 0.05, crawl: 0.5, crawlGap: 0.2 };
const R = Math.random;

// 两种画风共用事件与时序。fancy() 为模型模式增加体积光、烟尘与受损细节。
export function createEffects({ fancy = () => true, pressure = () => 0 } = {}) {
  const parts = [];
  let clock = 0;   // 特效自己的时钟（随模拟时间走）   // {k, x, y, vx, vy, t, life, size, color, x2, y2}；t < 0 表示延迟出现
  const screen = { a: 0, color: '#ffe8c8', pending: 0, kick: 0 };   // 全屏闪白（渲染器读取）与延迟的镜头震动（主循环读取）
  // 只限制新生装饰粒子。已有粒子自然消失，跃迁、命中、预警等沿用原上限。
  const limits = [MAX, 2150, 1250, 680];
  const add = (p) => {
    if (parts.length >= MAX) return;
    if (parts.length >= limits[pressure()] &&
        (p.k === 'spark' || p.k === 'puff' || p.k === 'chunk' || p.k === 'shard' || p.k === 'murk')) return;
    parts.push(p);
  };

  const sparks = (x, y, n, speed, life, color, size = 1.6) => {
    n = Math.min(n, limits[pressure()] - parts.length);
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
    n = Math.min(n, limits[pressure()] - parts.length);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, s = speed * (0.2 + R() * 0.8);
      add({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: life * (0.6 + R() * 0.8), size: 2.2 + R() * 1.8, color });
    }
  };

  // 朝一个方向喷出的锥形火花：主炮炮口焰
  const cone = (x, y, ang, n, speed, life, color, size = 2) => {
    n = Math.min(n, limits[pressure()] - parts.length);
    for (let i = 0; i < n; i++) {
      const a = ang + (R() - 0.5) * 0.7, s = speed * (0.4 + R() * 0.9);
      add({ k: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: life * (0.5 + R() * 0.8), size, color });
    }
  };
  // 火球：由白热到橙红再到暗红、边胀边暗的一团（renderer 按寿命比例换色）
  const fireball = (x, y, size, life, delay = 0, c) => add({ k: 'fireball', x, y, vx: 0, vy: 0, t: -delay, life, size, c });
  // 横向的镜头光斑：大爆炸的一瞬
  const flare = (x, y, size, life, color) => add({ k: 'flare', x, y, vx: 0, vy: 0, t: 0, life, size, color });
  // 烧红的舰壳碎块：翻滚着飞出、逐渐冷却
  const chunks = (x, y, n, speed, size, life) => {
    n = Math.min(n, limits[pressure()] - parts.length);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, s = speed * (0.25 + R() * 0.75);
      add({ k: 'chunk', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: life * (0.6 + R() * 0.7), size: size * (0.5 + R()), rot: R() * 6.283, spin: (R() - 0.5) * 10, color: '#ffb060' });
    }
  };
  // Lv6 终极武器：几何 / 模型两套特效（render/swfx.js）；mesh 由主循环按渲染器当前视图设置
  let swfx = null;
  // 一缕烟（导弹尾迹、受损舰船）
  const puff = (x, y, size, life, color, vx = 0, vy = 0) => {
    if (parts.length < limits[pressure()]) add({ k: 'puff', x, y, vx: vx + (R() - 0.5) * 8, vy: vy + (R() - 0.5) * 8, t: 0, life, size, color });
  };
  // 冰屑 / 碎石：大多顺着方向 ang 喷出（spread 是散开的角度），翻滚着飞远、慢慢变淡
  const shards = (x, y, n, ang, spread, speed, size, life, colors) => {
    n = Math.min(n, limits[pressure()] - parts.length);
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
      flash(e.x, e.y, 170, 0.32, '#fff4d8'); add({k:'flash', launchFaction:e.f, x:e.x, y:e.y, size:110, life:.5, t:0, color:col});
      ring(e.x, e.y, 150, 0.5, col, 4); ring(e.x, e.y, 80, 0.3, '#ffffff', 2);
      cone(e.x, e.y, e.ang, 26, 520, 0.7, '#ffe2a8', 2.4); cone(e.x, e.y, e.ang + Math.PI, 8, 160, 0.5, col);
      return 1.6;
    },
    beam(e, col) {
      // 模拟里的光束只留一瞬；这里另画一道会收束、会余晖的主束
      add({ k: 'sbeam', wid: e.w, reach: Math.hypot(e.tx-e.x,e.ty-e.y)+300, x: e.x, y: e.y, x2: e.tx, y2: e.ty, vx: 0, vy: 0, t: 0, life: 0.85, size: e.width, color: col });
      flash(e.x, e.y, 130, 0.45, col); ring(e.x, e.y, 90, 0.4, '#ffffff', 2);
      flash(e.tx, e.ty, 190, 0.55, '#ffffff'); flash(e.tx, e.ty, 150, 0.8, col);
      ring(e.tx, e.ty, 170, 0.6, col, 4); ring(e.tx, e.ty, 90, 0.4, '#ffffff', 2);
      sparks(e.tx, e.ty, 34, 300, 0.9, col, 2.4); sparks(e.tx, e.ty, 14, 160, 1.2, '#ffffff', 1.8);
      pops(e.tx, e.ty, 4, 90, 50, 0.35, col);
      return 2.2;
    },
    missile(e, col) {
      add({k:'flash', launchFaction:e.f, x:e.x, y:e.y, size:120, life:.4, t:0, color:'#ffd9b0'}); ring(e.x, e.y, 110, 0.55, col, 3);
      cone(e.x, e.y, e.ang + Math.PI, 22, 260, 0.9, '#ffb070', 2.2);
      return 0.8;
    },
  };
  function superImpact(e, col) {
    const b = Math.max(e.blast, 80);
    add({k:'flash', blastLight:true, x:e.x, y:e.y, size:b*3.2, life:.7, t:0, color:'#fff6e0'}); add({k:'flash', impactFaction:e.f, x:e.x, y:e.y, size:b*2.2, life:1.1, t:0, color:col});
    ring(e.x, e.y, b * 2.4, 0.9, col, 5); ring(e.x, e.y, b * 1.5, 0.6, '#ffffff', 3); ring(e.x, e.y, b * 3.4, 1.3, col, 1.5);
    sparks(e.x, e.y, 46, 380, 1.1, '#ffc880', 2.4); sparks(e.x, e.y, 22, 170, 1.7, col, 2.8);
    pops(e.x, e.y, 7, b * 1.6, b * 0.9, 0.5, '#ffd9a0');
    return 3 + b / 60;
  }

  // 舰船的画面尺寸比模拟半径大，爆炸按画面尺寸算
  const VIS = SHIP_VIS;
  // 深渊军团（3D 画风）：不是炸开，而是被扯回裂隙——先往里塌、舰体上窜电弧，一拍之后邪火喷出来，
  // 留下翻滚的黑曜石碎片、久久不散的余烬和一团暗烟。只用邪能的绿与白热，不用橙色火球。
  const FEL = { hot: '#eaffd8', fire: ['#f4ffe0', '#6fe83a', '#1f6a14'], smoke: '#2f8a1c', shard: ['#4a5a44', '#6a8a5c', '#33402f'], beat: 0.32 };
  const zap = (x, y, x2, y2, life, color, delay = 0, w = 1) => add({ k: 'zap', x, y, x2, y2, vx: 0, vy: 0, t: -delay, life, size: w, color, seed: R() * 100, reach: 400 });
  const murk = (x, y, size, life, vx = 0, vy = 0, delay = 0) => add({ k: 'murk', x, y, vx: vx + (R() - 0.5) * 14, vy: vy + (R() - 0.5) * 14, t: -delay, life, size });
  function abyssDeath(u, col) {
    const r = u.radius * (u.isStructure ? 1 : VIS), x = u.x, y = u.y, T = FEL.beat;
    if (u.cls === 'S') {
      add({ k: 'implode', x, y, vx: 0, vy: 0, t: 0, life: 0.22, size: r * 5 + 20, color: col, w: 2 });
      flash(x, y, 26 + r * 2, 0.3, col); flash(x, y, 12 + r, 0.2, FEL.hot);
      sparks(x, y, 6, 150, 0.5, col); debris(x, y, 2, 40, 1.6, FEL.hot);
      fireball(x, y, r * 2, 0.4, 0, FEL.fire);
      return 0.3;
    }
    const big = u.cls === 'M' ? 0.6 : u.def && u.def.flagship ? 1.6 : u.cls === 'X' || u.isStructure ? 1.3 : 1;
    // 第一拍：空间往里塌，舰体上窜起电弧
    add({ k: 'implode', x, y, vx: 0, vy: 0, t: 0, life: T + 0.1, size: r * 6 * big, color: col, w: 5 * big });
    add({ k: 'implode', x, y, vx: 0, vy: 0, t: -0.08, life: T, size: r * 3.5 * big, color: FEL.hot, w: 2.5 });
    flash(x, y, r * 2.4, 0.25, FEL.hot);
    for (let i = 0, n = Math.round(4 + 5 * big); i < n; i++) {
      const a = R() * 6.283, b = a + 1.6 + R() * 3, r0 = r * (0.2 + R() * 0.5), r1 = r * (0.7 + R() * 0.9);
      zap(x + Math.cos(a) * r0, y + Math.sin(a) * r0, x + Math.cos(b) * r1, y + Math.sin(b) * r1, 0.14 + R() * 0.16, i % 3 ? col : FEL.hot, R() * T, 1.4);
    }
    // 第二拍：邪火喷发
    add({ k: 'flash', x, y, vx: 0, vy: 0, t: -T, life: 0.4 * big + 0.2, size: r * 5.5 * big, color: col });
    add({ k: 'flash', x, y, vx: 0, vy: 0, t: -T, life: 0.3, size: r * 2.6 * big, color: FEL.hot });
    ring(x, y, r * 5.5 * big, 0.9 * big, col, 4, T); ring(x, y, r * 3 * big, 0.5 * big, FEL.hot, 2.5, T);
    fireball(x, y, r * 2.4 * big, 0.7 * big, T, FEL.fire);
    for (let i = 0; i < 3 + 2 * big; i++) fireball(x + (R() - 0.5) * r * 1.6, y + (R() - 0.5) * r * 1.6, r * (1.2 + R()) * big, 0.6 * big, T + R() * 0.3, FEL.fire);
    for (let i = 0, n = Math.round(22 * big); i < n; i++) {
      const a = R() * 6.283, sp = 280 * (0.3 + R() * 0.9);
      add({ k: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: -T, life: 0.5 + R() * 0.9, size: 2.2, color: i % 4 ? col : FEL.hot });
    }
    // 黑曜石碎片：翻滚着飞远；余烬：飘得慢、亮得久
    for (let i = 0, n = Math.round(9 * big); i < n; i++) {
      const a = R() * 6.283, sp = 150 * (0.25 + R() * 0.75);
      add({ k: 'shard', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: -T, life: 1.6 + R() * 1.6, size: r * 0.2 * (0.5 + R()), rot: R() * 6.283, spin: (R() - 0.5) * 8, color: FEL.shard[i % 3] });
    }
    for (let i = 0, n = Math.round(14 * big); i < n; i++) {
      const a = R() * 6.283, sp = 55 * (0.2 + R());
      add({ k: 'spark', x: x + (R() - 0.5) * r, y: y + (R() - 0.5) * r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: -T - R() * 0.4, life: 2 + R() * 2, size: 1.6 + R() * 1.2, color: i % 3 ? col : FEL.hot });
    }
    smoke(x, y, r * 4 * big, 2.6 * big, FEL.smoke, T); smoke(x, y, r * 2.6 * big, 2 * big, col, T + 0.15);
    for (let i = 0; i < 3; i++) murk(x + (R() - 0.5) * r, y + (R() - 0.5) * r, r * (1.6 + R()) * big, 2.4 + R() * 1.2, 0, 0, T);
    // 残留的裂痕：一两道迟迟不灭的电弧
    for (let i = 0; i < 2; i++) { const a = R() * 6.283; zap(x - Math.cos(a) * r * 1.2, y - Math.sin(a) * r * 1.2, x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2, 0.35, i ? col : FEL.hot, T + 0.3 + R() * 0.5, 1.2); }
    if (big > 1) add({ k: 'flare', x, y, vx: 0, vy: 0, t: -T, life: 0.3 * big, size: r * 11 * big, color: col });
    return 5 * big;
  }
  function explode(u, color) {
    const r = u.radius * (u.isStructure ? 1 : VIS), x = u.x, y = u.y;
    if (u.isHome) return homeDown(u, color);
    if (u.cls === 'S') {
      flash(x, y, 34 + r * 2, 0.3, '#ffe2b0'); flash(x, y, 22 + r, 0.45, color);
      sparks(x, y, 9, 170, 0.5, '#ffc070'); debris(x, y, 3, 70, 0.9, color);
      if (fancy()) { fireball(x, y, r * 2.2, 0.45); chunks(x, y, 2, 80, r * 0.35, 0.9); }
      return 0.3;
    }
    if (u.cls === 'M') {
      flash(x, y, r * 6, 0.45, '#fff0d0'); flash(x, y, r * 4, 0.7, color);
      ring(x, y, r * 4, 0.5, color, 2.5); ring(x, y, r * 2.2, 0.35, '#ffffff', 1.5);
      sparks(x, y, 26, 220, 0.8, '#ffc070', 2); debris(x, y, 8, 90, 1.6, color);
      pops(x, y, 3, r * 1.6, r * 1.4, 0.3, '#ffcf90');
      if (fancy()) {
        fireball(x, y, r * 2.6, 0.8); fireball(x + (R() - 0.5) * r, y + (R() - 0.5) * r, r * 1.8, 0.7, 0.12);
        chunks(x, y, 6, 110, r * 0.3, 1.6);
        flare(x, y, r * 7, 0.3, color);
      }
      smoke(x, y, r * 3, 1.6, color);
      return 1.2;
    }
    if (!u.isStructure) {
      add({k:'wreck',shape:u.def.shape,x,y,t:0,life:u.def.flagship?3.5:2.55,size:r,angle:u.rot,dx:u.vx*.57,dy:u.vy*.57,turn:u.id%2?1:-1,color,reach:r*4+240});
      for(let j=0;j<7;j++){
        const d=(j-3)*r*.275;
        add({k:'pop',x:x+Math.cos(u.rot)*d,y:y+Math.sin(u.rot)*d,t:-j*.033,life:.27,size:r*.86,color:'#ffb668'});
      }
    }
    const big = u.cls === 'X' ? 1.3 : u.def && u.def.flagship ? 1.6 : 1;
    flash(x, y, r * 6 * big, 0.33 * big, '#fff3dc');
    flash(x, y, r * 3.3 * big, 0.45 * big, color);
    ring(x, y, r * 5.5 * big, 0.9 * big, color, 4);
    ring(x, y, r * 3 * big, 0.55 * big, '#ffffff', 2.5);
    ring(x, y, r * 8 * big, 1.4 * big, color, 1.5, 0.15);
    sparks(x, y, 50 * big, 280, 1.3 * big, '#ffb860', 2.4);
    sparks(x, y, 26 * big, 130, 2 * big, color, 2.8);
    debris(x, y, 18 * big, 110, 2.6 * big, '#ffd2a0');
    smoke(x, y, r * 4 * big, 2.6 * big, color); smoke(x, y, r * 3 * big, 2.2 * big, '#ff9a50', 0.2);
    if (fancy()) {
      fireball(x, y, r * 2.1 * big, .54 * big);
      for (let i = 0; i < 3; i++) fireball(x + (R() - 0.5) * r * 1.6, y + (R() - 0.5) * r * 1.6, r * (1.4 + R()) * big, 0.51 * big, 0.075 + R() * 0.25);
      chunks(x, y, Math.round(12 * big), 130, r * 0.18, 2.6 * big);
      flare(x, y, r * 12 * big, 0.22 * big, color);
    }
    // 殉爆：沿舰体追加几团延迟的小爆炸
    for (let i = 0; i < (u.isStructure ? 7 : 3) * big; i++) add({ k: 'pop', x: x + (R() - 0.5) * r * 2, y: y + (R() - 0.5) * r * 2, vx: 0, vy: 0, t: -R() * 0.9 * big, life: 0.4, size: r * (1 + R()), color: '#ffcf90' });
    return 6 * big;
  }

  // 母星被毁：先在星体表面接连炸开，再一记白闪和三道冲击波，最后留下一大团余烬
  function homeDown(u, color) {
    const r = u.radius, x = u.x, y = u.y;
    for (let i = 0; i < 26; i++) {
      const a = R() * 6.283, d = r * Math.sqrt(R()) * 0.95;
      add({ k: 'pop', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: 0, vy: 0, t: -R() * 1.4, life: 0.5, size: r * (0.35 + R() * 0.4), color: i % 3 ? '#ffcf90' : color });
    }
    add({ k: 'flash', x, y, vx: 0, vy: 0, t: -1.4, life: 1.4, size: r * 4.7, color: '#ffffff' });
    add({ k: 'flash', x, y, vx: 0, vy: 0, t: -1.4, life: 2.4, size: r * 5, color });
    ring(x, y, r * 9, 1.6, '#ffffff', 6, 1.4);
    ring(x, y, r * 14, 2.4, color, 5, 1.5);
    ring(x, y, r * 20, 3.2, color, 2.5, 1.7);
    for (let i = 0; i < 90; i++) {
      const a = R() * 6.283, sp = 200 + R() * 520;
      add({ k: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: -1.4, life: 1.6 + R() * 1.8, size: 2.5 + R() * 2.5, color: i % 2 ? '#ffb860' : color });
    }
    for (let i = 0; i < 6; i++) smoke(x + (R() - 0.5) * r, y + (R() - 0.5) * r, r * (2.5 + R() * 1.5), 5 + R() * 2, i % 2 ? color : '#ff8a40', 1.4 + R() * 0.4);
    if (fancy()) {
      for (let i = 0; i < 8; i++) fireball(x + (R() - 0.5) * r * 1.4, y + (R() - 0.5) * r * 1.4, r * (0.8 + R() * 0.8), 1.4, R() * 1.4);
      fireball(x, y, r * 2.4, 1.56, 1.4);
      for (let i = 0; i < 40; i++) { const a = R() * 6.283, sp = 60 + R() * 260; add({ k: 'chunk', x: x + Math.cos(a) * r * 0.5, y: y + Math.sin(a) * r * 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: -1.4, life: 2.5 + R() * 2.5, size: 4 + R() * 10, rot: R() * 6.283, spin: (R() - 0.5) * 6, color: '#ffb060' }); }
      add({ k:'flare',x,y,size:r*16,t:-1.4,life:1.2,color,reach:r*16 });
    }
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
    const units = e.units || [];
    const size = Math.min(780, Math.max(220, ...units.map(u => Math.abs((u.y-y)*Math.cos(a)-(u.x-x)*Math.sin(a))+u.radius)));
    const back = Math.max(375,...units.map(u=>(x-u.x)*Math.cos(a)+(y-u.y)*Math.sin(a)+u.radius*3));
    add({ k:'gateFx', x:x-Math.cos(a)*back, y:y-Math.sin(a)*back, angle:a, t:0,life:1.58,size,reach:size*2,color:col });
    const rank = {small:0,medium:1,large:2,capital:3,flagship:4};
    // 裂隙：一记白闪、势力色的光团与横向光斑，两道冲击波
    flash(x, y, 245, 0.6, col); flash(x, y, 108, 0.3, '#ffffff');
    flare(x, y, 680, 0.55, col);
    ring(x, y, 475, 1.2, col, 3.2); ring(x, y, 293, 0.7, '#ffffff', 2); ring(x, y, 900, 1.6, col, 2, WARP.spread * 0.6);
    for (const u of e.units || []) {
      const d = .07 + ((rank[u.def.tier]??1)*.178 + R()*.11)*WARP.spread, r = u.radius * VIS, at = clock + d + WARP.travel;
      warps.set(u.id, at);
      add({ k: 'warp', x: u.x, y: u.y, ang: a, len: back + (u.x-x)*Math.cos(a) + (u.y-y)*Math.sin(a), travel: WARP.travel, vx: 0, vy: 0, t: -d, life: WARP.travel + WARP.fade, size: Math.max(r, 6), color: col });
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

  // 深渊军团的进场（invWave）：和各家的跃迁反着来——不是白闪往外炸、光迹从后方冲进来，而是空间往里塌：
  // 一圈往里收的环、沿着裂口往外劈的电弧；每艘舰原地被「撕」出来：往里收的小环、噼啪的电弧、慢慢往上飘的余烬，不拉伸舰体。
  const ABYSS = { spread: 1.2, crack: 10 };
  const abyssUnits = new Set();
  function abyssIn(e, col) {
    const x = e.x, y = e.y;
    add({ k: 'implode', x, y, vx: 0, vy: 0, t: 0, life: 1.1, size: 900, color: col, w: 8 });
    add({ k: 'implode', x, y, vx: 0, vy: 0, t: -0.15, life: 0.8, size: 520, color: '#eaffd8', w: 4 });
    flash(x, y, 260, 0.7, col);
    for (let i = 0; i < ABYSS.crack; i++) {
      const a = R() * 6.283, r0 = 60 + R() * 120, r1 = 300 + R() * 420;
      add({ k: 'zap', x: x + Math.cos(a) * r0, y: y + Math.sin(a) * r0, x2: x + Math.cos(a) * r1, y2: y + Math.sin(a) * r1, vx: 0, vy: 0, t: -R() * 0.4, life: 0.35 + R() * 0.3, size: 1, color: i % 3 ? col : '#eaffd8', seed: R() * 100 });
    }
    for (const u of e.units || []) {
      const d = R() * ABYSS.spread, r = u.radius * VIS, t = -d;
      warps.set(u.id, clock + d);
      abyssUnits.add(u.id);
      add({ k: 'implode', x: u.x, y: u.y, vx: 0, vy: 0, t: t + 0.35, life: 0.45, size: r * 6 + 60, color: col, w: 3 });
      add({ k: 'flash', x: u.x, y: u.y, vx: 0, vy: 0, t, life: 0.4, size: r * 2.5 + 18, color: col });
      for (let i = 0; i < 3; i++) {
        const a = R() * 6.283, l = r * 2 + 30 + R() * 40;
        add({ k: 'zap', x: u.x, y: u.y, x2: u.x + Math.cos(a) * l, y2: u.y + Math.sin(a) * l, vx: 0, vy: 0, t: t - R() * 0.15, life: 0.22, size: 1, color: i ? col : '#eaffd8', seed: R() * 100 });
      }
      for (let i = 0; i < 8; i++) {
        const a = R() * 6.283, sp = 25 + R() * 60;
        add({ k: 'spark', x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, t, life: 0.9 + R() * 0.6, size: 2, color: i % 3 ? col : '#eaffd8' });
      }
    }
    return 1.2;
  }

  // 持续喷射：导弹每隔一小段距离留一缕烟；船体掉到六成以下的舰船按受损程度冒烟、迸火星
  const TRAIL = { gap: 0.045, life: 0.9, size: 2.8 };
  const DAMAGE = { below: 0.6, rate: 7, ember: 0.35 };
  // 彗核沿途洒下冰尘与冰屑：粒子落在世界坐标里，彗核飞走后就在航迹上留下一道闪烁的尘带。
  // 3D 画风另有：升华喷流的冰汽团（mote，从迎面那半边喷出、被甩在身后）和航迹里一闪一闪的冰晶（glint）
  const SHED = { dust: 110, shard: 9, mote: 40, glint: 26 };
  function shed(c, dt) {
    if (c.phase !== 'pass') return;
    const back = Math.atan2(-c.dy, -c.dx);
    if (fancy()) {
      const head = back + Math.PI;
      for (let n = SHED.mote * dt; n > 0; n--) {
        if (n < 1 && R() > n) break;
        const a = head + (R() - 0.5) * 2.4, sp = 140 + R() * 260, d = c.radius * 0.45;
        add({ k: 'mote', x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.9 + R() * 1.1, size: c.radius * (0.1 + R() * 0.14), color: R() < 0.4 ? COMET.coma : COMET.halo });
      }
      for (let n = SHED.glint * dt; n > 0; n--) {
        if (n < 1 && R() > n) break;
        const a = R() * 6.283, d = c.radius * (0.6 + R() * 1.6);
        add({ k: 'glint', x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, vx: (R() - 0.5) * 40, vy: (R() - 0.5) * 40, t: 0, life: 1.6 + R() * 2.4, size: 5 + R() * 9, rot: R() * 6.283, color: R() < 0.5 ? COMET.ion : COMET.coma });
      }
    }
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
    if (!fancy()) return;
    // 陨石一路掉火星
    for (const m of world.meteors) {
      if (R() > 14 * dt) continue;
      add({ k: 'spark', x: m.x, y: m.y, vx: -m.vx * 0.08 + (R() - 0.5) * 60, vy: -m.vy * 0.08 + (R() - 0.5) * 60, t: 0, life: 0.3 + R() * 0.4, size: 1.4 + R() * 1.4, color: METEOR.ember[Math.floor(R() * 3)] });
    }
    for (const p of world.projectiles) {
      if (!p.alive || !p.missile) continue;
      p.puffT = (p.puffT || 0) + dt;
      if (p.puffT < TRAIL.gap) continue;
      p.puffT = 0;
      const sz = Math.max(1.5, p.w.size) * TRAIL.size;
      puff(p.x - p.vx * 0.02, p.y - p.vy * 0.02, sz, TRAIL.life * (p.w.super ? 2 : 1), p.w.super ? world.factions[p.f].color : '#a6aec0');
    }
    // 电弧：给连锁的每一跳编号（renderer 据此逐跳延迟亮起）；命中的舰体上留半秒爬行的小电弧，溅几点火花
    let hop = 0;
    for (const b of world.beams) {
      if (!b.arc) continue;
      hop = b.u ? 0 : hop + 1;
      if (b.seen) continue;
      b.seen = true; b.hop = hop;
      const t = b.t, c = world.factions[b.f].color;
      if (!t.alive) continue;
      const a = R() * 6.283, sp = 110;
      for (let i = 0; i < 2; i++) add({ k: 'spark', x: t.x, y: t.y, vx: Math.cos(a + i * 2.4) * sp, vy: Math.sin(a + i * 2.4) * sp, t: -hop * ARC.hop, life: 0.25 + R() * 0.25, size: 1.6, color: i ? c : FEL.hot });
      if (clock - (t.crawlAt ?? -9) < ARC.crawlGap) continue;
      t.crawlAt = clock;
      add({ k: 'crawl', u: t, x: t.x, y: t.y, vx: 0, vy: 0, t: -hop * ARC.hop, life: ARC.crawl, size: t.radius * (t.isStructure ? 1 : VIS), color: c, seed: R() * 100 });
    }
    // 邪火尾迹：深渊舰船航行时身后拖一串余烬，大舰再带一缕暗烟
    for (const u of world.units) {
      if (!u.alive || u.building || u.isStructure || !world.factions[u.f].invader) continue;
      const sp = Math.hypot(u.vx, u.vy), thrust = sp / (u.def.speed || 1);
      if (thrust < 0.25) continue;
      const small = u.cls === 'S';
      if (small && parts.length > MAX * 0.6) continue;
      const c = world.factions[u.f].color, bx = u.x - (u.vx / sp) * u.radius * VIS * 0.9, by = u.y - (u.vy / sp) * u.radius * VIS * 0.9, w = u.radius * VIS * 0.5;
      if (R() < (small ? 4 : 7 + u.radius * 0.2) * thrust * dt) {
        add({ k: 'spark', x: bx + (R() - 0.5) * w, y: by + (R() - 0.5) * w, vx: -u.vx * 0.25 + (R() - 0.5) * 30, vy: -u.vy * 0.25 + (R() - 0.5) * 30, t: 0, life: 0.5 + R() * 0.8, size: 1.3 + R() * 1.3, color: R() < 0.3 ? FEL.hot : c });
      }
      if (!small && R() < (1.2 + u.radius * 0.03) * thrust * dt) {
        puff(bx, by, u.radius * 0.7, 1.5, FEL.smoke, -u.vx * 0.1, -u.vy * 0.1);
        if (u.cls !== 'M') murk(bx, by, u.radius * (0.7 + R() * 0.5), 2 + R(), -u.vx * 0.08, -u.vy * 0.08);
      }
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
      nearNow = near;
      const jolt = (x, y, s) => { if (s > shake && near(x, y)) shake = s; };
      for (const e of events) {
        const col = e.f !== undefined && e.f >= 0 ? world.factions[e.f].color : '#ffffff';
        switch (e.t) {
          case 'pd': {
            const j = e.hit ? 0 : 14;
            if (e.arc) { add({ k: 'zap', x: e.x1, y: e.y1, x2: e.x2 + (R() - 0.5) * j, y2: e.y2 + (R() - 0.5) * j, vx: 0, vy: 0, t: 0, life: 0.12, size: 1, color: col, seed: R() * 100 }); break; }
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
            if (!(clock - (u.shAt ?? -9) < 0.09)) { add({ k: 'shieldhit', u, x: u.x, y: u.y, vx: 0, vy: 0, t: 0, life: 0.64, size: R0, ang }); u.shAt = clock; }   // 同一单位连挨几下时限一下频率
            if (e.broke) {
              add({k:'crystalBreak',x:u.x,y:u.y,t:0,life:1,size:R0,angle:ang});
              ring(u.x, u.y, R0 * 1.5, 0.6, '#bff2ff', 3); flash(u.x, u.y, R0 * 2.2, 0.35, '#9fe8ff');
              for (let i = 0; i < 13; i++) { const a = R() * 6.283, sp = 60 + R() * 160; add({ k: 'spark', x: u.x + Math.cos(a) * R0, y: u.y + Math.sin(a) * R0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.5 + R() * 0.5, size: 1.8, color: '#bff2ff' }); }
            }
            break;
          }
          case 'intercept': flash(e.x, e.y, 16, 0.18, '#ffffff'); sparks(e.x, e.y, 4, 90, 0.3, '#ffd090', 1.2); if (e.f < 0) shards(e.x, e.y, 3, 0, 6.283, 120, 3, 0.8, ['#8a7464', '#5e4c40']); break;
          // 陨石砸中：一团橙白的闪光、迸开的火星和碎石，顺着陨石的来向喷出去
          case 'meteorHit': {
            const r = e.r;
            flash(e.x, e.y, r * 5 + 20, 0.22, METEOR.head); flash(e.x, e.y, r * 3.5 + 14, 0.4, METEOR.tail);
            sparks(e.x, e.y, 6 + Math.round(r / 2), 220, 0.5, METEOR.ember[0], 1.8);
            shards(e.x, e.y, 3 + Math.round(r / 4), e.ang, 2.4, 200, r * 0.35, 1.2, ['#8a7464', '#5e4c40', METEOR.ember[1]]);
            if (r > 11) ring(e.x, e.y, r * 4, 0.35, METEOR.tail, 2);
            break;
          }
          case 'fizzle': flash(e.x, e.y, 7, 0.15, '#8892a6'); break;
          case 'fire':
            if (e.sup) jolt(e.k === 'beam' ? e.tx : e.x, e.k === 'beam' ? e.ty : e.y, SUPER_FIRE[e.k](e, col));
            else {
              // 炮口焰：大口径带一小撮朝前的火花
              flash(e.x, e.y, e.big ? 40 : 22, 0.14, world.factions[e.f]?.invader ? FEL.hot : '#fff0d0'); flash(e.x, e.y, e.big ? 30 : 16, 0.2, col);
              if (e.k !== 'beam' && e.ang !== undefined) cone(e.x, e.y, e.ang, e.big ? 6 : 3, 260, 0.25, '#ffe2a8', 1.6);
            }
            break;
          case 'death': {
            if(e.u.isHome){
              const u=e.u,F=world.factions[u.f];
              add({k:'ruin',x:u.x,y:u.y,t:0,life:4.05,size:u.radius,angle:u.rot,level:F.tech.level,f:u.f,color:F.color,reach:u.radius*5});
            }
            { const F = world.factions[e.u.f]; jolt(e.u.x, e.u.y, F.invader && fancy() ? abyssDeath(e.u, F.color) : explode(e.u, F.color)); }
            if (e.u.isHome && !near(e.u.x, e.u.y)) screen.pending = 0;   // 镜头不在那边就不闪屏
            break;
          }
          case 'built': ring(e.u.x, e.u.y, e.u.radius * 2.4, 0.5, world.factions[e.u.f].color, 1.5); break;
          case 'facilityDone': ring(e.u.x, e.u.y, e.u.radius * 2, 0.8, world.factions[e.u.f].color, 2); break;
          case 'node': ring(e.n.x, e.n.y, 220, 1.1, col, 3); break;
          case 'restored': ring(e.x, e.y, 420, 1.6, col, 5); flash(e.x, e.y, 300, 0.6, col); break;
          case 'reinforce': jolt(e.x, e.y, warpIn(e, col)); break;
          // 终局机制：入侵部队跃迁登场；星核升起与被夺取；歼星炮立项与开火
          case 'invWave': jolt(e.x, e.y, abyssIn(e, col)); break;
          // 外敌入侵（sim/systems/invasion.js、gravity.js、fields.js）
          case 'invRift': {
            // 裂隙撕开：先往里收、再炸开一圈
            const r = e.r, big = e.main ? 1 : 0.55;
            add({ k: 'implode', x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 0.9, size: r * 0.7, color: col, w: 10 * big });
            flash(e.x, e.y, r * 0.35 * big + 200, 1.2, col); flash(e.x, e.y, 260 * big, 0.6, '#ffffff'); flare(e.x, e.y, 2400 * big, 1.1, col);
            ring(e.x, e.y, r, 2.2, col, 8 * big, 0.6); ring(e.x, e.y, r * 0.6, 1.4, '#eaffd8', 3, 0.7);
            sparks(e.x, e.y, Math.round(80 * big), 800 * big, 1.8, col, 3);
            jolt(e.x, e.y, e.main ? 7 : 3);
            break;
          }
          case 'invReveal': {
            const big = e.main ? 1 : 0.6;
            flash(e.x, e.y, 900 * big, 1.4, col); flash(e.x, e.y, 320 * big, 0.7, '#ffffff');
            ring(e.x, e.y, 1400 * big, 2, col, 6); ring(e.x, e.y, 700 * big, 1.2, '#eaffd8', 3, 0.2);
            jolt(e.x, e.y, e.main ? 4 : 2);
            break;
          }
          case 'invStructure': ring(e.u.x, e.u.y, e.u.radius * 3, 1.4, col, 4); flash(e.u.x, e.u.y, e.u.radius * 2.4, 0.8, col); break;
          case 'well': {
            // 引力井张开：空间往落点塌一下（3D 画风；黑洞与奇点另有自己的演出）
            const g = e.well;
            if (g.kind !== 'well' || g.collapse || !fancy()) break;
            const c = world.factions[g.f].color;
            add({ k: 'implode', x: g.x, y: g.y, vx: 0, vy: 0, t: 0, life: 0.35, size: g.r * 1.15, color: c, w: 4 });
            flash(g.x, g.y, g.r * 0.6, 0.35, c); flash(g.x, g.y, g.r * 0.22, 0.25, '#eaffd8');
            sparks(g.x, g.y, 10, 260, 0.5, c, 2);
            break;
          }
          case 'wellEnd':
            if (e.well.kind === 'well' && !e.well.collapse && fancy()) { const g = e.well; flash(g.x, g.y, g.r * 0.35, 0.4, world.factions[g.f].color); ring(g.x, g.y, g.r * 0.55, 0.5, '#eaffd8', 2); }
            if (e.well.kind === 'hole') { const g = e.well; ring(g.x, g.y, g.horizon * 5, 1.6, '#eaffd8', 5); flash(g.x, g.y, g.horizon * 3, 0.9, world.factions[g.f].color); }
            break;
          case 'swallow': flash(e.x, e.y, e.u.radius * 4, 0.4, world.factions[e.well.f].color); add({ k: 'implode', x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 0.5, size: e.u.radius * 6, color: '#eaffd8', w: 2 }); break;
          case 'collapse':
            add({ k: 'implode', x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 0.35, size: e.r * 1.4, color: col, w: 6 });
            add({k:'flash', rupture:true, x:e.x, y:e.y, size:e.r*1.6, life:.7, t:0, color:col});
            flash(e.x, e.y, e.r * 0.7, 0.4, '#ffffff');
            ring(e.x, e.y, e.r * 1.3, 0.8, col, 5, 0.3); sparks(e.x, e.y, 30, 420, 0.9, col, 2.4);
            jolt(e.x, e.y, 2.5);
            break;
          case 'field': {
            const u = e.u, r = u.def.field.radius, ucol = world.factions[u.f].color;
            if (!(clock - (u.fhAt ?? -9) < 0.08)) { add({ k: 'fieldhit', u, x: u.x, y: u.y, vx: 0, vy: 0, t: 0, life: 0.45, size: r, ang: Math.atan2(e.ay - u.y, e.ax - u.x), color: ucol }); u.fhAt = clock; }
            if (e.edge) { flash(e.x, e.y, 46, 0.25, ucol); sparks(e.x, e.y, 5, 160, 0.3, ucol, 1.6); }   // 弹药在圈边被拦下的那一点
            if (e.broke) {
              ring(u.x, u.y, r * 1.1, 0.7, ucol, 5); flash(u.x, u.y, r * 0.8, 0.4, ucol);
              for (let i = 0; i < 40; i++) { const a = R() * 6.283, sp = 40 + R() * 140; add({ k: 'spark', x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.5 + R() * 0.6, size: 2, color: ucol }); }
            }
            break;
          }
          case 'fieldUp': ring(e.u.x, e.u.y, e.u.def.field.radius, 0.8, world.factions[e.u.f].color, 3); break;
          case 'nodeDevoured':
            add({ k: 'implode', x: e.x, y: e.y, vx: 0, vy: 0, t: 0, life: 1.2, size: 420, color: col, w: 8 });
            flash(e.x, e.y, 360, 1.2, col); flash(e.x, e.y, 120, 0.6, '#ffffff'); ring(e.x, e.y, 520, 1.4, col, 4, 1.0);
            jolt(e.x, e.y, 2);
            break;
          case 'nodeDrained':
            if (e.to) add({ k: 'stream', x: e.x, y: e.y, x2: e.to.x, y2: e.to.y, vx: 0, vy: 0, t: 0, life: 2.2, size: 26, color: col });
            ring(e.x, e.y, 300, 1, col, 3); flash(e.x, e.y, 180, 0.6, col);
            break;
          case 'coreRise': ring(e.x, e.y, 900, 1.8, world.endgame.def.color, 6); ring(e.x, e.y, 520, 1.1, '#ffffff', 3); flash(e.x, e.y, 520, 1, world.endgame.def.color); jolt(e.x, e.y, 2); break;
          case 'coreSeized': ring(e.x, e.y, 1200, 2.2, col, 7); flash(e.x, e.y, 700, 1.2, col); flash(e.x, e.y, 300, 0.6, '#ffffff'); flare(e.x, e.y, 1600, 1, col); jolt(e.x, e.y, 4); break;
          // Lv6 终极武器：建造、充能、开火、孢云逐跳、弹幕逐发、打基地命中（render/swfx.js）
          case 'swBuild': case 'swCharge': case 'swReady': case 'swFire': case 'swPulse': case 'swShell': case 'swBase': case 'swLost':
            jolt(e.x, e.y, swfx.onEvent(e, col, world, api.mesh));   // 命中时的震动由 swfx 到点再放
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
      return abyssUnits.has(u.id) ? 0 : Math.max(0, 1 - (clock - at) / WARP.settle);
    },
    // world 可省：给了就按世界状态持续喷出导弹烟迹与受损舰船的烟、火星
    update(dt, world) {
      if (!dt) return;
      clock += dt;
      if (world && dt > 0) emit(world, dt);
      if (screen.pending > 0) { screen.pending -= dt; if (screen.pending <= 0) { screen.a = 0.75; screen.kick = 28; } }
      else screen.a *= Math.exp(-dt * 2.2);
      const debrisKeep = Math.exp(-.74 * dt), sparkKeep = Math.exp(-1.82 * dt);
      let k = 0;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.t += dt;
        if (p.t >= p.life) continue;
        if (p.t > 0 && (p.vx || p.vy)) {
          const drag = p.k==='chunk' || p.k==='shard' ? .74 : 1.82;
          const keep = p.t < dt ? Math.exp(-drag*p.t) : drag === .74 ? debrisKeep : sparkKeep;
          const distance = (1-keep)/drag;
          p.x += p.vx*distance; p.y += p.vy*distance; p.vx *= keep; p.vy *= keep;
        }
        if (p.spin) p.rot += p.spin * Math.max(0, Math.min(dt,p.t));
        parts[k++] = p;
      }
      parts.length = k;
      for (const [id, at] of warps) if (clock > at + WARP.settle) { warps.delete(id); abyssUnits.delete(id); }
    },
    clear() { parts.length = 0; swfx.clear(); warps.clear(); abyssUnits.clear(); screen.a = 0; screen.pending = 0; screen.kick = 0; clock = 0; },
  };
  // 延时的镜头震动（终极武器命中那一刻）：只晃镜头附近的
  let nearNow = () => true;
  const quake = (x, y, s) => { if (s > screen.kick && nearNow(x, y)) screen.kick = s; };
  swfx = createSuperweaponFx({ add, ring, flash, sparks, fireball, flare, chunks, smoke, cone, quake, R });
  return api;
}
