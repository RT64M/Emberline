// 外形注册表：以半径为 1 的多边形，x 轴朝前。新增舰体外形在这里加一项。
import { PROFILES } from './profiles.js';
import { recordPath } from './path.js';

const blob = (n, r0, r1) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, r = i % 2 ? r1 : r0;
  return [Math.cos(a) * r, Math.sin(a) * r * 0.82];
});

export const SHAPES = {
  // 赫利俄斯：棱角、对称、厚重
  yard: [[1, -0.95], [1, -0.72], [-0.75, -0.72], [-0.75, 0.72], [1, 0.72], [1, 0.95], [-1, 0.95], [-1, -0.95]],

  // 维尔：有机、带刺
  hive: blob(10, 1, 0.7),

  // 辉晶：菱形、晶体
  gate: 'ring',

  // 灰烬：方正、挂满发射箱
  factory: [[1, 0.5], [1, -0.5], [0.6, -0.9], [-0.9, -0.9], [-1, -0.5], [-1, 0.5], [-0.9, 0.9], [0.6, 0.9]],

  // 深渊军团（入侵者）：弯角、利爪、倒钩，开口朝前的新月
  // 节点 / 入侵建筑
  abyss_gate: Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * Math.PI * 2, r = i % 2 ? 0.84 : 1.04; return [Math.cos(a) * r, Math.sin(a) * r]; }),   // 一圈参差的黑曜石尖刺围着裂隙
  abyss_forge: [[1, 0.28], [0.62, 0.42], [0.55, 0.85], [0.05, 0.7], [-0.45, 0.92], [-0.95, 0.5], [-0.8, 0], [-0.95, -0.5], [-0.45, -0.92], [0.05, -0.7], [0.55, -0.85], [0.62, -0.42], [1, -0.28]],   // 三只铁爪抓着船台
  abyss_outpost: [[1.05, 0], [0.32, 0.36], [-0.5, 0.92], [-0.42, 0.3], [-1, 0], [-0.42, -0.3], [-0.5, -0.92], [0.32, -0.36]],   // 三棱尖碑

  ...PROFILES,

  // Lv6 终极武器建筑（data/facilities.js 的 *_superweapon；3D 模型见各势力文件的 STRUCTS）
  lance_cannon: [[1.08, 0.12], [0.2, 0.14], [0.05, 0.45], [-0.25, 0.72], [-0.8, 0.7], [-1, 0.95], [-1, -0.95], [-0.8, -0.7], [-0.25, -0.72], [0.05, -0.45], [0.2, -0.14], [1.08, -0.12]],   // 长管光矛 + 两翼电容组
  spore_mortar: [[0.82, 0.14], [0.55, 0.3], [0.35, 0.55], [-0.1, 0.7], [-0.55, 0.62], [-0.95, 0.3], [-0.8, 0], [-0.95, -0.3], [-0.55, -0.62], [-0.1, -0.7], [0.35, -0.55], [0.55, -0.3], [0.82, -0.14]],   // 鼓胀的孢囊 + 前伸喷口
  prism_array: Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2, r = i % 2 ? 0.62 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; }),   // 六芒星座
  silo_array: [[0.9, 0.72], [0.72, 0.9], [-0.78, 0.9], [-0.95, 0.72], [-0.95, -0.72], [-0.78, -0.9], [0.72, -0.9], [0.9, -0.72]],   // 方正的发射井阵

  // 节点建筑
  platform: [[1, 0], [0.5, 0.3], [0.3, 0.95], [-0.3, 0.95], [-0.5, 0.3], [-1, 0.45], [-1, -0.45], [-0.5, -0.3], [-0.3, -0.95], [0.3, -0.95], [0.5, -0.3]],
  battery: [[1, 0.35], [0.35, 1], [-0.35, 1], [-1, 0.35], [-1, -0.35], [-0.35, -1], [0.35, -1], [1, -0.35]],

  planet: 'planet',
};

const cache = new Map();

export function hullPath(shape) {
  let p = cache.get(shape);
  if (p) return p;
  const pts = SHAPES[shape];
  p = recordPath((p) => {
    if (pts === 'ring') {
      p.moveTo(1, 0); p.arc(0, 0, 1, 0, Math.PI * 2); p.closePath();
      p.moveTo(0.72, 0); p.arc(0, 0, 0.72, 0, Math.PI * 2, true); p.closePath();   // 两圈各自起笔，描边时不会多出一道连线
    } else if (Array.isArray(pts)) {
      pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
      p.closePath();
    } else p.arc(0, 0, 1, 0, Math.PI * 2);
  });
  cache.set(shape, p);
  return p;
}

// 舰船的画面放大倍数：只放大画出来的舰体、炮塔、尾焰、血条和爆炸，不影响模拟里的碰撞与射程。
export const SHIP_VIS = 1.4;

// 旗舰涂装注册表：在舰体填充之后、同一坐标系（半径为 1、x 轴朝前）里追加绘制，让旗舰一眼区别于其他战舰。
// c 画布上下文；t 时间（秒，用来做呼吸 / 流动 / 旋转）；col 势力色；lw 细线线宽。新旗舰外形在这里加一项。
const line = (c, pts) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
const pulse = (t, speed, phase = 0) => 0.5 + 0.5 * Math.sin(t * speed + phase);

// 竖着的椭圆路径（裂隙之眼）：按点连线，WebGL 后端没有那个椭圆接口
function eye(c, x, y, rx, ry) {
  c.beginPath();
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; i ? c.lineTo(x + Math.cos(a) * rx, y + Math.sin(a) * ry) : c.moveTo(x + rx, y); }
  c.closePath();
}

export const LIVERY = {
  // 赫利俄斯·天穹号：装甲分缝、龙骨、舰桥，主炮炮膛的一道亮线沿舰首流动
  dreadnought(c, t, col, lw) {
    c.strokeStyle = col; c.lineWidth = lw; c.globalAlpha = 0.55;
    line(c, [[-0.95, 0], [0.62, 0]]);
    for (const x of [0.3, -0.1, -0.6]) line(c, [[x, -0.36], [x - 0.1, 0], [x, 0.36]]);
    line(c, [[0.42, 0.4], [-0.86, 0.42]]); line(c, [[0.42, -0.4], [-0.86, -0.42]]);
    c.globalAlpha = 1; c.fillStyle = col;
    c.beginPath(); c.moveTo(-0.05, 0); c.lineTo(-0.22, 0.13); c.lineTo(-0.4, 0); c.lineTo(-0.22, -0.13); c.closePath(); c.fill();
    c.strokeStyle = '#fff6dc'; c.lineWidth = lw * 2.2;
    const k = (t * 0.9) % 1;
    c.globalAlpha = 0.35 + 0.4 * pulse(t, 3); line(c, [[0.7, 0], [1.28, 0]]);
    c.globalAlpha = 0.9 * (1 - k); line(c, [[0.7 + 0.5 * k, 0], [0.78 + 0.5 * k, 0]]);
    c.fillStyle = '#fff6dc';
    for (const y of [0.4, -0.4]) { c.globalAlpha = 0.4 + 0.6 * pulse(t, 2.2, y); dot(c, 0.15, y, 0.045); }
  },
  // 维尔·蜂后：腹部分节、背上的脊线，一排卵囊依次鼓胀发亮，尾部两条摆动的触须
  queen(c, t, col, lw) {
    c.strokeStyle = col; c.lineWidth = lw; c.globalAlpha = 0.5;
    for (const x of [0.25, -0.15, -0.55, -0.9]) {
      const h = 0.55 + 0.35 * Math.min(1, (0.45 - x) / 0.9);
      c.beginPath(); c.moveTo(x, -h); c.quadraticCurveTo(x - 0.22, 0, x, h); c.stroke();
    }
    line(c, [[0.7, 0], [-1.0, 0]]);
    c.globalAlpha = 0.6;
    for (const sgn of [1, -1]) {
      c.beginPath(); c.moveTo(-1.0, 0.25 * sgn);
      c.quadraticCurveTo(-1.3, (0.35 + 0.15 * Math.sin(t * 2.4 + sgn)) * sgn, -1.55, (0.2 + 0.25 * Math.sin(t * 1.7 + sgn * 2)) * sgn);
      c.stroke();
    }
    c.fillStyle = '#f3d6ff';
    for (let i = 0; i < 5; i++) for (const sgn of [1, -1]) {
      const x = 0.15 - i * 0.24, y = (0.3 + 0.07 * i) * sgn, k = pulse(t, 2.6, -i * 0.9);
      c.globalAlpha = 0.25 + 0.75 * k; dot(c, x, y, 0.05 + 0.035 * k);
    }
  },
  // 辉晶·至高晶柱：晶体切面、中央光核，四枚碎晶绕舰体缓缓环行
  spire(c, t, col, lw) {
    c.strokeStyle = '#e6fbff'; c.lineWidth = lw; c.globalAlpha = 0.5;
    line(c, [[1.4, 0], [-0.7, 0]]);
    for (const sgn of [1, -1]) { line(c, [[1.4, 0], [0.2, 0.5 * sgn], [-0.2, 0]]); line(c, [[-0.2, 0], [-0.9, 0.45 * sgn]]); line(c, [[0.5, 0.22 * sgn], [-0.2, 0]]); }
    c.fillStyle = '#ffffff'; c.globalAlpha = 0.45 + 0.4 * pulse(t, 1.8);
    c.beginPath(); c.moveTo(0.12, 0); c.lineTo(-0.2, 0.16); c.lineTo(-0.52, 0); c.lineTo(-0.2, -0.16); c.closePath(); c.fill();
    c.fillStyle = col; c.strokeStyle = '#e6fbff';
    for (let i = 0; i < 4; i++) {
      const a = t * 0.5 + (i / 4) * Math.PI * 2, x = Math.cos(a) * 1.0 - 0.15, y = Math.sin(a) * 1.05, s = 0.13 + 0.03 * Math.sin(a * 2);
      c.globalAlpha = 0.55 + 0.35 * Math.cos(a);   // 转到前面的亮些，像有前后
      c.beginPath(); c.moveTo(x + s * 1.6, y); c.lineTo(x, y + s * 0.7); c.lineTo(x - s * 1.6, y); c.lineTo(x, y - s * 0.7); c.closePath(); c.fill(); c.stroke();
    }
  },
  // 深渊·深渊之主：冠冕上的符文环逆着转，中央的裂隙之眼一张一合，舰首的奇点炮口一圈圈往里收
  archfiend(c, t, col, lw) {
    c.strokeStyle = col; c.lineWidth = lw; c.globalAlpha = 0.5;
    for (const sgn of [1, -1]) { line(c, [[0.35, 0.55 * sgn], [0.52, 0.98 * sgn]]); line(c, [[-0.15, 0.62 * sgn], [-0.3, 1.02 * sgn]]); line(c, [[-0.62, 0.5 * sgn], [-1.0, 0.78 * sgn]]); line(c, [[0.55, 0.22 * sgn], [1.15, 0.6 * sgn]]); }
    c.globalAlpha = 0.75;
    for (let i = 0; i < 12; i++) {
      const a0 = -t * 0.4 + (i / 12) * Math.PI * 2;
      c.beginPath(); c.arc(-0.05, 0, 0.45, a0, a0 + 0.32); c.stroke();
    }
    const open = 0.55 + 0.45 * pulse(t, 1.3);
    c.fillStyle = col; c.globalAlpha = 0.9;
    eye(c, -0.05, 0, 0.11 * open + 0.02, 0.3); c.fill();
    c.fillStyle = '#05070a'; c.globalAlpha = 1;
    eye(c, -0.05, 0, 0.07 * open, 0.26); c.fill();
    c.strokeStyle = '#eaffd8'; c.lineWidth = lw * 1.6;
    const k = (t * 1.4) % 1;
    c.globalAlpha = 0.8 * k; c.beginPath(); c.arc(0.98, 0, 0.16 * (1 - k) + 0.03, 0, Math.PI * 2); c.stroke();
  },
  // 灰烬·末日使者：两座发射箱上一格格的发射口轮流亮起，中央鱼雷管，舰身警示条
  herald(c, t, col, lw) {
    c.strokeStyle = col; c.lineWidth = lw; c.globalAlpha = 0.5;
    line(c, [[0.85, 0.3], [0, 0.3]]); line(c, [[0.85, -0.3], [0, -0.3]]);
    line(c, [[-0.6, 0.55], [-0.6, -0.55]]); line(c, [[-0.85, 0], [0, 0]]);
    for (const x of [-0.72, -0.84, -0.96]) line(c, [[x, 0.62], [x + 0.08, 0.3]]), line(c, [[x, -0.62], [x + 0.08, -0.3]]);
    const lit = Math.floor(t * 5) % 12;
    for (let i = 0; i < 12; i++) for (const sgn of [1, -1]) {
      const x = 0.72 - (i % 4) * 0.17, y = (0.4 + Math.floor(i / 4) * 0.14) * sgn;
      c.globalAlpha = i === lit ? 1 : 0.3; c.fillStyle = i === lit ? '#ffe0c8' : col;
      c.fillRect(x - 0.045, y - 0.045, 0.09, 0.09);
    }
    c.strokeStyle = '#ffd9c2'; c.lineWidth = lw * 2.4; c.globalAlpha = 0.4 + 0.45 * pulse(t, 2.5);
    line(c, [[0.25, 0], [1.18, 0]]);
  },
};
