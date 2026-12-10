// 灰烬流亡者的 3D 舰体、炮塔与工厂舰：发黑的炮铁骨架，锈红的拼装装甲，黄黑警示条，一格格的导弹发射箱。
// 舰体底层用 shapes.js 里同名的轮廓；坐标约定见 build.js。
import { createModel, sym, rect, ngon, place, strip, free } from './build.js';
import { SHAPES } from '../shapes.js';

const bx = (x0, x1, ya, yb) => rect(Math.min(x0, x1), Math.max(x0, x1), Math.min(ya, yb), Math.max(ya, yb));
// 发射箱：一块锈甲，上面 cols × rows 格发射口（每隔几格一个亮着）；xf 把零件摆到别的方位（默认不变）
function launcher(m, x0, x1, y0, y1, cols, rows, z0, h = 0.1, xf = (p) => p) {
  m.layer(xf(bx(x0, x1, y0, y1)), { z0, z1: z0 + h, bevel: 0.03, top: 'rust', side: 'gunmetal' });
  const X0 = Math.min(x0, x1), Y0 = Math.min(y0, y1), w = Math.abs(x1 - x0), hh = Math.abs(y1 - y0);
  const cw = (w - 0.06) / cols, ch = (hh - 0.06) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const cx = X0 + 0.03 + cw * (i + 0.5), cy = Y0 + 0.03 + ch * (j + 0.5);
    m.decal(xf(bx(cx - cw * 0.34, cx + cw * 0.34, cy - ch * 0.34, cy + ch * 0.34)), z0 + h + 0.005, (i * 7 + j * 3) % 5 === 0 ? 'lamp' : 'dark');
  }
}
// 黄黑警示条：一串斜块
function hazard(m, x0, x1, y0, y1, z, n = 4, xf = (p) => p) {
  const w = (x1 - x0) / (n * 2);
  for (let i = 0; i < n; i++) { const a = x0 + w * 2 * i; m.decal(xf([[a + w, y0], [a + w * 2, y0], [a + w, y1], [a, y1]]), z, 'hazard'); }
}
// 倒角矩形：灰烬的模块化装甲块都切掉四角
const cham = (x0, x1, y0, y1, c) => { const X0 = Math.min(x0, x1), X1 = Math.max(x0, x1), Y0 = Math.min(y0, y1), Y1 = Math.max(y0, y1); return [[X1 - c, Y0], [X1, Y0 + c], [X1, Y1 - c], [X1 - c, Y1], [X0 + c, Y1], [X0, Y1 - c], [X0, Y0 + c], [X0 + c, Y0]]; };
// 龙门吊：横跨船台的方钢梁（两端刷警示条），梁上一台吊车
function gantry(m, x, y0, y1, z0 = 0.11) {
  const Y0 = Math.min(y0, y1), Y1 = Math.max(y0, y1);
  m.box(x - 0.045, x + 0.045, Y0, Y1, { z0, z1: z0 + 0.06, bevel: 0.018, top: 'gunmetal', side: 'dark' });
  for (const y of [Y0, Y1 - 0.07]) m.decal(bx(x - 0.03, x + 0.03, y + 0.01, y + 0.06), z0 + 0.062, 'hazard');
  const yc = (Y0 + Y1) / 2;
  m.box(x - 0.075, x + 0.075, yc - 0.06, yc + 0.06, { z0: z0 + 0.06, z1: z0 + 0.12, bevel: 0.02, top: 'rust', side: 'gunmetal' });
  m.decal(ngon(x, yc, 0.018, 6), z0 + 0.125, 'lamp');
}

export const SHIPS = {
  // 掠袭艇：前尖后叉的小艇，两翼锈甲，尾部两台引擎
  raider() {
    const m = createModel();
    m.layer(SHAPES.raider, { z1: 0.1, bevel: 0.1, ridge: 0.1, top: 'gunmetal', side: 'gunmetal' });
    m.mirror((s) => {
      m.decal([[-0.05, 0.36 * s], [-0.3, 0.8 * s], [-0.6, 0.6 * s], [-0.45, 0.34 * s]], 0.13, 'rust');
      m.decal(bx(-0.82, -0.7, 0.42 * s, 0.56 * s), 0.13, 'lamp');
    });
    m.decal(bx(0.35, 0.5, -0.06, 0.06), 0.18, 'hazard');
    return m.finish();
  },
  // 长枪导弹舰：细长的龙骨，尾部一整块导弹发射箱
  lancer() {
    const m = createModel();
    m.layer(SHAPES.lancer, { z1: 0.08, bevel: 0.08, ridge: 0.05, top: 'gunmetal', side: 'gunmetal' });
    launcher(m, -0.82, 0.12, -0.66, 0.66, 4, 4, 0.1, 0.12);
    m.box(0.1, 0.95, -0.15, 0.15, { z0: 0.08, z1: 0.18, bevel: 0.05, ridge: 0.06, top: 'gunmetal', side: 'gunmetal' });
    hazard(m, 0.55, 0.85, -0.08, 0.08, 0.25, 3);
    m.mirror((s) => m.decal(bx(-0.9, -0.84, 0.25 * s, 0.6 * s), 0.12, 'lamp'));
    return m.finish();
  },
  // 收割者鱼雷舰：舰首两根鱼雷管，锈甲舰身
  reaver() {
    const m = createModel();
    m.layer(SHAPES.reaver, { z1: 0.08, bevel: 0.08, ridge: 0.06, top: 'gunmetal', side: 'gunmetal' });
    m.mirror((s) => {
      m.decal([[0.35, 0.55 * s], [-0.9, 0.46 * s], [-0.8, 0.28 * s], [0.38, 0.3 * s]], 0.12, 'rust');
      m.box(0.2, 1.08, 0.04 * s, 0.14 * s, { z0: 0.08, z1: 0.18, bevel: 0.03, ridge: 0.03, top: 'gunmetal', side: 'dark' });
      m.decal(bx(1.0, 1.06, 0.06 * s, 0.12 * s), 0.21, 'dark');
      m.decal(bx(-0.97, -0.88, 0.2 * s, 0.4 * s), 0.12, 'lamp');
    });
    m.layer(sym([[0.1, 0], [0.0, 0.18], [-0.5, 0.2], [-0.6, 0]]), { z0: 0.12, z1: 0.24, bevel: 0.05, ridge: 0.04, top: 'gunmetal', side: 'gunmetal' });
    hazard(m, -0.45, -0.05, 0.2, 0.25, 0.25, 3);
    return m.finish();
  },
  // 海盗巡洋舰：宽舰身两侧挂发射箱，中央舰桥
  corsair() {
    const m = createModel();
    m.layer(SHAPES.corsair, { z1: 0.08, bevel: 0.08, ridge: 0.05, top: 'gunmetal', side: 'gunmetal' });
    m.mirror((s) => {
      launcher(m, -0.6, 0.35, 0.36 * s, 0.66 * s, 4, 2, 0.1, 0.1);
      m.decal(bx(-0.9, -0.82, 0.12 * s, 0.4 * s), 0.12, 'lamp');
    });
    m.box(-0.7, 0.95, -0.22, 0.22, { z0: 0.08, z1: 0.18, bevel: 0.06, ridge: 0.05, top: 'rust', side: 'gunmetal' });
    m.layer(sym([[-0.05, 0], [-0.1, 0.14], [-0.45, 0.15], [-0.5, 0]]), { z0: 0.2, z1: 0.32, bevel: 0.04, top: 'gunmetal', side: 'gunmetal' });
    hazard(m, 0.5, 0.9, -0.06, 0.06, 0.25, 3);
    return m.finish();
  },
  // 军火库：方正的大船，两舷整排发射箱，舰首鱼雷管
  arsenal() {
    const m = createModel();
    m.layer(SHAPES.arsenal, { z1: 0.08, bevel: 0.08, ridge: 0.05, top: 'gunmetal', side: 'gunmetal' });
    m.mirror((s) => {
      launcher(m, -0.85, -0.1, 0.3 * s, 0.6 * s, 5, 2, 0.1, 0.1);
      launcher(m, 0.0, 0.6, 0.3 * s, 0.6 * s, 4, 2, 0.1, 0.1);
      m.box(0.6, 1.0, 0.08 * s, 0.22 * s, { z0: 0.08, z1: 0.18, bevel: 0.03, ridge: 0.03, top: 'gunmetal', side: 'dark' });
      m.decal(bx(-0.98, -0.9, 0.06 * s, 0.26 * s), 0.12, 'lamp');
    });
    m.box(-0.85, 0.6, -0.22, 0.22, { z0: 0.08, z1: 0.2, bevel: 0.06, ridge: 0.05, top: 'rust', side: 'gunmetal' });
    m.layer(sym([[-0.1, 0], [-0.15, 0.15], [-0.5, 0.16], [-0.55, 0]]), { z0: 0.22, z1: 0.34, bevel: 0.04, top: 'gunmetal', side: 'gunmetal' });
    hazard(m, 0.1, 0.55, -0.05, 0.05, 0.22, 4);
    return m.finish();
  },
  // 末日使者：箭形的重型导弹无畏舰，前窄后宽，和方正驳船式的军火库舰一眼分开。中轴一门贯穿全舰的末日轨道炮（两条炮轨夹着
  // 发光的炮膛）；前半是两道前伸的装甲尖锋托着鱼雷管；舰腰两排导弹发射井；后半向两舷展开一对后掠的厚重翼甲，翼上各两座发射箱炮位；
  // 舰尾阶梯式舰桥与三台大喷口
  herald() {
    const m = createModel();
    m.mirror((s) => {
      const Y = (P) => P.map(([x, y]) => [x, y * s]);
      m.layer(Y([[0.14, 0.24], [-0.16, 0.6], [-0.42, 0.9], [-0.8, 0.92], [-0.96, 0.66], [-0.96, 0.24]]), { z1: 0.1, bevel: 0.05, ridge: 0.015, top: 'gunmetal', side: 'gunmetal' });
      m.decal(Y([[-0.18, 0.66], [-0.4, 0.86], [-0.74, 0.88], [-0.6, 0.66]]), 0.105, 'rust');
      hazard(m, -0.86, -0.5, 0.8 * s, 0.84 * s, 0.106, 4);
      m.layer(Y([[1.06, 0.12], [0.88, 0.3], [0.3, 0.44], [0.14, 0.4], [0.14, 0.18], [0.7, 0.12]]), { z1: 0.11, bevel: 0.045, ridge: 0.02, top: 'rust', side: 'gunmetal' });
      m.decal(Y([[0.88, 0.2], [0.98, 0.15], [0.9, 0.24]]), 0.12, 'lamp');
      launcher(m, -0.14, 0.24, 0.18 * s, 0.34 * s, 4, 2, 0.1, 0.06);
      m.box(-1.06, -0.86, 0.24 * s, 0.5 * s, { z1: 0.12, bevel: 0.04, top: 'gunmetal', side: 'gunmetal' });
      m.decal(ngon(-0.98, 0.37 * s, 0.08, 8, Math.PI / 8), 0.125, 'dark'); m.decal(ngon(-0.98, 0.37 * s, 0.04, 8, Math.PI / 8), 0.128, 'lamp');
    });
    // 中轴舰体 + 末日轨道炮
    m.layer(sym([[1.24, 0], [1.1, 0.1], [0.2, 0.2], [-0.96, 0.24], [-1.04, 0]]), { z0: 0.02, z1: 0.14, bevel: 0.05, ridge: 0.02, top: 'gunmetal', side: 'gunmetal' });
    m.mirror((s) => m.box(-0.1, 1.2, 0.05 * s, 0.11 * s, { z0: 0.14, z1: 0.21, bevel: 0.02, ridge: 0.01, top: 'gunmetal', side: 'dark' }));
    m.decal(bx(0.0, 1.14, -0.035, 0.035), 0.16, 'dark');
    for (const x of [0.15, 0.45, 0.75, 1.02]) m.decal(bx(x - 0.04, x + 0.04, -0.022, 0.022), 0.165, 'lamp');
    // 舰尾阶梯舰桥
    m.layer(cham(-0.86, -0.2, -0.22, 0.22, 0.06), { z0: 0.14, z1: 0.22, bevel: 0.035, top: 'rust', side: 'gunmetal' });
    m.layer(cham(-0.66, -0.34, -0.14, 0.14, 0.04), { z0: 0.22, z1: 0.31, bevel: 0.03, top: 'gunmetal', side: 'gunmetal' });
    m.decal(bx(-0.36, -0.34, -0.1, 0.1), 0.315, 'glass');
    m.box(-1.1, -0.92, -0.16, 0.16, { z1: 0.14, bevel: 0.04, top: 'gunmetal', side: 'gunmetal' });
    m.decal(ngon(-1.0, 0, 0.1, 8, Math.PI / 8), 0.145, 'dark'); m.decal(ngon(-1.0, 0, 0.05, 8, Math.PI / 8), 0.148, 'lamp');
    for (const [x, y] of [[0, 0.45], [-0.5, 0.4], [0.4, 0.35]]) m.mirror((s) => pad(m, x, y * s, 0.075, x > 0.2 ? 0.11 : 0.1));
    return free(m.finish());
  },

};

export const TURRETS = {
  // 机炮（灰烬式）：方块炮座，两根粗短的炮管
  autocannon: {
    scale: 4.5, tip: 1.0,
    model() {
      const m = createModel();
      m.mirror((s) => m.box(0.1, 1.0, 0.08 * s, 0.2 * s, { z0: 0.16, z1: 0.24, bevel: 0.03, top: 'gunmetal', side: 'dark' }));
      m.box(-0.4, 0.3, -0.34, 0.34, { z1: 0.28, bevel: 0.1, ridge: 0.04, top: 'rust', side: 'gunmetal' });
      return m.finish();
    },
  },
  // 链炮：小圆座，三根并排的细管
  chaingun: {
    scale: 3.4, tip: 0.85,
    model() {
      const m = createModel();
      for (const y of [-0.12, 0, 0.12]) m.box(0.1, 0.85, y - 0.04, y + 0.04, { z0: 0.16, z1: 0.22, bevel: 0.02, top: 'gunmetal', side: 'dark' });
      m.layer(ngon(0, 0, 0.42, 8, Math.PI / 8), { z1: 0.24, bevel: 0.12, top: 'gunmetal', side: 'gunmetal' });
      m.decal(bx(-0.1, 0.1, -0.2, 0.2), 0.25, 'hazard');
      return m.finish();
    },
  },
  // 蜂群导弹：一个 3 × 2 格的发射箱
  swarm_missile: {
    scale: 5, tip: 0.5,
    model() { const m = createModel(); launcher(m, -0.5, 0.5, -0.38, 0.38, 3, 2, 0, 0.22); return m.finish(); },
  },
  // 鱼雷：两根并排的粗管
  torpedo: {
    scale: 6.5, tip: 1.1,
    model() {
      const m = createModel();
      m.mirror((s) => {
        m.box(-0.5, 1.1, 0.04 * s, 0.26 * s, { z1: 0.24, bevel: 0.06, ridge: 0.05, top: 'gunmetal', side: 'gunmetal' });
        m.decal(bx(1.0, 1.06, 0.09 * s, 0.21 * s), 0.3, 'dark');
      });
      hazard(m, -0.35, 0.05, -0.04, 0.04, 0.3, 2);
      return m.finish();
    },
  },
  rocket: { scale: 3, tip: 0.6, model() { const m = createModel(); launcher(m, -0.4, 0.4, -0.3, 0.3, 2, 2, 0, 0.18); return m.finish(); } },
  doom_torpedo: { model: null },   // 末日鱼雷从舰首中央的鱼雷管发出
};

// 工厂舰：一艘厚重的双体船坞舰。两条带切角舰艏的厚装甲舷体从舰尾一直伸到舰首，中间是实心的装配甲板（深色钢板、横肋与警示边，
// 不镂空），甲板正中一道装填龙骨把它隔成两条船台，每条船台横跨一座龙门吊；两舷舷体顶上一舷是成排的导弹发射箱、一舷是货柜，
// 舰尾一整块引擎舱托着阶梯舰桥，三台大喷口。剪影是「一块切角的厚方舰体，舰首分成两只叉」
export const STRUCTS = {
  factory() {
    const m = createModel();
    // 装配甲板：两条船台各一块实心深色钢板，横肋 + 外沿警示边
    m.mirror((s) => {
      m.layer(bx(-0.62, 0.78, 0.1 * s, 0.62 * s), { z1: 0.05, bevel: 0.02, top: 'dark', side: 'gunmetal' });
      for (const x of [-0.42, -0.14, 0.14, 0.42, 0.68]) m.decal(bx(x - 0.018, x + 0.018, 0.13 * s, 0.59 * s), 0.052, 'gunmetal');
      hazard(m, -0.6, 0.76, 0.56 * s, 0.6 * s, 0.053, 9);
    });
    // 装填龙骨
    m.layer(cham(-0.66, 0.92, -0.1, 0.1, 0.05), { z0: 0.02, z1: 0.12, bevel: 0.035, ridge: 0.015, top: 'rust', side: 'gunmetal' });
    m.decal(bx(-0.56, 0.7, -0.018, 0.018), 0.14, 'dark');
    for (const x of [-0.4, -0.05, 0.3]) m.decal(bx(x - 0.03, x + 0.03, -0.035, 0.035), 0.142, 'lamp');
    // 两条舷体：切角舰艏、舷顶两段模块板
    m.mirror((s) => {
      const Y = (P) => P.map(([x, y]) => [x, y * s]);
      m.layer(Y([[1.02, 0.66], [1.08, 0.74], [0.92, 0.98], [-0.98, 0.98], [-0.98, 0.6], [0.82, 0.6]]), { z1: 0.14, bevel: 0.05, ridge: 0.02, top: 'gunmetal', side: 'gunmetal' });
      m.decal(bx(-0.3, 0.18, 0.66 * s, 0.94 * s), 0.162, 'rust');
      hazard(m, 0.62, 0.92, 0.62 * s, 0.66 * s, 0.162, 3);
    });
    // 一舷：两组导弹发射箱；另一舷：货柜
    launcher(m, 0.22, 0.86, 0.68, 0.92, 4, 1, 0.16, 0.07);
    launcher(m, -0.26, 0.14, 0.68, 0.92, 2, 1, 0.16, 0.07);
    for (let i = 0; i < 5; i++) { const x = -0.22 + i * 0.22; m.box(x - 0.09, x + 0.09, -0.92, -0.68, { z0: 0.16, z1: 0.23, bevel: 0.018, top: i % 2 ? 'gunmetal' : 'rust', side: 'dark' }); }
    // 龙门吊
    gantry(m, 0.3, 0.08, 0.64, 0.08);
    gantry(m, -0.1, -0.08, -0.64, 0.08);
    // 舰尾引擎舱与阶梯舰桥
    m.layer(cham(-1.04, -0.56, -0.98, 0.98, 0.1), { z1: 0.16, bevel: 0.05, ridge: 0.015, top: 'gunmetal', side: 'gunmetal' });
    m.mirror((s) => hazard(m, -1.0, -0.62, 0.5 * s, 0.54 * s, 0.177, 4));
    m.layer(cham(-0.96, -0.6, -0.4, 0.4, 0.07), { z0: 0.16, z1: 0.26, bevel: 0.04, top: 'rust', side: 'gunmetal' });
    m.box(-0.9, -0.66, -0.2, 0.2, { z0: 0.26, z1: 0.34, bevel: 0.03, top: 'gunmetal', side: 'gunmetal' });
    m.decal(bx(-0.68, -0.66, -0.15, 0.15), 0.345, 'glass');
    for (const y of [0.72, -0.72]) { m.layer(ngon(-0.82, y, 0.1, 8), { z0: 0.16, z1: 0.36, bevel: 0.02, top: 'dark', side: 'gunmetal' }); m.decal(ngon(-0.82, y, 0.05, 8), 0.365, 'core'); }
    pad(m, 0.8, 0, 0.085, 0.12);
    pad(m, -0.78, 0, 0.085, 0.34);
    return free(m.finish());
  },
};

// 母星基地·灰烬锚地：一座实心的军工导弹要塞，随科技等级 L = 1…5 一圈圈往外筑。
// Lv1 倒角方形主堡 + 三条厚发射臂通向三座重炮棱堡，五座链炮碉堡由短甬道接回主堡；Lv2 臂间填上三座导弹发射阵地，轮廓变成三角；
// Lv3 一整块六边形装甲底台把臂和阵地连成一体，主堡加层；Lv4 臂间弹药库、碉堡之间砌起一圈城墙；Lv5 外圈底台扩到满半径、雷达塔
STRUCTS.home = (L = 5) => {
  const m = createModel();
  const P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], T3 = (2 * Math.PI) / 3, T5 = (2 * Math.PI) / 5;
  const ring = (n, r, rot = 0) => Array.from({ length: n }, (_, i) => P(rot + (i / n) * Math.PI * 2, r));
  if (L >= 5) {   // 外圈底台：十二边形，边上一圈锈红与炮铁交替的厚墙段
    m.layer(ring(12, 0.98, Math.PI / 12), { z1: 0.04, bevel: 0.04, top: 'gunmetal', side: 'gunmetal' });
    for (let i = 0; i < 12; i++) { const [A, B] = [P(Math.PI / 12 + (i / 12) * Math.PI * 2, 0.93), P(Math.PI / 12 + ((i + 1) / 12) * Math.PI * 2, 0.93)]; m.layer(strip([[A[0] * 0.93 + B[0] * 0.07, A[1] * 0.93 + B[1] * 0.07], [A[0] * 0.07 + B[0] * 0.93, A[1] * 0.07 + B[1] * 0.93]], 0.05), { z0: 0.03, z1: 0.1, bevel: 0.02, top: i % 2 ? 'rust' : 'gunmetal', side: 'gunmetal' }); }
  }
  if (L >= 3) {   // 六边形装甲底台
    m.layer(ring(6, 0.78, Math.PI / 6), { z0: L >= 5 ? 0.04 : 0, z1: L >= 5 ? 0.08 : 0.05, bevel: 0.04, ridge: 0.01, top: 'gunmetal', side: 'gunmetal' });
    for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i / 6) * Math.PI * 2; hazard(m, 0.6, 0.7, -0.02, 0.02, (L >= 5 ? 0.081 : 0.051), 2, (q) => place(q, a)); }
  }
  if (L < 3) { m.layer(ring(6, L >= 2 ? 0.62 : 0.54, Math.PI / 6), { z1: 0.04, bevel: 0.05, ridge: 0.01, top: 'gunmetal', side: 'gunmetal' }); for (let i = 0; i < 3; i++) hazard(m, 0.36, 0.48, -0.02, 0.02, 0.045, 2, (q) => place(q, Math.PI / 3 + i * T3)); }
  const Z = L >= 5 ? 0.08 : L >= 3 ? 0.05 : 0.04;   // 底台顶面：其上的零件从这里起
  if (L >= 4) for (let i = 0; i < 5; i++) {   // 碉堡之间的城墙
    const a0 = i * T5 + 0.18, a1 = (i + 1) * T5 - 0.18, pts = [0, 1, 2, 3].map((k) => P(a0 + ((a1 - a0) * k) / 3, 0.6));
    m.layer(strip(pts, 0.04), { z0: Z, z1: Z + 0.07, bevel: 0.015, top: i % 2 ? 'rust' : 'gunmetal', side: 'gunmetal' });
  }
  if (L >= 2) for (let i = 0; i < 3; i++) {   // 臂间的导弹发射阵地
    const a = i * T3 + T3 / 2, X = (poly) => place(poly, a);
    m.layer(X(cham(0.3, 0.74, -0.2, 0.2, 0.06)), { z0: Z, z1: Z + 0.08, bevel: 0.035, top: 'gunmetal', side: 'gunmetal' });
    launcher(m, 0.36, 0.68, -0.15, 0.15, L >= 4 ? 4 : 3, L >= 4 ? 3 : 2, Z + 0.08, 0.07, X);
    if (L >= 4) { m.layer(X(cham(0.16, 0.3, -0.1, 0.1, 0.03)), { z0: Z, z1: Z + 0.1, bevel: 0.025, top: 'rust', side: 'gunmetal' }); hazard(m, 0.17, 0.29, -0.09, -0.06, Z + 0.105, 2, X); }
  }
  for (let i = 0; i < 5; i++) {   // 链炮碉堡：八角棱堡 + 甬道
    const a = i * T5, X = (poly) => place(poly, a);
    m.layer(X(bx(0.26, 0.56, -0.05, 0.05)), { z0: Z, z1: Z + 0.06, bevel: 0.015, top: 'gunmetal', side: 'dark' });
    m.layer(ngon(...P(a, 0.6), L >= 5 ? 0.12 : 0.1, 8, Math.PI / 8), { z0: Z, z1: Z + 0.09, bevel: 0.03, top: L >= 5 ? 'rust' : 'gunmetal', side: 'gunmetal' });
  }
  for (let i = 0; i < 3; i++) {   // 发射臂与重炮棱堡
    const a = i * T3, X = (poly) => place(poly, a), w = L >= 2 ? 0.2 : 0.16;
    m.layer(X(cham(0.2, 0.86, -w, w, 0.05)), { z0: Z, z1: Z + 0.1, bevel: 0.04, ridge: 0.015, top: 'gunmetal', side: 'gunmetal' });
    m.decal(X(bx(0.24, 0.5, -w + 0.02, w - 0.02)), Z + 0.11, 'rust');
    m.mirror((s) => launcher(m, 0.3, 0.72, 0.07 * s, (w - 0.02) * s, L >= 3 ? 4 : 2, 1, Z + 0.1, 0.06, X));
    m.decal(X(bx(0.24, 0.8, -0.02, 0.02)), Z + 0.112, 'dark');
    m.layer(ngon(...P(a, 0.85), 0.17, 8, Math.PI / 8 + a), { z0: Z, z1: Z + 0.11, bevel: 0.04, top: 'rust', side: 'gunmetal' });
    if (L >= 3) hazard(m, 0.72, 0.98, -0.16, -0.12, Z + 0.112, 3, X);
  }
  // 主堡
  const K = L >= 3 ? 0.4 : 0.34;
  m.layer(cham(-K, K, -K, K, K * 0.3), { z0: Z, z1: Z + 0.13, bevel: 0.05, top: 'gunmetal', side: 'gunmetal' });
  m.decal(cham(-K + 0.04, K - 0.04, K - 0.12, K - 0.04, 0.03), Z + 0.135, 'rust');
  hazard(m, -K + 0.06, K - 0.06, -K + 0.04, -K + 0.08, Z + 0.135, 5);
  let z = Z + 0.13;
  if (L >= 3) { m.layer(cham(-0.24, 0.24, -0.24, 0.24, 0.07), { z0: z, z1: z + 0.1, bevel: 0.04, top: 'rust', side: 'gunmetal' }); z += 0.1; }
  m.box(-0.13, 0.09, -0.11, 0.11, { z0: z, z1: z + 0.07, bevel: 0.025, top: 'gunmetal', side: 'gunmetal' }); m.decal(bx(0.07, 0.09, -0.08, 0.08), z + 0.075, 'glass');
  for (const [x, y] of (L >= 4 ? [[-0.24, -0.27], [-0.24, 0.27]] : L >= 2 ? [[-0.24, 0.27]] : [])) { m.layer(ngon(x, y, 0.05, 8), { z0: Z + 0.13, z1: Z + 0.36, bevel: 0.015, top: 'dark', side: 'gunmetal' }); m.decal(ngon(x, y, 0.025, 8), Z + 0.365, 'lamp'); }
  if (L >= 5) { m.layer(cham(0.18, 0.34, -0.34, -0.18, 0.03), { z0: Z + 0.13, z1: Z + 0.2, bevel: 0.02, top: 'gunmetal', side: 'dark' }); m.layer(ngon(0.26, -0.26, 0.07, 10), { z0: Z + 0.2, z1: Z + 0.24, bevel: 0.03, top: 'dark', side: 'gunmetal' }); m.decal(ngon(0.26, -0.26, 0.025, 6), Z + 0.245, 'lamp'); }
  for (let i = 0; i < 3; i++) pad(m, ...P(i * T3, 0.85), 0.11, Z + 0.11);
  for (let i = 0; i < 5; i++) pad(m, ...P(i * T5, 0.6), 0.075, Z + 0.09);
  return free(m.finish());
};

// 炮座：八角形垫座，一侧刷一道警示条
function pad(m, x, y, r, z0 = 0.08) {
  m.layer(ngon(x, y, r, 8, Math.PI / 8), { z0, z1: z0 + 0.05, bevel: r * 0.3, top: 'gunmetal', side: 'dark' });
  m.decal(bx(x - r * 0.6, x + r * 0.6, y + r * 0.5, y + r * 0.66), z0 + 0.055, 'hazard');
}

// 引擎：化学火箭喷口（同 helios.js 的格式）
const pair = (x, y, s) => [[x, y, s], [x, -y, s]];
export const ENGINES = {
  raider: pair(-0.78, 0.49, 0.26),
  lancer: pair(-0.9, 0.42, 0.26),
  reaver: pair(-0.95, 0.3, 0.28),
  corsair: pair(-0.88, 0.26, 0.28),
  arsenal: pair(-0.96, 0.16, 0.3),
  herald: [...pair(-1.08, 0.37, 0.26), [-1.12, 0, 0.3]],
  factory: [...pair(-1.06, 0.62, 0.3), [-1.06, 0, 0.32]],
};

// ── 节点站（占领后换成本家造型）：灰烬的据点同样是倒角方正的军工模块 ──
export const NODES = {
  // 中继站 → 制导雷达站：一面大型圆形雷达碟占满一座八角装甲台座（碟沿一圈厚钢环、碟心馈源和三根撑杆），
  // 台座外伸出四根长短不一的天线桅和一座小发射箱；剪影是「一只大圆碟加几根伸出的桅杆」
  relay() {
    const m = createModel();
    const masts = [[0.95, 0.28, 0.06], [-0.3, 0.9, 0.05], [-0.82, -0.5, 0.05], [0.5, -0.86, 0.045]];
    for (const [x, y, r] of masts) {
      m.layer(strip([[x * 0.55, y * 0.55], [x, y]], 0.055), { z1: 0.06, bevel: 0.015, top: 'gunmetal', side: 'dark' });
      m.layer(ngon(x, y, r * 1.4, 8), { z1: 0.2, bevel: 0.02, top: 'rust', side: 'gunmetal' }); m.decal(ngon(x, y, r * 0.5, 6), 0.205, 'lamp');
    }
    m.layer(ngon(0, 0, 0.66, 8, Math.PI / 8), { z1: 0.07, bevel: 0.04, top: 'gunmetal', side: 'gunmetal' });
    for (let i = 0; i < 8; i++) if (i % 2 === 0) { const a = Math.PI / 8 + (i / 8) * Math.PI * 2; hazard(m, 0.5, 0.6, -0.025, 0.025, 0.072, 2, (q) => place(q, a)); }
    launcher(m, -0.62, -0.36, -0.7, -0.42, 2, 2, 0.02, 0.07);
    m.layer(ngon(0, 0, 0.56, 16), { z0: 0.07, z1: 0.16, bevel: 0.07, top: 'rust', side: 'gunmetal' });
    m.decal(ngon(0, 0, 0.47, 16), 0.161, 'hazard');
    m.decal(ngon(0, 0, 0.44, 16), 0.162, 'gunmetal');
    m.decal(ngon(0, 0, 0.3, 16), 0.163, 'dark');
    m.decal(ngon(0, 0, 0.2, 16), 0.164, 'gunmetal');
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; m.decal(ngon(Math.cos(a) * 0.37, Math.sin(a) * 0.37, 0.022, 6), 0.165, 'lamp'); }
    m.decal(ngon(0, 0, 0.13, 16), 0.166, 'core');
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.4; m.layer(strip([[Math.cos(a) * 0.44, Math.sin(a) * 0.44], [Math.cos(a) * 0.08, Math.sin(a) * 0.08]], 0.02), { z0: 0.16, z1: 0.2, bevel: 0.008, top: 'gunmetal', side: 'dark' }); }
    m.layer(ngon(0, 0, 0.08, 8), { z0: 0.16, z1: 0.27, bevel: 0.025, top: 'gunmetal', side: 'dark' }); m.decal(ngon(0, 0, 0.035, 6), 0.275, 'lamp');
    return free(m.finish());
  },
  // 锻炉 → 弹药铸造厂：一座横长的厂房，左端两座八角熔炉塔向外凸出（炉口炽热），一条长长的传送带悬臂从厂房右端伸出去，
  // 带上一排清楚的大导弹，末端一座装箱吊架；剪影是「长条厂房 + 两个凸起的炉塔 + 一条伸出的悬臂」
  forge() {
    const m = createModel();
    m.layer(cham(0.3, 1.0, -0.16, 0.16, 0.03), { z1: 0.06, bevel: 0.02, top: 'dark', side: 'gunmetal' });
    m.mirror((s) => m.decal(bx(0.32, 0.98, 0.1 * s, 0.12 * s), 0.062, 'hazard'));
    for (let i = 0; i < 4; i++) { const x = 0.42 + i * 0.15; m.layer(sym([[x + 0.07, 0], [x + 0.045, 0.04], [x - 0.06, 0.04], [x - 0.06, 0]]), { z0: 0.06, z1: 0.11, bevel: 0.01, top: i % 2 ? 'rust' : 'gunmetal', side: 'dark' }); m.decal(bx(x + 0.02, x + 0.05, -0.02, 0.02), 0.112, 'lamp'); }
    m.box(0.88, 1.0, -0.3, 0.3, { z0: 0.06, z1: 0.14, bevel: 0.02, top: 'gunmetal', side: 'dark' }); m.mirror((s) => m.decal(bx(0.9, 0.98, 0.24 * s, 0.28 * s), 0.142, 'hazard'));
    m.layer(cham(-0.6, 0.36, -0.38, 0.38, 0.08), { z1: 0.12, bevel: 0.04, ridge: 0.015, top: 'gunmetal', side: 'gunmetal' });
    m.decal(cham(-0.1, 0.3, -0.34, 0.0, 0.04), 0.125, 'rust');
    launcher(m, -0.06, 0.3, 0.06, 0.32, 3, 2, 0.12, 0.06);
    // 尾部一整座横贯的熔炉车间（两口炉膛并排开在顶上），和厂房、悬臂连成「锤头」剪影
    m.layer(cham(-0.94, -0.4, -0.66, 0.66, 0.1), { z1: 0.18, bevel: 0.06, ridge: 0.02, top: 'rust', side: 'gunmetal' });
    hazard(m, -0.92, -0.86, -0.6, 0.6, 0.185, 8);
    for (const y of [0.34, -0.34]) {
      m.decal(cham(-0.8, -0.5, y - 0.18, y + 0.18, 0.05), 0.185, 'dark'); m.decal(cham(-0.76, -0.54, y - 0.13, y + 0.13, 0.04), 0.187, 'core'); m.decal(bx(-0.7, -0.6, y - 0.05, y + 0.05), 0.189, 'lamp');
    }
    for (const [x, y] of [[-0.2, 0.2], [-0.2, -0.2]]) { m.box(x - 0.07, x + 0.07, y - 0.07, y + 0.07, { z0: 0.12, z1: 0.38, bevel: 0.02, top: 'dark', side: 'gunmetal' }); m.decal(bx(x - 0.04, x + 0.04, y - 0.04, y + 0.04), 0.385, 'core'); }
    hazard(m, -0.5, 0.3, -0.37, -0.33, 0.125, 6);
    return free(m.finish());
  },
  // 维修坞 → 装甲维修站：一座朝前敞开的厚 C 形装甲坞，环抱中间的维修槽；两座黄色龙门吊横跨槽口，坞壁内侧伸出夹持臂，
  // 尾部是八角控制塔，两舷码着备件货柜；剪影是「一个厚实的 C」
  repair() {
    const m = createModel();
    m.decal(cham(-0.42, 0.7, -0.3, 0.3, 0.06), 0.01, 'dark');
    m.mirror((s) => {
      m.layer(cham(-0.5, 0.86, 0.36 * s, 0.66 * s, 0.07), { z1: 0.12, bevel: 0.045, ridge: 0.015, top: s > 0 ? 'rust' : 'gunmetal', side: 'gunmetal' });
      for (let i = 0; i < 3; i++) { const x = -0.3 + i * 0.3; m.box(x - 0.1, x + 0.1, 0.46 * s, 0.6 * s, { z0: 0.12, z1: 0.17, bevel: 0.015, top: (i + (s > 0 ? 0 : 1)) % 2 ? 'gunmetal' : 'rust', side: 'dark' }); }
      hazard(m, 0.5, 0.82, 0.37 * s, 0.41 * s, 0.125, 3);
      for (const x of [-0.2, 0.36]) { m.box(x - 0.035, x + 0.035, 0.24 * s, 0.38 * s, { z0: 0.06, z1: 0.11, bevel: 0.01, top: 'gunmetal', side: 'dark' }); m.decal(bx(x - 0.05, x + 0.05, 0.22 * s, 0.26 * s), 0.112, 'hazard'); }
      m.decal(ngon(0.8, 0.6 * s, 0.03, 6), 0.125, 'lamp');
    });
    m.layer(cham(-0.86, -0.42, -0.66, 0.66, 0.1), { z1: 0.13, bevel: 0.045, top: 'gunmetal', side: 'gunmetal' });
    m.layer(ngon(-0.66, 0, 0.18, 8, Math.PI / 8), { z0: 0.13, z1: 0.24, bevel: 0.04, top: 'rust', side: 'gunmetal' });
    m.decal(bx(-0.52, -0.5, -0.08, 0.08), 0.245, 'glass');
    gantry(m, -0.1, -0.62, 0.62, 0.12);
    gantry(m, 0.5, -0.62, 0.62, 0.12);
    return free(m.finish());
  },

};

// 前沿船台（一条船台在中心）→ 导弹补给船台：方正的钢梁船台。宽的一舷是一排导弹弹药架（给新舰装弹），
// 窄的一舷是吊车轨道；一座龙门吊横跨船台，尾部是控制舱与排烟塔；一条短栈桥从宽舷伸到船首托着防空炮
STRUCTS.dock = () => {
  const m = createModel();
  for (const x of [-0.42, -0.02, 0.38]) m.box(x - 0.04, x + 0.04, -0.6, 0.6, { z1: 0.035, bevel: 0.012, top: 'gunmetal', side: 'dark' });
  m.layer(cham(-0.72, 0.98, 0.56, 0.92, 0.06), { z1: 0.11, bevel: 0.04, top: 'gunmetal', side: 'gunmetal' });
  m.decal(bx(-0.66, -0.06, 0.6, 0.88), 0.115, 'rust');
  launcher(m, 0.02, 0.86, 0.62, 0.86, 5, 2, 0.11, 0.08);
  hazard(m, -0.6, -0.1, 0.58, 0.62, 0.116, 4);
  m.layer(cham(-0.72, 0.9, -0.56, -0.78, 0.05), { z1: 0.1, bevel: 0.035, top: 'rust', side: 'gunmetal' });
  m.decal(bx(-0.66, 0.84, -0.68, -0.655), 0.105, 'dark');
  for (const x of [-0.4, 0.1, 0.6]) m.decal(bx(x - 0.03, x + 0.03, -0.75, -0.72), 0.105, 'lamp');
  gantry(m, 0.18, -0.68, 0.62, 0.06);
  m.box(0.72, 0.88, 0.0, 0.58, { z0: 0.02, z1: 0.09, bevel: 0.025, top: 'gunmetal', side: 'dark' });
  m.layer(cham(-1.0, -0.68, -0.78, 0.92, 0.06), { z1: 0.14, bevel: 0.045, top: 'gunmetal', side: 'gunmetal' });
  m.box(-0.94, -0.74, 0.08, 0.42, { z0: 0.14, z1: 0.24, bevel: 0.03, top: 'rust', side: 'gunmetal' });
  m.decal(bx(-0.76, -0.74, 0.12, 0.38), 0.245, 'glass');
  m.layer(ngon(-0.85, -0.35, 0.075, 8), { z0: 0.14, z1: 0.32, bevel: 0.02, top: 'dark', side: 'gunmetal' });
  m.decal(ngon(-0.85, -0.35, 0.035, 8), 0.325, 'lamp');
  hazard(m, -0.96, -0.72, -0.72, -0.68, 0.145, 3);
  pad(m, 0.8, 0, 0.08, 0.09);
  return free(m.finish());
};
// 中央星港（两条船台）→ 导弹军港要塞：尾部一座宽大的阶梯式指挥要塞（两层倒角方台、指挥塔、两座排烟塔），三道厚装甲长墙
// （两道外墙挂整排发射箱、一道中墙是装填轨道）向前伸出，夹出两条船台；每条船台横跨一座龙门吊；外墙前端各一座八角炮塔棱堡。
// 剪影是「一座大堡垒伸出三齿的叉」，与舰形的工厂舰完全不同
STRUCTS.starport = () => {
  const m = createModel();
  m.mirror((s) => {
    m.decal(bx(-0.5, 0.86, 0.16 * s, 0.64 * s), 0.008, 'dark');
    for (const x of [-0.2, 0.2, 0.6]) m.decal(bx(x - 0.012, x + 0.012, 0.18 * s, 0.62 * s), 0.01, 'hazard');
    m.layer(cham(-0.6, 0.98, 0.66 * s, 0.94 * s, 0.06), { z1: 0.12, bevel: 0.045, ridge: 0.015, top: 'gunmetal', side: 'gunmetal' });
    launcher(m, -0.3, 0.7, 0.71 * s, 0.89 * s, 6, 1, 0.12, 0.07);
    m.layer(ngon(0.86, 0.8 * s, 0.16, 8, Math.PI / 8), { z0: 0.04, z1: 0.16, bevel: 0.04, top: 'rust', side: 'gunmetal' });
    hazard(m, -0.54, -0.34, 0.67 * s, 0.7 * s, 0.125, 2);
  });
  m.layer(cham(-0.6, 0.94, -0.13, 0.13, 0.05), { z1: 0.12, bevel: 0.04, ridge: 0.015, top: 'rust', side: 'gunmetal' });
  m.decal(bx(-0.5, 0.86, -0.025, 0.025), 0.14, 'dark');
  for (const x of [-0.3, 0.1, 0.5]) m.decal(bx(x - 0.03, x + 0.03, -0.035, 0.035), 0.142, 'lamp');
  gantry(m, 0.3, 0.13, 0.66, 0.12);
  gantry(m, -0.1, -0.13, -0.66, 0.12);
  // 尾部指挥要塞
  m.layer(cham(-1.04, -0.5, -0.96, 0.96, 0.14), { z1: 0.14, bevel: 0.05, ridge: 0.015, top: 'gunmetal', side: 'gunmetal' });
  m.mirror((s) => { m.decal(cham(-0.98, -0.56, 0.6 * s, 0.9 * s, 0.05), 0.145, 'rust'); hazard(m, -0.98, -0.6, 0.36 * s, 0.4 * s, 0.145, 4); });
  m.layer(cham(-0.98, -0.58, -0.34, 0.34, 0.08), { z0: 0.14, z1: 0.24, bevel: 0.04, top: 'rust', side: 'gunmetal' });
  m.box(-0.9, -0.66, -0.14, 0.14, { z0: 0.24, z1: 0.32, bevel: 0.03, top: 'gunmetal', side: 'gunmetal' }); m.decal(bx(-0.68, -0.66, -0.1, 0.1), 0.325, 'glass');
  for (const y of [0.62, -0.62]) { m.box(-0.86, -0.7, y - 0.08, y + 0.08, { z0: 0.14, z1: 0.38, bevel: 0.02, top: 'dark', side: 'gunmetal' }); m.decal(bx(-0.82, -0.74, y - 0.04, y + 0.04), 0.385, 'core'); }
  pad(m, 0.8, 0, 0.08, 0.12);
  pad(m, -0.8, 0, 0.08, 0.32);
  return free(m.finish());
};

// ── 防御平台 / 导弹阵地 / 末日阵列：按炮座现生成（pads、o 见 models/index.js 的 padsOf / fortOf）──
// 导弹阵地 / 末日阵列：一整块实心的倒角方形要塞（不是细臂）。底台边上一圈锈红与炮铁交替的厚墙段（段间留口），四角斜向
// 伸出发射箱阵地；居中一座阶梯式主堡；每个炮位是一座八角棱堡。末日阵列放大一档、主堡三层、发射箱更多。
// 防御平台：一整块厚实的倒角方驳船，尾部一排推进舱，中央一座方台，炮位同样是八角棱堡；等级越高越大越长
export const FORTS = {
  fort(pads, o) {
    const m = createModel(), plat = o.kind === 'platform', big = o.kind === 'citadel';
    const R = Math.max(...pads.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y)) + p.r)) + 0.06;
    if (plat) {
      const W = R * 0.58, X0 = -R * 0.82, X1 = R * 0.92;
      m.layer(cham(X0 - 0.24, X0 + 0.1, -W * 0.8, W * 0.8, 0.06), { z1: 0.1, bevel: 0.035, top: 'gunmetal', side: 'gunmetal' });   // 推进舱
      for (let k = 0, n = o.lvl + 1; k < n; k++) { const y = (k - (n - 1) / 2) * (W * 1.4 / n); m.decal(ngon(X0 - 0.13, y, 0.07, 8, Math.PI / 8), 0.105, 'dark'); m.decal(ngon(X0 - 0.13, y, 0.035, 8, Math.PI / 8), 0.108, 'lamp'); }
      for (const p of pads) if (Math.abs(p.y) > W - 0.04) m.layer(place(bx(0, Math.abs(p.y) - W + 0.08, -p.r * 0.7, p.r * 0.7), Math.sign(p.y) * Math.PI / 2, p.x, Math.sign(p.y) * (W - 0.06)), { z1: 0.06, bevel: 0.02, top: 'gunmetal', side: 'dark' });
      m.layer(sym([[X1, 0], [X1 - 0.12, W * 0.7], [X1 - 0.3, W], [X0, W], [X0, 0]]), { z1: 0.09, bevel: 0.045, ridge: 0.012, top: 'gunmetal', side: 'gunmetal' });
      m.mirror((s) => { m.decal(cham(X0 + 0.06, -0.1, W * 0.55 * s, (W - 0.06) * s, 0.03), 0.095, 'rust'); hazard(m, 0.05, X1 - 0.35, (W - 0.07) * s, (W - 0.03) * s, 0.096, 3); });
      m.decal(bx(X0 + 0.05, X1 - 0.1, -0.02, 0.02), 0.096, 'dark');
      if (o.lvl >= 2) m.mirror((s) => launcher(m, X0 + 0.08, X0 + 0.08 + R * 0.4, 0.06 * s, W * 0.45 * s, o.lvl + 1, 1, 0.09, 0.06));
      const C = R * 0.32;
      m.layer(cham(-C, C, -C, C, C * 0.3), { z0: 0.09, z1: 0.16, bevel: 0.03, top: 'rust', side: 'gunmetal' });
    } else {
      const c = R * 0.34, edges = cham(-R, R, -R, R, c);
      m.layer(edges, { z1: 0.06, bevel: 0.04, top: 'gunmetal', side: 'gunmetal' });
      edges.forEach((A, i) => {   // 边上的厚墙段：每条边两段，中间留口
        const B = edges[(i + 1) % edges.length], L = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
        for (const [t0, t1] of [[0.06, 0.4], [0.6, 0.94]]) {
          const p0 = L(t0), p1 = L(t1), cx = -(p0[0] + p1[0]) / 2, cy = -(p0[1] + p1[1]) / 2, d = Math.hypot(cx, cy) || 1, sh = 0.05;
          m.layer(strip([[p0[0] + (cx / d) * sh, p0[1] + (cy / d) * sh], [p1[0] + (cx / d) * sh, p1[1] + (cy / d) * sh]], 0.05), { z0: 0.04, z1: 0.12, bevel: 0.02, ridge: 0.01, top: (i + (t0 > 0.5 ? 1 : 0)) % 2 ? 'rust' : 'gunmetal', side: 'gunmetal' });
        }
      });
      const outer = pads.filter((p) => p.d > 0.5).sort((x, y) => x.a - y.a);
      outer.forEach((p, i) => {   // 相邻两座外圈炮位之间：一座斜向的发射箱阵地
        const q = outer[(i + 1) % outer.length]; let a = (p.a + q.a) / 2; if (q.a <= p.a) a += Math.PI;
        const gap = Math.abs(Math.atan2(Math.sin(q.a - p.a), Math.cos(q.a - p.a))) || Math.PI, d0 = Math.max(0.24, ...pads.filter((t) => t.d < 0.5).map((t) => t.d + t.r + 0.06)), d1 = R * 0.9;
        const hw = Math.min(R * 0.18, Math.sin(gap / 2) * d0 * 0.75), X = (poly) => place(poly, a);
        if (d1 - d0 < 0.18) return;
        launcher(m, d0, d1, -hw, hw, Math.max(2, Math.round((d1 - d0) / 0.1)), 2, 0.06, 0.08, X);
        hazard(m, d0, d1, hw + 0.01, hw + 0.04, 0.065, 3, X);
      });
      const B = big ? 0.3 : 0.2;
      m.layer(cham(-B, B, -B, B, B * 0.3), { z0: 0.06, z1: 0.15, bevel: 0.035, top: 'rust', side: 'gunmetal' });
      m.layer(cham(-B * 0.62, B * 0.62, -B * 0.62, B * 0.62, B * 0.18), { z0: 0.15, z1: 0.22, bevel: 0.025, top: 'gunmetal', side: 'gunmetal' });
      if (big) m.layer(cham(-B * 0.32, B * 0.32, -B * 0.32, B * 0.32, B * 0.1), { z0: 0.22, z1: 0.28, bevel: 0.02, top: 'rust', side: 'gunmetal' });
    }
    for (const p of pads) {   // 八角棱堡 + 炮座
      const r = p.r, onKeep = !plat && p.d < (big ? 0.3 : 0.2) + r * 0.5, z0 = onKeep ? (big ? 0.28 : 0.22) : plat && p.d < R * 0.32 + r * 0.5 ? 0.16 : 0.08;
      if (!onKeep) m.layer(ngon(p.x, p.y, r * (p.d > R * 0.6 ? 1.6 : 1.35), 8, Math.PI / 8), { z0: z0 - 0.03, z1: z0 + 0.03, bevel: r * 0.25, top: 'rust', side: 'gunmetal' });
      m.layer(place(cham(-r, r, -r, r, r * 0.25), p.a, p.x, p.y), { z0: z0 + 0.03, z1: z0 + 0.07, bevel: r * 0.2, top: 'gunmetal', side: 'dark' });
      m.decal(place(bx(-r * 0.66, r * 0.66, -r * 0.66, r * 0.66), p.a, p.x, p.y), z0 + 0.072, 'dark');
    }
    return free(m.finish());
  },
};

// Lv6 终极武器·焦土齐射：一整块倒角装甲甲板上四排垂直发射井（五列一排，井盖间亮着几盏装填灯），两侧警示边，
// 中间横跨一台装填龙门吊，后部是火控塔与雷达。剪影是「一块方正的发射井阵」
STRUCTS.silo_array = () => {
  const m = createModel();
  m.layer(cham(-0.95, 0.9, -0.9, 0.9, 0.18), { z1: 0.1, bevel: 0.04, ridge: 0.015, top: 'gunmetal', side: 'gunmetal' });
  for (const [y0, y1] of [[0.48, 0.82], [0.1, 0.42], [-0.42, -0.1], [-0.82, -0.48]]) launcher(m, -0.6, 0.7, y0, y1, 5, 1, 0.1, 0.1);
  m.mirror((s) => hazard(m, -0.9, 0.84, 0.84 * s, 0.88 * s, 0.105, 8));
  m.layer(cham(-0.92, -0.66, -0.3, 0.3, 0.06), { z0: 0.1, z1: 0.26, bevel: 0.04, top: 'rust', side: 'gunmetal' });
  m.box(-0.88, -0.7, -0.14, 0.14, { z0: 0.26, z1: 0.34, bevel: 0.03, top: 'gunmetal', side: 'gunmetal' });
  m.decal(bx(-0.72, -0.7, -0.1, 0.1), 0.345, 'glass');
  m.layer(ngon(-0.79, 0, 0.06, 8), { z0: 0.34, z1: 0.4, bevel: 0.02, top: 'dark', side: 'gunmetal' });
  m.decal(ngon(-0.79, 0, 0.03, 8), 0.405, 'core');
  gantry(m, 0.2, -0.9, 0.9);
  pad(m, 0.82, 0, 0.08, 0.1);
  return free(m.finish());
};
