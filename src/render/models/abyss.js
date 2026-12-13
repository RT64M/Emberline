// 深渊军团（外敌入侵的入侵者）的 3D 舰体、炮塔与建筑：异次元恶魔。焦黑发亮的黑曜石甲片悬在一团燃烧的邪能外面，
// 甲片之间留着缝，缝里、符文里透出邪能；轮廓是弯角、利爪、倒钩与开口朝前的新月。舰体是黑的，势力色只用在发光处。
// 舰体底层用 shapes.js 里同名的轮廓；坐标约定见 build.js。没有母星、节点站与平台（入侵者不占据也不建造这些）。
import { createModel, ngon, strip, band, place } from './build.js';
import { SHAPES } from '../shapes.js';

const TAU = Math.PI * 2;
const oval = (cx, cy, rx, ry, n = 12, rot = 0) => ngon(cx, cy, rx, n, rot, ry / rx);
// 一根弯角 / 利爪：沿中心线渐细的黑曜石，顶上起脊
const horn = (m, pts, widths, z0, h, top = 'obsidian', side = 'char') => m.shell(strip(pts, widths), { z0, h, round: Math.min(...widths) * 0.8 + 0.01, rings: 2, top, side, ridge: h * 0.5 });
// 邪火核心：一圈发光的邪能，中间白热
function core(m, x, y, r, z) {
  m.shell(ngon(x, y, r, 12), { z0: z, h: r * 0.5, round: r * 0.45, rings: 2, top: 'fel', side: 'rune' });
  m.decal(ngon(x, y, r * 0.45, 10), z + r * 0.52, 'felcore');
}
// 一道发光的裂缝
const seam = (m, pts, w, z) => m.decal(strip(pts, w), z, 'fel');
// 一圈断开的符文环：n 段，每段占 fill
function runeRing(m, x, y, r0, r1, n, z, fill = 0.62, rot = 0, mat = 'rune') {
  for (let i = 0; i < n; i++) {
    const a0 = rot + (i / n) * TAU, a1 = a0 + (fill / n) * TAU;
    m.decal(band(x, y, r0, r1, a0, a1, 3), z, mat);
  }
}
// 裂隙之眼：沿 y 拉长的透镜形黑芯，外圈邪能
function riftEye(m, x, y, rx, ry, z) {
  m.decal(oval(x, y, rx * 1.6, ry * 1.12, 16), z, 'fel');
  m.decal(oval(x, y, rx, ry, 16), z + 0.004, 'void');
  m.decal(oval(x, y, rx * 0.28, ry * 0.7, 10), z + 0.008, 'felcore');
}

export const SHIPS = {
  // 魔仆：一对朝前弯的魔角夹着一团邪火，角上各一道发光的裂缝
  imp() {
    const m = createModel();
    m.layer(SHAPES.imp, { z1: 0.05, bevel: 0.08, ridge: 0.08, top: 'obsidian', side: 'char' });
    m.mirror((s) => {
      horn(m, [[-0.62, 0.42 * s], [0.0, 0.66 * s], [0.62, 0.52 * s], [0.95, 0.42 * s]], [0.1, 0.09, 0.06, 0.015], 0.06, 0.08);
      seam(m, [[-0.4, 0.52 * s], [0.2, 0.62 * s], [0.7, 0.48 * s]], [0.012, 0.016, 0.006], 0.15);
    });
    core(m, -0.25, 0, 0.26, 0.06);
    return m.finish();
  },

  // 怨灵：前伸的电弧长刺，两对向后撕开的破翼；脊背上一排浮起的甲片，翼缘透着邪能
  wraith() {
    const m = createModel();
    m.layer(SHAPES.wraith, { z1: 0.05, bevel: 0.07, ridge: 0.06, top: 'char', side: 'obsidian' });
    m.mirror((s) => {
      horn(m, [[0.05, 0.22 * s], [-0.2, 0.5 * s], [-0.35, 0.74 * s]], [0.08, 0.06, 0.012], 0.06, 0.07);
      horn(m, [[-0.45, 0.16 * s], [-0.65, 0.38 * s], [-0.92, 0.58 * s]], [0.07, 0.05, 0.012], 0.06, 0.06);
      seam(m, [[0.28, 0.44 * s], [0.02, 0.3 * s], [-0.32, 0.7 * s]], [0.01, 0.014, 0.004], 0.11);
      seam(m, [[-0.5, 0.34 * s], [-0.9, 0.56 * s]], [0.012, 0.004], 0.11);
    });
    horn(m, [[1.2, 0], [0.6, 0], [-0.2, 0], [-0.95, 0]], [0.01, 0.1, 0.14, 0.06], 0.06, 0.1);
    for (const x of [0.25, -0.1, -0.45]) m.shell(oval(x, 0, 0.1, 0.13, 8), { z0: 0.17, h: 0.05, round: 0.04, rings: 1, top: 'obsidian', side: 'char' });
    seam(m, [[0.4, 0], [1.1, 0]], [0.018, 0.006], 0.165);
    core(m, -0.72, 0, 0.12, 0.12);
    m.decal(ngon(1.05, 0, 0.05, 6), 0.17, 'felcore');
    return m.finish();
  },

  // 渊锚：厚重的颚甲夹着一颗引力核心——黑芯外一圈邪能，再外一圈断开的符文环与六块浮起的护甲
  gravemaw() {
    const m = createModel();
    m.layer(SHAPES.gravemaw, { z1: 0.07, bevel: 0.1, ridge: 0.06, top: 'char', side: 'obsidian' });
    m.mirror((s) => {
      m.shell([[1.08, 0.32 * s], [0.78, 0.6 * s], [0.3, 0.66 * s], [0.34, 0.36 * s], [0.62, 0.18 * s]], { z0: 0.07, h: 0.12, round: 0.06, rings: 2, top: 'obsidian', side: 'char', ridge: 0.05 });
      seam(m, [[0.98, 0.34 * s], [0.66, 0.5 * s], [0.4, 0.5 * s]], [0.006, 0.014, 0.008], 0.2);
      horn(m, [[-0.55, 0.62 * s], [-0.85, 0.74 * s], [-1.12, 0.58 * s]], [0.08, 0.05, 0.012], 0.07, 0.07);
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + TAU / 12;
      m.shell(band(-0.08, 0, 0.5, 0.66, a - 0.36, a + 0.36, 4), { z0: 0.08, h: 0.1, round: 0.04, rings: 2, top: 'obsidian', side: 'char', ridge: 0.03 });
    }
    runeRing(m, -0.08, 0, 0.4, 0.46, 9, 0.09);
    m.decal(ngon(-0.08, 0, 0.36, 20), 0.1, 'fel');
    m.decal(ngon(-0.08, 0, 0.3, 20), 0.104, 'void');
    m.decal(ngon(-0.08, 0, 0.07, 10), 0.108, 'felcore');
    return m.finish();
  },

  // 深渊之主：一圈弯角冠冕，中央一只竖着的裂隙之眼，舰首两根獠角夹着奇点炮口；甲片层层浮起，缝里全是邪能
  archfiend() {
    const m = createModel();
    m.layer(SHAPES.archfiend, { z1: 0.06, bevel: 0.08, ridge: 0.05, top: 'char', side: 'obsidian' });
    m.mirror((s) => {
      // 冠冕：三对向外向前弯的巨角
      horn(m, [[0.35, 0.55 * s], [0.5, 0.8 * s], [0.52, 0.98 * s]], [0.1, 0.07, 0.012], 0.06, 0.1);
      horn(m, [[-0.15, 0.62 * s], [-0.28, 0.88 * s], [-0.3, 1.02 * s]], [0.1, 0.07, 0.012], 0.06, 0.1);
      horn(m, [[-0.62, 0.5 * s], [-0.85, 0.66 * s], [-1.0, 0.78 * s]], [0.09, 0.06, 0.012], 0.06, 0.09);
      // 獠角
      horn(m, [[0.55, 0.22 * s], [0.95, 0.3 * s], [1.15, 0.6 * s]], [0.1, 0.07, 0.014], 0.07, 0.12);
      horn(m, [[0.7, 0.12 * s], [1.05, 0.12 * s], [1.3, 0.12 * s]], [0.06, 0.05, 0.012], 0.07, 0.1);
      // 肩甲与翼甲：浮起的黑曜石板，板缝透光
      m.shell([[0.5, 0.2 * s], [0.42, 0.55 * s], [0.0, 0.6 * s], [0.05, 0.3 * s]], { z0: 0.07, h: 0.1, round: 0.04, rings: 2, top: 'obsidian', side: 'char', ridge: 0.04 });
      m.shell([[-0.05, 0.36 * s], [-0.1, 0.66 * s], [-0.55, 0.62 * s], [-0.5, 0.34 * s]], { z0: 0.07, h: 0.1, round: 0.04, rings: 2, top: 'obsidian', side: 'char', ridge: 0.04 });
      m.shell([[-0.6, 0.3 * s], [-0.68, 0.55 * s], [-0.98, 0.4 * s], [-0.86, 0.16 * s]], { z0: 0.07, h: 0.08, round: 0.04, rings: 2, top: 'obsidian', side: 'char', ridge: 0.03 });
      seam(m, [[0.47, 0.38 * s], [0.02, 0.48 * s], [-0.55, 0.47 * s], [-0.9, 0.3 * s]], [0.012, 0.014, 0.012, 0.004], 0.075);
    });
    // 脊背：裂隙之眼前后各一串浮起的甲片
    for (const [x, r] of [[0.62, 0.13], [-0.62, 0.15], [-0.86, 0.11]]) m.shell(oval(x, 0, r, r * 1.2, 10), { z0: 0.09, h: 0.08, round: 0.05, rings: 2, top: 'obsidian', side: 'char', ridge: 0.03 });
    runeRing(m, -0.05, 0, 0.42, 0.48, 12, 0.08);
    m.shell(oval(-0.05, 0, 0.3, 0.38, 18), { z0: 0.06, h: 0.07, round: 0.08, rings: 2, top: 'obsidian', side: 'char' });
    riftEye(m, -0.05, 0, 0.08, 0.28, 0.135);
    // 奇点炮口
    m.decal(ngon(0.98, 0, 0.1, 12), 0.09, 'fel');
    m.decal(ngon(0.98, 0, 0.065, 12), 0.094, 'void');
    m.decal(ngon(0.98, 0, 0.02, 8), 0.098, 'felcore');
    return m.finish();
  },
};

// 炮塔（同 helios.js 的约定：scale 模型单位对应的世界长度，tip 炮口距中心）
export const TURRETS = {
  // 邪能电弧：一根带倒钩的黑曜石尖角，尖上一点邪火
  fel_arc: {
    scale: 3.2, tip: 0.95,
    model() {
      const m = createModel();
      m.shell(ngon(0, 0, 0.38, 7), { h: 0.12, round: 0.16, rings: 2, top: 'char', side: 'obsidian' });
      m.gem([[0.95, 0], [0.05, 0.16], [-0.15, 0], [0.05, -0.16]], [0.25, 0, 0.3], { z0: 0.1, mat: 'obsidian' });
      m.decal(ngon(0.85, 0, 0.07, 6), 0.2, 'felcore');
      return m.finish();
    },
  },
  // 连锁电弧：三叉的放电尖角围着一颗邪火球
  chain_arc: {
    scale: 4.8, tip: 1.0,
    model() {
      const m = createModel();
      m.shell(ngon(0, 0, 0.42, 9), { h: 0.14, round: 0.18, rings: 2, top: 'char', side: 'obsidian' });
      for (const a of [0, 2.3, -2.3]) horn(m, [place([[0.12, 0]], a)[0], place([[0.6, 0]], a)[0], place([[1.0, a ? 0.12 : 0]], a)[0]], [0.1, 0.07, 0.015], 0.12, 0.08);
      core(m, 0.1, 0, 0.18, 0.16);
      return m.finish();
    },
  },
  // 引力井：黑曜石圈托着一颗黑芯，圈口一道邪能
  grav_well: {
    scale: 6.2, tip: 0.9,
    model() {
      const m = createModel();
      m.shell(ngon(0, 0, 0.55, 12), { h: 0.16, round: 0.2, rings: 2, top: 'obsidian', side: 'char' });
      m.mirror((s) => horn(m, [[0.2, 0.3 * s], [0.6, 0.32 * s], [0.9, 0.18 * s]], [0.08, 0.06, 0.012], 0.12, 0.08));
      m.decal(ngon(0.05, 0, 0.32, 14), 0.17, 'fel');
      m.decal(ngon(0.05, 0, 0.26, 14), 0.174, 'void');
      return m.finish();
    },
  },
  // 电弧近防：一圈短线圈
  arc_pd: {
    scale: 3.4, tip: 0.5,
    model() {
      const m = createModel();
      m.shell(ngon(0, 0, 0.5, 8), { h: 0.1, round: 0.2, rings: 2, top: 'char', side: 'obsidian' });
      runeRing(m, 0, 0, 0.26, 0.36, 6, 0.11, 0.6, 0, 'fel');
      m.decal(ngon(0, 0, 0.12, 8), 0.115, 'felcore');
      return m.finish();
    },
  },
  singularity: { model: null },   // 奇点从深渊之主的舰首炮口射出，做死在舰体上
};

// 建筑：入侵者没有母星、节点站与平台，只有裂隙里长出来的巢门、船坞、前哨（按外形名取，见 models/index.js 的 structureOf）
export const STRUCTS = {
  // 深渊巢门：一圈参差的黑曜石尖刺围着一个裂隙，裂隙里是旋转的黑暗；内圈符文环
  abyss_gate() {
    const m = createModel();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, w = 0.15, r0 = 0.7, r1 = i % 2 ? 0.92 : 1.04;
      m.gem([[Math.cos(a - w) * r0, Math.sin(a - w) * r0], [Math.cos(a) * (r0 - 0.06), Math.sin(a) * (r0 - 0.06)], [Math.cos(a + w) * r0, Math.sin(a + w) * r0]], [Math.cos(a) * r1, Math.sin(a) * r1, 0.05], { mat: 'obsidian' });
      m.gem([[Math.cos(a - w) * r0, Math.sin(a - w) * r0], [Math.cos(a + w) * r0, Math.sin(a + w) * r0], [Math.cos(a) * (r0 + 0.06), Math.sin(a) * (r0 + 0.06)]], [Math.cos(a) * (r0 + 0.08), Math.sin(a) * (r0 + 0.08), 0.18], { mat: 'char' });
    }
    m.shell(band(0, 0, 0.56, 0.74, 0, TAU, 36), { h: 0.12, round: 0.06, rings: 2, top: 'obsidian', side: 'char' });
    runeRing(m, 0, 0, 0.62, 0.69, 16, 0.125);
    m.decal(ngon(0, 0, 0.57, 36), 0.02, 'fel');
    m.decal(ngon(0, 0, 0.52, 36), 0.025, 'void');
    for (let i = 0; i < 5; i++) {
      const a0 = (i / 5) * TAU, pts = [];
      for (let k = 0; k <= 6; k++) { const a = a0 + k * 0.32, r = 0.48 - k * 0.07; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
      seam(m, pts, pts.map((_, k) => 0.022 * (1 - k / 7)), 0.03);
    }
    m.decal(ngon(0, 0, 0.06, 10), 0.035, 'felcore');
    return m.finish();
  },
  // 魔铸船坞：三只铁爪抓着中间的熔池，爪间是三座船台（开口朝外）
  abyss_forge() {
    const m = createModel();
    m.layer(SHAPES.abyss_forge, { z1: 0.06, bevel: 0.08, ridge: 0.04, top: 'char', side: 'obsidian' });
    for (const a of [0, 2.1, -2.1]) {
      const P = (x, y) => place([[x, y]], a)[0];
      horn(m, [P(0.25, 0), P(0.6, 0.1), P(0.86, 0.32)], [0.1, 0.08, 0.016], 0.06, 0.12);
      horn(m, [P(0.25, 0), P(0.6, -0.1), P(0.86, -0.32)], [0.1, 0.08, 0.016], 0.06, 0.12);
    }
    for (const a of [1.05, -1.05, Math.PI]) {
      const P = (x, y) => place([[x, y]], a)[0];
      m.decal([P(0.32, -0.14), P(0.78, -0.18), P(0.78, 0.18), P(0.32, 0.14)], 0.065, 'obsidian');
      seam(m, [P(0.36, 0), P(0.74, 0)], 0.012, 0.07);
    }
    m.shell(ngon(0, 0, 0.3, 14), { z0: 0.06, h: 0.08, round: 0.1, rings: 2, top: 'obsidian', side: 'char' });
    m.decal(ngon(0, 0, 0.2, 14), 0.145, 'fel');
    m.decal(ngon(0, 0, 0.1, 10), 0.15, 'felcore');
    return m.finish();
  },
  // 裂隙前哨：三棱的黑曜石尖碑，碑心一团邪火，碑脚三道裂缝
  abyss_outpost() {
    const m = createModel();
    m.layer(SHAPES.abyss_outpost, { z1: 0.05, bevel: 0.07, top: 'char', side: 'obsidian' });
    const tri = [[0.7, 0], [-0.35, 0.6], [-0.35, -0.6]];
    for (let i = 0; i < 3; i++) m.gem([tri[i], tri[(i + 1) % 3], [0, 0]], [0, 0, 0.55], { z0: 0.05, mat: i ? 'obsidian' : 'char' });
    for (const [x, y] of tri) seam(m, [[x * 1.25, y * 1.25], [x * 0.75, y * 0.75]], [0.004, 0.02], 0.06);
    runeRing(m, 0, 0, 0.8, 0.86, 9, 0.055);
    m.decal(ngon(0, 0, 0.09, 8), 0.56, 'felcore');
    return m.finish();
  },
};

// 引擎：邪火喷口（同 helios.js 的格式：x, y, 口径）
const pair = (x, y, s) => [[x, y, s], [x, -y, s]];
export const ENGINES = {
  imp: [[-0.82, 0, 0.3]],
  wraith: pair(-0.95, 0.1, 0.2),
  gravemaw: pair(-1.0, 0.24, 0.22),
  archfiend: [...pair(-1.1, 0.18, 0.2), ...pair(-0.98, 0.5, 0.15)],
};

// 浮动部件：画在舰体之后，同一坐标系（半径为 1）
const shard = (() => { const m = createModel(); m.gem([[1, 0], [0, 0.42], [-1, 0], [0, -0.42]], [0.1, 0, 0.5], { mat: 'obsidian' }); m.decal(strip([[-0.6, 0], [0.6, 0]], 0.06), 0.02, 'fel'); return m.finish(); })();
export const FX = {
  // 渊锚：三片碎甲绕引力核心缓缓公转
  gravemaw(c, t, draw) {
    for (let k = 0; k < 3; k++) { const a = t * 0.6 + (k / 3) * TAU; draw(shard, -0.08 + Math.cos(a) * 0.56, Math.sin(a) * 0.56, 0.1, a + Math.PI / 2); }
  },
  // 深渊之主：八片碎甲沿冠冕外圈逆着转
  archfiend(c, t, draw) {
    for (let k = 0; k < 8; k++) { const a = -t * 0.25 + (k / 8) * TAU; draw(shard, -0.05 + Math.cos(a) * 1.22, Math.sin(a) * 1.22, 0.11, a + Math.PI / 2); }
  },
};
