// 彗星的画法：航道预告、彗尾、彗发、弓形激波。只读 world.comet。
// 两种画风：3D 模型画风是发光的彗尾彗发 + 冰晶彗核（models/comet.js）+ 升华喷流；
// 几何图形画风和舰船、小行星一样是填色 + 描边的平面多边形，不用发光贴图（drawCometFlat）。
// 配色避开各势力主色（冷白 → 长春花蓝 → 靛紫）。
const TAU = Math.PI * 2;

export const COMET = {
  core: '#ffffff',
  coma: '#d6e2ff',
  halo: '#8c9cff',
  ion: '#e4ecff',
  lane: '#aab8ff',
  iceFlat: '#24304c',    // 几何画风的彗核：深色晶体剪影加亮边
  tailFlat: '#6c5cf0',   // 几何画风的彗尾填色（很淡）
  shard: ['#e6eeff', '#b7c6ff', '#8f9bd8'],
  tail: ['#dbe4ff', '#9ea9ff', '#6c5cf0', '#40289a'],   // 由头到尾
  tailLen: 3600,   // 彗尾长度（世界单位），只是画面
};

const hex = (c) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const TAIL_RGB = COMET.tail.map(hex);
const STEPS = 24;
// 彗尾按段取色：段数固定，发光贴图按颜色缓存，每帧不会生成新颜色
const TAIL_COLORS = Array.from({ length: STEPS }, (_, i) => {
  const t = (i / (STEPS - 1)) * (TAIL_RGB.length - 1), j = Math.min(TAIL_RGB.length - 2, Math.floor(t)), f = t - j;
  const a = TAIL_RGB[j], b = TAIL_RGB[j + 1];
  return '#' + a.map((v, k) => Math.round(v + (b[k] - v) * f).toString(16).padStart(2, '0')).join('');
});

// 彗核此刻（含帧间插值）越过入口多远；彗星离场后渲染器还要靠它把彗尾拖完
export const cometS = (c, time) => (time - c.t0) * c.speed;

// 航道预告：两条虚线边、淡淡的通道、沿航向流动的箭头，入口处一圈脉动的圈。彗核过去之后只画它前方那一段
export function drawCometLane(ctx, c, s, px, time) {
  const from = Math.max(0, s), to = c.len;
  if (to <= from) return;
  const warn = s < 0;
  const pulse = 0.5 + 0.5 * Math.sin(time * (warn ? 6 : 3));
  const fade = warn ? 1 : Math.max(0, 1 - s / c.len) * 0.7;
  const w = c.radius + 20;
  ctx.save();
  ctx.translate(c.ex, c.ey);
  ctx.rotate(Math.atan2(c.dy, c.dx));
  ctx.fillStyle = COMET.lane;
  ctx.globalAlpha = (0.035 + 0.035 * pulse) * fade;
  ctx.fillRect(from, -w, to - from, w * 2);
  ctx.strokeStyle = COMET.lane;
  ctx.globalAlpha = (0.3 + 0.25 * pulse) * fade;
  ctx.lineWidth = Math.max(2 * px, 3);
  ctx.setLineDash([16 * px, 12 * px]);
  ctx.lineDashOffset = -time * 40 * px;
  ctx.beginPath();
  ctx.moveTo(from, -w); ctx.lineTo(to, -w);
  ctx.moveTo(from, w); ctx.lineTo(to, w);
  ctx.stroke();
  ctx.setLineDash([]);
  // 中线上的箭头：一排 V 字沿航向流动，预告期流得更快
  const gap = Math.max(520, 90 * px), a = Math.max(c.radius * 0.42, 9 * px);
  const phase = (time * gap * (warn ? 1.6 : 0.8)) % gap;
  ctx.lineWidth = Math.max(2.5 * px, 4);
  ctx.beginPath();
  for (let x = from + phase; x < to; x += gap) {
    const k = Math.min(1, (x - from) / gap, (to - x) / gap);
    if (k <= 0.05) continue;
    ctx.moveTo(x - a, -a * 0.9); ctx.lineTo(x, 0); ctx.lineTo(x - a, a * 0.9);
  }
  ctx.globalAlpha = (0.35 + 0.35 * pulse) * fade;
  ctx.stroke();
  // 入口：彗星将从这里闯进战场
  if (warn) {
    const r = c.radius * (1.3 + 0.5 * pulse);
    ctx.globalAlpha = 0.6 + 0.3 * pulse;
    ctx.lineWidth = Math.max(3 * px, 5);
    ctx.beginPath(); ctx.arc(0, 0, Math.max(r, 14 * px), 0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.25;
    ctx.beginPath(); ctx.arc(0, 0, Math.max(r * 1.8, 24 * px), 0, TAU); ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// 彗尾与彗发（加法混合层）。(hx, hy) 是插值后的彗核位置；fade 让离场后的彗尾慢慢淡掉。
// 彗核石块由 renderer 接着画在上面，再调 drawCometFront 画激波与光斑——所以彗发不能白到把石块吞掉
export function drawCometGlow(ctx, glow, c, hx, hy, px, time, fade = 1) {
  const R = c.radius, L = COMET.tailLen;
  const bend = c.id % 2 ? 1 : -1;   // 尘埃尾略向一侧弯，每颗彗星朝向不同
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(Math.atan2(c.dy, c.dx));   // x 轴朝航向，彗尾在 -x 方向

  // 尘埃尾：一串越往后越宽、越淡、越偏紫的光团，叠成一条渐细的光带
  for (let i = STEPS - 1; i >= 0; i--) {
    const t = i / (STEPS - 1);
    const cx = -t * L, cy = t * t * L * 0.06 * bend;
    const len = (L / STEPS) * 3.4 + R, wid = Math.max(R * (1.3 + 3.2 * t), 10 * px);
    ctx.globalAlpha = 0.42 * Math.pow(1 - t, 1.25) * fade;
    ctx.drawImage(glow(TAIL_COLORS[i]), cx - len / 2, cy - wid / 2, len, wid);
  }
  // 离子尾：几缕笔直、亮白的细流，从彗核拖出去，越往后摆得越开，像被太阳风吹动
  ctx.strokeStyle = COMET.ion;
  ctx.lineWidth = Math.max(R * 0.035, 1.2 * px);
  const SEG = 18;
  for (let k = 0; k < 6; k++) {
    const len = L * (0.5 + 0.42 * ((k * 0.618) % 1)), off = (k - 2.5) * R * 0.14;
    let x0 = 0, y0 = off;
    for (let j = 1; j <= SEG; j++) {
      const f = j / SEG, x1 = -f * len;
      const y1 = off * (1 + f * 3) + Math.sin(time * 1.6 + k * 1.7 - f * 5) * R * 0.5 * f * f;
      ctx.globalAlpha = 0.55 * (1 - f) * fade;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      x0 = x1; y0 = y1;
    }
  }

  // 独立的冷紫尘带，晶屑沿弯曲的尾流散开。
  for(let i=0;i<76;i++){
    const u=(i*.618+time*.093)%1,d=(i%2?1:-1)*R*(.42+u*1.9);
    const x=-u*L*.87,y=d*Math.sin(i*17.27)+bend*L*u*u*.072,sz=Math.max(px*2,R*.045)*(1+.46*Math.sin(time*3+i));
    ctx.globalAlpha=fade*(1-u)*.74;
    ctx.drawImage(glow(i%4?COMET.coma:COMET.halo),x-sz,y-sz,sz*2,sz*2);
  }
  // 彗发：外层蓝晕、中层冷白、内核白热（内核随时间脉动）。中心偏后一点，前沿更利落
  const pulse = 0.85 + 0.15 * Math.sin(time * 7.3);
  const g1 = Math.max(R * 3.4, 30 * px), g2 = Math.max(R * 1.7, 16 * px), g3 = Math.max(R * 0.7 * pulse, 7 * px);
  ctx.globalAlpha = 0.45 * fade;
  ctx.drawImage(glow(COMET.halo), -g1 * 1.1, -g1, g1 * 2, g1 * 2);
  ctx.globalAlpha = 0.6 * fade;
  ctx.drawImage(glow(COMET.coma), -g2 * 1.2, -g2, g2 * 2, g2 * 2);
  ctx.globalAlpha = 0.75 * fade;
  ctx.drawImage(glow(COMET.core), -g3, -g3, g3 * 2, g3 * 2);

  // 升华喷流：迎着航向那半边，几股冰汽从彗核喷出、被甩向后方，随彗核自转慢慢扫动
  ctx.strokeStyle = COMET.coma;
  for (let k = 0; k < 3; k++) {
    const a0 = (k - 1) * 0.9 + Math.sin(time * 0.7 + k * 2.1) * 0.35, len = R * (1.5 + 0.3 * Math.sin(time * 3 + k));
    let x0 = Math.cos(a0) * R * 0.3, y0 = Math.sin(a0) * R * 0.3;
    for (let j = 1; j <= 8; j++) {
      const f = j / 8, a = a0 + f * f * 2.2 * Math.sign(a0 || 1), r = R * 0.3 + len * f;
      const x1 = Math.cos(a) * r - f * f * R * 1.6, y1 = Math.sin(a) * r;
      ctx.lineWidth = Math.max(R * 0.16 * (1 - f * 0.6), 2 * px);
      ctx.globalAlpha = 0.28 * (1 - f) * fade;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      x0 = x1; y0 = y1;
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

// 彗核之上：一圈冰色的亮边、弓形激波、横向光斑（加法混合层）
export function drawCometFront(ctx, glow, c, hx, hy, px, time, fade = 1) {
  const R = c.radius;
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(Math.atan2(c.dy, c.dx));
  // 迎着航向那一面被照亮、正在蒸发的冰壳
  const rim = Math.max(R * 0.62, 8 * px);
  ctx.globalAlpha = 0.5 * fade;
  ctx.drawImage(glow(COMET.coma), rim * 0.1 - rim, -rim, rim * 2, rim * 2);
  // 弓形激波：彗核前方两道发亮的弧，像一头撞开星域
  const sh = 1 + 0.05 * Math.sin(time * 9);
  ctx.strokeStyle = COMET.coma;
  ctx.lineWidth = Math.max(R * 0.06, 2 * px);
  ctx.globalAlpha = 0.65 * fade;
  ctx.beginPath(); ctx.arc(-R * 0.15, 0, Math.max(R * 1.3 * sh, 12 * px), -1.05, 1.05); ctx.stroke();
  ctx.lineWidth = Math.max(R * 0.03, 1.2 * px);
  ctx.globalAlpha = 0.32 * fade;
  ctx.beginPath(); ctx.arc(-R * 0.4, 0, Math.max(R * 1.85 / sh, 18 * px), -0.95, 0.95); ctx.stroke();
  ctx.restore();
  // 横向镜头光斑：不随航向转，让彗核在画面上像一颗亮星
  const fl = Math.max(R * 7, 60 * px), fh = Math.max(R * 0.06, 1.5 * px);
  ctx.globalAlpha = 0.4 * fade;
  ctx.drawImage(glow(COMET.halo), hx - fl, hy - fh * 3, fl * 2, fh * 6);
  ctx.drawImage(glow(COMET.core), hx - fl * 0.45, hy - fh, fl * 0.9, fh * 2);
  ctx.globalAlpha = 1;
}

// 几何图形画风的彗星：和舰船、小行星一样是填色 + 描边的平面多边形，画在普通（非发光）层。
// 渐宽的彗尾轮廓、几道笔直的离子尾、两圈彗发、弓形激波，彗核是一枚自转的六棱晶体。spin 是彗核转角
export function drawCometFlat(ctx, c, hx, hy, px, time, fade = 1, spin = 0) {
  const R = c.radius, L = COMET.tailLen;
  const bend = c.id % 2 ? 1 : -1, lw = Math.max(2 * px, 2);
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(Math.atan2(c.dy, c.dx));
  // 彗尾：从彗发后缘起，越往后越宽、略向一侧弯的一条带子
  const N = 12, top = [], bot = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, x = -R * 0.9 - t * (L - R), y = t * t * L * 0.06 * bend, w = R * (1.1 + 2.6 * t);
    top.push([x, y - w]); bot.push([x, y + w]);
  }
  ctx.beginPath();
  ctx.moveTo(top[0][0], top[0][1]);
  for (const [x, y] of top) ctx.lineTo(x, y);
  for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(bot[i][0], bot[i][1]);
  ctx.closePath();
  ctx.fillStyle = COMET.tailFlat; ctx.globalAlpha = 0.07 * fade; ctx.fill();
  ctx.strokeStyle = COMET.halo; ctx.lineWidth = lw; ctx.globalAlpha = 0.45 * fade;
  ctx.beginPath(); ctx.moveTo(top[0][0], top[0][1]); for (const [x, y] of top) ctx.lineTo(x, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bot[0][0], bot[0][1]); for (const [x, y] of bot) ctx.lineTo(x, y); ctx.stroke();
  // 离子尾：几道笔直的细线，越往后越淡
  ctx.strokeStyle = COMET.ion; ctx.lineWidth = Math.max(px, 1.2);
  for (let k = 0; k < 3; k++) {
    const off = (k - 1) * R * 0.35, len = L * (0.55 + 0.2 * k);
    ctx.globalAlpha = 0.35 * fade;
    ctx.beginPath(); ctx.moveTo(-R * 0.9, off); ctx.lineTo(-len, off * 3); ctx.stroke();
  }
  // 几何版用短线表现尾流的速度层次。
  ctx.lineWidth=px;
  for(let i=0;i<24;i++){
    const u=(i*.618+time*.116)%1,x=-R-u*L*.76,y=Math.sin(i*7.1)*R*(.7+u*1.3);
    ctx.globalAlpha=(1-u)*.56*fade;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-R*.19,y);ctx.stroke();
  }
  // 彗发：两圈同心圆，内圈淡淡填色
  ctx.fillStyle = COMET.coma; ctx.globalAlpha = 0.08 * fade;
  ctx.beginPath(); ctx.arc(0, 0, R * 1.05, 0, TAU); ctx.fill();
  ctx.strokeStyle = COMET.coma; ctx.lineWidth = lw; ctx.globalAlpha = 0.6 * fade;
  ctx.stroke();
  ctx.setLineDash([R * 0.18, R * 0.12]);
  ctx.lineDashOffset = -time * R * 0.4;
  ctx.globalAlpha = 0.35 * fade;
  ctx.beginPath(); ctx.arc(0, 0, R * 1.6, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  // 弓形激波
  ctx.globalAlpha = 0.7 * fade; ctx.lineWidth = lw * 1.3;
  ctx.beginPath(); ctx.arc(-R * 0.2, 0, R * 1.9, -0.9, 0.9); ctx.stroke();
  // 彗核：自转的六棱晶体，深色剪影 + 亮边，里面再描一圈小一号的晶面
  ctx.rotate(spin);
  const rr = R * 0.42, outer = [], inner = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, k = i % 2 ? 0.82 : 1;
    outer.push([Math.cos(a) * rr * k, Math.sin(a) * rr * k]);
    inner.push([Math.cos(a + 0.52) * rr * 0.45, Math.sin(a + 0.52) * rr * 0.45]);
  }
  const poly = (pts) => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts) ctx.lineTo(x, y); ctx.closePath(); };
  ctx.globalAlpha = fade;
  poly(outer); ctx.fillStyle = COMET.iceFlat; ctx.fill();
  ctx.strokeStyle = COMET.coma; ctx.lineWidth = lw * 1.4; ctx.stroke();
  poly(inner); ctx.lineWidth = lw; ctx.globalAlpha = 0.7 * fade; ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = 1;
}
