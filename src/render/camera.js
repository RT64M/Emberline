// 相机：世界坐标 ↔ 屏幕坐标。zoom 的单位是「每个世界单位多少 CSS 像素」。
export function createCamera() {
  return {
    x: 0, y: 0, zoom: 0.2, vw: 1, vh: 1, shake: 0, sx: 0, sy: 0,
    minZoom: 0.04, maxZoom: 3.2,
    toScreenX(wx) { return (wx - this.x) * this.zoom + this.vw / 2; },
    toScreenY(wy) { return (wy - this.y) * this.zoom + this.vh / 2; },
    toWorldX(sx) { return (sx - this.vw / 2) / this.zoom + this.x; },
    toWorldY(sy) { return (sy - this.vh / 2) / this.zoom + this.y; },
    // 以屏幕上某点为中心缩放
    zoomAt(sx, sy, factor) {
      const wx = this.toWorldX(sx), wy = this.toWorldY(sy);
      this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom * factor));
      this.x = wx - (sx - this.vw / 2) / this.zoom;
      this.y = wy - (sy - this.vh / 2) / this.zoom;
    },
    fit(size) {
      this.x = size / 2; this.y = size / 2;
      this.zoom = Math.min(this.vw, this.vh) / (size * 1.02);
      this.minZoom = this.zoom * 0.8;
    },
  };
}
