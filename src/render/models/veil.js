// 维尔蜂群的 3D 舰体、炮塔与孵化巢：深紫褐的圆润甲壳，背上一片片叠压的分节背板，腹侧一排排发亮的肉囊。
// 舰体底层用 shapes.js 里同名的轮廓；坐标约定见 build.js。
import { createModel, sym, ngon, place, strip, band, free, star, tips, padHull, lumpy as lumpyAt } from './build.js';
import { SHAPES } from '../shapes.js';

// 椭圆（rx × ry）
const oval = (cx, cy, rx, ry, n = 12, rot = 0) => ngon(cx, cy, rx, n, rot, ry / rx);
// 一片背板：圆润隆起的甲壳
const plate = (m, cx, rx, ry, z0, h = 0.12) => m.shell(oval(cx, 0, rx, ry), { z0, h, round: Math.min(rx, ry) * 0.45, rings: 2, top: 'carapace', side: 'chitin', ridge: h * 0.4 });
const sac = (m, x, y, r, z) => { m.decal(ngon(x, y, r * 1.35, 8), z, 'flesh'); m.decal(ngon(x, y, r, 8), z + 0.005, 'sac'); };
// 波浪起伏的椭圆轮廓（肉质裙瓣、蔓延的菌床）
const wavy = (cx, cy, rx, ry, n, amp, k, ph = 0) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, f = 1 + amp * Math.sin(a * k + ph); return [cx + Math.cos(a) * rx * f, cy + Math.sin(a) * ry * f]; });
// 孵化床：微微隆起的膜质底床，放射状的肉褶从中心向外旋开，中央一团发亮的胚囊
function bed(m, cx, cy, r) {
  m.shell(lumpyAt(cx, cy, 14, r * 0.84, r, 2.7, 0.5), { h: 0.05, round: 0.08, rings: 2, top: 'chitin', side: 'chitin' });
  const at = (a, k) => [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k];
  for (const [a, k, b] of [[0.2, 0.9, 0.3], [1.1, 0.7, -0.4], [1.9, 0.95, 0.25], [2.9, 0.62, -0.3], [3.6, 0.86, 0.35], [4.5, 0.74, -0.2], [5.4, 0.9, 0.3]]) {
    m.decal(strip([at(a, 0.28), at(a + b * 0.5, 0.28 + (k - 0.28) * 0.55), at(a + b, k)], [0.022, 0.016, 0.006]), 0.06, 'flesh');
    if (k > 0.8) m.decal(strip([at(a + b * 0.5, 0.28 + (k - 0.28) * 0.55), at(a + b * 0.5 - 0.35, k * 0.8)], [0.012, 0.004]), 0.061, 'flesh');
  }
  for (const [a, k] of [[0.7, 0.6], [2.4, 0.78], [4.0, 0.55], [5.0, 0.8]]) sac(m, ...at(a, k), 0.022, 0.062);
  m.shell(lumpyAt(cx, cy, 10, r * 0.22, r * 0.28, 2), { z0: 0.05, h: 0.05, round: 0.04, rings: 2, top: 'flesh', side: 'carapace' });
  m.decal(ngon(cx, cy, r * 0.1, 8), 0.105, 'sac');
}

export const SHIPS = {
  // 工蜂：圆润的活体飞虫。圆头、一对前缘圆拱的鞘翅，尾部收成一颗发亮的推进腹囊，拖两根短尾须
  drone() {
    const m = createModel();
    m.mirror((s) => m.layer(strip([[-0.66, 0.06 * s], [-0.84, 0.16 * s], [-0.98, 0.3 * s]], [0.035, 0.025, 0.012]), { z1: 0.04, bevel: 0.01, top: 'chitin', side: 'chitin' }));
    m.mirror((s) => m.shell([[0.32, 0.12 * s], [0.12, 0.5 * s], [-0.16, 0.7 * s], [-0.46, 0.6 * s], [-0.42, 0.2 * s]], { z0: 0.02, h: 0.08, round: 0.08, rings: 2, top: 'carapace', side: 'chitin' }));
    m.shell(oval(-0.46, 0, 0.27, 0.2, 12), { z0: 0.02, h: 0.12, round: 0.1, rings: 2, top: 'flesh', side: 'chitin' });
    m.decal(oval(-0.5, 0, 0.14, 0.1, 10), 0.15, 'sac');
    m.shell(oval(0.08, 0, 0.42, 0.2, 14), { z0: 0.04, h: 0.12, round: 0.1, rings: 2, top: 'chitin', side: 'chitin', ridge: 0.06 });
    m.shell(oval(0.56, 0, 0.21, 0.18, 12), { z0: 0.06, h: 0.1, round: 0.08, rings: 2, top: 'carapace', side: 'chitin' });
    m.mirror((s) => m.layer(strip([[0.68, 0.1 * s], [0.88, 0.12 * s], [0.98, 0.04 * s]], [0.04, 0.03, 0.012]), { z0: 0.06, z1: 0.12, bevel: 0.01, top: 'carapace', side: 'chitin' }));
    m.mirror((s) => m.decal(ngon(0.62, 0.09 * s, 0.035, 6), 0.17, 'sac'));
    return free(m.finish());
  },
  // 刺蜂轰炸机：胡蜂式的分节虫体，两对圆润的膜翅（翅脉发光），腹部是一颗鼓胀发亮的酸囊，尾端一根毒刺
  bomber() {
    const m = createModel();
    m.mirror((s) => {
      m.shell([[-0.2, 0.12 * s], [-0.34, 0.55 * s], [-0.6, 0.74 * s], [-0.78, 0.52 * s], [-0.5, 0.14 * s]], { z0: 0.01, h: 0.05, round: 0.06, rings: 2, top: 'flesh', side: 'chitin' });
      m.shell([[0.3, 0.12 * s], [0.18, 0.62 * s], [-0.08, 0.98 * s], [-0.42, 0.9 * s], [-0.32, 0.5 * s], [-0.08, 0.14 * s]], { z0: 0.02, h: 0.06, round: 0.07, rings: 2, top: 'carapace', side: 'chitin' });
      m.decal(strip([[0.12, 0.2 * s], [-0.05, 0.6 * s], [-0.24, 0.86 * s]], 0.016), 0.09, 'sac');
    });
    m.layer(strip([[-0.86, 0], [-1.06, 0]], [0.05, 0.006]), { z0: 0.02, z1: 0.06, bevel: 0.01, top: 'carapace', side: 'chitin' });
    m.shell(oval(-0.5, 0, 0.42, 0.26, 14), { z0: 0.03, h: 0.14, round: 0.12, rings: 2, top: 'flesh', side: 'chitin' });
    m.decal(oval(-0.52, 0, 0.24, 0.13, 12), 0.175, 'sac');
    for (const x of [-0.32, -0.66]) m.decal(oval(x, 0, 0.035, 0.22, 8), 0.18, 'chitin');
    m.shell(oval(0.1, 0, 0.3, 0.2, 12), { z0: 0.05, h: 0.12, round: 0.1, rings: 2, top: 'chitin', side: 'chitin', ridge: 0.05 });
    m.shell(oval(0.55, 0, 0.2, 0.16, 12), { z0: 0.06, h: 0.1, round: 0.08, rings: 2, top: 'carapace', side: 'chitin' });
    m.mirror((s) => m.layer(strip([[0.66, 0.08 * s], [0.86, 0.12 * s], [0.96, 0.03 * s]], [0.035, 0.026, 0.01]), { z0: 0.06, z1: 0.11, bevel: 0.01, top: 'carapace', side: 'chitin' }));
    return free(m.finish());
  },
  // 掠食者：螳螂与蜈蚣之间的捕食节肢虫。一条修长的分节躯干（背板一节节叠压、节缝透出肉囊），两侧排着前弯的骨刺；
  // 头部一对向内弯的巨型镰刀前肢，是整个剪影的记号；肩部两颗甲壳瘤托着刺针炮位，尾部拖几根推进肉须
  ravager() {
    const m = createModel();
    m.mirror((s) => {
      for (const [y, a] of [[0.08, 3.0], [0.2, 2.7]]) tendril(m, -0.82, y * s, s > 0 ? a : -a, 0.3, 3, s * 0.2, 0.04, 0, false);
      // 镰刀前肢：从肩部伸出、向外鼓再向内勾
      m.shell(strip([[0.36, 0.16 * s], [0.62, 0.42 * s], [0.92, 0.5 * s], [1.14, 0.38 * s], [1.2, 0.18 * s]], [0.08, 0.075, 0.06, 0.04, 0.012]), { z0: 0.06, h: 0.08, round: 0.04, rings: 2, top: 'carapace', side: 'chitin' });
      for (const t of [[0.7, 0.45, 2.1], [0.95, 0.48, 2.6]]) m.layer(place([[0.1, 0], [0, 0.02], [0, -0.02]], s > 0 ? -t[2] + Math.PI : t[2] - Math.PI, t[0], t[1] * s), { z0: 0.08, z1: 0.12, bevel: 0.005, top: 'carapace', side: 'chitin' });
      // 两侧骨刺
      for (const [x, w] of [[0.3, 0.22], [0.02, 0.3], [-0.26, 0.3], [-0.54, 0.24]]) m.layer(place([[0.2, 0], [0, 0.035], [-0.03, 0], [0, -0.035]], s * (Math.PI / 2 - 0.5), x, w * s), { z0: 0.02, z1: 0.07, bevel: 0.01, top: 'carapace', side: 'chitin' });
      m.shell(oval(0, 0.44 * s, 0.13, 0.11, 10), { z0: 0.04, h: 0.1, round: 0.07, rings: 2, top: 'carapace', side: 'chitin' });
    });
    m.shell(sym([[0.78, 0], [0.62, 0.12], [0.3, 0.22], [-0.2, 0.3], [-0.6, 0.24], [-0.88, 0.1], [-0.92, 0]]), { h: 0.08, round: 0.08, rings: 2, top: 'flesh', side: 'chitin' });
    for (const [x, rx, ry] of [[-0.7, 0.13, 0.16], [-0.46, 0.15, 0.24], [-0.18, 0.16, 0.28], [0.1, 0.15, 0.25], [0.36, 0.13, 0.19]]) plate(m, x, rx, ry, 0.06, 0.1);
    m.mirror((s) => { for (const x of [-0.58, -0.32, -0.04, 0.23]) sac(m, x, 0.2 * s, 0.035, 0.1); });
    m.shell(oval(0.62, 0, 0.16, 0.12, 12), { z0: 0.06, h: 0.1, round: 0.07, rings: 2, top: 'carapace', side: 'chitin', ridge: 0.04 });
    m.mirror((s) => m.decal(ngon(0.7, 0.06 * s, 0.022, 6), 0.17, 'sac'));
    return free(m.finish());
  },
  // 巢母：宽扁鼓胀的活体母巢（鳐鱼与甲虫母体之间），外缘一圈波浪起伏的肉质裙瓣，背上叠压的穹顶甲壳，
  // 裙瓣上开着几个带肉环的孵化腔口；尾部拖出几条短触须，前端一对小颚
  brood() {
    const m = createModel();
    for (const [y, a, b] of [[0.42, 2.7, 0.12], [0.16, 3.0, 0.06], [-0.16, -3.0, -0.06], [-0.42, -2.7, -0.12]]) tendril(m, -0.7, y, a, 0.4, 4, b, 0.06, 0, false);
    m.shell(wavy(0, 0, 0.98, 0.84, 28, 0.06, 7, 0.4), { h: 0.08, round: 0.14, rings: 2, top: 'chitin', side: 'chitin' });
    m.mirror((s) => m.shell([[1.02, 0.1 * s], [0.86, 0.3 * s], [0.72, 0.22 * s], [0.82, 0.08 * s]], { z0: 0.04, h: 0.08, round: 0.04, rings: 2, top: 'carapace', side: 'chitin' }));
    m.shell(oval(-0.05, 0, 0.66, 0.54, 18), { z0: 0.08, h: 0.12, round: 0.18, rings: 3, top: 'carapace', side: 'chitin' });
    for (const [x, rx, ry] of [[-0.4, 0.2, 0.4], [-0.08, 0.22, 0.46], [0.26, 0.2, 0.38]]) plate(m, x, rx, ry, 0.2, 0.1);
    for (const [x, y] of [[0.62, 0.48], [-0.22, 0.68], [-0.62, 0.46], [0.62, -0.48], [-0.22, -0.68], [-0.62, -0.46]]) {
      m.decal(ngon(x, y, 0.12, 10), 0.085, 'flesh');
      m.decal(ngon(x, y, 0.085, 10), 0.09, 'dark');
      m.decal(ngon(x, y, 0.04, 8), 0.095, 'sac');
    }
    m.decal(oval(0.0, 0, 0.5, 0.025, 10), 0.36, 'flesh');
    return free(m.finish());
  },
  // 裂巢巨兽：深海等足类般的节肢巨兽。前宽后收的一串拱形分节背甲，前节压后节、大小渐变；节缝里透出鼓胀发亮的肉膜与腺囊；
  // 肩部两侧向前弯出厚实的骨质肋刺，头部是圆润的撞角甲壳夹着口器；尾部收成几条粗细不一的推进肉须
  behemoth() {
    const m = createModel();
    for (const [y, a, L, b] of [[0.26, 3.0, 0.42, 0.12], [0.09, 3.12, 0.5, -0.06], [-0.09, -3.12, 0.46, 0.07], [-0.26, -3.0, 0.38, -0.12]]) tendril(m, -0.82, y, a, L, 4, b, 0.06, 0, true);
    m.shell(wavy(-0.02, 0, 1.0, 0.72, 30, 0.05, 9, 0.3).map(([x, y]) => [x, y * (0.72 + 0.28 * (x + 1) / 2)]), { h: 0.08, round: 0.14, rings: 2, top: 'flesh', side: 'chitin' });
    const SEG = [[-0.74, 0.12, 0.36], [-0.52, 0.13, 0.48], [-0.28, 0.14, 0.6], [-0.02, 0.15, 0.7], [0.26, 0.15, 0.74], [0.52, 0.14, 0.72]];
    SEG.forEach(([x, rx, ry], i) => {
      m.shell(oval(x, 0, rx * 1.35, ry, 16), { z0: 0.06, h: 0.12 + i * 0.01, round: 0.08, rings: 3, top: 'carapace', side: 'chitin', ridge: 0.04 });
      m.mirror((s) => sac(m, x - rx * 0.9, (ry - 0.08) * s, 0.04, 0.12));
      m.decal(oval(x - rx * 1.1, 0, 0.022, ry * 0.8, 10), 0.08, 'sac');
    });
    m.mirror((s) => {
      m.shell(strip([[0.36, 0.6 * s], [0.62, 0.78 * s], [0.9, 0.7 * s], [1.08, 0.5 * s]], [0.08, 0.075, 0.05, 0.015]), { z0: 0.1, h: 0.1, round: 0.06, rings: 2, top: 'carapace', side: 'chitin' });
      m.shell(strip([[0.0, 0.66 * s], [0.12, 0.88 * s], [0.34, 0.92 * s]], [0.06, 0.05, 0.012]), { z0: 0.08, h: 0.08, round: 0.05, rings: 2, top: 'carapace', side: 'chitin' });
      m.shell(strip([[0.88, 0.16 * s], [1.08, 0.2 * s], [1.2, 0.08 * s]], [0.06, 0.045, 0.01]), { z0: 0.12, h: 0.08, round: 0.04, rings: 2, top: 'carapace', side: 'chitin' });
    });
    m.shell(oval(0.84, 0, 0.22, 0.3, 14), { z0: 0.12, h: 0.12, round: 0.1, rings: 3, top: 'carapace', side: 'chitin', ridge: 0.04 });
    m.decal(oval(1.02, 0, 0.06, 0.1, 10), 0.245, 'flesh');
    m.decal(oval(1.03, 0, 0.03, 0.06, 8), 0.25, 'dark');
    return free(m.finish());
  },
  // 蜂后：真正的蜂后体态。头部一对粗壮内弯的巨颚夹着吞噬之口；圆鼓的胸节上立着肩瘤（喷口与毒刺炮位），
  // 后面拖着一只巨大鼓胀、自然分节的腹部（由胸到尾逐节收窄），腹侧两排卵囊；两片折叠的鞘翅从胸节斜盖到腹侧
  queen() {
    const m = createModel();
    for (const [y, a, L, b] of [[0.2, 2.9, 0.36, 0.14], [0.06, 3.1, 0.42, -0.06], [-0.06, -3.1, 0.4, 0.06], [-0.2, -2.9, 0.34, -0.14]]) tendril(m, -1.0, y, a, L, 4, b, 0.05, 0, true);
    m.shell(wavy(-0.42, 0, 0.66, 0.78, 28, 0.04, 7, 0.5), { h: 0.1, round: 0.18, rings: 3, top: 'flesh', side: 'chitin' });
    const AB = [[-0.98, 0.12, 0.34], [-0.8, 0.13, 0.52], [-0.6, 0.14, 0.66], [-0.38, 0.15, 0.74], [-0.15, 0.14, 0.72]];
    AB.forEach(([x, rx, ry], i) => {
      m.shell(oval(x, 0, rx * 1.3, ry, 18), { z0: 0.08, h: 0.12 + i * 0.012, round: 0.09, rings: 3, top: 'carapace', side: 'chitin', ridge: 0.04 });
      m.mirror((s) => sac(m, x - rx * 0.85, (ry - 0.1) * s, 0.045 + i * 0.004, 0.13));
    });
    m.mirror((s) => {
      m.shell([[0.2, 0.3 * s], [0.0, 0.62 * s], [-0.36, 0.92 * s], [-0.6, 0.88 * s], [-0.4, 0.62 * s], [-0.1, 0.34 * s]], { z0: 0.2, h: 0.05, round: 0.03, rings: 2, top: 'carapace', side: 'chitin', ridge: 0.02 });
      m.decal(strip([[0.06, 0.38 * s], [-0.2, 0.66 * s], [-0.48, 0.84 * s]], [0.012, 0.008, 0.004]), 0.255, 'flesh');
      m.shell(strip([[0.78, 0.18 * s], [1.0, 0.3 * s], [1.22, 0.22 * s], [1.32, 0.06 * s]], [0.1, 0.085, 0.05, 0.012]), { z0: 0.1, h: 0.12, round: 0.06, rings: 2, top: 'carapace', side: 'chitin' });
      for (const [x, y] of [[1.04, 0.22], [1.18, 0.14]]) m.shell([[x, y * s], [x - 0.04, (y - 0.08) * s], [x - 0.08, y * s]], { z0: 0.18, h: 0.03, round: 0.01, rings: 1, top: 'flesh', side: 'chitin' });
      for (const [x, y, r] of [[0.1, 0.4, 0.1], [0.5, 0.4, 0.085]]) m.shell(lumpyAt(x, y * s, 9, r * 0.85, r, 2), { z0: 0.16, h: 0.08, round: 0.05, rings: 2, top: 'flesh', side: 'chitin' });
    });
    m.shell(oval(0.3, 0, 0.32, 0.44, 18), { z0: 0.1, h: 0.16, round: 0.14, rings: 3, top: 'carapace', side: 'chitin', ridge: 0.05 });
    m.decal(oval(0.3, 0, 0.18, 0.025, 10), 0.27, 'flesh');
    m.shell(oval(0.72, 0, 0.17, 0.22, 14), { z0: 0.12, h: 0.12, round: 0.08, rings: 3, top: 'carapace', side: 'chitin' });
    m.decal(oval(0.86, 0, 0.06, 0.1, 10), 0.245, 'flesh');
    m.decal(oval(0.87, 0, 0.03, 0.06, 8), 0.25, 'sac');
    return free(m.finish());
  },
};

// 炮塔：同 helios.js 的约定（scale：模型单位对应的世界长度；tip：炮口距中心）
export const TURRETS = {
  // 毒刺：一根尖刺
  sting: {
    scale: 3.6, tip: 1.0,
    model() {
      const m = createModel();
      m.shell(ngon(0, 0, 0.42, 8), { h: 0.14, round: 0.2, rings: 2, top: 'carapace', side: 'chitin' });
      m.gem([[1.0, 0], [0.1, 0.12], [-0.1, 0], [0.1, -0.12]], [0.25, 0, 0.3], { z0: 0.1, mat: 'chitin' });
      return m.finish();
    },
  },
  // 鞭笞：一截肉质触须，末端发亮
  lash: {
    scale: 5.5, tip: 1.2,
    model() {
      const m = createModel();
      m.shell(ngon(0, 0, 0.45, 10), { h: 0.16, round: 0.22, rings: 2, top: 'carapace', side: 'chitin' });
      m.shell(sym([[1.2, 0], [0.9, 0.08], [0.2, 0.16], [-0.1, 0]]), { z0: 0.12, h: 0.1, round: 0.06, rings: 2, top: 'flesh' });
      m.decal(ngon(1.05, 0, 0.08, 6), 0.24, 'sac');
      return m.finish();
    },
  },
  // 酸液喷口：鼓胀的酸囊，前端开口发亮
  spit: {
    scale: 6.5, tip: 0.95,
    model() {
      const m = createModel();
      m.shell(oval(-0.05, 0, 0.55, 0.45), { h: 0.22, round: 0.24, rings: 3, top: 'flesh', side: 'chitin' });
      m.shell(sym([[0.95, 0], [0.9, 0.16], [0.35, 0.2], [0.3, 0]]), { z0: 0.14, h: 0.1, round: 0.06, rings: 2, top: 'carapace', side: 'chitin' });
      m.decal(oval(0.88, 0, 0.05, 0.11, 8), 0.26, 'sac');
      return m.finish();
    },
  },
  // 孢子拦截囊：三颗小肉囊
  spore_pd: {
    scale: 3.4, tip: 0.5,
    model() {
      const m = createModel();
      m.shell(ngon(0, 0, 0.5, 10), { h: 0.1, round: 0.2, rings: 2, top: 'chitin' });
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; sac(m, Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.12, 0.12); }
      return m.finish();
    },
  },
  acid_bomb: { scale: 3, tip: 0.6, model() { const m = createModel(); m.shell(oval(0, 0, 0.6, 0.4), { h: 0.2, round: 0.2, rings: 2, top: 'flesh' }); return m.finish(); } },
  devour_beam: { model: null },   // 吞噬光束从蜂后的口器发出，做死在舰体上
};

// 建筑：孵化巢是一座起伏的肉丘，根须爬出丘外，一圈叠压的鳞甲，中央的孵化口张着几片肉瓣，新舰从里面长出来
export const STRUCTS = {
  // 孵化巢：一枚横卧的巨型裂荚（像豆荚 / 蚌壳），不是圆丘。两片厚实的弧形甲壳荚瓣从尾部的鼓胀卵囊伸向前方，朝前裂开一道长口，
  // 口里是一条发亮的孵化床（新舰在这里长出来），口沿一排内弯的肉齿；荚瓣上隆着分节的肋，尾部卵囊拖出几根根须
  hive() {
    const m = createModel();
    for (const [y, a, L] of [[0.3, 2.6, 0.4], [0.1, 3.0, 0.5], [-0.12, -3.0, 0.46], [-0.32, -2.6, 0.36]]) tendril(m, -0.98, y, a, L, 3, y > 0 ? 0.25 : -0.25, 0.07, 0, true);
    m.shell(wavy(-0.08, 0, 1.0, 0.72, 30, 0.04, 6, 0.3), { h: 0.05, round: 0.12, rings: 2, top: 'chitin', side: 'chitin' });
    bed(m, 0.08, 0, 0.36);
    m.mirror((s) => {
      const V = [[1.06, 0.12], [0.86, 0.42], [0.46, 0.68], [-0.1, 0.74], [-0.56, 0.6], [-0.66, 0.3], [-0.36, 0.34], [0.08, 0.42], [0.5, 0.36], [0.82, 0.2]].map(([x, y]) => [x, y * s]);
      m.shell(V, { z0: 0.04, h: 0.16, round: 0.14, rings: 3, top: 'carapace', side: 'chitin', ridge: 0.04 });
      for (const x of [-0.3, 0.06, 0.42]) m.decal(strip([[x, 0.46 * s], [x + 0.06, 0.62 * s]], [0.016, 0.008]), 0.205, 'flesh');
      for (const x of [0.62, 0.36, 0.1, -0.16]) m.layer(place([[0.09, 0], [0, 0.025], [0, -0.025]], -Math.PI / 2 * s + 0.4 * s, x, (0.4 - Math.abs(x - 0.2) * 0.08) * s), { z0: 0.06, z1: 0.1, bevel: 0.005, top: 'flesh', side: 'chitin' });
      sac(m, -0.3, 0.6 * s, 0.05, 0.2);
    });
    m.shell(oval(-0.7, 0, 0.3, 0.36, 16), { z0: 0.04, h: 0.2, round: 0.16, rings: 3, top: 'flesh', side: 'carapace' });
    m.shell(oval(-0.7, 0, 0.16, 0.2, 12), { z0: 0.18, h: 0.06, round: 0.06, rings: 2, top: 'chitin', side: 'flesh' });
    sac(m, -0.7, 0, 0.06, 0.26);
    return free(m.finish());
  },

};
// 母星基地·巢穴主脑（随科技等级 L = 1…5 生长：菌床越爬越远、根须越来越多，副巢丘从 0 座长到 4 座，主脑越来越鼓）：一片蔓延的菌床（边缘起伏、根须长短不一地爬出去），几座大小不一的副巢丘不对称地簇拥着中央鼓胀的主脑，
// 肉棱把副巢丘连回主脑；外圈四根粗茎托着喷口炮位的肉瘤
STRUCTS.home = (L = 5) => {
  const m = createModel(), TAU = Math.PI * 2, P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  const C = 0.5 + 0.07 * L;   // 菌床随等级蔓延
  for (let i = 0; i < 3 + L + (L >= 5 ? 1 : 0); i++) { const n = 3 + L + (L >= 5 ? 1 : 0), a = (i / n) * TAU + 0.35, len = (0.24 + ((i * 5) % 4) * 0.08) * (0.6 + 0.08 * L); tendril(m, ...P(a, C * 0.95), a, len, 3, i % 2 ? 0.3 : -0.3, 0.07, 0, i % 3 === 0); }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    m.shell(strip([P(a, 0.55), P(a + 0.06, 0.72), P(a, 0.86)], [0.1, 0.09, 0.08]), { h: 0.1, round: 0.06, rings: 2, top: 'carapace', side: 'chitin' });
    m.shell(lumpyAt(...P(a, 0.86), 9, 0.1, 0.12, 2.2), { z0: 0.06, h: 0.1, round: 0.06, rings: 2, top: 'flesh', side: 'chitin' });
  }
  m.shell(wavy(0.02, -0.03, C, C * 0.92, 30, 0.1, 5, 1.1), { h: 0.1, round: 0.18, rings: 3, top: 'chitin', side: 'chitin' });
  const lobes = [[0.38, -0.36, 0.26], [-0.44, -0.28, 0.22], [-0.3, 0.44, 0.28], [0.42, 0.34, 0.19]];
  const grown = lobes.slice(0, L - 1);
  for (const [x, y] of grown) m.shell(strip([[x * 0.5, y * 0.5], [x * 0.85, y * 0.85]], [0.07, 0.05]), { z0: 0.08, h: 0.08, round: 0.04, rings: 2, top: 'flesh', side: 'carapace' });
  for (const [x, y, r] of grown) {
    m.shell(lumpyAt(x, y, 12, r * 0.88, r, 2.4), { z0: 0.08, h: 0.14, round: r * 0.5, rings: 3, top: 'carapace', side: 'chitin' });
    m.decal(ngon(x, y, r * 0.42, 10), 0.225, 'flesh');
    m.decal(ngon(x, y, r * 0.32, 10), 0.23, 'dark');
    sac(m, x, y, r * 0.14, 0.235);
  }
  for (let i = 0; i < 5; i++) { const [x, y] = P((i / 5) * TAU, 0.6); if (L < 3) m.shell(strip([P((i / 5) * TAU, 0.28), [x, y]], [0.05, 0.035]), { z0: 0.06, h: 0.06, round: 0.03, rings: 2, top: 'flesh', side: 'chitin' }); m.shell(ngon(x, y, 0.075, 8), { z0: 0.1, h: 0.08, round: 0.04, rings: 2, top: 'flesh', side: 'chitin' }); }
  m.shell(lumpyAt(0, 0, 14, 0.2 + 0.02 * L, 0.24 + 0.02 * L, 2.3), { z0: 0.12, h: 0.14, round: 0.14, rings: 3, top: 'carapace', side: 'chitin' });
  m.shell(ngon(0, 0, 0.15 + 0.02 * L, 16), { z0: 0.26, h: 0.08 + 0.02 * L, round: 0.15, rings: 4, top: 'flesh', side: 'flesh' });
  if (L >= 3) for (let i = 0; i < 5; i++) m.decal(place(oval(0.12, 0, 0.08, 0.016, 8), (i / 5) * TAU + 0.3), 0.35 + 0.02 * L + 0.005, 'chitin');
  sac(m, 0, 0, 0.04 + 0.004 * L, 0.36 + 0.02 * L);
  return free(m.finish());
};

// 引擎：生物推进囊，喷口位置（同 helios.js 的格式）
const pair = (x, y, s) => [[x, y, s], [x, -y, s]];
export const ENGINES = {
  drone: [[-0.72, 0, 0.3]],
  bomber: [[-0.92, 0, 0.26]],
  ravager: pair(-0.86, 0.12, 0.2),
  brood: pair(-0.9, 0.3, 0.26),
  behemoth: pair(-0.9, 0.18, 0.22),
  queen: pair(-1.04, 0.14, 0.24),
};

// ── 节点站（占领后换成本家造型）：维尔的据点是长出来的，不是造出来的 ──
const TAU2 = Math.PI * 2;
// 一条弯曲渐细的触须：从 (x, y) 沿 a 方向出发、每段偏转 bend，n 段，末端一颗发光囊
function tendril(m, x, y, a, len, n, bend, w0, z0, tip = true) {
  const pts = [[x, y]];
  for (let i = 1; i <= n; i++) { a += bend; x += Math.cos(a) * (len / n); y += Math.sin(a) * (len / n); pts.push([x, y]); }
  m.shell(strip(pts, pts.map((_, i) => w0 * (1 - (i / n) * 0.7))), { z0, h: w0 * 0.9, round: w0 * 0.8, rings: 2, top: 'carapace', side: 'chitin' });
  if (tip) sac(m, x, y, w0 * 0.75, z0 + w0 * 0.95);
  return [x, y];
}
export const NODES = {
  // 中继站 → 神经突触丛：一颗鼓胀的肉质神经节（甲壳护着背面），伸出三条粗壮的神经干，每条在半途分叉成两三根渐细的树突，
  // 末端是发光的突触囊；神经干根部之间绷着一层半透的肉膜。剪影是「一团肉核长出三簇分叉的枝」，远看也是一大块
  relay() {
    const m = createModel(), P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
    const web = [];
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU2 + 0.4; web.push(P(a, 0.5), P(a + TAU2 / 6, 0.3)); }
    m.shell(web, { z0: 0, h: 0.03, round: 0.04, rings: 1, top: 'flesh', side: 'flesh' });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU2 + 0.4, bend = i % 2 ? 0.12 : -0.12;
      const [x, y] = tendril(m, ...P(a, 0.18), a, 0.36, 2, bend, 0.15, 0.02, false);
      const spread = [[-0.55, 0.46, 0.09], [0.08, 0.52, 0.085], [0.6, 0.4, 0.08]].slice(i === 1 ? 1 : 0);
      for (const [d, L, w] of spread) tendril(m, x, y, a + bend * 2 + d, L, 3, d > 0 ? 0.12 : -0.12, w, 0.03, true);
      sac(m, x, y, 0.06, 0.2);
    }
    m.shell(lumpyAt(0, 0, 14, 0.3, 0.36, 2.1), { z0: 0.03, h: 0.22, round: 0.2, rings: 3, top: 'flesh', side: 'chitin' });
    m.shell(place(oval(0, 0, 0.26, 0.16, 12), -0.9, -0.05, -0.1), { z0: 0.18, h: 0.08, round: 0.08, rings: 2, top: 'carapace', side: 'chitin' });
    sac(m, 0.06, 0.08, 0.1, 0.26);
    return free(m.finish());
  },
  // 锻炉 → 消化巢穴：甲壳围成的巨口，里面一池发光的消化液，一圈向内弯的颚齿
  forge() {
    const m = createModel();
    m.shell(lumpyAt(0, 0, 18, 0.86, 0.98, 2.3), { h: 0.14, round: 0.22, rings: 3, top: 'chitin', side: 'chitin' });
    m.decal(lumpyAt(0, 0, 16, 0.62, 0.68, 1.9), 0.142, 'flesh');
    m.decal(lumpyAt(0, 0, 14, 0.5, 0.55, 2.7), 0.145, 'dark');
    m.decal(lumpyAt(0, 0, 12, 0.36, 0.41, 1.3), 0.148, 'sac');
    for (const [x, y, r] of [[0.12, 0.1, 0.05], [-0.15, -0.05, 0.035], [0.02, -0.2, 0.03], [-0.08, 0.2, 0.025]]) m.decal(ngon(x, y, r, 8), 0.15, 'flesh');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU2 + 0.2, c = Math.cos(a), s = Math.sin(a), b = a + Math.PI + 0.45;
      const P0 = [c * 0.8, s * 0.8], P1 = [P0[0] + Math.cos(b) * 0.14, P0[1] + Math.sin(b) * 0.14], P2 = [P1[0] + Math.cos(b + 0.5) * 0.12, P1[1] + Math.sin(b + 0.5) * 0.12];
      m.layer(strip([P0, P1, P2], [0.06, 0.04, 0.008]), { z0: 0.13, z1: 0.2, bevel: 0.015, top: 'carapace', side: 'chitin' });
    }
    return free(m.finish());
  },
  // 维修坞 → 愈合摇篮：一条分节的脊背，两侧四对向前弯拢的肋骨（由前往后渐短），肋骨根部绷着一层肉膜，肋尖是发光的修复囊
  repair() {
    const m = createModel();
    m.decal(oval(0.05, 0, 0.75, 0.32, 16), 0.01, 'flesh');
    m.mirror((s) => {
      for (let i = 0; i < 4; i++) {
        const x0 = 0.42 - i * 0.3, L = 0.82 - i * 0.12;
        let ang = s * (Math.PI / 2 + 0.35), X = x0, Y = 0.07 * s;
        const P = [[X, Y]];
        for (let k = 0; k < 5; k++) { X += Math.cos(ang) * (L / 5); Y += Math.sin(ang) * (L / 5); P.push([X, Y]); ang -= s * 0.36; }
        m.shell(strip(P, [0.055, 0.05, 0.044, 0.036, 0.026, 0.016]), { z0: 0.02, h: 0.08, round: 0.035, rings: 2, top: 'carapace', side: 'chitin' });
        sac(m, X, Y, 0.042, 0.06);
      }
    });
    for (let i = 0; i < 6; i++) plate(m, 0.62 - i * 0.25, 0.15, 0.13 - i * 0.008, 0.03, 0.13);
    sac(m, 0.12, 0, 0.06, 0.165);
    return free(m.finish());
  },
};

// 前沿船台（一条船台在中心）→ 孵化摇篮：膜质孵化床上旋着放射状的肉褶，两只甲壳巨钳从尾部的腺体环抱过来、在舰首长成一颗肉结（托着防空孢子炮），钳内缘一排营养囊
STRUCTS.dock = () => {
  const m = createModel();
  bed(m, 0, 0, 0.56);
  m.mirror((s) => {
    const C = [[-0.74, 0.1 * s], [-0.72, 0.42 * s], [-0.52, 0.68 * s], [-0.12, 0.8 * s], [0.3, 0.76 * s], [0.6, 0.56 * s], [0.78, 0.22 * s]];
    m.shell(strip(C, [0.15, 0.16, 0.15, 0.14, 0.12, 0.09, 0.06]), { h: 0.14, round: 0.05, rings: 2, top: 'carapace', side: 'chitin', ridge: 0.03 });
    for (let i = 1; i < 6; i++) m.decal(strip([[C[i][0] * 1.08, C[i][1] * 1.08], [C[i][0] * 0.9, C[i][1] * 0.9]], 0.014), 0.2, 'chitin');
    for (const i of [2, 3, 4]) sac(m, C[i][0] * 0.86, C[i][1] * 0.86, 0.035, 0.15);
  });
  m.shell(oval(-0.82, 0, 0.2, 0.3, 12), { h: 0.18, round: 0.1, rings: 3, top: 'flesh', side: 'chitin' });
  sac(m, -0.84, 0, 0.06, 0.19);
  m.shell(oval(0.8, 0, 0.11, 0.18, 10), { h: 0.12, round: 0.05, rings: 2, top: 'carapace', side: 'chitin' });
  return free(m.finish());
};
// 中央星港（两条船台）→ 双生孵化巨巢：一座不对称隆起的活体巢丘，背上凹进两口孵化腔（新舰从腔里的孵化床长出来）。
// 每口腔都被一圈厚实的肉唇围住，外侧再盖着一串层层叠压、大小不一的甲壳鳞片——上腔的鳞片从尾部一路裹到前方，下腔的只裹住
// 后半圈、前面露出肉唇；两腔之间隆起一道弯曲的分节背脊，尾部拖出长短不一的根须，前后各一颗肉瘤托着防空孢子炮。没有一处是镜像的
STRUCTS.starport = () => {
  const m = createModel();
  for (const [x, y, a, L, b] of [[-0.86, 0.34, 2.5, 0.42, 0.28], [-0.96, 0.08, 3.05, 0.5, -0.2], [-0.92, -0.2, -2.9, 0.36, -0.3], [-0.78, -0.5, -2.4, 0.3, 0.25], [0.62, 0.7, 0.9, 0.26, -0.3], [0.5, -0.76, -1.2, 0.2, 0.3]])
    tendril(m, x, y, a, L, 3, b, 0.07, 0, true);
  // 巢丘底：起伏的甲壳肉床
  m.shell(wavy(-0.04, 0.02, 0.98, 0.94, 36, 0.06, 5, 0.7), { h: 0.06, round: 0.16, rings: 2, top: 'chitin', side: 'chitin' });
  m.shell(wavy(-0.06, 0, 0.86, 0.8, 30, 0.05, 4, 2.1), { z0: 0.04, h: 0.05, round: 0.12, rings: 2, top: 'carapace', side: 'chitin' });
  // 两口孵化腔：肉唇 + 孵化床（床心对准 slots 的 y = ±0.4）
  for (const [cx, cy, r, ph] of [[0.02, 0.41, 0.36, 0.3], [-0.02, -0.4, 0.33, 1.9]]) {
    m.shell(lumpyAt(cx, cy, 16, r + 0.07, r + 0.13, 2.3, ph), { z0: 0.07, h: 0.08, round: 0.08, rings: 2, top: 'flesh', side: 'carapace' });
    m.decal(lumpyAt(cx, cy, 14, r + 0.01, r + 0.05, 1.7, ph), 0.155, 'dark');
    bed(m, cx, cy, r);
  }
  // 腔外的甲壳鳞片：沿弧排开、由大到小层层叠压（后加的压在前一片上）
  const scale = (x, y, k, a) => {
    const h = 0.08 + k * 0.3;
    m.shell(place(oval(0, 0, k * 1.35, k, 12), a, x, y), { z0: 0.1, h, round: k * 0.5, rings: 2, top: 'carapace', side: 'chitin' });
    m.decal(place(oval(0, 0, k * 0.85, 0.014, 8), a, x, y), 0.1 + h + 0.03, 'chitin');
  };
  const arc = (cx, cy, R, a0, a1, sizes) => sizes.forEach((k, i) => { const a = a0 + ((a1 - a0) * i) / (sizes.length - 1); scale(cx + Math.cos(a) * R, cy + Math.sin(a) * R, k, a + Math.PI / 2); });
  arc(0.02, 0.41, 0.52, 3.0, 0.4, [0.18, 0.17, 0.16, 0.15, 0.13, 0.11, 0.09]);
  arc(-0.02, -0.4, 0.49, -3.05, -1.5, [0.17, 0.15, 0.13, 0.11]);
  // 两腔之间弯曲的分节背脊
  for (const [x, y, k, a] of [[-0.66, 0.02, 0.15, 0.05], [-0.36, -0.03, 0.14, -0.12], [-0.06, -0.01, 0.12, 0.1], [0.24, 0.03, 0.1, 0.18], [0.5, 0.01, 0.08, -0.1]]) {
    m.shell(place(oval(0, 0, k * 1.2, k * 0.8, 12), a, x, y), { z0: 0.08, h: 0.1 + k * 0.4, round: k * 0.45, rings: 3, top: 'carapace', side: 'chitin' });
    sac(m, x + 0.03, y, 0.02, 0.2 + k * 0.4);
  }
  // 前后防空肉瘤
  m.shell(lumpyAt(0.8, 0, 10, 0.1, 0.13, 2.2), { z0: 0.06, h: 0.12, round: 0.06, rings: 2, top: 'flesh', side: 'chitin' });
  m.shell(lumpyAt(-0.8, 0, 10, 0.12, 0.15, 2.6), { z0: 0.06, h: 0.14, round: 0.07, rings: 2, top: 'flesh', side: 'chitin' });
  sac(m, -0.82, 0.02, 0.045, 0.21);
  return free(m.finish());
};

// ── 防御平台 / 孢子塔 / 巢心尖塔：按炮座现生成（pads、o 见 models/index.js 的 padsOf / fortOf）──
// 活体菌塔：中央一座肉质主丘，外圈每个炮座长在一颗珊瑚状的肉瘤上，由弯曲的茎干连回主丘，茎干之间点缀孢子囊
export const FORTS = {
  fort(pads, o) {
    const m = createModel(), plat = o.kind === 'platform', big = o.kind === 'citadel';
    const C = big ? 0.38 : plat ? 0.18 + 0.05 * o.lvl : 0.3;   // 主丘半径
    const inner = pads.filter((p) => p.d < C + 0.25), outer = pads.filter((p) => p.d >= C + 0.25);
    if (!plat) m.shell(lumpyAt(0, 0, 18, C + 0.22, C + 0.32, 2.3), { h: 0.06, round: 0.12, rings: 2, top: 'chitin', side: 'chitin' });
    for (const p of outer) {   // 茎干：从主丘边缘弯向炮座
      const a0 = p.a + 0.25 * Math.sin(p.a * 3 + 1), P0 = [Math.cos(a0) * C * 0.8, Math.sin(a0) * C * 0.8];
      const mid = [(P0[0] + p.x) / 2 + Math.cos(p.a + Math.PI / 2) * 0.06, (P0[1] + p.y) / 2 + Math.sin(p.a + Math.PI / 2) * 0.06];
      m.shell(strip([P0, mid, [p.x, p.y]], [0.07, 0.055, 0.045]), { z0: 0.03, h: 0.07, round: 0.04, rings: 2, top: 'carapace', side: 'chitin' });
    }
    for (let i = 0; i < Math.max(3, outer.length); i++) {   // 孢子囊
      const a = (i + 0.5) / Math.max(3, outer.length) * Math.PI * 2 + 0.3, d = plat ? C + 0.12 : C + 0.18;
      sac(m, Math.cos(a) * d, Math.sin(a) * d, plat ? 0.035 : 0.05, plat ? 0.06 : 0.07);
    }
    m.shell(lumpyAt(0, 0, 14, C * 0.88, C, 2.7, 0.5), { z0: 0.02, h: 0.16 + C * 0.2, round: C * 0.55, rings: 3, top: 'flesh', side: 'chitin' });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; m.decal(place(oval(C * 0.5, 0, C * 0.28, 0.02, 8), a), 0.19 + C * 0.2, 'chitin'); }
    for (const p of [...outer, ...inner]) {
      const lobe = p.d >= C + 0.25, z0 = lobe ? 0.03 : 0.17 + C * 0.2;
      if (lobe) m.shell(lumpyAt(p.x, p.y, 10, p.r * 1.15, p.r * 1.4, 2.1, p.a), { z0, h: 0.1, round: p.r * 0.6, rings: 2, top: 'carapace', side: 'chitin' });
      m.decal(ngon(p.x, p.y, p.r * 0.75, 10), lobe ? z0 + 0.102 : z0 + 0.005, 'dark');
      m.decal(ngon(p.x, p.y, p.r * 0.6, 10), lobe ? z0 + 0.104 : z0 + 0.007, 'flesh');
    }
    if (!pads.some((p) => p.d < 0.15)) sac(m, 0, 0, C * 0.25, 0.2 + C * 0.2);
    return free(m.finish());
  },
};

// Lv6 终极武器·噬星孢潮：一片菌床上，四对甲壳肋骨托着一只鼓胀的巨型孢囊，囊顶一圈发光的喷孔，正前方伸出粗短的喷口；
// 后方几条触须扎进菌床。剪影是「一颗大肉球 + 前伸的喷口」
STRUCTS.spore_mortar = () => {
  const m = createModel();
  bed(m, -0.1, 0, 0.95);
  for (const [y, a] of [[0.5, 2.4], [-0.5, -2.4], [0.2, 2.9], [-0.2, -2.9]]) tendril(m, -0.7, y, a, 0.45, 3, y > 0 ? 0.2 : -0.2, 0.07, 0, true);
  m.mirror((s) => { for (const x of [-0.35, 0.15]) m.shell(strip([[x, 0.62 * s], [x + 0.12, 0.3 * s], [x + 0.18, 0.05 * s]], [0.06, 0.05, 0.03]), { z0: 0.04, h: 0.12, round: 0.08, rings: 2, top: 'carapace', side: 'chitin' }); });
  m.shell(wavy(0, 0, 0.5, 0.46, 24, 0.05, 5, 0.2), { z0: 0.05, h: 0.28, round: 0.3, rings: 3, top: 'flesh', side: 'carapace' });
  m.shell(oval(0.08, 0, 0.26, 0.24, 14), { z0: 0.3, h: 0.08, round: 0.08, rings: 2, top: 'sac', side: 'flesh' });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; sac(m, Math.cos(a) * 0.36, Math.sin(a) * 0.33, 0.04, 0.32); }
  m.shell(oval(0.62, 0, 0.16, 0.13, 12), { z0: 0.04, h: 0.14, round: 0.08, rings: 2, top: 'carapace', side: 'chitin' });
  sac(m, 0.66, 0, 0.06, 0.19);
  return free(m.finish());
};
