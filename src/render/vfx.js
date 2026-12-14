import { MAT } from './gl/materials.js';
// 持续性的画面特效：引擎尾焰、护盾泡、导弹尾焰、受损起火。都画在发光层（加法混合）里，按 Canvas 2D 接口调用，两种绘图后端通用。
// 一次性的粒子（爆炸、火花、烟、护盾涟漪）在 effects.js 产生、renderer.js 的特效 switch 里画。
// glow(color) 由 renderer 提供：一张该颜色的径向渐变光团（WebGL 后端直接在着色器里算）。

// 各家尾焰的样子：core 炽白内焰，tint 外焰颜色（null 用势力色），len / width 相对喷口口径的长宽，
// flicker 闪动幅度，pulse 闪动快慢，idle 不推进时残留的比例。新势力在这里加一项。
export const FLAMES = {
  helios: { core: '#fff4d6', tint: null, len: 3.2, width: 0.62, flicker: 0.1, pulse: 31, idle: 0.22 },
  veil: { core: '#ffe2ff', tint: null, len: 2.0, width: 0.95, flicker: 0.28, pulse: 9, idle: 0.4 },
  lumen: { core: '#f2feff', tint: null, len: 4.2, width: 0.42, flicker: 0.05, pulse: 45, idle: 0.3 },
  ash: { core: '#ffe2a6', tint: '#ff6a2a', len: 2.9, width: 0.7, flicker: 0.38, pulse: 37, idle: 0.18 },
  abyss: { core: '#f0ffe0', tint: null, len: 2.4, width: 0.85, flicker: 0.45, pulse: 19, idle: 0.45 },   // 邪火：粗、短、跳得厉害
};
// 各家船台的建造工艺。renderer 里的舰体显形：floor 开工时已装好的比例、alpha 装配中的透明度；grow 非空时改为从 grow 倍大小长大（胚胎）。
// 发光层的工艺特效由 kind 选（见 createVfx 里的 build）；line 是蓝图虚线颜色（null 用势力色）。新势力在这里加一项。
export const BUILD = {
  helios: { kind: 'weld', floor: 0.12, alpha: 0.95, line: '#cfe6ff' },
  veil: { kind: 'hatch', grow: 0.3, line: null },
  lumen: { kind: 'converge', floor: 0.05, alpha: 0.8, line: '#c8fbff' },
  ash: { kind: 'arms', floor: 0.18, alpha: 1, line: '#ffb070' },
  abyss: { kind: 'converge', floor: 0.05, alpha: 0.75, line: '#b8ff9a' },   // 魔铸船坞：舰体从邪火里凝出来
};
const SHIELD = { color: '#9fe8ff', edge: '#e0faff', base: 0.025, full: 0.03, hit: 0.24, hitTime: 1.0, rim: 0.05, rimFull: 0.1, rimHit: 0.55 };

export function createVfx(ctx, glow, rich = () => false) {
  const TAU = Math.PI * 2;
  // 一道羽状光焰：从 (x, y) 朝 ang 方向拖出长 L、半宽 W；外焰 + 内焰两层拉长的光团
  function plume(x, y, ang, L, W, tint, core, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.globalAlpha = alpha;
    ctx.drawImage(glow(tint), -L * 0.12, -W, L * 1.1, W * 2);
    ctx.globalAlpha = Math.min(1, alpha * 1.2);
    ctx.drawImage(glow(core), -L * 0.06, -W * 0.42, L * 0.5, W * 0.84);
    ctx.restore();
  }
  const noise = (t, k) => Math.sin(t * k) * 0.6 + Math.sin(t * k * 1.7 + 1.3) * 0.4;

  return {
    // 引擎尾焰：每个喷口一道，长度随推力（当前速度 / 最大速度）伸缩；r 是舰体的画面半径
    engines(u, color, style, ix, iy, r, engines, t) {
      const F = FLAMES[style] || FLAMES.helios, tint = F.tint || color;
      const thrust = Math.min(1, Math.hypot(u.vx, u.vy) / (u.def.speed || 1));
      const k = F.idle + (1 - F.idle) * thrust;
      const c = Math.cos(u.rot), s = Math.sin(u.rot), back = u.rot + Math.PI;
      for (let i = 0; i < engines.length; i++) {
        const [ex, ey, es] = engines[i], n = es * r;
        const fl = 1 + F.flicker * noise(t + u.id * 0.37 + i * 1.9, F.pulse);
        const x = ix + (ex * c - ey * s) * r, y = iy + (ex * s + ey * c) * r;
        plume(x, y, back, n * F.len * k * fl, n * F.width * (0.75 + 0.25 * k), tint, F.core, 0.55 + 0.4 * k);
        if(rich() && thrust>.08) {
          const len=n*F.len*k*fl*1.95;
          ctx.material(MAT.FLOW,x-c*len*.37,y-s*len*.37,len*.52,n*F.width*1.37,u.rot,tint,.73*k,t*16,
            style==='veil'?1:style==='lumen'?2:style==='ash'?3:style==='abyss'?4:0);
        }
        if(n>3 && thrust>.18){
          const len=n*F.len*k*fl;
          for(let j=1;j<=3;j++){
            const l=len*j*.205, g=n*(.42-j*.059);
            ctx.globalAlpha=k*(.7-j*.11);
            ctx.drawImage(glow(F.core),x-c*l-g,y-s*l-g,g*2,g*2);
          }
        }
        ctx.globalAlpha = 0.5 + 0.3 * k;   // 喷口本身一团光
        ctx.drawImage(glow(tint), x - n * 0.9, y - n * 0.9, n * 1.8, n * 1.8);
      }
      ctx.globalAlpha = 1;
    },

    // 护盾泡：一层很淡的泡、一道亮边，刚挨过打时整个泡亮起来；R 是泡的半径，px 是一个屏幕像素的世界长度
    shield(u, ix, iy, R, px, now) {
      const frac = Math.max(0, Math.min(1, u.shield / u.maxShield));
      const hit = Math.max(0, 1 - (now - u.lastHit) / SHIELD.hitTime);
      if(rich() && R>7*px)ctx.material(MAT.SHELL,ix,iy,R,R,0,SHIELD.color,.43*frac+.46*hit);
      const a = SHIELD.base * frac + SHIELD.full * frac * frac + SHIELD.hit * hit;
      ctx.globalAlpha = a * 0.6;
      ctx.drawImage(glow(SHIELD.color), ix - R * 1.05, iy - R * 1.05, R * 2.1, R * 2.1);
      ctx.strokeStyle = SHIELD.color;
      ctx.globalAlpha = a * 1.1;
      ctx.lineWidth = Math.max(R * 0.09, 2 * px);
      ctx.beginPath(); ctx.arc(ix, iy, R * 0.97, 0, TAU); ctx.stroke();
      ctx.strokeStyle = SHIELD.edge;
      ctx.globalAlpha = Math.min(1, SHIELD.rim + SHIELD.rimFull * frac + SHIELD.rimHit * hit);
      ctx.lineWidth = Math.max(R * 0.012, 1.1 * px);
      ctx.beginPath(); ctx.arc(ix, iy, R, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    },

    // 护盾受击涟漪（effects.js 的 shieldhit 粒子）：朝攻击方的一段弧亮起、向两边铺开，接触点一团光
    shieldHit(p, px, mesh) {
      const u = p.u, k = 1 - p.t / p.life, R = p.size * (1 + 0.05 * (1 - k)), half = .24 + 2.71 * (1 - k);
      if(!u.shield)return;
      if(mesh && R>9*px){
        for(let i=1;i<=2;i++){
          const span=half-i*.32;
          if(span<=0)continue;
          ctx.strokeStyle=SHIELD.color;ctx.globalAlpha=k*.54;ctx.lineWidth=px;
          ctx.beginPath();ctx.arc(u.x,u.y,R*(1-i*.04),p.ang-span,p.ang+span);ctx.stroke();
        }
        const g=R*.22+px*2;
        for(const s of [-1,1]){
          const a=p.ang+half;
          ctx.globalAlpha=k*.87;
          ctx.drawImage(glow(SHIELD.color),u.x+R*Math.cos(s>0?a:p.ang-half)-g,u.y+R*Math.sin(s>0?a:p.ang-half)-g,2*g,2*g);
        }
      }
      ctx.strokeStyle = SHIELD.edge;
      ctx.globalAlpha = k;
      ctx.lineWidth = Math.max(R * 0.06 * k, 1.2 * px);
      ctx.beginPath(); ctx.arc(u.x, u.y, R, p.ang - half, p.ang + half); ctx.stroke();
      ctx.strokeStyle = SHIELD.color;
      ctx.globalAlpha = k * 0.5;
      if(!mesh){ctx.globalAlpha=1;return}
      ctx.lineWidth = Math.max(R * 0.14 * k, 2 * px);
      ctx.stroke();
      const cx = u.x + Math.cos(p.ang) * R, cy = u.y + Math.sin(p.ang) * R, g = Math.max(R * 0.45 * k, 4 * px);
      ctx.globalAlpha = k;
      ctx.drawImage(glow(SHIELD.color), cx - g, cy - g, g * 2, g * 2);
      ctx.globalAlpha = 1;
    },

    // 导弹尾焰：顺着飞行方向往后拖的一道火，弹头一点白光
    missile(p, x, y, color, px, t) {
      const ang = Math.atan2(-p.vy, -p.vx);
      const L = Math.max(p.w.size * 8, 7 * px) * (1 + 0.25 * noise(t + p.id * 0.7, 40)), W = Math.max(p.w.size * 1.7, 2.2 * px);
      plume(x, y, ang, L, W, color, '#fff1d0', 0.9);
      const g = Math.max(p.w.size * 1.6, 2.5 * px);
      ctx.globalAlpha = 0.9;
      ctx.drawImage(glow('#ffffff'), x - g, y - g, g * 2, g * 2);
      ctx.globalAlpha = 1;
    },

    // 船台工艺：b 由 renderer 登记（x, y 船台中心，rot 朝向，r 舰体半径，pr 进度，color 势力色，seed 区分船台）
    build(b, px, t) {
      const { x, y, r, pr, color } = b, c = Math.cos(b.rot), s = Math.sin(b.rot), T = t + b.seed;
      const at = (lx, ly) => [x + (lx * c - ly * s) * r, y + (lx * s + ly * c) * r];
      const dot = (col, X, Y, g, a) => { ctx.globalAlpha = a; ctx.drawImage(glow(col), X - g, Y - g, g * 2, g * 2); };
      const line = (col, a, w, ax, ay, bx, by) => { ctx.strokeStyle = col; ctx.globalAlpha = a; ctx.lineWidth = Math.max(w, 1.1 * px); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); };
      switch (b.B.kind) {
        case 'weld': {
          // 赫利俄斯：一道龙门扫描光沿舰体来回走，光线上一点焊接弧光，迸出火花
          const u = Math.sin(T * 1.6) * 0.95;
          const [ax, ay] = at(u, -1.1), [bx, by] = at(u, 1.1);
          line('#bfe0ff', 0.55, r * 0.05, ax, ay, bx, by);
          line('#ffffff', 0.7, r * 0.015, ax, ay, bx, by);
          const v = Math.sin(T * 7.3) * 0.5, [wx, wy] = at(u, v);
          dot('#cfe6ff', wx, wy, r * (0.22 + 0.1 * Math.random()), 0.9);
          dot('#ffffff', wx, wy, r * 0.07, 1);
          for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, d = r * (0.1 + Math.random() * 0.3); line('#ffd890', 0.9, 1.1 * px, wx, wy, wx + Math.cos(a) * d, wy + Math.sin(a) * d); }
          break;
        }
        case 'hatch': {
          // 维尔：舰体裹在一层会搏动的孵化膜里，膜随成熟变薄，表面几处脉络亮起
          const beat = 0.5 + 0.5 * Math.sin(T * 5), R = r * (1.05 + 0.05 * beat);
          dot(color, x, y, R * 1.25, (0.22 + 0.12 * beat) * (1 - pr * 0.6));
          ctx.save(); ctx.translate(x, y); ctx.rotate(b.rot); ctx.scale(R * 1.05, R * 0.72);
          ctx.strokeStyle = color; ctx.globalAlpha = (0.35 + 0.25 * beat) * (1 - pr * 0.5); ctx.lineWidth = Math.max(r * 0.05, 1.2 * px) / (R * 0.72);
          ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
          for (let i = 0; i < 4; i++) { const a = i * 1.57 + T * 0.4, [vx, vy] = at(Math.cos(a) * 0.6, Math.sin(a) * 0.4); dot('#ffd6ff', vx, vy, r * 0.12 * (0.6 + beat), 0.6); }
          break;
        }
        case 'converge': {
          // 辉晶：三道光束从船台四周汇到舰体上，交点一团流转的光；整条舰体蒙着一层晶光
          const [hx, hy] = at(Math.sin(T * 0.9) * 0.5, Math.cos(T * 1.3) * 0.25);
          for (let i = 0; i < 3; i++) {
            const a = b.rot + i * 2.094 + 0.5, ex = x + Math.cos(a) * r * 1.5, ey = y + Math.sin(a) * r * 1.5;
            line(color, 0.35, r * 0.07, ex, ey, hx, hy); line('#ffffff', 0.8, r * 0.018, ex, ey, hx, hy);
            dot(color, ex, ey, r * 0.16, 0.9);
          }
          dot(color, hx, hy, r * 0.4, 0.8); dot('#ffffff', hx, hy, r * 0.12, 1);
          dot(color, x, y, r * 1.1, 0.12 + 0.1 * Math.sin(T * 3));
          break;
        }
        case 'arms': {
          // 灰烬：两条机械臂从船台两侧伸到舰体上作业，臂端火花四溅；船台四角的警示灯闪烁
          for (const side of [-1, 1]) {
            const [bx0, by0] = at(-0.2 + 0.3 * side, 1.25 * side);
            const [ex, ey] = at(Math.sin(T * (1.1 + 0.3 * side)) * 0.7, (0.25 + 0.15 * Math.sin(T * 2.3 + side)) * side);
            const mx = (bx0 + ex) / 2 + (ey - by0) * 0.25 * side, my = (by0 + ey) / 2 - (ex - bx0) * 0.25 * side;
            line('#ffb070', 0.5, r * 0.06, bx0, by0, mx, my); line('#ffb070', 0.5, r * 0.05, mx, my, ex, ey);
            dot('#ff8a30', mx, my, r * 0.08, 0.7);
            if (Math.sin(T * 13 + side * 2) > -0.2) { dot('#ffd080', ex, ey, r * 0.2, 1); for (let i = 0; i < 2; i++) { const a = Math.random() * 6.283, d = r * (0.1 + Math.random() * 0.35); line('#ffe0a0', 1, 1.1 * px, ex, ey, ex + Math.cos(a) * d, ey + Math.sin(a) * d); } }
          }
          const on = Math.sin(T * 6) > 0;
          for (const [lx, ly] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]]) { const [qx, qy] = at(lx, ly); dot(on ? '#ff6a2a' : '#7a3010', qx, qy, r * 0.1, on ? 0.9 : 0.4); }
          break;
        }
      }
      ctx.globalAlpha = 1;
    },

    // 受损起火：船体掉到一半以下时，舰体上按编号定下的一两处火光闪动（与 effects.js 冒烟的位置一致）
    damage(u, ix, iy, R, t) {
      const k = u.hp / u.maxHp;
      if (k >= 0.5) return;
      const n = k < 0.25 ? 3 : 2, c = Math.cos(u.rot), s = Math.sin(u.rot);
      for (let i = 0; i < n; i++) {
        const a = (u.id * 2.39 + i * 2.1) % TAU, d = R * 0.55, lx = Math.cos(a) * d, ly = Math.sin(a) * d * 0.6;
        const x = ix + lx * c - ly * s, y = iy + lx * s + ly * c;
        const g = R * (0.16 + 0.06 * noise(t + i * 3.1 + u.id, 13)) * (1.4 - k);
        ctx.globalAlpha = 0.75;
        ctx.drawImage(glow('#ff8a30'), x - g * 1.6, y - g * 1.6, g * 3.2, g * 3.2);
        ctx.drawImage(glow('#fff0c0'), x - g * 0.5, y - g * 0.5, g, g);
      }
      ctx.globalAlpha = 1;
    },
  };
}
