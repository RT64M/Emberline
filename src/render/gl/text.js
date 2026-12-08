// 文字图集：每个不同的（字体, 缩放, 颜色, 横向小数偏移, 内容）用浏览器自己的 2D 文字渲染画一次，贴进一张大纹理，之后当贴图画。
// 字形与原生 fillText 出自同一个光栅化器；连颜色也按原色画（浏览器会按文字颜色的明暗微调字形对比度，先画白字再染色会略有不同）。
// 内容变了（倒计时等）才补画新的一格，满了整张清空重来。
const SIZE = 1024;

export function createTextAtlas(dev) {
  const scratch = document.createElement('canvas');
  const sc = scratch.getContext('2d');
  const map = new Map();
  const widths = new Map();   // 字体 → (文字 → 原字号下的前进宽度)
  let tex = null, gen = -1, x = 0, y = 0, rowH = 0, curFont = '';
  // 给画布设字体要解析字体串，很贵：只在真变了时才设
  const useFont = (font) => { if (font !== curFont) { sc.font = font; curFont = font; } };

  function reset() {
    if (gen === dev.gen) dev.flush();   // 已排进当前一批的文字还指着旧图集，先画掉
    if (gen !== dev.gen || !tex) tex = dev.emptyTexture(SIZE, SIZE);
    gen = dev.gen;
    map.clear();
    x = y = rowH = 0;
  }

  // 与原生一致：按原字号排版，再整体放大 k 倍（设备像素比 × 变换缩放）光栅化。直接用 k 倍字号排版，字距会差一两个像素

  return {
    get texture() { return tex; },
    // 前进宽度（textAlign 对齐用），按设备像素
    advance(text, font, k) {
      let m = widths.get(font);
      if (!m) { if (widths.size > 32) widths.clear(); m = new Map(); widths.set(font, m); }
      let w = m.get(text);
      if (w === undefined) { useFont(font); w = sc.measureText(text).width; if (m.size > 512) m.clear(); m.set(text, w); }
      return w * k;
    },
    // 返回图集里的一格：纹理坐标、像素尺寸、相对落笔点（基线起点、取整后的像素）的偏移。fx 是落笔点的小数像素（0、¼、½、¾）
    get(text, font, k, fx, color) {
      if (gen !== dev.gen) reset();
      const key = font + '|' + k + '|' + fx + '|' + color + '|' + text;
      let e = map.get(key);
      if (e) return e;
      useFont(font);
      const m = sc.measureText(text);
      const left = Math.ceil((m.actualBoundingBoxLeft || 0) * k) + 2, right = Math.ceil((m.actualBoundingBoxRight ?? m.width) * k) + 3;
      const asc = Math.ceil((m.actualBoundingBoxAscent ?? 12) * k) + 2, desc = Math.ceil((m.actualBoundingBoxDescent ?? 4) * k) + 2;
      const w = Math.min(SIZE, left + right), h = Math.min(SIZE, asc + desc);
      if (x + w > SIZE) { x = 0; y += rowH; rowH = 0; }
      if (y + h > SIZE) reset();
      scratch.width = w;
      scratch.height = h;   // 改画布尺寸会把 2D 状态（含字体）重置
      sc.setTransform(k, 0, 0, k, 0, 0);
      sc.font = font;
      curFont = font;
      sc.textBaseline = 'alphabetic';
      sc.textAlign = 'left';
      sc.fillStyle = color;
      sc.fillText(text, (left + fx) / k, asc / k);
      sc.setTransform(1, 0, 0, 1, 0, 0);
      dev.uploadSub(tex, x, y, scratch);
      e = { u0: x / SIZE, v0: y / SIZE, u1: (x + w) / SIZE, v1: (y + h) / SIZE, w, h, ox: -left, oy: -asc };
      x += w;
      rowH = Math.max(rowH, h);
      map.set(key, e);
      return e;
    },
  };
}
