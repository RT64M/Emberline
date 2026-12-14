import { MAT } from './gl/materials.js';
// 流星雨的画法：预告时的雨带、陨石的灼热尾迹。陨石本体（小石块）由 renderer 画在普通层，和小行星同一套造型。只读 world.shower / world.meteors。
// 配色是烧红的岩石：橙黄的头、橙红渐暗的尾，和彗星的冷色调、各势力的主色都分得开。
export const METEOR = {
  lane: '#ffb070',
  head: '#ffe2a8',
  tail: '#ff7a36',
  ember: ['#ffb060', '#ff8a40', '#ffd090'],
  rock: '#6e5a4c',       // 3D 石块的底色
  rockFlat: '#2a2220',   // 几何画风的石块填色
  edge: '#d08a5a',       // 几何画风的石块描边
  variants: 6,           // 石块造型的种数
  trail: 0.09,           // 尾迹长度（秒 × 速度）
};

// 雨带预告：两条虚线边、淡淡的通道、沿方向流动的一排 V 字；陨石开始落下后整条带慢慢淡掉
export function drawShowerLane(ctx, s, now, px, time) {
  const el = now - s.t0, warn = el < 0;
  const fade = warn ? 1 : Math.max(0, 1 - el / s.dur) * 0.6;
  if (fade <= 0) return;
  const pulse = 0.5 + 0.5 * Math.sin(time * (warn ? 6 : 3));
  const w = s.width / 2, cx = (s.ex + s.dx * s.len / 2), cy = (s.ey + s.dy * s.len / 2), L = s.R * 2 + 400;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.atan2(s.dy, s.dx));
  ctx.fillStyle = METEOR.lane;
  ctx.globalAlpha = (0.025 + 0.025 * pulse) * fade;
  ctx.fillRect(-L / 2, -w, L, w * 2);
  ctx.strokeStyle = METEOR.lane;
  ctx.globalAlpha = (0.28 + 0.22 * pulse) * fade;
  ctx.lineWidth = Math.max(2 * px, 3);
  ctx.setLineDash([16 * px, 12 * px]);
  ctx.lineDashOffset = -time * 60 * px;
  ctx.beginPath();
  ctx.moveTo(-L / 2, -w); ctx.lineTo(L / 2, -w);
  ctx.moveTo(-L / 2, w); ctx.lineTo(L / 2, w);
  ctx.stroke();
  ctx.setLineDash([]);
  // 三排 V 字沿方向流动，像一阵斜着打过来的雨
  const gap = Math.max(480, 80 * px), a = Math.max(70, 8 * px);
  const phase = (time * gap * (warn ? 1.8 : 0.9)) % gap;
  ctx.lineWidth = Math.max(2.5 * px, 4);
  ctx.globalAlpha = (0.3 + 0.3 * pulse) * fade;
  ctx.beginPath();
  for (const row of [-0.55, 0, 0.55]) {
    const y = row * w;
    for (let x = -L / 2 + phase + row * gap * 0.5; x < L / 2; x += gap) {
      ctx.moveTo(x - a, y - a * 0.9); ctx.lineTo(x, y); ctx.lineTo(x - a, y + a * 0.9);
    }
  }
  ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = 1;
}

// 陨石的尾迹（加法混合层）。fancy：3D 画风是一道由宽到细的灼热光带加一团亮头；几何画风只描一道细线
export function drawMeteorTrails(ctx, glow, meteors, alpha, box, px, fancy, rich=false) {
  const [x0, y0, x1, y1] = box;
  for (const m of meteors) {
    const x = m.px + (m.x - m.px) * alpha, y = m.py + (m.y - m.py) * alpha;
    if (x < x0 - 300 || x > x1 + 300 || y < y0 - 300 || y > y1 + 300) continue;
    const tx = x - m.vx * METEOR.trail, ty = y - m.vy * METEOR.trail;
    const dx=x-tx,dy=y-ty,inv=1/(Math.hypot(dx,dy)||1);
    const w=Math.max(m.r,2*px),nx=-dy*inv*w,ny=dx*inv*w;
    if(rich){
      ctx.material(MAT.FLOW,x-dx*.81,y-dy*.81,1.02/inv,w*2.1,Math.atan2(dy,dx),METEOR.tail,.85,m.seed%6,3);
      ctx.material(MAT.FLARE,x,y,w*4,w*3,0,METEOR.head,.68);
    }
    if(fancy){
      // 扇形热流，冷端侧向剥离的碎屑。
      ctx.fillStyle=METEOR.tail;ctx.globalAlpha=.38;
      ctx.beginPath();ctx.moveTo(x+nx,y+ny);ctx.lineTo(tx-dx*.45,ty-dy*.45);
      ctx.lineTo(x-nx,y-ny);ctx.closePath();ctx.fill();
      for(let j=0;j<4;j++){
        const f=(Math.abs(x*dx+y*dy)*inv*.003+m.seed*.371+j*.237)%1;
        const s=(j%2?1:-1)*f*1.95,g=w*(.29-.18*f);
        ctx.globalAlpha=.77*(1-f);
        ctx.drawImage(glow(METEOR.ember[j%3]),x-dx*f*1.4+nx*s-g,y-dy*f*1.4+ny*s-g,2*g,2*g);
      }
    } else {
      ctx.strokeStyle=METEOR.edge;ctx.lineWidth=px;ctx.globalAlpha=.44;
      ctx.beginPath();ctx.moveTo(x+nx,y+ny);ctx.lineTo(tx,ty);ctx.lineTo(x-nx,y-ny);ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y);
    if (!fancy) {
      ctx.strokeStyle = METEOR.tail; ctx.globalAlpha = 0.6;
      ctx.lineWidth = Math.max(m.r * 0.5, 1.5 * px);
      ctx.stroke();
      continue;
    }
    ctx.strokeStyle = METEOR.tail; ctx.globalAlpha = 0.28;
    ctx.lineWidth = Math.max(m.r * 1.6, 3 * px);
    ctx.stroke();
    ctx.strokeStyle = METEOR.head; ctx.globalAlpha = 0.75;
    ctx.lineWidth = Math.max(m.r * 0.45, 1.2 * px);
    ctx.beginPath(); ctx.moveTo(x - m.vx * METEOR.trail * 0.45, y - m.vy * METEOR.trail * 0.45); ctx.lineTo(x, y); ctx.stroke();
    const g = Math.max(m.r * 2.6, 6 * px);
    ctx.globalAlpha = 0.8;
    ctx.drawImage(glow(METEOR.tail), x - g, y - g, g * 2, g * 2);
    ctx.drawImage(glow(METEOR.head), x - g * 0.45, y - g * 0.45, g * 0.9, g * 0.9);
  }
  ctx.globalAlpha = 1;
}
