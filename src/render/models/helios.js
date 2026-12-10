// 赫利俄斯联合的 3D 舰体与炮塔：棱角、对称、层层叠起的钢甲，舰桥塔居中，势力色只用在涂装条和灯上。
// 舰体底层用 shapes.js 里同名的轮廓，所以 3D 版与平面版的剪影一致；坐标约定见 build.js。
// 舰体上不放炮塔：炮塔是单独的小模型（TURRETS），按挂点位置和各自的瞄准角画在舰体上面。
import { createModel, sym, rect, ngon, place, strip, band, free } from './build.js';
import { SHAPES } from '../shapes.js';

// y 区间不分正负顺序的矩形（配合 mirror 里的 sgn 用）
const bx = (x0, x1, ya, yb) => rect(x0, x1, Math.min(ya, yb), Math.max(ya, yb));

export const SHIPS = {
  // 截击机：一枚箭头，座舱玻璃，翼上两道涂装
  dart() {
    const m = createModel();
    m.layer(SHAPES.dart, { z1: 0.1, bevel: 0.13, ridge: 0.22 });
    m.mirror((s) => m.decal([[-0.3, 0.42 * s], [-0.45, 0.52 * s], [-0.5, 0.38 * s], [-0.36, 0.3 * s]], 0.12, 'paint'));
    m.decal(bx(-0.4, -0.3, -0.07, 0.07), 0.15, 'lamp');
    m.layer(sym([[0.55, 0], [0.22, 0.12], [-0.08, 0]]), { z0: 0.18, z1: 0.26, bevel: 0.05, top: 'glass', side: 'dark' });
    return m.finish();
  },

  // 护卫舰：楔形舰体，中段上层建筑，小舰桥，舰首一道人字涂装
  frigate() {
    const m = createModel();
    m.layer(SHAPES.frigate, { z1: 0.1, bevel: 0.1, ridge: 0.15 });
    m.mirror((s) => m.decal([[0.25, 0.4 * s], [-0.75, 0.45 * s], [-0.72, 0.36 * s], [0.22, 0.32 * s]], 0.13, 'plate'));
    m.decal(sym([[0.86, 0], [0.6, 0.15], [0.5, 0.15], [0.72, 0]]), 0.14, 'paint');
    m.mirror((s) => m.decal(bx(-0.86, -0.78, 0.24 * s, 0.42 * s), 0.13, 'lamp'));
    m.layer(sym([[0.35, 0], [0.2, 0.2], [-0.5, 0.22], [-0.56, 0]]), { z0: 0.16, z1: 0.28, bevel: 0.06, ridge: 0.1 });
    m.box(-0.24, 0.04, -0.11, 0.11, { z0: 0.3, z1: 0.4, bevel: 0.04, top: 'deck' });
    m.decal(bx(0.02, 0.05, -0.08, 0.08), 0.41, 'glass');
    return m.finish();
  },

  // 驱逐舰：长舰体、两层甲板，两门轨道炮之间夹着舰桥
  destroyer() {
    const m = createModel();
    m.layer(SHAPES.destroyer, { z1: 0.1, bevel: 0.1, ridge: 0.15 });
    m.layer(sym([[0.78, 0], [0.36, 0.24], [0.06, 0.4], [-0.86, 0.36], [-0.7, 0]]), { z0: 0.14, z1: 0.22, bevel: 0.07, ridge: 0.13, top: 'deck' });
    m.mirror((s) => {
      m.decal([[0.04, 0.47 * s], [-0.86, 0.43 * s], [-0.85, 0.39 * s], [0.03, 0.43 * s]], 0.13, 'paint');
      m.decal(bx(-0.6, -0.2, 0.22 * s, 0.28 * s), 0.25, 'dark');
      m.decal(bx(-0.95, -0.87, 0.26 * s, 0.42 * s), 0.16, 'lamp');
    });
    m.decal(sym([[0.98, 0], [0.8, 0.1], [0.74, 0.1], [0.88, 0]]), 0.13, 'paint');
    m.layer(sym([[0.29, 0], [0.2, 0.16], [-0.08, 0.18], [-0.12, 0]]), { z0: 0.26, z1: 0.38, bevel: 0.05 });
    m.decal(bx(0.18, 0.22, -0.1, 0.1), 0.39, 'glass');
    return m.finish();
  },

  // 巡洋舰：三层叠甲、宽大的舷台，舰桥塔立在第二、三号主炮之间
  cruiser() {
    const m = createModel();
    m.layer(SHAPES.cruiser, { z1: 0.1, bevel: 0.1, ridge: 0.13 });
    m.layer(sym([[0.92, 0], [0.55, 0.24], [0.15, 0.25], [-0.04, 0.44], [-0.82, 0.44], [-0.9, 0.22], [-0.7, 0]]), { z0: 0.13, z1: 0.22, bevel: 0.06, ridge: 0.1, top: 'deck' });
    m.mirror((s) => {
      m.decal([[0.62, 0.3 * s], [0.24, 0.3 * s], [0.24, 0.26 * s], [0.6, 0.26 * s]], 0.13, 'paint');
      m.decal(bx(-0.04, -0.84, 0.5 * s, 0.55 * s), 0.13, 'paint');
      m.decal(bx(-0.95, -0.86, 0.28 * s, 0.4 * s), 0.17, 'lamp');
      m.decal(bx(-0.8, -0.5, 0.3 * s, 0.36 * s), 0.25, 'dark');
    });
    m.layer(sym([[0.02, 0], [-0.04, 0.17], [-0.42, 0.19], [-0.48, 0]]), { z0: 0.25, z1: 0.36, bevel: 0.05, ridge: 0.07 });
    m.box(-0.3, -0.12, -0.09, 0.09, { z0: 0.38, z1: 0.48, bevel: 0.03, top: 'deck' });
    m.decal(bx(-0.14, -0.11, -0.07, 0.07), 0.49, 'glass');
    return m.finish();
  },

  // 战列舰：厚重的装甲带、中央龙骨上一线排开三座重炮，高耸的舰桥塔
  battleship() {
    const m = createModel();
    m.layer(SHAPES.battleship, { z1: 0.1, bevel: 0.1, ridge: 0.13 });
    m.layer(sym([[1.0, 0], [0.72, 0.22], [0.25, 0.28], [0.05, 0.5], [-0.65, 0.5], [-0.88, 0.32], [-0.72, 0]]), { z0: 0.12, z1: 0.2, bevel: 0.06, ridge: 0.1, top: 'deck' });
    m.mirror((s) => {
      m.decal(bx(0.05, -0.62, 0.53 * s, 0.57 * s), 0.13, 'paint');
      m.decal([[0.78, 0.24 * s], [0.3, 0.3 * s], [0.3, 0.26 * s], [0.76, 0.21 * s]], 0.13, 'paint');
      m.decal(bx(-0.86, -0.8, 0.14 * s, 0.32 * s), 0.21, 'lamp');
      for (const x of [-0.05, -0.2]) m.decal(bx(x - 0.1, x, 0.24 * s, 0.3 * s), 0.24, 'dark');
    });
    m.layer(sym([[0.78, 0], [0.62, 0.16], [-0.7, 0.18], [-0.76, 0]]), { z0: 0.23, z1: 0.3, bevel: 0.05, ridge: 0.07 });
    m.layer(sym([[0.02, 0], [-0.04, 0.13], [-0.36, 0.14], [-0.4, 0]]), { z0: 0.33, z1: 0.44, bevel: 0.045 });
    m.box(-0.28, -0.12, -0.07, 0.07, { z0: 0.46, z1: 0.55, bevel: 0.025, top: 'deck' });
    m.decal(bx(-0.14, -0.115, -0.055, 0.055), 0.56, 'glass');
    return m.finish();
  },

  // 旗舰·天穹号：一柄修长的钢铁长矛。舰首是一整块尖锐的楔形装甲，正中一道深嵌的新星主炮炮膛（炮膛里一根发光的聚能芯，
  // 不再是叉臂加横梁）；舰体从舰首到舰腰层层加宽，舰腰两舷各一片后掠的厚重翼甲托着阶梯炮台，舰尾收窄成流线，两片尾鳍、
  // 四台装甲包裹的喷口；中轴三阶上层建筑与舰桥。剪影是「前尖、腰宽、尾收」的箭形，与方正的战列舰拉开一档
  dreadnought() {
    const m = createModel();
    m.mirror((s) => {
      const Y = (P) => P.map(([x, y]) => [x, y * s]);
      for (const y of [0.12, 0.3]) { m.box(-1.1, -0.9, (y - 0.075) * s, (y + 0.075) * s, { z1: 0.12, bevel: 0.035, top: 'plate', side: 'dark' }); m.decal(bx(-1.09, -1.05, (y - 0.05) * s, (y + 0.05) * s), 0.125, 'lamp'); }
      m.layer(Y([[-0.7, 0.38], [-0.92, 0.6], [-1.04, 0.56], [-0.94, 0.34]]), { z1: 0.08, bevel: 0.03, ridge: 0.02, top: 'hull', side: 'plate' });
      // 舰腰翼甲 + 阶梯炮台
      m.layer(Y([[0.12, 0.44], [-0.12, 0.68], [-0.5, 0.7], [-0.72, 0.52], [-0.62, 0.42]]), { z1: 0.1, bevel: 0.045, ridge: 0.03, top: 'plate', side: 'dark' });
      m.decal(Y([[-0.1, 0.64], [-0.48, 0.66], [-0.46, 0.62], [-0.12, 0.6]]), 0.11, 'paint');
      m.layer(bx(-0.3, 0.44, 0.2 * s, 0.44 * s), { z0: 0.1, z1: 0.18, bevel: 0.04, ridge: 0.02, top: 'deck', side: 'plate' });
      m.layer(bx(-0.62, -0.26, 0.22 * s, 0.46 * s), { z0: 0.1, z1: 0.16, bevel: 0.035, top: 'deck', side: 'plate' });
      for (const x of [-0.2, 0.05, 0.3]) m.decal(bx(x, x + 0.06, 0.4 * s, 0.42 * s), 0.19, 'lamp');
      // 舰首楔形装甲：两片斜面夹着炮膛
      m.layer(Y([[1.5, 0.05], [1.1, 0.2], [0.5, 0.34], [0.46, 0.08], [1.0, 0.06]]), { z0: 0.02, z1: 0.16, bevel: 0.05, top: 'hull', side: 'plate' });
      m.decal(Y([[1.42, 0.08], [1.08, 0.19], [0.56, 0.31], [0.56, 0.28], [1.08, 0.165], [1.38, 0.07]]), 0.165, 'paint');
      for (let i = 0; i < 4; i++) { const x = 0.62 + i * 0.12; m.decal(bx(x, x + 0.05, 0.2 * s, 0.24 * s), 0.162, 'dark'); }
    });
    m.layer(sym([[1.1, 0], [0.5, 0.36], [0.1, 0.44], [-0.4, 0.48], [-0.8, 0.42], [-1.0, 0.26], [-1.02, 0]]), { z1: 0.1, bevel: 0.06, ridge: 0.06, top: 'plate', side: 'dark' });
    // 新星主炮炮膛
    m.decal(bx(0.5, 1.4, -0.06, 0.06), 0.03, 'dark');
    m.layer(sym([[1.36, 0], [1.3, 0.035], [0.56, 0.04], [0.56, 0]]), { z0: 0.03, z1: 0.1, bevel: 0.015, ridge: 0.02, top: 'gun', side: 'dark' });
    m.decal(bx(0.62, 1.3, -0.012, 0.012), 0.125, 'core');
    m.decal(ngon(1.38, 0, 0.03, 6), 0.13, 'core');
    // 中轴三阶上层建筑
    m.layer(sym([[0.56, 0], [0.46, 0.2], [-0.78, 0.22], [-0.88, 0]]), { z0: 0.18, z1: 0.26, bevel: 0.05, ridge: 0.06, top: 'hull', side: 'plate' });
    for (const x of [-0.7, -0.6, -0.5]) m.decal(bx(x, x + 0.05, -0.12, 0.12), 0.33, 'dark');
    m.layer(sym([[0.2, 0], [0.12, 0.15], [-0.48, 0.16], [-0.56, 0]]), { z0: 0.3, z1: 0.4, bevel: 0.045, ridge: 0.04, top: 'deck', side: 'plate' });
    m.box(-0.36, -0.12, -0.09, 0.09, { z0: 0.44, z1: 0.54, bevel: 0.03, top: 'deck', side: 'plate' });
    m.decal(bx(-0.14, -0.115, -0.07, 0.07), 0.55, 'glass');
    m.mirror((s) => m.decal(bx(-0.34, -0.14, 0.095 * s, 0.11 * s), 0.45, 'paint'));
    m.layer(ngon(-0.44, 0, 0.05, 8), { z0: 0.44, z1: 0.6, bevel: 0.02, top: 'plate', side: 'dark' });
    m.decal(ngon(-0.44, 0, 0.02, 6), 0.61, 'lamp');
    return free(m.finish());
  },
};

// 炮塔：以炮塔中心为原点、x 朝炮口；scale 是模型 1 个单位对应的世界长度（画的时候再乘 SHIP_VIS），tip 是炮口到中心的距离（模型单位，开火闪光画在这里）。
// model 为 null 的武器不单独画炮塔（如旗舰的新星主炮做死在舰体上）。
export const TURRETS = {
  autocannon: {
    scale: 5.2, tip: 1.05,
    model() {
      const m = createModel();
      m.dome(0, 0, 0.5, { z1: 0.16, k: 0.7, top: 'plate', side: 'dark' });
      m.mirror((s) => m.box(0.1, 1.05, 0.1 * s, 0.22 * s, { z0: 0.2, z1: 0.28, bevel: 0.03, ridge: 0.07, top: 'gun', side: 'dark' }));
      m.layer(sym([[0.28, 0], [0.22, 0.3], [-0.34, 0.32], [-0.4, 0]]), { z0: 0.12, z1: 0.3, bevel: 0.09, ridge: 0.07 });
      return m.finish();
    },
  },
  flak: {
    scale: 4.2, tip: 0.8,
    model() {
      const m = createModel();
      m.dome(0, 0, 0.5, { z1: 0.14, k: 0.7, top: 'plate', side: 'dark' });
      m.mirror((s) => { for (const y of [0.1, 0.24]) m.box(0.1, 0.8, (y - 0.035) * s, (y + 0.035) * s, { z0: 0.18, z1: 0.24, bevel: 0.02, top: 'gun', side: 'dark' }); });
      m.dome(0, 0, 0.4, { n: 6, z0: 0.12, z1: 0.32, k: 0.45, rot: 0 });
      return m.finish();
    },
  },
  rail_light: {
    scale: 7, tip: 1.55,
    model() {
      const m = createModel();
      m.dome(0, 0, 0.5, { z1: 0.14, k: 0.75, top: 'plate', side: 'dark' });
      m.box(0, 1.55, -0.075, 0.075, { z0: 0.2, z1: 0.3, bevel: 0.03, ridge: 0.07, top: 'gun', side: 'dark' });
      m.decal(bx(0.45, 1.48, -0.016, 0.016), 0.34, 'lamp');
      m.layer(sym([[0.5, 0], [0.38, 0.26], [-0.42, 0.3], [-0.5, 0]]), { z0: 0.12, z1: 0.32, bevel: 0.1, ridge: 0.1 });
      return m.finish();
    },
  },
  rail_heavy: {
    scale: 10, tip: 1.6,
    model() {
      const m = createModel();
      m.dome(0, 0, 0.55, { z1: 0.14, k: 0.75, top: 'plate', side: 'dark' });
      m.mirror((s) => {
        m.box(0, 1.6, 0.08 * s, 0.22 * s, { z0: 0.2, z1: 0.3, bevel: 0.03, ridge: 0.07, top: 'gun', side: 'dark' });
        m.decal(bx(0.5, 1.52, 0.135 * s, 0.165 * s), 0.34, 'lamp');
      });
      m.layer(sym([[0.55, 0], [0.42, 0.34], [-0.45, 0.36], [-0.56, 0]]), { z0: 0.12, z1: 0.34, bevel: 0.12, ridge: 0.13 });
      m.decal(bx(-0.3, -0.12, -0.08, 0.08), 0.4, 'dark');
      return m.finish();
    },
  },
  nova_cannon: { model: null },
};

// 建筑：轨道船坞是一座厚重的双槽钢架。两舷的装甲臂上排着机械舱，中央龙骨把两条船台隔开，
// 每条船台上横跨一座带吊车的龙门架；尾部阶梯式的控制塔，龙骨首尾各一座防空炮座
// 一座龙门架：横跨船台的钢梁、梁上的吊车，两端落在钢轨上
function gantry(m, x, y0, y1, z0 = 0.12) {
  m.box(x - 0.05, x + 0.05, Math.min(y0, y1), Math.max(y0, y1), { z0, z1: z0 + 0.07, bevel: 0.02, top: 'deck', side: 'plate' });
  m.decal(bx(x - 0.012, x + 0.012, Math.min(y0, y1) + 0.04, Math.max(y0, y1) - 0.04), z0 + 0.072, 'paint');
  const yc = (y0 + y1) / 2;
  m.box(x - 0.08, x + 0.08, yc - 0.06, yc + 0.06, { z0: z0 + 0.07, z1: z0 + 0.13, bevel: 0.02, top: 'plate', side: 'dark' });
  m.decal(ngon(x, yc, 0.02, 6), z0 + 0.135, 'lamp');
}
export const STRUCTS = {
  yard() {
    const m = createModel();
    m.mirror((s) => {
      m.layer(bx(-0.98, 0.98, 0.7 * s, 0.97 * s), { z1: 0.12, bevel: 0.05, ridge: 0.04 });
      for (const [x0, x1] of [[-0.62, -0.32], [-0.16, 0.14], [0.32, 0.62]]) { m.box(x0, x1, 0.74 * s, 0.93 * s, { z0: 0.12, z1: 0.2, bevel: 0.03, top: 'deck', side: 'plate' }); m.decal(bx(x0 + 0.04, x1 - 0.04, 0.8 * s, 0.87 * s), 0.205, 'dark'); }
      m.decal(bx(-0.7, 0.96, 0.71 * s, 0.735 * s), 0.13, 'lamp');
      m.decal(bx(0.72, 0.98, 0.85 * s, 0.9 * s), 0.13, 'paint');
      for (const x of [-0.5, 0.0, 0.48]) m.box(x - 0.03, x + 0.03, 0.62 * s, 0.7 * s, { z0: 0.04, z1: 0.1, bevel: 0.012, top: 'plate', side: 'dark' });
      m.box(-0.75, 0.9, 0.1 * s, 0.13 * s, { z0: 0.02, z1: 0.06, bevel: 0.01, top: 'plate', side: 'dark' });
      m.box(-0.75, 0.9, 0.67 * s, 0.7 * s, { z0: 0.02, z1: 0.06, bevel: 0.01, top: 'plate', side: 'dark' });
      gantry(m, 0.38, 0.1 * s, 0.72 * s);
      gantry(m, -0.3, 0.1 * s, 0.72 * s);
    });
    m.layer(sym([[0.95, 0], [0.86, 0.1], [-0.75, 0.1], [-0.75, 0]]), { z1: 0.12, bevel: 0.04, ridge: 0.04 });
    for (const x of [-0.45, -0.1, 0.25, 0.6]) m.decal(bx(x - 0.02, x + 0.02, -0.02, 0.02), 0.17, 'lamp');
    m.layer(bx(-1, -0.72, -0.97, 0.97), { z1: 0.14, bevel: 0.05, ridge: 0.05 });
    m.mirror((s) => { m.box(-0.98, -0.76, 0.3 * s, 0.62 * s, { z0: 0.14, z1: 0.24, bevel: 0.035, top: 'deck' }); m.decal(bx(-0.95, -0.79, 0.4 * s, 0.52 * s), 0.245, 'dark'); });
    m.box(-0.98, -0.76, -0.22, 0.22, { z0: 0.14, z1: 0.3, bevel: 0.045, top: 'deck' });
    m.box(-0.94, -0.8, -0.13, 0.13, { z0: 0.3, z1: 0.38, bevel: 0.03, top: 'deck' });
    m.decal(bx(-0.82, -0.8, -0.1, 0.1), 0.385, 'glass');
    m.layer(ngon(0.8, 0, 0.1, 8, Math.PI / 8), { z0: 0.1, z1: 0.17, bevel: 0.03, top: 'plate', side: 'dark' });
    return free(m.finish());
  },
};
// 母星基地·钢铁要塞：八角形的装甲城墙，四角伸出船坞栈桥，正向四座棱堡（炮位），中央阶梯式的指挥塔与反应堆
STRUCTS.home = (L = 5) => {
  // 钢铁要塞，随科技等级（L = 1…5）一圈圈扩建：
  // Lv1 前哨：一座单层指挥塔，四条低矮的甬道连到四座炮位；Lv2 甬道加盖成营舍翼、长出机库庭院；
  // Lv3 指挥塔加层，斜向四段城墙；Lv4 城墙合围、四正向棱堡、两条船坞栈桥；Lv5 四条栈桥停满护卫舰，塔顶反应堆穹顶
  const m = createModel(), TAU = Math.PI * 2, P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  if (L >= 2) for (let i = 0; i < 4; i++) {   // 机库庭院（压低、深色）
    const a = TAU / 8 + (i / 4) * TAU, R = L >= 4 ? 0.8 : 0.62;
    m.layer([P(a - 0.62, 0.2), P(a - 0.36, R), P(a + 0.36, R), P(a + 0.62, 0.2)], { z1: 0.03, bevel: 0.015, top: 'plate', side: 'dark' });
    for (const d of [0.38, 0.52, 0.66]) if (d < R - 0.05) for (const k of [-1, 0, 1]) m.decal(ngon(...P(a + k * 0.22 * (0.5 / d), d), 0.014, 4), 0.034, 'lamp');
  }
  if (L >= 4) for (let i = 0; i < (L >= 5 ? 4 : 2); i++) {   // 斜向船坞栈桥 + 停泊的护卫舰
    const a = TAU / 8 + (i * (L >= 5 ? 1 : 2) / 4) * TAU, X = (poly) => place(poly, a);
    m.layer(X(rect(0.5, 1.12, -0.07, 0.07)), { z0: 0.02, z1: 0.08, bevel: 0.025, ridge: 0.02, top: 'plate', side: 'dark' });
    if (L >= 5) m.mirror((s) => m.layer(X([[1.06, 0.1 * s], [0.96, 0.15 * s], [0.78, 0.15 * s], [0.74, 0.11 * s], [0.78, 0.08 * s], [0.98, 0.08 * s]]), { z0: 0.03, z1: 0.07, bevel: 0.015, top: 'hull', side: 'dark' }));
    for (const d of [0.7, 0.86, 1.02]) m.decal(X(rect(d - 0.012, d + 0.012, -0.05, 0.05)), 0.085, 'lamp');
  }
  if (L >= 3) for (let i = 0; i < 8; i++) {   // 斜向城墙段
    if (i % 2 === 0) continue;
    const a0 = (i / 8) * TAU + TAU / 16 + 0.06, a1 = ((i + 1) / 8) * TAU + TAU / 16 - 0.06;
    m.layer([P(a0, 0.97), P(a1, 0.97), P(a1, 0.82), P(a0, 0.82)], { z0: 0.02, z1: 0.15, bevel: 0.04, ridge: 0.035 });
    m.decal([P(a0 + 0.06, 0.9), P(a1 - 0.06, 0.9), P(a1 - 0.06, 0.885), P(a0 + 0.06, 0.885)], 0.155, 'paint');
  }
  for (let i = 0; i < 4; i++) {   // 正向：炮位（Lv4 起是棱堡 + 两侧短墙，之前是甬道末端的炮台）
    const a = (i / 4) * TAU, X = (poly) => place(poly, a);
    if (L >= 4) m.mirror((s) => m.layer(X([[0.97, 0.12 * s], [0.95, 0.34 * s], [0.82, 0.32 * s], [0.82, 0.12 * s]]), { z0: 0.02, z1: 0.15, bevel: 0.04, ridge: 0.03 }));
    if (L < 2) { m.layer(X(rect(0.2, 0.8, -0.13, 0.13)), { z0: 0.02, z1: 0.11, bevel: 0.04, ridge: 0.025, top: 'plate', side: 'dark' }); m.mirror((k) => m.decal(X(bx(0.3, 0.72, 0.1 * k, 0.115 * k)), 0.12, 'paint')); for (const d of [0.4, 0.6]) m.decal(X(rect(d - 0.03, d + 0.03, -0.05, 0.05)), 0.13, 'lamp'); }
    m.layer(X(ngon(0.85, 0, L >= 4 ? 0.17 : 0.16, 8, Math.PI / 8)), { z0: 0.02, z1: L >= 4 ? 0.2 : 0.15, bevel: 0.045, ridge: 0.03 });
    if (L >= 4) m.decal(X([[1.0, -0.05], [1.02, 0], [1.0, 0.05]]), 0.205, 'paint');
  }
  if (L < 3) { m.layer(ngon(0, 0, 0.5, 8, Math.PI / 8), { z1: 0.06, bevel: 0.05, ridge: 0.02, top: 'plate', side: 'dark' }); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; m.decal(strip([P(a, 0.36), P(a, 0.46)], 0.014), 0.065, 'paint'); } }
  for (let i = 0; i < 4; i++) {   // 内城：Lv1 只有炮座，Lv2 起是阶梯营舍翼
    const a = (i / 4) * TAU, X = (poly) => place(poly, a);
    if (L >= 2) {
      m.layer(X(rect(0.18, 0.72, -0.16, 0.16)), { z0: 0.02, z1: 0.12, bevel: 0.045, ridge: 0.025 });
      m.layer(X(rect(0.22, 0.48, -0.11, 0.11)), { z0: 0.12, z1: 0.19, bevel: 0.035, top: 'deck' });
      m.mirror((s) => { m.decal(X(rect(0.24, 0.66, 0.135 * s - 0.006, 0.135 * s + 0.006)), 0.125, 'paint'); for (const d of [0.27, 0.35, 0.43]) m.decal(X(rect(d - 0.02, d + 0.02, 0.07 * s - 0.012, 0.07 * s + 0.012)), 0.195, 'glass'); });
    }
    m.layer(X(ngon(0.6, 0, 0.12, 8, Math.PI / 8)), { z0: L >= 2 ? 0.12 : 0.02, z1: L >= 2 ? 0.17 : 0.1, bevel: 0.03, top: 'plate', side: 'dark' });
  }
  // 中央指挥塔：Lv1 一层，Lv3 两层，Lv5 三层加反应堆穹顶
  m.layer(ngon(0, 0, 0.3, 8, Math.PI / 8), { z0: 0.02, z1: 0.2, bevel: 0.06, ridge: 0.03 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; m.decal(ngon(...P(a, 0.25), 0.018, 6), 0.205, 'lamp'); }
  if (L >= 3) {
    m.layer(ngon(0, 0, 0.21, 8), { z0: 0.2, z1: 0.3, bevel: 0.045, top: 'deck' });
    m.mirror((s) => m.decal(bx(-0.08, 0.08, 0.17 * s, 0.185 * s), 0.305, 'paint'));
  }
  if (L >= 5) {
    m.layer(ngon(0, 0, 0.14, 8, Math.PI / 8), { z0: 0.3, z1: 0.38, bevel: 0.03, top: 'deck' });
    m.dome(0, 0, 0.1, { n: 8, z0: 0.38, z1: 0.46, k: 0.5, top: 'deck' });
    m.decal(ngon(0, 0, 0.045, 8), 0.465, 'core');
  } else {
    const z = L >= 3 ? 0.3 : 0.2;
    m.layer(ngon(0, 0, 0.12, 8, Math.PI / 8), { z0: z, z1: z + 0.05, bevel: 0.02, top: 'deck' });
    m.decal(ngon(0, 0, 0.04, 8), z + 0.055, 'core');
  }
  return free(m.finish());
};

// 引擎喷口：外形名 → [[x, y, 口径], …]（口径以舰体半径为 1）；尾焰的样子见 render/vfx.js 的 FLAMES
const pair = (x, y, s) => [[x, y, s], [x, -y, s]];
export const ENGINES = {
  dart: [[-0.36, 0, 0.32]],
  frigate: pair(-0.84, 0.33, 0.26),
  destroyer: [...pair(-0.92, 0.34, 0.24), [-0.82, 0, 0.18]],
  cruiser: pair(-0.92, 0.34, 0.28),
  battleship: pair(-0.84, 0.24, 0.3),
  dreadnought: [...pair(-1.1, 0.12, 0.2), ...pair(-1.1, 0.3, 0.2)],
};

// ── 节点站（占领后换成本家造型；中立的见 structures.js）。不照节点图标的几何形状做，按用途做 ──
const TAU = Math.PI * 2;
export const NODES = {
  // 中继站 → 军用通讯站：八角指挥舱，一侧伸出抛物面天线，另一侧两翼太阳能板
  relay() {
    const m = createModel();
    m.mirror((s) => {
      m.box(-0.47, -0.41, 0.22 * s, 0.94 * s, { z1: 0.06, bevel: 0.02, top: 'plate', side: 'dark' });
      for (let i = 0; i < 3; i++) {
        const y0 = 0.3 + i * 0.22;
        m.box(-0.78, -0.12, (y0 + 0.01) * s, (y0 + 0.19) * s, { z0: 0.01, z1: 0.04, bevel: 0.015, top: 'dark', side: 'plate' });
        for (const x of [-0.56, -0.34]) m.decal(bx(x - 0.006, x + 0.006, (y0 + 0.02) * s, (y0 + 0.18) * s), 0.045, 'plate');
      }
      m.decal(ngon(-0.44, 0.97 * s, 0.035, 6), 0.07, 'lamp');
    });
    m.box(0.08, 0.36, -0.05, 0.05, { z0: 0.04, z1: 0.11, bevel: 0.02, ridge: 0.025 });
    m.layer(ngon(0.62, 0, 0.36, 16), { z0: 0.03, z1: 0.13, bevel: 0.05, top: 'plate' });
    m.decal(ngon(0.62, 0, 0.27, 16), 0.135, 'dark');
    m.decal(ngon(0.62, 0, 0.2, 16), 0.137, 'plate');
    m.decal(ngon(0.62, 0, 0.13, 16), 0.139, 'dark');
    m.mirror((s) => m.decal(strip([[0.62, 0.27 * s], [0.62, 0.05 * s]], 0.012), 0.15, 'plate'));
    m.dome(0.62, 0, 0.06, { z0: 0.14, z1: 0.2, k: 0.5, top: 'deck' });
    m.decal(ngon(0.62, 0, 0.025, 6), 0.205, 'lamp');
    m.layer(ngon(-0.1, 0, 0.27, 8, TAU / 16), { z0: 0.02, z1: 0.14, bevel: 0.05, ridge: 0.03 });
    m.dome(-0.1, 0, 0.15, { z0: 0.14, z1: 0.24, k: 0.5, top: 'deck' });
    m.decal(bx(-0.16, -0.04, -0.03, 0.03), 0.245, 'glass');
    m.mirror((s) => m.decal(bx(-0.25, 0.05, 0.2 * s, 0.22 * s), 0.15, 'paint'));
    return free(m.finish());
  },
  // 锻炉 → 轨道铸造厂：长条厂房上两座盛着钢水的坩埚，一侧传送带运出钢锭，另一侧一排散热片
  forge() {
    const m = createModel();
    for (let i = 0; i < 7; i++) { const x = -0.72 + i * 0.22; m.box(x - 0.05, x + 0.05, -0.82, -0.42, { z1: 0.06, bevel: 0.02, top: 'plate', side: 'dark' }); }
    m.box(-0.92, 0.92, 0.48, 0.66, { z1: 0.05, bevel: 0.02, top: 'dark', side: 'plate' });
    for (let i = 0; i < 6; i++) { const x = -0.78 + i * 0.3; m.decal(bx(x, x + 0.12, 0.52, 0.62), 0.055, i % 2 ? 'core' : 'lamp'); }
    m.layer(bx(-0.95, 0.95, -0.45, 0.45), { z0: 0.02, z1: 0.12, bevel: 0.06, ridge: 0.03, top: 'plate' });
    for (const [x, r] of [[-0.42, 0.3], [0.34, 0.26]]) {
      m.layer(ngon(x, 0, r, 12), { z0: 0.12, z1: 0.27, bevel: 0.05, top: 'hull' });
      m.decal(ngon(x, 0, r * 0.68, 12), 0.275, 'dark');
      m.decal(ngon(x, 0, r * 0.55, 12), 0.277, 'core');
      m.decal(ngon(x, 0, r * 0.25, 8), 0.279, 'lamp');
    }
    m.box(-0.02, 0.06, -0.55, 0.7, { z0: 0.18, z1: 0.24, bevel: 0.02, top: 'deck' });
    m.box(-0.08, 0.12, 0.35, 0.5, { z0: 0.24, z1: 0.3, bevel: 0.02, top: 'deck' });
    m.decal(bx(-0.9, -0.75, -0.38, 0.38), 0.13, 'paint');
    return free(m.finish());
  },
  // 维修坞 → 维修中枢：一整块厚实的八角装甲坞台（倒角钢边、涂装条），台面凹进三座维修泊位（深色凹槽、泊位标线、四角作业灯）；
  // 泊位之间各立一座装甲臂座，粗壮的两节维修臂从臂座伸出台外再折回来、悬在泊位上方，臂端是焊接灯；中央一座八角控制塔
  repair() {
    const m = createModel(), P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
    m.layer(ngon(0, 0, 0.78, 8, TAU / 16), { z1: 0.09, bevel: 0.07, ridge: 0.02, top: 'plate', side: 'dark' });
    for (let i = 0; i < 8; i++) { const a = TAU / 16 + (i / 8) * TAU + TAU / 16; m.decal(place(bx(0.64, 0.68, -0.1, 0.1), a), 0.112, 'paint'); }
    for (let i = 0; i < 3; i++) {   // 泊位
      const a = (i / 3) * TAU + TAU / 6, X = (q) => place(q, a);
      m.decal(X(bx(0.26, 0.7, -0.2, 0.2)), 0.113, 'dark');
      m.decal(X(bx(0.3, 0.66, -0.16, 0.16)), 0.115, 'deck');
      m.decal(X(bx(0.3, 0.66, -0.012, 0.012)), 0.117, 'paint');
      for (const x of [0.38, 0.58]) m.decal(X([[x + 0.05, 0], [x, 0.07], [x - 0.02, 0.07], [x + 0.03, 0], [x - 0.02, -0.07], [x, -0.07]]), 0.118, 'paint');
      for (const [x, y] of [[0.3, 0.17], [0.3, -0.17], [0.66, 0.17], [0.66, -0.17]]) m.decal(X(ngon(x, y, 0.022, 6)), 0.12, 'lamp');
    }
    for (let i = 0; i < 3; i++) {   // 臂座与维修臂
      const a = (i / 3) * TAU, b = a + TAU / 6, root = P(a, 0.56), elbow = P(a + 0.32, 0.96), hand = P(b, 0.5);
      m.layer(place(bx(-0.12, 0.12, -0.1, 0.1), a, ...root), { z0: 0.08, z1: 0.2, bevel: 0.04, ridge: 0.02, top: 'hull' });
      m.decal(place(bx(-0.1, 0.1, 0.07, 0.09), a, ...root), 0.225, 'paint');
      m.layer(strip([root, elbow], 0.065), { z0: 0.2, z1: 0.27, bevel: 0.025, ridge: 0.015, top: 'hull' });
      m.layer(strip([elbow, hand], 0.05), { z0: 0.27, z1: 0.32, bevel: 0.02, ridge: 0.012, top: 'hull' });
      m.layer(ngon(...elbow, 0.08, 8, TAU / 16), { z0: 0.22, z1: 0.34, bevel: 0.025, top: 'deck' });
      m.decal(ngon(...elbow, 0.03, 6), 0.345, 'lamp');
      for (const k of [-1, 1]) { const c = Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]) + k * 0.45; m.layer(strip([hand, [hand[0] + Math.cos(c) * 0.1, hand[1] + Math.sin(c) * 0.1]], 0.02), { z0: 0.3, z1: 0.34, bevel: 0.01, top: 'gun' }); }
      m.decal(ngon(...hand, 0.045, 6), 0.35, 'core');
    }
    m.layer(ngon(0, 0, 0.27, 8, TAU / 16), { z0: 0.08, z1: 0.24, bevel: 0.05, top: 'plate' });
    m.dome(0, 0, 0.17, { n: 8, z0: 0.24, z1: 0.33, k: 0.55, top: 'deck', rot: TAU / 16 });
    m.decal(ngon(0, 0, 0.07, 8), 0.335, 'glass');
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8; m.decal(ngon(Math.cos(a) * 0.21, Math.sin(a) * 0.21, 0.02, 6), 0.245, 'lamp'); }
    return free(m.finish());
  },
};

// 前沿船台（节点建筑，一条船台在中心）：后部一座指挥块，两条侧臂夹着船台，两道龙门架横跨其上，内沿夹具与作业灯
STRUCTS.dock = () => {
  const m = createModel();
  m.mirror((s) => {
    m.layer(bx(-0.78, 0.92, 0.5 * s, 0.8 * s), { z1: 0.12, bevel: 0.05, ridge: 0.03, top: 'plate' });
    m.decal(bx(-0.6, 0.85, 0.57 * s, 0.6 * s), 0.105, 'lamp');
    for (const x of [-0.3, 0.3]) m.box(x - 0.08, x + 0.08, 0.42 * s, 0.6 * s, { z0: 0.03, z1: 0.09, bevel: 0.02, top: 'gun', side: 'dark' });
    m.decal(bx(0.72, 0.9, 0.66 * s, 0.7 * s), 0.11, 'paint');
  });
  m.layer(bx(-0.74, 0.86, -0.5, 0.5), { z1: 0.02, bevel: 0.01, top: 'plate', side: 'dark' });
  m.mirror((s) => { for (const x of [-0.5, -0.2, 0.1, 0.4, 0.7]) m.decal(bx(x - 0.03, x + 0.03, 0.44 * s, 0.46 * s), 0.025, 'lamp'); });
  for (const x of [-0.05, 0.55]) m.box(x - 0.045, x + 0.045, -0.8, 0.8, { z0: 0.16, z1: 0.21, bevel: 0.015, top: 'deck', side: 'dark' });
  for (const x of [-0.05, 0.55]) m.decal(bx(x - 0.015, x + 0.015, -0.03, 0.03), 0.215, 'lamp');
  m.layer(bx(-1, -0.72, -0.8, 0.8), { z1: 0.14, bevel: 0.05, ridge: 0.04 });
  m.box(-0.98, -0.8, -0.28, 0.28, { z0: 0.14, z1: 0.24, bevel: 0.04, top: 'deck' });
  m.decal(bx(-0.82, -0.8, -0.22, 0.22), 0.245, 'glass');
  return free(m.finish());
};
// 中央星港（两条船台）→ 星港要塞：沿用母星的八角城墙语言，八角形装甲城墙围住两条船台，正前方那段城墙敞开、两侧各一座棱堡守着出口；
// 中央龙骨从后墙伸到出口，首端是防空炮座；每条船台横跨一座龙门架，后墙上立着控制塔，四角斜向伸出系泊栈桥
STRUCTS.starport = () => {
  const m = createModel(), TAU = Math.PI * 2, P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  for (let i = 0; i < 4; i++) {
    const a = TAU / 8 + (i / 4) * TAU;
    m.layer(place(rect(0.82, 1.12, -0.05, 0.05), a), { z1: 0.08, bevel: 0.025, ridge: 0.02 });
    for (const d of [0.95, 1.06]) m.decal(place(rect(d - 0.012, d + 0.012, -0.035, 0.035), a), 0.105, 'lamp');
  }
  for (let i = 1; i < 8; i++) {
    const a0 = (i / 8) * TAU - TAU / 16 + 0.05, a1 = ((i + 1) / 8) * TAU - TAU / 16 - 0.05;
    m.layer([P(a0, 0.98), P(a1, 0.98), P(a1, 0.8), P(a0, 0.8)], { z1: 0.16, bevel: 0.04, ridge: 0.03 });
    m.decal([P(a0 + 0.06, 0.9), P(a1 - 0.06, 0.9), P(a1 - 0.06, 0.88), P(a0 + 0.06, 0.88)], 0.2, 'paint');
  }
  for (const s of [1, -1]) { const [x, y] = P((s * TAU) / 16, 0.89); m.layer(ngon(x, y, 0.14, 8, Math.PI / 8), { z0: 0.02, z1: 0.22, bevel: 0.05, ridge: 0.03 }); m.decal(ngon(x, y, 0.04, 8), 0.26, 'lamp'); }
  m.mirror((s) => {
    m.box(-0.72, 0.78, 0.1 * s, 0.13 * s, { z0: 0.02, z1: 0.06, bevel: 0.01, top: 'plate', side: 'dark' });
    m.box(-0.62, 0.62, 0.68 * s, 0.71 * s, { z0: 0.02, z1: 0.06, bevel: 0.01, top: 'plate', side: 'dark' });
    for (const x of [-0.45, 0.0, 0.45]) m.decal(bx(x - 0.03, x + 0.03, 0.64 * s, 0.67 * s), 0.07, 'lamp');
    gantry(m, -0.15, 0.1 * s, 0.74 * s);
    gantry(m, 0.35, 0.1 * s, 0.66 * s);
  });
  m.layer(sym([[0.92, 0], [0.82, 0.1], [-0.82, 0.1], [-0.82, 0]]), { z1: 0.12, bevel: 0.04, ridge: 0.04 });
  for (const x of [-0.5, -0.15, 0.2, 0.55]) m.decal(bx(x - 0.02, x + 0.02, -0.02, 0.02), 0.17, 'lamp');
  m.layer(ngon(0.8, 0, 0.11, 8, Math.PI / 8), { z0: 0.1, z1: 0.18, bevel: 0.03, top: 'plate', side: 'dark' });
  m.layer(ngon(-0.8, 0, 0.16, 8, Math.PI / 8), { z0: 0.1, z1: 0.24, bevel: 0.04, top: 'deck' });
  m.mirror((s) => { const [x, y] = P(Math.PI - (s * TAU) / 8, 0.89); m.box(x - 0.1, x + 0.1, y - 0.09, y + 0.09, { z0: 0.16, z1: 0.3, bevel: 0.035, top: 'deck' }); m.decal(bx(x + 0.08, x + 0.1, y - 0.06, y + 0.06), 0.305, 'glass'); });
  return free(m.finish());
};

// ── 防御平台 / 哨戒炮台 / 星域要塞：按这座建筑的炮座现生成（pads、o 见 models/index.js 的 padsOf / fortOf）──
export const FORTS = {
  // 八角星堡：同母星要塞的语言。居中一座两层八角主堡，外面一圈分段的八角城墙（墙角立小塔），
  // 每个外圈炮位立在自己的八角棱堡上，由装甲甬道穿过城墙接回主堡；平台要飞，不砌城墙，四个斜角各挂一台悬浮推进舱
  fort(pads, o) {
    const m = createModel(), plat = o.kind === 'platform', big = o.kind === 'citadel', TAU = Math.PI * 2;
    const K = big ? 0.53 : plat ? [0.28, 0.28, 0.5][o.lvl - 1] : 0.37;
    const P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
    if (!plat) {   // 城墙
      const R0 = big ? 0.7 : 0.56, R1 = R0 + (big ? 0.13 : 0.12);
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * TAU + TAU / 16 + 0.07, a1 = ((i + 1) / 8) * TAU + TAU / 16 - 0.07;
        m.layer([P(a0, R1), P(a1, R1), P(a1, R0), P(a0, R0)], { z0: 0.01, z1: 0.11, bevel: 0.025, ridge: 0.02 });
        m.decal([P(a0 + 0.06, (R0 + R1) / 2 + 0.006), P(a1 - 0.06, (R0 + R1) / 2 + 0.006), P(a1 - 0.06, (R0 + R1) / 2 - 0.006), P(a0 + 0.06, (R0 + R1) / 2 - 0.006)], 0.113, 'paint');
        const [x, y] = P((i / 8) * TAU + TAU / 16, (R0 + R1) / 2);
        m.layer(ngon(x, y, (R1 - R0) * 0.8, 8, Math.PI / 8), { z0: 0.02, z1: 0.14, bevel: 0.015 });
        m.decal(ngon(x, y, 0.016, 6), 0.143, 'lamp');
      }
    } else for (let i = 0; i < 4; i++) {   // 平台：斜角悬浮推进舱
      const a = TAU / 8 + (i / 4) * TAU, [x, y] = P(a, K + 0.1), X = (poly) => place(poly, a, x, y);
      m.layer(strip([P(a, K * 0.7), [x, y]], 0.035), { z0: 0.02, z1: 0.07, bevel: 0.015, top: 'plate', side: 'dark' });
      m.layer(X(rect(-0.07, 0.07, -0.06, 0.06)), { z0: 0.02, z1: 0.1, bevel: 0.025, top: 'dark', side: 'plate' });
      m.decal(X(rect(0.055, 0.075, -0.04, 0.04)), 0.105, 'lamp');
    }
    const outer = pads.filter((p) => p.d > K * 0.85);
    for (const p of outer) {   // 装甲甬道
      const end = [p.x - Math.cos(p.a) * p.r * 0.6, p.y - Math.sin(p.a) * p.r * 0.6], root = P(p.a, K * 0.7);
      const w = plat ? 0.085 : big ? 0.11 : 0.1;
      m.layer(strip([root, end], w), { z0: 0.02, z1: 0.12, bevel: 0.03, ridge: 0.02, top: 'plate', side: 'dark' });
      m.decal(strip([root, end], w * 0.22), 0.125, 'dark');
      const L = Math.hypot(end[0] - root[0], end[1] - root[1]);
      for (let k = 1; k * 0.12 < L - 0.05; k++) { const t = (k * 0.12) / L; m.decal(ngon(root[0] + (end[0] - root[0]) * t, root[1] + (end[1] - root[1]) * t, 0.014, 4), 0.127, 'lamp'); }
    }
    // 主堡：两层八角台，底层一圈涂装刻度，顶层指挥塔
    m.layer(ngon(0, 0, K, 8, Math.PI / 8), { z0: 0.02, z1: 0.15, bevel: K * 0.16, ridge: 0.03 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8; m.decal(strip([P(a, K * 0.72), P(a, K * 0.9)], 0.012), 0.155, 'paint'); }
    m.layer(ngon(0, 0, K * 0.62, 8), { z0: 0.15, z1: 0.22, bevel: K * 0.1, top: 'deck' });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; m.decal(ngon(...P(a, K * 0.52), 0.015, 6), 0.225, 'lamp'); }
    if (!pads.some((p) => p.d < K * 0.3)) {
      m.layer(ngon(0, 0, K * 0.3, 8, Math.PI / 8), { z0: 0.22, z1: 0.3, bevel: 0.02, top: 'deck' });
      m.dome(0, 0, K * 0.18, { n: 8, z0: 0.3, z1: 0.36, k: 0.5, top: 'deck' });
      m.decal(ngon(0, 0, K * 0.08, 8), 0.365, 'core');
    }
    for (const p of pads) {
      const inner = p.d <= K * 0.85, z0 = inner ? 0.22 : 0.02, R = inner ? p.r : p.r * 1.3;
      if (!inner) {
        m.layer(ngon(p.x, p.y, R, 8, Math.PI / 8), { z0, z1: z0 + 0.14, bevel: R * 0.22, ridge: 0.02 });
        m.decal([P(p.a, 0).map((_, j) => (j ? p.y : p.x) + (j ? Math.sin(p.a) : Math.cos(p.a)) * R * 0.98), [p.x + Math.cos(p.a + 0.5) * R * 0.8, p.y + Math.sin(p.a + 0.5) * R * 0.8], [p.x + Math.cos(p.a - 0.5) * R * 0.8, p.y + Math.sin(p.a - 0.5) * R * 0.8]], z0 + 0.145, 'paint');
      }
      const z1 = inner ? z0 : z0 + 0.14;
      m.layer(ngon(p.x, p.y, p.r * 0.9, 8, Math.PI / 8), { z0: z1, z1: z1 + 0.04, bevel: p.r * 0.15, top: 'plate', side: 'dark' });
      m.decal(ngon(p.x, p.y, p.r * 0.62, 8, Math.PI / 8), z1 + 0.042, 'dark');
      m.decal(ngon(p.x, p.y, p.r * 0.5, 8, Math.PI / 8), z1 + 0.044, 'deck');
    }
    return free(m.finish());
  },
};

// Lv6 终极武器·日冕长矛：八角装甲底座上架着一门贯穿全长的长管光矛（后膛、六道聚焦线圈、叉形炮口），两侧是成排的电容组，
// 后方斜伸三对散热鳍。剪影是「一根长矛 + 两块电容翼」，炮口朝向战场
STRUCTS.lance_cannon = () => {
  const m = createModel();
  m.layer(ngon(-0.3, 0, 0.62, 8, Math.PI / 8), { z1: 0.1, bevel: 0.05, ridge: 0.03, top: 'deck', side: 'plate' });
  m.mirror((s) => {
    m.layer(bx(-0.75, 0.05, 0.42 * s, 0.7 * s), { z0: 0.04, z1: 0.16, bevel: 0.04, top: 'plate', side: 'dark' });
    for (const x of [-0.62, -0.44, -0.26, -0.08]) { m.box(x - 0.06, x + 0.06, 0.47 * s, 0.65 * s, { z0: 0.16, z1: 0.22, bevel: 0.02, top: 'deck', side: 'dark' }); m.decal(ngon(x, 0.56 * s, 0.03, 6), 0.225, 'lamp'); }
    for (const k of [0, 1, 2]) m.layer(strip([[-0.5 - k * 0.16, 0.72 * s], [-0.7 - k * 0.16, 0.98 * s]], [0.035, 0.02]), { z0: 0.02, z1: 0.06, bevel: 0.01, top: 'plate', side: 'dark' });
    m.decal(bx(-0.78, 0.02, 0.4 * s, 0.42 * s), 0.17, 'paint');
  });
  m.layer(bx(-0.62, -0.1, -0.2, 0.2), { z0: 0.1, z1: 0.24, bevel: 0.05, ridge: 0.03, top: 'deck', side: 'plate' });
  m.layer(bx(-0.2, 0.96, -0.09, 0.09), { z0: 0.16, z1: 0.28, bevel: 0.04, ridge: 0.04, top: 'gun', side: 'dark' });
  for (let i = 0; i < 6; i++) { const x = -0.02 + i * 0.16; m.box(x - 0.025, x + 0.025, -0.13, 0.13, { z0: 0.18, z1: 0.31, bevel: 0.015, top: 'plate', side: 'dark' }); m.decal(bx(x - 0.012, x + 0.012, -0.11, 0.11), 0.315, 'lamp'); }
  m.mirror((s) => m.layer(strip([[0.86, 0.06 * s], [1.08, 0.13 * s]], [0.035, 0.02]), { z0: 0.18, z1: 0.27, bevel: 0.015, top: 'gun', side: 'dark' }));
  m.decal(bx(0.9, 0.98, -0.03, 0.03), 0.285, 'core');
  m.decal(bx(-0.18, 0.9, -0.012, 0.012), 0.285, 'paint');
  m.layer(ngon(-0.4, 0, 0.12, 8), { z0: 0.24, z1: 0.36, bevel: 0.04, top: 'deck', side: 'plate' });
  m.decal(ngon(-0.4, 0, 0.06, 8), 0.365, 'core');
  return free(m.finish());
};
