// 辉晶议会的 3D 舰体、炮塔与星门：珍珠白的陶瓷壳，嵌着切面分明、自己发光的晶体。
// 舰体底层用 shapes.js 里同名的轮廓；坐标约定见 build.js。
import { createModel, sym, ngon, rect, place, strip, band, free, padHull } from './build.js';
import { SHAPES } from '../shapes.js';

// 一块晶体：底边多边形 + 顶点高度（顶点取底边中心，可偏移）
const crystal = (m, poly, z0, h, dx = 0, dy = 0) => {
  let cx = 0, cy = 0;
  for (const [x, y] of poly) { cx += x; cy += y; }
  return m.gem(poly, [cx / poly.length + dx, cy / poly.length + dy, z0 + h], { z0 });
};
const inlay = (m, pts, w, z) => {   // 沿折线的一条嵌线
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (-(y1 - y0) / L) * w, ny = ((x1 - x0) / L) * w;
    m.decal([[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]], z, 'inlay');
  }
};

// 至高晶柱的炮冠环：环心 x、内外半径、护冠碎晶的公转半径（舰体与 FX 共用）
const CROWN = { x: -0.05, r0: 0.44, r1: 0.66, orbit: 0.9 };

export const SHIPS = {
  // 流萤：小巧的晶刃战机。六角陶瓷机身托着一颗主晶，机首两根陶瓷钳刃夹着一枚前指的晶矛，两舷各一片悬浮的陶瓷侧板，机尾两片后掠尾翼
  wisp() {
    const m = createModel();
    m.mirror((s) => {
      const Y = (P) => P.map(([x, y]) => [x, y * s]);
      m.layer(Y([[0.2, 0.17], [0.98, 0.08], [0.92, 0.17], [0.34, 0.33]]), { z1: 0.08, bevel: 0.04, top: 'ceramic', side: 'inlay' });
      m.layer(Y([[0.3, 0.44], [0.1, 0.58], [-0.36, 0.58], [-0.22, 0.44]]), { z1: 0.06, bevel: 0.035, top: 'ceramic', side: 'inlay' });
      m.layer(Y([[-0.36, 0.3], [-0.72, 0.62], [-0.9, 0.54], [-0.66, 0.26]]), { z1: 0.06, bevel: 0.035, top: 'ceramic', side: 'inlay' });
    });
    m.layer(sym([[0.42, 0], [0.24, 0.3], [-0.34, 0.32], [-0.56, 0.18], [-0.6, 0]]), { z1: 0.1, bevel: 0.07, ridge: 0.05, top: 'ceramic', side: 'inlay' });
    crystal(m, [[0.98, 0], [0.5, 0.09], [0.36, 0], [0.5, -0.09]], 0.04, 0.14);
    crystal(m, [[0.18, 0], [-0.06, 0.13], [-0.28, 0], [-0.06, -0.13]], 0.15, 0.16);
    return free(m.finish());
  },
  // 守望者：修长的侦察护卫舰。窄长的陶瓷主舰体，舰首分成两道前伸的尖锋、中间夹一枚长透镜晶；两舷各一片与舰体分离的
  // 长条弧形悬浮翼（翼与舰体之间有发光的连接线），舰尾两片后掠尾鳍；中轴三座六角炮座
  sentinel() {
    const m = createModel();
    m.mirror((s) => {
      const Y = (P) => P.map(([x, y]) => [x, y * s]);
      m.decal(strip([[0.12, 0.2 * s], [0.08, 0.46 * s]], 0.012), 0.02, 'crystal');
      m.decal(strip([[-0.34, 0.22 * s], [-0.34, 0.5 * s]], 0.012), 0.02, 'crystal');
      m.layer(Y([[0.32, 0.4], [0.12, 0.6], [-0.52, 0.64], [-0.68, 0.5], [-0.48, 0.42]]), { z0: 0.03, z1: 0.11, bevel: 0.045, ridge: 0.03, top: 'ceramic', side: 'inlay' });
      inlay(m, [[0.16, 0.5 * s], [-0.46, 0.54 * s]], 0.01, 0.114);
      m.layer(Y([[1.12, 0.07], [0.8, 0.18], [0.42, 0.22], [0.46, 0.11], [0.8, 0.09]]), { z0: 0.02, z1: 0.11, bevel: 0.035, top: 'ceramic', side: 'inlay' });
      m.layer(Y([[-0.6, 0.2], [-0.88, 0.42], [-1.0, 0.36], [-0.86, 0.16]]), { z1: 0.07, bevel: 0.03, top: 'ceramic', side: 'inlay' });
    });
    m.layer(sym([[0.62, 0], [0.48, 0.13], [0.0, 0.21], [-0.55, 0.23], [-0.86, 0.15], [-0.92, 0]]), { z1: 0.12, bevel: 0.06, ridge: 0.06, top: 'ceramic', side: 'inlay' });
    crystal(m, [[1.04, 0], [0.74, 0.06], [0.58, 0], [0.74, -0.06]], 0.06, 0.12);
    for (const x of [0.5, 0, -0.4]) { m.layer(ngon(x, 0, 0.11, 6), { z0: 0.12, z1: 0.17, bevel: 0.025, top: 'ceramic', side: 'inlay' }); m.decal(ngon(x, 0, 0.065, 6), 0.172, 'crystal'); }
    return free(m.finish());
  },
  // 圣堂：紧凑凌厉的棱镜光束巡洋舰。修长的双尖珍珠白主舰体，舰首一道聚光槽夹着长矛晶；两舷各一片向前抱拢的弧切护盾翼，
  // 翼与舰体之间留出一道发光的缝；舰心一块大切面主棱晶，翼上各嵌一座六角晶座（棱镜炮位）
  templar() {
    const m = createModel();
    m.mirror((s) => {
      const W = [[0.42, 0.2], [0.18, 0.58], [-0.3, 0.68], [-0.74, 0.52], [-0.58, 0.36], [-0.2, 0.36], [0.16, 0.22]].map(([x, y]) => [x, y * s]);
      m.layer(W, { z1: 0.08, bevel: 0.05, ridge: 0.04, top: 'ceramic', side: 'inlay' });
      m.decal(strip([[0.3, 0.27 * s], [0.08, 0.5 * s], [-0.3, 0.6 * s], [-0.62, 0.48 * s]], 0.012), 0.085, 'crystal');
      inlay(m, [[0.12, 0.28 * s], [-0.2, 0.43 * s], [-0.55, 0.42 * s]], 0.008, 0.084);
      m.layer(ngon(0, 0.45 * s, 0.085, 6), { z0: 0.06, z1: 0.12, bevel: 0.02, top: 'ceramic', side: 'inlay' });
      m.decal(ngon(0, 0.45 * s, 0.05, 6), 0.122, 'crystal');
      m.decal(strip([[0.3, 0.17 * s], [-0.6, 0.27 * s]], 0.01), 0.03, 'crystal');
    });
    m.layer(sym([[1.18, 0], [0.86, 0.1], [0.4, 0.17], [-0.5, 0.18], [-0.82, 0.28], [-0.9, 0.12], [-0.8, 0]]), { z0: 0.02, z1: 0.14, bevel: 0.05, ridge: 0.06, top: 'ceramic', side: 'inlay' });
    m.mirror((s) => m.layer(sym([[1.08, 0.0], [0.7, 0.06], [0.5, 0.05], [0.66, 0.0]]).map(([x, y]) => [x, y + 0.07 * s]), { z0: 0.14, z1: 0.2, bevel: 0.02, top: 'ceramic', side: 'inlay' }));
    crystal(m, [[1.02, 0], [0.74, 0.04], [0.6, 0], [0.74, -0.04]], 0.14, 0.1);
    crystal(m, [[0.34, 0], [0.04, 0.15], [-0.32, 0], [0.04, -0.15]], 0.14, 0.32);
    m.layer(ngon(-0.6, 0, 0.08, 6), { z0: 0.14, z1: 0.19, bevel: 0.02, top: 'ceramic', side: 'inlay' });
    m.decal(ngon(-0.6, 0, 0.045, 6), 0.192, 'crystal');
    return free(m.finish());
  },
  // 执政官：宽阔的神殿战列舰。厚实的阶梯式主舰体，舰首两道分裂的陶瓷尖锋夹着聚能长矛；两舷各两层翼甲——内层贴着舰体、托着
  // 长矛与棱镜炮座，外层是一片与内层分离的悬浮弧翼，翼尖与舰尾各挂一簇向外斜指的晶刺。宽、层叠、带晶簇，与窄长的守望者一眼分开
  archon() {
    const m = createModel();
    const spike = (x, y, a, L) => crystal(m, place([[L, 0], [0, 0.035], [-0.02, 0], [0, -0.035]], a, x, y), 0.06, 0.08);
    m.mirror((s) => {
      const Y = (P) => P.map(([x, y]) => [x, y * s]);
      for (const x of [0.2, -0.3]) m.decal(strip([[x, 0.5 * s], [x - 0.04, 0.66 * s]], 0.014), 0.03, 'crystal');
      m.layer(Y([[0.36, 0.64], [0.1, 0.8], [-0.5, 0.84], [-0.74, 0.7], [-0.42, 0.62]]), { z0: 0.04, z1: 0.12, bevel: 0.045, ridge: 0.03, top: 'ceramic', side: 'inlay' });
      inlay(m, [[0.12, 0.72 * s], [-0.48, 0.76 * s]], 0.01, 0.124);
      spike(0.36, 0.7 * s, 0.5 * s, 0.22); spike(-0.72, 0.78 * s, 2.3 * s, 0.24);
      m.layer(Y([[0.5, 0.22], [0.32, 0.5], [-0.04, 0.56], [-0.42, 0.58], [-0.62, 0.3]]), { z0: 0.03, z1: 0.14, bevel: 0.05, ridge: 0.04, top: 'ceramic', side: 'inlay' });
      inlay(m, [[0.38, 0.3 * s], [0.24, 0.48 * s], [-0.4, 0.52 * s]], 0.01, 0.145);
      m.layer(Y([[1.32, 0.08], [0.98, 0.22], [0.6, 0.27], [0.64, 0.14], [0.98, 0.1]]), { z0: 0.02, z1: 0.13, bevel: 0.04, ridge: 0.03, top: 'ceramic', side: 'inlay' });
      spike(-0.92, 0.22 * s, Math.PI - 0.3 * s, 0.22);
    });
    m.layer(sym([[0.86, 0], [0.7, 0.16], [0.2, 0.25], [-0.5, 0.28], [-0.9, 0.2], [-0.96, 0]]), { z0: 0.02, z1: 0.15, bevel: 0.05, ridge: 0.05, top: 'ceramic', side: 'inlay' });
    m.layer(sym([[0.42, 0], [0.28, 0.13], [-0.5, 0.15], [-0.62, 0]]), { z0: 0.15, z1: 0.23, bevel: 0.035, top: 'ceramic', side: 'inlay' });
    crystal(m, [[1.24, 0], [0.9, 0.06], [0.72, 0], [0.9, -0.06]], 0.08, 0.14);
    crystal(m, [[0.16, 0], [-0.1, 0.1], [-0.4, 0], [-0.1, -0.1]], 0.23, 0.26);
    spike(-0.95, 0, Math.PI, 0.26);
    for (const [x, y] of [[0.1, 0.4], [-0.2, 0.5], [-0.7, 0]]) m.mirror((s) => { if (y || s > 0) { m.layer(ngon(x, y * s, 0.09, 6), { z0: y ? 0.14 : 0.23, z1: (y ? 0.14 : 0.23) + 0.05, bevel: 0.02, top: 'ceramic', side: 'inlay' }); m.decal(ngon(x, y * s, 0.055, 6), (y ? 0.14 : 0.23) + 0.052, 'crystal'); } });
    return free(m.finish());
  },
  // 至高晶柱：一根贯穿全舰的巨型主晶柱，从舰尾的六角反应圣坛一直刺出舰首成为一柄晶矛；舰心套着一圈厚重的陶瓷「炮冠」环，
  // 主晶柱从环心穿过，环与龙骨之间是六角辐条（与主晶柱合起来正好六向），炮位全部立在冠环上；冠环在主晶柱前后断开，
  // 断口两端各一枚尖顶晶饰；环外一圈发光轨道上，六枚护冠碎晶缓缓公转（见 FX）。
  // 剪影是「一根长矛穿过一顶圆冠」，与执政官的层叠翼甲箭形完全不同，且比它长、比它亮、多一道公转的光环
  spire() {
    const m = createModel(), cx = CROWN.x, P = (a, r) => [cx + Math.cos(a) * r, Math.sin(a) * r];
    // 公转轨道：一道贴底的细光环，给碎晶一条可见的路
    m.decal(band(cx, 0, CROWN.orbit - 0.008, CROWN.orbit + 0.008, 0, Math.PI * 2, 48), 0.004, 'crystal');
    // 舰尾：六角反应圣坛，向后放射三枚晶鳍
    for (const a of [Math.PI - 0.85, Math.PI, Math.PI + 0.85]) crystal(m, place([[0.4, 0], [0.12, 0.05], [0.06, 0], [0.12, -0.05]], a, -0.86, 0), 0.04, 0.12);
    m.layer(ngon(-0.82, 0, 0.26, 6, Math.PI / 6), { z1: 0.1, bevel: 0.05, ridge: 0.03, top: 'ceramic', side: 'inlay' });
    m.layer(ngon(-0.82, 0, 0.16, 6), { z0: 0.1, z1: 0.16, bevel: 0.03, top: 'ceramic', side: 'inlay' });
    // 龙骨：细长的珍珠白舰体，托着主晶柱
    m.layer(sym([[1.14, 0], [0.86, 0.1], [0.4, 0.16], [-0.5, 0.18], [-0.7, 0.2], [-0.78, 0]]), { z0: 0.02, z1: 0.12, bevel: 0.05, ridge: 0.04, top: 'ceramic', side: 'inlay' });
    // 六角辐条：±60°、±120° 四根，与前后的主晶柱合成六向
    for (const a of [Math.PI / 3, (2 * Math.PI) / 3, -Math.PI / 3, (-2 * Math.PI) / 3]) {
      m.layer(strip([P(a, 0.14), P(a, CROWN.r0 + 0.02)], 0.05), { z0: 0.03, z1: 0.11, bevel: 0.025, ridge: 0.02, top: 'ceramic', side: 'inlay' });
      inlay(m, [P(a, 0.2), P(a, CROWN.r0 - 0.02)], 0.009, 0.135);
    }
    // 炮冠环：上下各三段厚陶瓷弧（断缝里嵌晶节），在主晶柱前后断开
    m.mirror((s) => {
      const cuts = [0.3, 1.24, 2.2, 2.86], A = (a) => a * s;
      for (let i = 0; i + 1 < cuts.length; i++) {
        const a0 = cuts[i] + (i ? 0.035 : 0), a1 = cuts[i + 1] - (i < cuts.length - 2 ? 0.035 : 0), lo = Math.min(A(a0), A(a1)), hi = Math.max(A(a0), A(a1));
        m.layer(band(cx, 0, CROWN.r0, CROWN.r1, lo, hi, 10), { z0: 0.04, z1: 0.17, bevel: 0.045, top: 'ceramic', side: 'inlay' });
        m.decal(band(cx, 0, (CROWN.r0 + CROWN.r1) / 2 - 0.01, (CROWN.r0 + CROWN.r1) / 2 + 0.01, lo + 0.05, hi - 0.05, 10), 0.172, 'crystal');
      }
      for (const a of [cuts[1], cuts[2]]) crystal(m, ngon(...P(A(a), (CROWN.r0 + CROWN.r1) / 2), 0.055, 4, A(a)), 0.1, 0.2);
      // 断口两端的尖顶晶饰：前端朝前、后端朝后，像王冠的冠尖
      const tip = (a, t) => { const [x, y] = P(A(a), (CROWN.r0 + CROWN.r1) / 2); crystal(m, [[x + Math.cos(t) * 0.22, y + Math.sin(t) * 0.22], [x + Math.cos(t + 1.57) * 0.06, y + Math.sin(t + 1.57) * 0.06], [x - Math.cos(t) * 0.04, y - Math.sin(t) * 0.04], [x + Math.cos(t - 1.57) * 0.06, y + Math.sin(t - 1.57) * 0.06]], 0.17, 0.16); };
      tip(cuts[0], 0.35 * s); tip(cuts[3], Math.PI - 0.35 * s);
    });
    // 主晶柱：五段菱面晶节，舰心那段最高最大（冠环的心），晶节之间箍着陶瓷环
    crystal(m, [[1.62, 0], [1.1, 0.07], [0.96, 0], [1.1, -0.07]], 0.12, 0.16);
    crystal(m, [[0.98, 0], [0.68, 0.1], [0.5, 0], [0.68, -0.1]], 0.12, 0.24);
    crystal(m, [[0.5, 0], [cx, 0.2], [-0.6, 0], [cx, -0.2]], 0.12, 0.44);
    crystal(m, [[-0.58, 0], [-0.72, 0.09], [-0.98, 0], [-0.72, -0.09]], 0.16, 0.2);
    for (const x of [0.98, 0.5, -0.6]) m.layer(sym([[x + 0.035, 0], [x + 0.035, 0.13], [x - 0.035, 0.13], [x - 0.035, 0]]), { z0: 0.12, z1: 0.22, bevel: 0.025, top: 'ceramic', side: 'inlay' });
    // 冠环上的六角炮座（与 hulls.js 的挂点一致；主炮从晶柱尖端发出、舰心点防坐在主晶上，不另做炮座）
    for (const [x, y] of [[0.3, 0.4], [-0.1, 0.45], [-0.2, 0.5], [0.45, 0.3], [-0.6, 0.3]]) m.mirror((s) => {
      m.layer(ngon(x, y * s, 0.085, 6), { z0: 0.17, z1: 0.21, bevel: 0.02, top: 'ceramic', side: 'inlay' });
      m.decal(ngon(x, y * s, 0.05, 6), 0.212, 'crystal');
    });
    return free(m.finish());
  },

};

export const TURRETS = {
  // 棱镜：陶瓷底座上一块三棱晶体朝前
  prism: {
    scale: 4.6, tip: 0.95,
    model() {
      const m = createModel();
      m.layer(ngon(0, 0, 0.5, 6), { z1: 0.12, bevel: 0.14, top: 'ceramic', side: 'inlay' });
      crystal(m, [[0.95, 0], [-0.15, 0.24], [-0.15, -0.24]], 0.12, 0.3, -0.2);
      return m.finish();
    },
  },
  prism_s: { scale: 3, tip: 0.9, model() { const m = createModel(); crystal(m, [[0.9, 0], [-0.3, 0.3], [-0.3, -0.3]], 0, 0.3); return m.finish(); } },
  // 点防激光：小陶瓷穹顶，前面一枚透镜
  point_laser: {
    scale: 3.4, tip: 0.6,
    model() {
      const m = createModel();
      m.shell(ngon(0, 0, 0.5, 10), { h: 0.2, round: 0.25, rings: 3, top: 'ceramic', side: 'inlay' });
      m.decal(ngon(0.32, 0, 0.12, 8), 0.22, 'crystal');
      return m.finish();
    },
  },
  // 长矛：修长的陶瓷炮身夹着一根晶棒
  lance: {
    scale: 7.5, tip: 1.6,
    model() {
      const m = createModel();
      m.layer(ngon(0, 0, 0.48, 8, Math.PI / 8), { z1: 0.12, bevel: 0.12, top: 'ceramic', side: 'inlay' });
      m.mirror((s) => m.layer(rect(-0.2, 1.4, Math.min(0.1 * s, 0.2 * s), Math.max(0.1 * s, 0.2 * s)), { z0: 0.1, z1: 0.24, bevel: 0.04, ridge: 0.04, top: 'ceramic', side: 'inlay' }));
      m.layer(sym([[1.62, 0], [1.4, 0.06], [-0.3, 0.07], [-0.35, 0]]), { z0: 0.12, z1: 0.2, bevel: 0.02, ridge: 0.08, top: 'crystal', side: 'crystal' });
      return m.finish();
    },
  },
  sun_lance: { model: null },   // 旗舰主炮从主晶柱的尖端发出
};

// 星门：一座俯视呈六角的神殿门。五段厚陶瓷门墙围成六角、只在正前方敞开（出舰口横着一道发光的门幕）；六个角上各立一座
// 六角晶塔，门口两座最高、晶尖朝前像一对门角；门内两条发光的出舰通道，中间一道陶瓷分隔脊，脊尾是一座小圣坛、脊首是防空晶座
export const STRUCTS = {
  gate() {
    const m = createModel(), P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], V = (i) => Math.PI / 6 + (i * Math.PI) / 3;
    // 六角底台：整座门立在一块贴地的六角陶瓷台上（不透出深空）
    m.layer(ngon(0, 0, 0.98, 6, Math.PI / 6), { z1: 0.03, bevel: 0.03, top: 'inlay', side: 'inlay' });
    // 门内：两条出舰通道（slots 在 y = ±0.3）与门幕
    m.mirror((s) => berthFloor(m, -0.62, 0.8, Math.min(0.1 * s, 0.5 * s), Math.max(0.1 * s, 0.5 * s)));
    m.decal(rect(0.79, 0.83, -0.46, 0.46), 0.03, 'crystal');
    // 门墙：六条边去掉正前方那条（顶点 V(0) 与 V(5) 之间），其余五条做成厚陶瓷墙，墙顶一道晶线
    for (let i = 0; i < 5; i++) {
      const a0 = V(i), a1 = V(i + 1), [x0, y0] = P(a0, 0.9), [x1, y1] = P(a1, 0.9);
      m.layer([P(a0, 1.04), P(a1, 1.04), P(a1, 0.74), P(a0, 0.74)], { z0: 0.03, z1: 0.15, bevel: 0.05, ridge: 0.03, top: 'ceramic', side: 'inlay' });
      inlay(m, [[x0 + (x1 - x0) * 0.2, y0 + (y1 - y0) * 0.2], [x0 + (x1 - x0) * 0.8, y0 + (y1 - y0) * 0.8]], 0.014, 0.185);
    }
    // 分隔脊与圣坛
    m.layer(rect(-0.62, 0.76, -0.07, 0.07), { z1: 0.1, bevel: 0.03, ridge: 0.03, top: 'ceramic', side: 'inlay' });
    m.decal(rect(-0.46, 0.66, -0.008, 0.008), 0.132, 'crystal');
    m.layer(ngon(-0.6, 0, 0.17, 6), { z1: 0.12, bevel: 0.04, top: 'ceramic', side: 'inlay' });
    m.layer(ngon(-0.6, 0, 0.11, 6, Math.PI / 6), { z0: 0.12, z1: 0.17, bevel: 0.025, top: 'ceramic', side: 'inlay' });
    crystal(m, ngon(-0.6, 0, 0.07, 6), 0.17, 0.3);
    m.layer(ngon(0.88, 0, 0.1, 6), { z0: 0.02, z1: 0.12, bevel: 0.03, top: 'ceramic', side: 'inlay' });
    m.layer(ngon(-0.9, 0, 0.1, 6), { z0: 0.08, z1: 0.16, bevel: 0.03, top: 'ceramic', side: 'inlay' });
    // 六座角塔：门口两座（V(0)、V(5)）最大，晶尖朝前斜指
    for (let i = 0; i < 6; i++) {
      const a = V(i), [x, y] = P(a, 0.9), front = i === 0 || i === 5, R = front ? 0.19 : 0.14;
      m.layer(ngon(x, y, R, 6), { z0: 0.04, z1: 0.16, bevel: 0.04, top: 'ceramic', side: 'inlay' });
      m.layer(ngon(x, y, R * 0.66, 6, Math.PI / 6), { z0: 0.16, z1: 0.21, bevel: 0.02, top: 'ceramic', side: 'inlay' });
      if (front) { const t = y < 0 ? -0.35 : 0.35; crystal(m, [[x + Math.cos(t) * 0.36, y + Math.sin(t) * 0.36], [x + Math.cos(t + 1.6) * 0.08, y + Math.sin(t + 1.6) * 0.08], [x - Math.cos(t) * 0.06, y - Math.sin(t) * 0.06], [x + Math.cos(t - 1.6) * 0.08, y + Math.sin(t - 1.6) * 0.08]], 0.21, 0.32); }
      else crystal(m, ngon(x, y, R * 0.45, 6), 0.21, 0.26);
    }
    return free(m.finish());
  },
};

// 至高晶柱的六枚护冠碎晶：沿冠环外的光轨缓缓公转，长轴顺着轨道切向。画在舰体之后，同一坐标系（半径为 1）
const shard = (() => { const m = createModel(); crystal(m, [[1.6, 0], [0, 0.7], [-1.6, 0], [0, -0.7]], 0, 0.5); return m.finish(); })();
export const FX = {
  spire(c, t, draw) {
    for (let k = 0; k < 6; k++) {
      const a = t * 0.12 + (k / 6) * Math.PI * 2;
      draw(shard, CROWN.x + Math.cos(a) * CROWN.orbit, Math.sin(a) * CROWN.orbit, 0.085, a + Math.PI / 2);
    }
  },
};
// 母星基地·晶耀圣所（随科技等级 L = 1…5 扩建：Lv1 中央圣坛与炮座，Lv2 内层阶台，Lv3 外层阶台与晶桥，Lv4 四座方尖碑，Lv5 外圈陶瓷弧与完整的星芒主晶）：一座俯视如水晶曼陀罗的神殿城。三层彼此旋转 30° 的六角阶台，每层断成六段、段间留出深空的缝，
// 缝里横着发光的晶桥；外圈四座星芒方尖碑立在放射状的陶瓷底座上，碑间悬着分段陶瓷弧，正前与正后的弧端是长矛炮座；
// 中央六角圣坛托着一簇星芒状的主晶
STRUCTS.home = (L = 5) => {
  const m = createModel(), TAU = Math.PI * 2, P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  const tier = (r0, r1, rot, z0, h, gap) => {
    for (let i = 0; i < 6; i++) {
      const a0 = rot + (i / 6) * TAU + gap, a1 = rot + ((i + 1) / 6) * TAU - gap;
      m.layer([P(a0, r1), P(a1, r1), P(a1, r0), P(a0, r0)], { z0, z1: z0 + h, bevel: 0.04, ridge: h * 0.6, top: 'ceramic', side: 'inlay' });
      const am = (a0 + a1) / 2;
      m.decal([P(am - 0.12, (r0 + r1) / 2 + 0.012), P(am + 0.12, (r0 + r1) / 2 + 0.012), P(am + 0.12, (r0 + r1) / 2 - 0.012), P(am - 0.12, (r0 + r1) / 2 - 0.012)], z0 + h + 0.004, 'crystal');
    }
  };
  if (L >= 3) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + TAU / 12; m.decal(strip([P(a, 0.3), P(a, L >= 5 ? 0.86 : 0.6)], 0.014), 0.012, 'crystal'); }
  // 外圈：分段陶瓷弧 + 方尖碑
  if (L >= 5) for (const [a0, a1] of [[0.1, 0.42], [0.62, 0.95], [1.15, 1.42], [Math.PI - 0.42, Math.PI - 0.1]]) for (const s of [1, -1]) {
    const A0 = s > 0 ? a0 : -a1, A1 = s > 0 ? a1 : -a0;
    m.layer(band(0, 0, 0.9, 0.98, A0, A1, 4), { z1: 0.07, bevel: 0.025, top: 'ceramic', side: 'inlay' });
    m.decal(band(0, 0, 0.935, 0.948, A0 + 0.04, A1 - 0.04, 4), 0.074, 'crystal');
  }
  if (L >= 4) for (const a of [Math.PI / 6, (5 * Math.PI) / 6, (7 * Math.PI) / 6, (11 * Math.PI) / 6]) {
    const [x, y] = P(a, 0.9);
    for (let k = 0; k < 4; k++) { const b = a + (k / 4) * TAU + Math.PI / 4; m.layer([P(a, 0.9).map((v, j) => v + (j ? Math.sin(b) : Math.cos(b)) * 0.15), [x + Math.cos(b + 0.5) * 0.06, y + Math.sin(b + 0.5) * 0.06], [x, y], [x + Math.cos(b - 0.5) * 0.06, y + Math.sin(b - 0.5) * 0.06]], { z1: 0.06, bevel: 0.02, top: 'ceramic', side: 'inlay' }); }
    m.layer(ngon(x, y, 0.085, 6, a), { z0: 0.03, z1: 0.1, bevel: 0.025, top: 'ceramic', side: 'inlay' });
    crystal(m, [[x + Math.cos(a) * 0.1, y + Math.sin(a) * 0.1], [x + Math.cos(a + 1.6) * 0.05, y + Math.sin(a + 1.6) * 0.05], [x - Math.cos(a) * 0.1, y - Math.sin(a) * 0.1], [x + Math.cos(a - 1.6) * 0.05, y + Math.sin(a - 1.6) * 0.05]], 0.1, 0.4);
  }
  for (const a of [0, Math.PI]) { const [x, y] = P(a, 0.85); if (L < 5) m.layer(strip([P(a, 0.4), [x, y]], 0.1), { z1: 0.07, bevel: 0.03, ridge: 0.02, top: 'ceramic', side: 'inlay' }); m.layer(ngon(x, y, 0.1, 6), { z1: 0.08, bevel: 0.03, top: 'ceramic', side: 'inlay' }); }
  if (L < 3) { m.layer(ngon(0, 0, L >= 2 ? 0.6 : 0.56, 6), { z1: 0.06, bevel: 0.05, ridge: 0.03, top: 'ceramic', side: 'inlay' }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; m.decal(strip([P(a, L >= 2 ? 0.52 : 0.3), P(a, L >= 2 ? 0.58 : 0.42)], 0.012), 0.09, 'crystal'); } }
  if (L >= 3) tier(0.56, 0.78, TAU / 12, 0.0, 0.08, 0.05);
  if (L >= 2) tier(0.34, 0.5, 0, 0.06, 0.08, 0.07);
  for (let i = 0; i < 4; i++) { const [x, y] = P((i / 4) * TAU, 0.7); if (L < 3) m.layer(strip([P((i / 4) * TAU, 0.24), [x, y]], 0.095), { z1: 0.07, bevel: 0.03, ridge: 0.02, top: 'ceramic', side: 'inlay' }); m.layer(ngon(x, y, 0.085, 6), { z0: L >= 3 ? 0.06 : 0.03, z1: 0.12, bevel: 0.02, top: 'ceramic', side: 'inlay' }); m.decal(ngon(x, y, 0.05, 6), 0.122, 'crystal'); }
  m.layer(ngon(0, 0, 0.28, 6, TAU / 12), { z0: 0.12, z1: 0.2, bevel: 0.05, ridge: 0.04, top: 'ceramic', side: 'inlay' });
  for (let i = 0; i < 3; i++) { const [x, y] = P((i / 3) * TAU, 0.5); m.layer(ngon(x, y, 0.06, 6), { z0: 0.12, z1: 0.17, bevel: 0.015, top: 'ceramic', side: 'inlay' }); }
  for (let i = 0; i < (L >= 5 ? 6 : L >= 3 ? 3 : 0); i++) {
    const a = (i / 6) * TAU * (L >= 5 ? 1 : 2), R = i % 2 ? 0.26 : 0.34;
    crystal(m, [[Math.cos(a) * R, Math.sin(a) * R], P(a + 0.5, 0.08), [0, 0], P(a - 0.5, 0.08)], 0.2, 0.18 + (i % 2) * 0.04, -Math.cos(a) * R * 0.4, -Math.sin(a) * R * 0.4);
  }
  crystal(m, ngon(0, 0, 0.08 + 0.01 * L, 6), 0.2, 0.3 + 0.08 * L);
  return free(m.finish());
};
// 引擎：光子推进器，喷口位置（同 helios.js 的格式）
const pair = (x, y, s) => [[x, y, s], [x, -y, s]];
export const ENGINES = {
  wisp: pair(-0.6, 0.12, 0.2),
  sentinel: pair(-0.92, 0.12, 0.2),
  templar: pair(-0.86, 0.2, 0.22),
  archon: pair(-0.96, 0.12, 0.2),
  spire: pair(-1.04, 0.13, 0.22),
};

// ── 节点站（占领后换成本家造型）：辉晶的据点像神殿，晶体悬浮在陶瓷托架上 ──
const TAU3 = Math.PI * 2;
export const NODES = {
  // 中继站 → 共鸣方尖碑：六角台座上一根高耸的主晶，外围三段悬浮的陶瓷弧，弧端各一颗小晶
  relay() {
    const m = createModel();
    for (let i = 0; i < 3; i++) {
      const a0 = (i / 3) * TAU3 + 0.25, a1 = a0 + 1.45;
      m.layer(band(0, 0, 0.66, 0.84, a0, a1, 8), { z0: 0.08, z1: 0.13, bevel: 0.03, top: 'ceramic', side: 'inlay' });
      const mid = (a0 + a1) / 2;
      inlay(m, [0, 1, 2, 3, 4].map((k) => { const a = a0 + 0.12 + ((a1 - a0 - 0.24) * k) / 4; return [Math.cos(a) * 0.75, Math.sin(a) * 0.75]; }), 0.008, 0.135);
      for (const a of [a0 + 0.06, a1 - 0.06]) crystal(m, ngon(Math.cos(a) * 0.75, Math.sin(a) * 0.75, 0.05, 4, a), 0.13, 0.12);
      crystal(m, ngon(Math.cos(mid + 1.05) * 0.5, Math.sin(mid + 1.05) * 0.5, 0.045, 4, mid), 0.12, 0.1);
    }
    m.layer(ngon(0, 0, 0.32, 6), { z1: 0.07, bevel: 0.05, top: 'ceramic', side: 'inlay' });
    m.layer(ngon(0, 0, 0.22, 6, TAU3 / 12), { z0: 0.07, z1: 0.12, bevel: 0.03, top: 'ceramic', side: 'inlay' });
    crystal(m, ngon(0, 0, 0.15, 6), 0.12, 0.9);
    return free(m.finish());
  },
  // 锻炉 → 晶体培育坛：两层收进的六角陶瓷祭坛，坛顶一簇高耸的晶簇（一颗主晶、四周斜长的副晶）；外圈六座六角晶座围成一圈，
  // 晶座之间、晶座与祭坛之间连着发光的导能线；朝前一侧伸出一道陶瓷出料槽，槽口夹着一枚晶矛
  forge() {
    const m = createModel();
    const R = 0.74, pods = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * TAU3 + TAU3 / 12; return [Math.cos(a) * R, Math.sin(a) * R, a]; });
    pods.forEach(([x, y], i) => { const [x1, y1] = pods[(i + 1) % 6]; m.decal(strip([[x, y], [x1, y1]], 0.012), 0.02, 'crystal'); m.decal(strip([[x * 0.5, y * 0.5], [x, y]], 0.014), 0.02, 'crystal'); });
    m.layer(sym([[0.98, 0.05], [0.94, 0.12], [0.4, 0.13], [0.4, 0.05]]), { z1: 0.09, bevel: 0.025, top: 'ceramic', side: 'inlay' });
    crystal(m, [[0.92, 0], [0.6, 0.05], [0.46, 0], [0.6, -0.05]], 0.03, 0.1);
    m.layer(ngon(0, 0, 0.56, 6, TAU3 / 12), { z1: 0.08, bevel: 0.06, ridge: 0.03, top: 'ceramic', side: 'inlay' });
    m.layer(ngon(0, 0, 0.36, 6), { z0: 0.08, z1: 0.15, bevel: 0.04, top: 'ceramic', side: 'inlay' });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU3; inlay(m, [[Math.cos(a) * 0.2, Math.sin(a) * 0.2], [Math.cos(a) * 0.46, Math.sin(a) * 0.46]], 0.01, 0.16); }
    for (const [x, y, a] of pods) {
      m.layer(ngon(x, y, 0.19, 6, a), { z1: 0.1, bevel: 0.05, ridge: 0.02, top: 'ceramic', side: 'inlay' });
      crystal(m, ngon(x, y, 0.11, 6, a), 0.1, 0.2);
    }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU3 + 0.3; crystal(m, ngon(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.08, 5, a), 0.15, 0.24, Math.cos(a) * 0.08, Math.sin(a) * 0.08); }
    crystal(m, ngon(0, 0, 0.14, 6), 0.15, 0.55);
    return free(m.finish());
  },
  // 维修坞 → 复原透镜：三瓣莲台式的聚光仪。三片宽厚的陶瓷花瓣 120° 向心环抱，内凹侧一列晶槽朝中心聚光，
  // 瓣与瓣之间由三段悬浮的陶瓷细弧连成完整的圆阵；中央悬着一颗体量扎实的六角主透镜
  repair() {
    const m = createModel();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU3 + TAU3 / 6;
      m.layer(band(0, 0, 0.7, 0.79, a - 0.62, a + 0.62, 8), { z0: 0.04, z1: 0.09, bevel: 0.02, top: 'ceramic', side: 'inlay' });
      m.decal(band(0, 0, 0.738, 0.752, a - 0.55, a + 0.55, 8), 0.095, 'crystal');
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU3, c = Math.cos(a), sn = Math.sin(a);
      m.layer(place(sym([[1.0, 0], [0.94, 0.2], [0.72, 0.34], [0.42, 0.27], [0.3, 0.1], [0.3, 0]]), a), { z0: 0.02, z1: 0.14, bevel: 0.06, ridge: 0.04, top: 'ceramic', side: 'inlay' });
      for (const k of [1, -1]) inlay(m, place([[0.88, 0.18 * k], [0.7, 0.28 * k], [0.46, 0.22 * k]], a), 0.01, 0.15);
      for (const [d, r, h] of [[0.42, 0.055, 0.14], [0.6, 0.05, 0.11], [0.78, 0.04, 0.08]]) crystal(m, ngon(c * d, sn * d, r, 4, a), 0.17, h, -c * 0.03, -sn * 0.03);
      m.decal(strip([[c * 0.36, sn * 0.36], [c * 0.2, sn * 0.2]], [0.022, 0.008]), 0.2, 'crystal');
    }
    m.layer(ngon(0, 0, 0.25, 6), { z0: 0.02, z1: 0.09, bevel: 0.04, top: 'ceramic', side: 'inlay' });
    m.gem(ngon(0, 0, 0.2, 6, TAU3 / 12), [0, 0, 0.42], { z0: 0.1 });
    return free(m.finish());
  },
};

// 船台的共用零件：尾部一座阶梯式六角圣殿（三层收进的六角台、放射状的晶刺、顶上一颗主晶）；一道沿 x 轴的厚陶瓷侧墙，墙上若干
// 六角墩、墙端朝前的晶刺；一块贴地的船台底板（浅浅的六角格嵌线，留空给正在装配的舰船）
const sanctum = (m, cx, cy, R, spokes = 8) => {
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * TAU3 + TAU3 / spokes / 2, c = Math.cos(a), sn = Math.sin(a);
    if (c > 0.6) continue;   // 朝前的一侧接船台，不长晶刺
    m.layer(place(rect(R * 0.7, R * 1.28, -0.035, 0.035), a, cx, cy), { z1: 0.08, bevel: 0.02, ridge: 0.02, top: 'ceramic', side: 'inlay' });
    crystal(m, place([[R * 1.5, 0], [R * 1.26, 0.04], [R * 1.2, 0], [R * 1.26, -0.04]], a, cx, cy), 0.06, 0.12);
  }
  m.layer(ngon(cx, cy, R, 6, TAU3 / 12), { z1: 0.08, bevel: 0.04, ridge: 0.03, top: 'ceramic', side: 'inlay' });
  m.layer(ngon(cx, cy, R * 0.7, 6), { z0: 0.08, z1: 0.15, bevel: 0.035, top: 'ceramic', side: 'inlay' });
  m.layer(ngon(cx, cy, R * 0.45, 6, TAU3 / 12), { z0: 0.15, z1: 0.21, bevel: 0.025, top: 'ceramic', side: 'inlay' });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU3; inlay(m, [[cx + Math.cos(a) * R * 0.5, cy + Math.sin(a) * R * 0.5], [cx + Math.cos(a) * R * 0.88, cy + Math.sin(a) * R * 0.88]], 0.008, 0.11); }
  crystal(m, ngon(cx, cy, R * 0.26, 6), 0.21, 0.32);
};
const wall = (m, x0, x1, y, w, piers, tip = true) => {
  m.layer(rect(x0, x1, y - w, y + w), { z1: 0.11, bevel: w * 0.4, ridge: 0.03, top: 'ceramic', side: 'inlay' });
  m.decal(rect(x0 + 0.06, x1 - 0.06, y - 0.008, y + 0.008), 0.132, 'crystal');
  for (const x of piers) { m.layer(ngon(x, y, w * 1.55, 6), { z0: 0.04, z1: 0.14, bevel: 0.03, top: 'ceramic', side: 'inlay' }); m.decal(ngon(x, y, w * 0.8, 6), 0.142, 'crystal'); }
  if (tip) crystal(m, [[x1 + 0.2, y], [x1, y + w * 0.7], [x1 - 0.04, y], [x1, y - w * 0.7]], 0.04, 0.12);
};
const berthFloor = (m, x0, x1, y0, y1) => {
  m.layer(rect(x0, x1, y0, y1), { z1: 0.02, bevel: 0.02, top: 'inlay', side: 'inlay' });
  for (const t of [0.25, 0.5, 0.75]) m.decal(rect(x0 + (x1 - x0) * t - 0.006, x0 + (x1 - x0) * t + 0.006, y0 + 0.04, y1 - 0.04), 0.022, 'crystal');
};
// 前沿船台（一条船台在中心）→ 晶殿船台：尾部一座阶梯式六角圣殿，两道厚陶瓷侧墙从圣殿两肩伸向前方、夹住中间的船台，墙端各一根前指的晶刺；
// 船台口正中一座小晶座（防空炮位）
STRUCTS.dock = () => {
  const m = createModel();
  berthFloor(m, -0.56, 0.78, -0.4, 0.4);
  m.mirror((s) => {
    wall(m, -0.66, 0.86, 0.53 * s, 0.11, [0.22, -0.34]);
    m.layer([[-0.56, 0.4 * s], [-0.42, 0.66 * s], [-0.8, 0.66 * s], [-0.9, 0.34 * s]], { z1: 0.12, bevel: 0.04, ridge: 0.02, top: 'ceramic', side: 'inlay' });
  });
  sanctum(m, -0.86, 0, 0.3);
  m.layer(ngon(0.8, 0, 0.09, 6), { z0: 0.02, z1: 0.1, bevel: 0.025, top: 'ceramic', side: 'inlay' });
  return free(m.finish());
};
// 中央星港（两条船台）→ 圣殿星港：同一套语言放大一档。尾部一座更大的阶梯圣殿，三道厚陶瓷长墙（两道外墙、一道中墙）向前伸出，
// 夹出两条船台；中墙正中立一座主晶塔，墙端都是前指的晶刺；中墙前后两端各一座晶座（防空炮位）
STRUCTS.starport = () => {
  const m = createModel();
  m.mirror((s) => {
    berthFloor(m, -0.5, 0.78, 0.17 * s, 0.63 * s);
    wall(m, -0.66, 0.92, 0.76 * s, 0.1, [0.42, -0.12]);
    m.layer([[-0.5, 0.2 * s], [-0.4, 0.86 * s], [-0.8, 0.86 * s], [-0.96, 0.3 * s]], { z1: 0.12, bevel: 0.04, ridge: 0.02, top: 'ceramic', side: 'inlay' });
  });
  wall(m, -0.62, 0.72, 0, 0.1, [], true);
  m.layer(ngon(0.15, 0, 0.12, 6), { z0: 0.04, z1: 0.16, bevel: 0.03, top: 'ceramic', side: 'inlay' });
  crystal(m, ngon(0.15, 0, 0.08, 6), 0.16, 0.3);
  m.layer(ngon(0.8, 0, 0.09, 6), { z0: 0.04, z1: 0.14, bevel: 0.025, top: 'ceramic', side: 'inlay' });
  sanctum(m, -0.86, 0, 0.36, 10);
  m.layer(ngon(-0.8, 0, 0.08, 6), { z0: 0.21, z1: 0.24, bevel: 0.015, top: 'ceramic', side: 'inlay' });
  return free(m.finish());
};
// ── 防御平台 / 棱镜塔 / 聚光圣塔：按炮座现生成（pads、o 见 models/index.js 的 padsOf / fortOf）──
// 悬浮神坛：六角主台上立一根主晶，每个炮座是一块独立的陶瓷基座；炮台与要塞的基座之间只连着发光的嵌线，同一圈的基座之间悬着陶瓷弧段；
// 平台要整体移动，基座之间改用陶瓷桥连成一体
export const FORTS = {
  fort(pads, o) {
    const m = createModel(), plat = o.kind === 'platform', big = o.kind === 'citadel';
    const D = big ? 0.36 : plat ? 0.16 + 0.05 * o.lvl : 0.28;
    const groups = new Map();
    for (const p of pads) if (p.d > D + 0.12) { const k = Math.round(p.d * 10); groups.set(k, [...(groups.get(k) || []), p]); }
    for (const g of groups.values()) {
      if (g.length < 3 || plat) continue;
      g.sort((a, b) => a.a - b.a);
      g.forEach((p, i) => {
        const q = g[(i + 1) % g.length], d = (p.d + q.d) / 2, a0 = p.a + (p.r + 0.05) / d, a1 = q.a + (q.a <= p.a ? TAU3 : 0) - (q.r + 0.05) / d;
        if (a1 - a0 < 0.15) return;
        m.layer(band(0, 0, d - 0.04, d + 0.04, a0, a1, 8), { z0: 0.03, z1: 0.07, bevel: 0.02, top: 'ceramic', side: 'inlay' });
        m.decal(band(0, 0, d - 0.008, d + 0.008, a0 + 0.04, a1 - 0.04, 8), 0.072, 'inlay');
        const mid = (a0 + a1) / 2;
        crystal(m, ngon(Math.cos(mid) * d, Math.sin(mid) * d, 0.035, 4, mid), 0.07, 0.1);
      });
    }
    if (plat) {   // 平台：整块实心的六角护盾台（外圈一道厚陶瓷边框、内层收进的六角台），炮座嵌在台面上；等级越高越大、层越多
      const R = Math.max(...pads.map((p) => p.d + p.r)) + 0.08, H = (r, rot = TAU3 / 12) => ngon(0, 0, r, 6, rot);
      m.layer(H(R * 0.9), { z1: 0.05, bevel: 0.04, top: 'ceramic', side: 'inlay' });
      for (let i = 0; i < 6; i++) {   // 分段的厚陶瓷边框，段间留缝透出底台
        const a0 = TAU3 / 12 + (i / 6) * TAU3, a1 = a0 + TAU3 / 6, g = 0.06, P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
        const k = (a) => 1 / Math.cos(Math.abs(((a - TAU3 / 12) % (TAU3 / 6) + TAU3 / 6) % (TAU3 / 6) - TAU3 / 12));
        m.layer([P(a0 + g, R * k(a0 + g) * Math.cos(TAU3 / 12)), P(a1 - g, R * k(a1 - g) * Math.cos(TAU3 / 12)), P(a1 - g, R * 0.8 * k(a1 - g) * Math.cos(TAU3 / 12)), P(a0 + g, R * 0.8 * k(a0 + g) * Math.cos(TAU3 / 12))], { z0: 0.03, z1: 0.1, bevel: 0.03, ridge: 0.02, top: 'ceramic', side: 'inlay' });
        if (o.lvl >= 3) crystal(m, ngon(...P(a0, R * 0.94), 0.05, 4, a0), 0.06, 0.12);
      }
      inlay(m, [...H(R * 0.76), H(R * 0.76)[0]], 0.008, 0.052);
      if (o.lvl >= 2) m.layer(H(R * 0.52, 0), { z0: 0.05, z1: 0.11, bevel: 0.04, top: 'ceramic', side: 'inlay' });
    } else for (const p of pads) {
      if (p.d < D) continue;
      const P0 = [Math.cos(p.a) * D * 0.85, Math.sin(p.a) * D * 0.85], P1 = [p.x - Math.cos(p.a) * p.r, p.y - Math.sin(p.a) * p.r];
      m.decal(strip([P0, P1], 0.01), 0.012, 'inlay');
    }
    m.layer(ngon(0, 0, D, 6), { z1: 0.07, bevel: 0.04, top: 'ceramic', side: 'inlay' });
    m.layer(ngon(0, 0, D * 0.72, 6, TAU3 / 12), { z0: 0.07, z1: 0.13, bevel: 0.03, top: 'ceramic', side: 'inlay' });
    if (!pads.some((p) => p.d < D * 0.6)) crystal(m, ngon(0, 0, D * 0.42, 6), 0.13, big ? 0.95 : plat ? 0.4 : 0.7);
    for (const p of pads) {
      const z0 = p.d < D * 0.8 ? 0.13 : plat ? 0.06 : 0.02;
      m.layer(ngon(p.x, p.y, p.r * 1.12, 6, p.a), { z0, z1: z0 + 0.06, bevel: p.r * 0.25, top: 'ceramic', side: 'inlay' });
      m.decal(ngon(p.x, p.y, p.r * 0.78, 6, p.a), z0 + 0.062, 'inlay');
      m.decal(ngon(p.x, p.y, p.r * 0.66, 6, p.a), z0 + 0.064, 'ceramic');
    }
    return free(m.finish());
  },
};

// Lv6 终极武器·棱光裁决：六角陶瓷台上，中央阶台托着一枚三棱主晶（上叠一枚倒转的小三棱），外圈六座聚焦晶塔的晶尖都朝主晶内倾，
// 台面六道放射嵌线把光引向中心。剪影是「六角星座围着一枚大三棱晶」
STRUCTS.prism_array = () => {
  const m = createModel(), P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  m.layer(ngon(0, 0, 0.96, 6, Math.PI / 6), { z1: 0.05, bevel: 0.04, top: 'ceramic', side: 'inlay' });
  m.layer(ngon(0, 0, 0.62, 6), { z0: 0.05, z1: 0.12, bevel: 0.04, ridge: 0.02, top: 'ceramic', side: 'inlay' });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; inlay(m, [P(a, 0.3), P(a, 0.9)], 0.012, 0.125); }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6, [x, y] = P(a, 0.78);
    m.layer(ngon(x, y, 0.12, 6), { z0: 0.05, z1: 0.14, bevel: 0.03, top: 'ceramic', side: 'inlay' });
    crystal(m, ngon(x, y, 0.07, 4, a), 0.14, 0.2, -Math.cos(a) * 0.08, -Math.sin(a) * 0.08);
  }
  m.layer(ngon(0, 0, 0.36, 6, Math.PI / 6), { z0: 0.12, z1: 0.18, bevel: 0.03, top: 'ceramic', side: 'inlay' });
  crystal(m, ngon(0, 0, 0.3, 3, 0), 0.18, 0.55);
  crystal(m, ngon(0, 0, 0.16, 3, Math.PI), 0.36, 0.3);
  return free(m.finish());
};
