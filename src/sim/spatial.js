// 均匀网格。每行用位图跳过空格，仍按行、列、格内插入顺序返回。
export class Grid {
  constructor(size, cell) {
    this.cell = cell;
    this.n = Math.max(1, Math.ceil(size / cell));
    this.cells = Array.from({ length: this.n * this.n }, () => []);
    this.used = [];
    this.words = Math.ceil(this.n / 32);
    this.occupied = new Uint32Array(this.n * this.words);
  }
  clear() {
    for (const i of this.used) this.cells[i].length = 0;
    this.used.length = 0;
    this.occupied.fill(0);
  }
  _c(v) {
    const c = Math.floor(v / this.cell);
    return c < 0 ? 0 : c >= this.n ? this.n - 1 : c;
  }
  insert(o) {
    const y = this._c(o.y), x = this._c(o.x);
    const i = y * this.n + x;
    const c = this.cells[i];
    if (c.length === 0) {
      this.used.push(i);
      this.occupied[y * this.words + (x >>> 5)] |= 1 << (x & 31);
    }
    c.push(o);
  }
  query(x, y, r, out) {
    const x0 = this._c(x - r), x1 = this._c(x + r), y0 = this._c(y - r), y1 = this._c(y + r);
    const first = x0 >>> 5, last = x1 >>> 5;
    const left = -1 << (x0 & 31), right = -1 >>> (31 - (x1 & 31));
    let count = 0;
    for (let cy = y0; cy <= y1; cy++) {
      const row = cy * this.n, offset = cy * this.words;
      for (let j = first; j <= last; j++) {
        let bits = this.occupied[offset + j];
        if (j === first) bits &= left;
        if (j === last) bits &= right;
        while (bits) {
          const bit = 31 - Math.clz32(bits & -bits);
          const c = this.cells[row + j * 32 + bit];
          for (let k = 0; k < c.length; k++) out[count++] = c[k];
          bits &= bits - 1;
        }
      }
    }
    if (out.length !== count) out.length = count;
    return out;
  }
}
