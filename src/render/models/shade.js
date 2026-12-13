// 3D 舰体的光照：一盏固定在画面左上方的平行光 + 环境光 + 高光，背光面补一点势力色的轮廓光。
// 材质注册表在 MATERIALS：albedo(势力色 rgb) → 反照率；emit 为真的不受光照（灯、尾焰口）；glow 是额外的自发光比例。新材质在这里加一项。
// 结果按「模型 × 势力色 × 朝向（量化成 ROT_STEPS 档）」缓存，一帧里同型同向的舰只算一次。

const ROT_STEPS = 128;
const TAU = Math.PI * 2;

// 光源方向（指向光源；画面 y 朝下，所以 -y 是画面上方）与半程向量
const L = norm([-0.55, -0.65, 0.78]);
const H = norm([L[0], L[1], L[2] + 1]);
function norm(v) { const k = 1 / Math.hypot(...v); return v.map((x) => x * k); }

export const LIGHT = { ambient: 0.225, diffuse: 1.02, spec: 0.53, shine: 27, rim: 0.57 };

const tint = (c, k, base) => base.map((b, i) => b + (c[i] - b) * k);
export const MATERIALS = {
  gold: { albedo: () => [235,181,99], spec:1.55, glow:.16 },
  copper: { albedo: c => tint(c,.25,[186,105,66]), spec:1.45 },
  opal: { albedo: c => tint(c,.56,[162,183,255]), spec:1.35, glow:.19 },
  pearl: { albedo: c => tint(c,.43,[102,52,115]), spec:1.7 },
  basalt: { albedo: () => [53,49,60], spec:.22 },
  ore: { albedo: () => [158,119,90], spec:1.2 },
  hull: { albedo: (c) => tint(c, 0.16, [169, 177, 194]), spec: 1 },       // 主装甲：暖灰钢
  plate: { albedo: (c) => tint(c, 0.06, [84, 98, 125]), spec: 0.8 },     // 侧裙 / 倒角：深一档的钢
  deck: { albedo: (c) => tint(c, 0.08, [97, 112, 137]), spec: 0.6 },       // 甲板
  dark: { albedo: () => [23, 30, 43], spec: 0.3 },                         // 格栅、凹槽、炮管内侧
  gun: { albedo: () => [84, 88, 98], spec: 1.2 },                          // 炮管
  paint: { albedo: (c) => tint(c, 0.85, [60, 60, 60]), spec: 0.7 },        // 势力色涂装
  glass: { albedo: (c) => tint(c, 0.35, [255, 246, 220]), emit: true },    // 舰桥舷窗
  lamp: { albedo: (c) => tint(c, 0.55, [255, 255, 255]), emit: true },     // 航行灯、尾焰口
  core: { albedo: () => [255, 246, 220], emit: true },                     // 主炮炮膛的亮芯
  // 维尔：深紫褐的甲壳、发亮的肉囊
  chitin: { albedo: (c) => tint(c, 0.2, [48, 36, 54]), spec: 1.4 },
  carapace: { albedo: (c) => tint(c, 0.26, [72, 54, 80]), spec: 1.2 },
  flesh: { albedo: (c) => tint(c, 0.55, [120, 60, 90]), spec: 0.5, glow: 0.25 },
  sac: { albedo: (c) => tint(c, 0.5, [255, 230, 255]), emit: true },
  // 辉晶：珍珠白的陶瓷壳、半透光的晶体
  ceramic: { albedo: (c) => tint(c, 0.12, [196, 204, 212]), spec: 1.2 },
  inlay: { albedo: (c) => tint(c, 0.35, [120, 136, 150]), spec: 0.9 },
  crystal: { albedo: (c) => tint(c, 0.75, [230, 250, 255]), spec: 1.6, glow: 0.45 },
  // 灰烬：发黑的炮铁、锈红的装甲、黄黑警示条
  gunmetal: { albedo: (c) => tint(c, 0.06, [83, 91, 108]), spec: 0.9 },
  rust: { albedo: (c) => tint(c, 0.2, [136, 74, 56]), spec: 0.5 },
  hazard: { albedo: () => [214, 170, 52], spec: 0.5 },
  // 深渊军团（入侵者）：焦黑发亮的黑曜石甲片、烧过的炭色骨架，缝隙与符文里透出的邪能，白热的核心
  obsidian: { albedo: (c) => tint(c, 0.05, [43, 39, 67]), spec: 2.2 },
  char: { albedo: (c) => tint(c, 0.1, [76, 65, 87]), spec: 0.5 },
  rune: { albedo: (c) => tint(c, 0.7, [30, 30, 30]), spec: 0.4, glow: 0.6 },
  fel: { albedo: (c) => tint(c, 0.9, [255, 255, 255]), emit: true },
  felcore: { albedo: (c) => tint(c, 0.3, [250, 255, 235]), emit: true },
  void: { albedo: () => [6, 8, 10], emit: true },                         // 裂隙与奇点的黑芯：不受光照
  // 小行星
  rock: { albedo: () => [92, 94, 104], spec: 0.25 },
  rock2: { albedo: () => [70, 72, 82], spec: 0.2 },
  // 彗核：泛蓝的冰晶，自带一点亮度；冰缝自发光
  ice: { albedo: () => [178, 200, 240], spec: 1.8, glow: 0.35 },
  ice2: { albedo: () => [128, 148, 206], spec: 1.4, glow: 0.25 },
  iceGlow: { albedo: () => [232, 242, 255], emit: true },
};

const rgbOf = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const pack = (r, g, b) => ((Math.min(255, Math.max(0, Math.round(r)))) | (Math.min(255, Math.max(0, Math.round(g))) << 8) | (Math.min(255, Math.max(0, Math.round(b))) << 16) | (255 << 24)) >>> 0;

function compute(model, col, rot) {
  const out = new Uint32Array(model.n), c = Math.cos(rot), s = Math.sin(rot);
  const alb = {};
  for (let i = 0; i < model.n; i++) {
    const m = MATERIALS[model.mat[i]] || MATERIALS.hull;
    const a = alb[model.mat[i]] || (alb[model.mat[i]] = m.albedo(col));
    if (m.emit) { out[i] = pack(a[0], a[1], a[2]); continue; }
    const mx = model.nrm[i * 3], my = model.nrm[i * 3 + 1], nz = model.nrm[i * 3 + 2];
    const nx = mx * c - my * s, ny = mx * s + my * c;   // 法线随舰体转到世界坐标
    const d = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
    const h = Math.max(0, nx * H[0] + ny * H[1] + nz * H[2]);
    const sp = LIGHT.spec * (m.spec || 0) * Math.pow(h, LIGHT.shine) * 255;
    const back = Math.max(0, -(nx * L[0] + ny * L[1])) * (1 - nz);   // 背着光的斜面：补势力色轮廓光
    const k = LIGHT.ambient + LIGHT.diffuse * d + (m.glow || 0);   // glow：自带一部分亮度（晶体、肉囊），背光面也不全黑
    // 冷天光沿下缘反射，斜面越陡镜面色越强。明面稍暖，避免纯白覆盖阵营色。
    const sky = Math.pow(Math.max(0, nx*.51 + ny*.85), 3) * (.4 + (m.spec || 0)*.6);
    const rim = LIGHT.rim*back;
    out[i] = pack(a[0]*k*1.04 + sp + col[0]*rim + 15*sky,
      a[1]*k + sp*.975 + col[1]*rim + 34*sky,
      a[2]*k*.98 + sp*.92 + col[2]*rim + 59*sky);
  }
  return out;
}

// 取这个朝向下每个三角形的颜色
export function shadeModel(model, hex, rot) {
  let per = model.shades.get(hex);
  if (!per) { per = { col: rgbOf(hex), steps: new Array(ROT_STEPS) }; model.shades.set(hex, per); }
  let k = Math.round((((rot % TAU) + TAU) % TAU) / TAU * ROT_STEPS) % ROT_STEPS;
  return per.steps[k] || (per.steps[k] = compute(model, per.col, (k / ROT_STEPS) * TAU));
}
