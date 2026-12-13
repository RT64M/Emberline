// 不属于任何势力的模型：无主的节点站、小行星。（防御平台、哨戒炮台、星域要塞各家自己做，见各势力文件的 FORTS）
import { createModel, ngon, rect, place, strip, band, lumpy, free } from './build.js';

const TAU = Math.PI * 2;
const bx = (x0, x1, ya, yb) => rect(Math.min(x0, x1), Math.max(x0, x1), Math.min(ya, yb), Math.max(ya, yb));

// ── 中立节点站：节点无主时画在中心的废弃前代设施（占领后换成占领方的造型，见各势力文件的 NODES）──
// 不照节点图标（菱形 / 六角 / 十字）的几何形状做：图标只是地图符号，站点按用途做
const rockish = (m, poly, z0, h) => m.shell(poly, { z0, h, round: h * 1.2, rings: 2, top: 'rock', side: 'rock2' });
export const NEUTRAL_NODES = {
  // 中继站 → 废弃信标：一座被遗弃的深空信标阵。一块小岩锚上架着三角桁架平台，平台一端立着一面大碟形天线（碟面朝上微斜、
  // 馈源支架还在），另一端伸出一条长吊杆挂着两翼太阳能板（一翼断掉半截）；平台和碟沿上几盏还亮着的信标灯。剪影是「大圆碟 + 长杆 + 板翼」
  relay: free((() => {
    const m = createModel();
    rockish(m, lumpy(-0.34, 0.3, 10, 0.24, 0.32, 2.4, 0.7), 0, 0.12);
    // 太阳能板吊杆（朝左后方伸出），两翼板：上翼完整、下翼断半截
    m.layer(strip([[-0.1, 0.0], [-0.92, -0.22]], 0.03), { z0: 0.1, z1: 0.14, bevel: 0.01, top: 'hull', side: 'dark' });
    for (const [t, y0, y1] of [[0.0, 0.04, 0.3], [0.0, -0.04, -0.3], [1.0, 0.04, 0.3], [1.0, -0.04, -0.16]]) {
      const x = -0.42 - t * 0.3, yc = -0.09 - t * 0.08, Y0 = yc + Math.min(y0, y1), Y1 = yc + Math.max(y0, y1);
      m.layer(place(bx(-0.12, 0.12, Y0 - yc, Y1 - yc), -0.27, x, yc), { z0: 0.1, z1: 0.13, bevel: 0.012, top: 'glass', side: 'dark' });
      for (const k of [-0.04, 0.04]) m.decal(place(bx(k - 0.005, k + 0.005, Y0 - yc + 0.02, Y1 - yc - 0.02), -0.27, x, yc), 0.132, 'dark');
    }
    // 三角桁架平台
    const tri = [[0.18, -0.36], [0.18, 0.36], [-0.3, 0]];
    m.layer(tri, { z0: 0.08, z1: 0.14, bevel: 0.05, top: 'deck', side: 'plate' });
    for (let i = 0; i < 3; i++) { const [a, b] = [tri[i], tri[(i + 1) % 3]]; m.layer(strip([a, b], 0.03), { z0: 0.14, z1: 0.18, bevel: 0.01, top: 'hull', side: 'dark' }); m.decal(ngon(...a, 0.03, 6), 0.19, 'lamp'); }
    // 大碟形天线
    m.layer(strip([[0.05, 0.0], [0.36, 0.0]], 0.04), { z0: 0.14, z1: 0.2, bevel: 0.012, top: 'plate', side: 'dark' });
    m.layer(ngon(0.5, 0.02, 0.44, 16, 0.2, 0.86), { z0: 0.16, z1: 0.24, bevel: 0.05, top: 'hull', side: 'plate' });
    m.decal(ngon(0.5, 0.02, 0.34, 16, 0.2, 0.84), 0.245, 'plate');
    m.decal(ngon(0.5, 0.02, 0.24, 16, 0.2, 0.84), 0.247, 'deck');
    m.decal(ngon(0.5, 0.02, 0.1, 12, 0.2, 0.84), 0.249, 'dark');
    for (const a of [0.6, 2.7, 4.6]) m.layer(strip([[0.5 + Math.cos(a) * 0.32, 0.02 + Math.sin(a) * 0.27], [0.5, 0.02]], 0.014), { z0: 0.25, z1: 0.28, bevel: 0.005, top: 'hull', side: 'dark' });
    m.layer(ngon(0.5, 0.02, 0.05, 8), { z0: 0.27, z1: 0.32, bevel: 0.015, top: 'deck', side: 'dark' });
    m.decal(ngon(0.5, 0.02, 0.025, 6), 0.325, 'lamp');
    for (const a of [1.2, 3.4, 5.4]) m.decal(ngon(0.5 + Math.cos(a) * 0.4, 0.02 + Math.sin(a) * 0.34, 0.024, 6), 0.246, 'lamp');
    return m.finish();
  })()),
  // 锻炉 → 小行星采矿钻台：一块带发光矿脉的矿石只占一半，另一半是采矿平台——方形钻塔骨架（四根立柱、交叉斜撑）骑在矿石边上，
  // 钻杆插进岩体，钻孔一圈炽热；一条长长的传送带悬臂从平台伸出去，带上一斗斗矿石，末端一座料斗。剪影是「岩块 + 方塔 + 长悬臂」
  forge: free((() => {
    const m = createModel();
    rockish(m, lumpy(-0.36, 0.04, 12, 0.5, 0.62, 1.9, 0.2), 0, 0.2);
    for (const pts of [[[-0.72, -0.2], [-0.5, -0.06], [-0.42, 0.16]], [[-0.62, 0.36], [-0.4, 0.3], [-0.22, 0.42]], [[-0.5, -0.42], [-0.3, -0.36]]]) m.decal(strip(pts, 0.022), 0.205, 'core');
    // 传送带悬臂：从平台朝右前方伸出，带上一斗斗矿石，末端料斗
    m.layer(strip([[0.24, -0.1], [0.96, -0.44]], 0.07), { z0: 0.12, z1: 0.17, bevel: 0.02, top: 'dark', side: 'plate' });
    for (let i = 0; i < 5; i++) { const t = 0.14 + i * 0.16, x = 0.24 + (0.96 - 0.24) * t, y = -0.1 + (-0.44 + 0.1) * t; m.layer(place(bx(-0.04, 0.04, -0.045, 0.045), -0.44, x, y), { z0: 0.17, z1: 0.21, bevel: 0.012, top: 'rock', side: 'dark' }); }
    m.mirror((s) => m.layer(strip([[0.24, -0.1 + 0.09 * s], [0.9, -0.42 + 0.09 * s]].map(([x, y]) => [x, y]), 0.014), { z0: 0.16, z1: 0.2, bevel: 0.005, top: 'paint', side: 'dark' }));
    m.layer(place(bx(-0.14, 0.14, -0.14, 0.14), -0.44, 0.96, -0.46), { z0: 0.1, z1: 0.24, bevel: 0.06, top: 'plate', side: 'dark' });
    m.decal(place(bx(-0.06, 0.06, -0.06, 0.06), -0.44, 0.96, -0.46), 0.245, 'rock');
    // 平台与钻塔
    m.layer(bx(-0.2, 0.44, -0.3, 0.3), { z0: 0.1, z1: 0.18, bevel: 0.04, top: 'deck', side: 'plate' });
    m.decal(ngon(-0.06, 0, 0.13, 10), 0.185, 'core');
    m.decal(ngon(-0.06, 0, 0.08, 10), 0.187, 'dark');
    for (const [x, y] of [[-0.2, -0.22], [0.08, -0.22], [-0.2, 0.22], [0.08, 0.22]]) { m.box(x - 0.045, x + 0.045, y - 0.045, y + 0.045, { z0: 0.18, z1: 0.4, bevel: 0.015, top: 'hull', side: 'dark' }); m.decal(ngon(x, y, 0.018, 6), 0.405, 'lamp'); }
    for (const [a, b] of [[[-0.2, -0.22], [0.08, 0.22]], [[-0.2, 0.22], [0.08, -0.22]], [[-0.2, -0.22], [0.08, -0.22]], [[-0.2, 0.22], [0.08, 0.22]], [[-0.2, -0.22], [-0.2, 0.22]], [[0.08, -0.22], [0.08, 0.22]]]) m.layer(strip([a, b], 0.018), { z0: 0.36, z1: 0.39, bevel: 0.006, top: 'plate', side: 'dark' });
    m.dome(-0.06, 0, 0.09, { n: 8, z0: 0.39, z1: 0.46, k: 0.45, top: 'hull' });
    m.box(0.22, 0.42, 0.06, 0.26, { z0: 0.18, z1: 0.28, bevel: 0.03, top: 'hull', side: 'plate' });
    m.decal(bx(0.39, 0.41, 0.1, 0.22), 0.285, 'glass');
    m.decal(bx(-0.18, 0.42, -0.29, -0.26), 0.185, 'paint');
    return m.finish();
  })()),
  // 维修坞 → 残破的服务环：断成几截的维修环，中间一块起降坪，只剩一条吊臂还连着
  repair: free((() => {
    const m = createModel();
    for (const [a0, a1] of [[0.2, 1.5], [1.85, 2.9], [3.3, 4.6], [5.0, 5.9]]) {
      m.layer(band(0, 0, 0.72, 0.92, a0, a1, 6), { z1: 0.09, bevel: 0.03, top: 'plate', side: 'dark' });
      m.decal(band(0, 0, 0.8, 0.84, a0 + 0.05, a1 - 0.05, 6), 0.095, 'dark');
    }
    m.layer(ngon(0, 0, 0.36, 10), { z1: 0.06, bevel: 0.04, top: 'deck', side: 'plate' });
    m.decal(ngon(0, 0, 0.26, 10), 0.065, 'dark');
    m.decal(ngon(0, 0, 0.22, 10), 0.067, 'deck');
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; m.decal(place(bx(-0.025, 0.025, -0.06, 0.06), a, Math.cos(a) * 0.29, Math.sin(a) * 0.29), 0.07, 'paint'); }
    m.layer(strip([[0.3, 0.12], [0.62, 0.4], [0.8, 0.42]], 0.035), { z0: 0.1, z1: 0.15, bevel: 0.012, top: 'plate', side: 'dark' });
    m.decal(ngon(0.8, 0.42, 0.03, 6), 0.16, 'lamp');
    return m.finish();
  })()),
};

// ── 小行星：按种子生成一块不规则的石头（与 renderer.js 的 rockPath 同一套随机数，轮廓一致）──
export function asteroidModel(seed) {
  let s = seed || 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const n = 9 + Math.floor(rnd() * 5), poly = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = 0.72 + rnd() * 0.3; poly.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const m = createModel();
  m.shell(poly, { h: 0.45, round: 0.42, rings: 3, top: 'rock', side: 'rock' });
  for (let k = 0; k < 5; k++) {
    const a = rnd() * TAU, d = rnd() * 0.49, r = 0.08 + rnd() * 0.1;
    const x=Math.cos(a)*d,y=Math.sin(a)*d;
    m.layer(lumpy(x,y,7,r*.76,r*1.1,2.1,a),{z0:.44,z1:.38,bevel:r*.31,top:'basalt',side:'rock2'});
    m.decal(band(x,y,r*.89,r,1.58,3.8,4),.46,k===1 && seed%3===0?'ore':'rock');
    if(k<3)m.gem(ngon(x+r*.16,y,r*.38,5,a),[x+r*.08,y-.04,.47],{z0:.38,mat:'rock2'});
  }
  return m.finish();
}
