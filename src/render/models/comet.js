// 彗核的 3D 模型：一团多面的冰晶，不是小行星的石块。中间一颗大晶簇，周围几根斜出的冰棱，晶面之间嵌着发亮的冰缝。
// 坐标系同 build.js：半径约 1，x 轴朝航向。
import { createModel, ngon, place } from './build.js';

const TAU = Math.PI * 2;

export function cometModel(seed) {
  let s = seed || 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const m = createModel();
  // 底座：不规则的八边形，晶面收到偏前的一个尖顶，迎着航向那一面更陡
  const base = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * TAU + 0.2, r = 0.78 + rnd() * 0.18; return [Math.cos(a) * r, Math.sin(a) * r * 0.9]; });
  m.gem(base, [0.18, 0, 0.75], { mat: 'ice' });
  // 冰棱：从晶簇边上斜着长出的几根小尖晶
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU + rnd() * 0.6, d = 0.55 + rnd() * 0.2, r = 0.2 + rnd() * 0.1;
    const cx = Math.cos(a) * d, cy = Math.sin(a) * d * 0.9;
    m.gem(place(ngon(0, 0, r, 5, rnd()), 0, cx, cy), [cx + Math.cos(a) * r * 1.3, cy + Math.sin(a) * r * 1.3, 0.5 + rnd() * 0.2], { z0: 0.25, mat: k % 2 ? 'ice2' : 'ice' });
  }
  for(let i=0;i<6;i++) {
    const a=TAU*i/6+seed*.1,x=.47*Math.cos(a),y=.48*Math.sin(a);
    m.gem(place([[.34,0],[0,.115],[-.18,0],[0,-.115]],a,x,y),[x,y,.81],{z0:.38,mat:i%2?'opal':'ice2'});
  }
  // 冰缝：嵌在晶面上的几道亮线，像冰壳下透出的光
  for (let k = 0; k < 3; k++) {
    const a = rnd() * TAU, x = Math.cos(a) * 0.3, y = Math.sin(a) * 0.3, b = a + Math.PI / 2;
    const L = 0.22 + rnd() * 0.12, w = 0.035;
    m.decal([[x - Math.cos(a) * L - Math.cos(b) * w, y - Math.sin(a) * L - Math.sin(b) * w], [x + Math.cos(a) * L - Math.cos(b) * w, y + Math.sin(a) * L - Math.sin(b) * w], [x + Math.cos(a) * L + Math.cos(b) * w, y + Math.sin(a) * L + Math.sin(b) * w], [x - Math.cos(a) * L + Math.cos(b) * w, y - Math.sin(a) * L + Math.sin(b) * w]], 0.62, 'iceGlow');
  }
  return m.finish();
}
