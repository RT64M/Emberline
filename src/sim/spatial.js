// 均匀网格。query 只做格子级粗筛，精确距离由调用方判断。
// 遍历顺序由格子行列与插入顺序决定，保证可复现。
export class Grid {
  constructor(size, cell) {
    this.cell = cell;
    this.n = Math.max(1, Math.ceil(size / cell));
    this.cells = Array.from({ length: this.n * this.n }, () => []);
    this.used = [];
  }
  clear() {
    for (const i of this.used) this.cells[i].length = 0;
    this.used.length = 0;
  }
  _c(v) {
    const c = Math.floor(v / this.cell);
    return c < 0 ? 0 : c >= this.n ? this.n - 1 : c;
  }
  insert(o) {
    const i = this._c(o.y) * this.n + this._c(o.x);
    const c = this.cells[i];
    if (c.length === 0) this.used.push(i);
    c.push(o);
  }
  query(x, y, r, out) {
    out.length = 0;
    const x0 = this._c(x - r), x1 = this._c(x + r), y0 = this._c(y - r), y1 = this._c(y + r);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const c = this.cells[cy * this.n + cx];
        for (let k = 0; k < c.length; k++) out.push(c[k]);
      }
    }
    return out;
  }
}
