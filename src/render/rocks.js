// 小行星碎裂的画面：受损石头上发光的烬色裂纹、新碎块的余热。都画在加法混合的发光层里，压在石块（平面或 3D）上面。
// 小行星不自转，裂纹按石头中心的局部坐标（半径 1）存一份，画时平移、按半径缩放。

export const EMBER = {
  core: '#ffd9a8',   // 裂纹的白热芯
  crack: '#ff7a2e',  // 裂纹外晕
  heat: '#ff5a1a',   // 石头内部透出的红光、碎块余热
  rim: '#ffb070',    // 新碎块的炽热边缘
  hotFor: 2.6,       // 新碎块从炽热冷却到常温要多久（秒）
};

const CRACKS = 7, SEG = 4;

// 一颗石头的裂纹：从中心附近往外的 7 道折线，其中几道带分叉；只由种子决定，每颗石头算一次
function cracksOf(a) {
  if (a.cracks) return a.cracks;
  let s = (a.seed * 7 + 13) % 2147483647 || 1;
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  const base = rnd() * Math.PI * 2, out = [];
  for (let i = 0; i < CRACKS; i++) {
    let ang = base + (i + (rnd() - 0.5) * 0.6) * (Math.PI * 2) / CRACKS;
    const r0 = rnd() * 0.22;
    let x = Math.cos(ang) * r0, y = Math.sin(ang) * r0;
    const pts = [x, y];
    for (let j = 0; j < SEG; j++) {
      ang += (rnd() - 0.5) * 1.0;
      const len = 0.15 + rnd() * 0.08;
      x += Math.cos(ang) * len; y += Math.sin(ang) * len;
      const d = Math.hypot(x, y);
      if (d > 0.82) { x *= 0.82 / d; y *= 0.82 / d; }   // 不画出石头轮廓（轮廓最窄处约 0.72–0.85）
      pts.push(x, y);
    }
    // 分叉：从第二段末端斜着岔出一小截
    let fork = null;
    if (i % 2 === 0) {
      const fa = ang + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.4), fl = 0.14 + rnd() * 0.08;
      fork = [pts[4], pts[5], pts[4] + Math.cos(fa) * fl, pts[5] + Math.sin(fa) * fl];
    }
    out.push({ pts, fork });
  }
  return (a.cracks = out);
}

function polyline(ctx, pts, k, n, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x + pts[0] * r, y + pts[1] * r);
  for (let j = 1; j <= n; j++) ctx.lineTo(x + pts[j * 2] * r, y + pts[j * 2 + 1] * r);
  if (k < 1 && n < SEG) {   // 正在裂开的那一段只画一部分
    const ax = pts[n * 2], ay = pts[n * 2 + 1], bx = pts[n * 2 + 2], by = pts[n * 2 + 3];
    ctx.lineTo(x + (ax + (bx - ax) * k) * r, y + (ay + (by - ay) * k) * r);
  }
  ctx.stroke();
}

// 发光层（'lighter'）里画一颗石头的裂纹与余热。(x, y) 是插值后的位置，t 是插值后的模拟时间，outline 是它的轮廓路径（以中心为原点）
export function drawRockScars(ctx, glow, a, x, y, px, t, outline) {
  const r = a.r;
  // 新碎块：整块透着红光、边缘炽热，渐渐冷却
  const age = a.born === undefined ? 1e9 : t - a.born;
  if (age < EMBER.hotFor) {
    const heat = 1 - age / EMBER.hotFor, g = r * (1.6 + 0.8 * heat);
    ctx.globalAlpha = 0.55 * heat * heat;
    ctx.drawImage(glow(EMBER.heat), x - g, y - g, g * 2, g * 2);
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = EMBER.rim;
    ctx.lineWidth = Math.max(1.5 * px, r * 0.05);
    ctx.globalAlpha = 0.85 * heat;
    ctx.stroke(outline);
    ctx.restore();
  }
  const dmg = a.maxHp > 0 ? Math.min(1, Math.max(0, 1 - a.hp / a.maxHp)) : 0;
  if (dmg <= 0) { ctx.globalAlpha = 1; return; }

  // 刚挨打的一瞬间整片裂纹亮一下；残血时一明一暗地闪
  const since = a.hitAt === undefined ? 9 : t - a.hitAt;
  let I = 0.5 + 0.5 * dmg;
  if (dmg > 0.6) I *= 0.72 + 0.28 * Math.sin(t * 7 + a.seed);
  if (since < 0.3) I = Math.min(1.4, I + 0.6 * (1 - since / 0.3));

  // 石头内部透出的红光，伤得越重越亮
  if (dmg > 0.25) {
    const g = r * (0.6 + 0.6 * dmg);
    ctx.globalAlpha = 0.3 * dmg * I;
    ctx.drawImage(glow(EMBER.heat), x - g, y - g, g * 2, g * 2);
  }
  // 裂纹按伤势一道道出现、一段段伸长：外晕一层粗的，芯一层细的
  const shown = dmg * CRACKS * 1.25, wCore = Math.max(1.1 * px, r * 0.022);
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass ? EMBER.core : EMBER.crack;
    ctx.lineWidth = pass ? wCore : wCore * 3.2;
    ctx.globalAlpha = Math.min(1, (pass ? 0.9 : 0.4) * I);
    const cs = cracksOf(a);
    for (let i = 0; i < CRACKS; i++) {
      const f = Math.min(1, shown - i);
      if (f <= 0) break;
      const len = f * SEG, n = Math.floor(len);
      polyline(ctx, cs[i].pts, len - n, n, x, y, r);
      const fk = cs[i].fork;
      if (fk && f > 0.75) {
        ctx.beginPath();
        ctx.moveTo(x + fk[0] * r, y + fk[1] * r);
        ctx.lineTo(x + fk[2] * r, y + fk[3] * r);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
}
