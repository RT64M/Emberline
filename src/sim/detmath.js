// 确定性数学：模拟层的超越函数全用纯算术实现，不调 Math.sin / atan2 之类。
// ECMAScript 只要求这些函数「近似」，Node 与 Chrome、Safari、Firefox 各用各的数学库，末位会不同，
// 几分钟后对局就会分叉（2026-12-11 实测 Node 25 与 Chrome 156 的 atan2 / sin / cos / exp 都有差异）。
// 这里只用 + - * / 与 Math.sqrt（IEEE 754 要求正确舍入），每个引擎都逐位一致。
// 算法移植自 fdlibm（Sun Microsystems，1993；版权声明允许自由使用、复制、修改与分发）。

const F = new Float64Array(1), U = new Uint32Array(F.buffer);
F[0] = 1;
const HI = U[1] === 0x3ff00000 ? 1 : 0, LO = 1 - HI;
const hiWord = (x) => { F[0] = x; return U[HI] | 0; };
const loWord = (x) => { F[0] = x; return U[LO]; };
const setHi = (x, h) => { F[0] = x; U[HI] = h; return F[0]; };
const fromWords = (h, l) => { U[HI] = h; U[LO] = l; return F[0]; };

// ---------- 三角：参数约化到 [-π/4, π/4] ----------
const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
  C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;

function kSin(x, y, iy) {
  if ((hiWord(x) & 0x7fffffff) < 0x3e400000) return x;   // |x| < 2^-27
  const z = x * x, v = z * x, r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return iy === 0 ? x + v * (S1 + z * r) : x - ((z * (0.5 * y - v * r) - y) - v * S1);
}

function kCos(x, y) {
  const ix = hiWord(x) & 0x7fffffff;
  if (ix < 0x3e400000) return 1;
  const z = x * x, r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  if (ix < 0x3fd33333) return 1 - (0.5 * z - (z * r - x * y));
  const qx = ix > 0x3fe90000 ? 0.28125 : fromWords(ix - 0x00200000, 0);
  return (1 - qx) - ((0.5 * z - qx) - (z * r - x * y));
}

const INV_PIO2 = 6.36619772367581382433e-01,
  PIO2_1 = 1.57079632673412561417e+00, PIO2_1T = 6.07710050650619224932e-11,
  PIO2_2 = 6.07710050630396597660e-11, PIO2_2T = 2.02226624879595063154e-21,
  PIO2_3 = 2.02226624871116645580e-21, PIO2_3T = 8.47842766036889956997e-32;
const TWO_PI = 6.28318530717958647692;
let Y0 = 0, Y1 = 0;

// x - n·π/2 拆成 Y0 + Y1，返回 n。|x| 超过约 82 万时先粗略减去 2π 的整数倍（模拟里碰不到，只求确定、不求准）。
function remPio2(x) {
  let hx = hiWord(x), ix = hx & 0x7fffffff;
  while (ix > 0x413921fb) { x -= TWO_PI * Math.round(x / TWO_PI); hx = hiWord(x); ix = hx & 0x7fffffff; }
  if (ix <= 0x3fe921fb) { Y0 = x; Y1 = 0; return 0; }
  if (ix < 0x4002d97c) {   // |x| < 3π/4：n = ±1
    const s = hx > 0 ? 1 : -1;
    let z = x - s * PIO2_1;
    if (ix !== 0x3ff921fb) { Y0 = z - s * PIO2_1T; Y1 = (z - Y0) - s * PIO2_1T; }
    else { z -= s * PIO2_2; Y0 = z - s * PIO2_2T; Y1 = (z - Y0) - s * PIO2_2T; }
    return s;
  }
  const t0 = Math.abs(x), n = (t0 * INV_PIO2 + 0.5) | 0, fn = n;
  let r = t0 - fn * PIO2_1, w = fn * PIO2_1T;
  const j = ix >> 20;
  Y0 = r - w;
  if (j - ((hiWord(Y0) >> 20) & 0x7ff) > 16) {   // 抵消太多，换更长的 π/2 再减一次
    let t = r; w = fn * PIO2_2; r = t - w; w = fn * PIO2_2T - ((t - r) - w); Y0 = r - w;
    if (j - ((hiWord(Y0) >> 20) & 0x7ff) > 49) { t = r; w = fn * PIO2_3; r = t - w; w = fn * PIO2_3T - ((t - r) - w); Y0 = r - w; }
  }
  Y1 = (r - Y0) - w;
  if (hx < 0) { Y0 = -Y0; Y1 = -Y1; return -n; }
  return n;
}

export function sin(x) {
  const ix = hiWord(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return kSin(x, 0, 0);
  if (ix >= 0x7ff00000) return NaN;
  switch (remPio2(x) & 3) {
    case 0: return kSin(Y0, Y1, 1);
    case 1: return kCos(Y0, Y1);
    case 2: return -kSin(Y0, Y1, 1);
    default: return -kCos(Y0, Y1);
  }
}

export function cos(x) {
  const ix = hiWord(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return kCos(x, 0);
  if (ix >= 0x7ff00000) return NaN;
  switch (remPio2(x) & 3) {
    case 0: return kCos(Y0, Y1);
    case 1: return -kSin(Y0, Y1, 1);
    case 2: return -kCos(Y0, Y1);
    default: return kSin(Y0, Y1, 1);
  }
}

// ---------- 反正切 ----------
const ATAN_HI = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const ATAN_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01,
  9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02,
  4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02];

function atan(x) {
  const hx = hiWord(x), ix = hx & 0x7fffffff;
  let id;
  if (ix >= 0x44100000) {   // |x| ≥ 2^66
    if (x !== x) return x;
    return hx > 0 ? ATAN_HI[3] + ATAN_LO[3] : -ATAN_HI[3] - ATAN_LO[3];
  }
  if (ix < 0x3fdc0000) {   // |x| < 7/16
    if (ix < 0x3e200000) return x;
    id = -1;
  } else {
    x = Math.abs(x);
    if (ix < 0x3ff30000) {
      if (ix < 0x3fe60000) { id = 0; x = (2 * x - 1) / (2 + x); }
      else { id = 1; x = (x - 1) / (x + 1); }
    } else if (ix < 0x40038000) { id = 2; x = (x - 1.5) / (1 + 1.5 * x); }
    else { id = 3; x = -1 / x; }
  }
  const z = x * x, w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  if (id < 0) return x - x * (s1 + s2);
  const r = ATAN_HI[id] - ((x * (s1 + s2) - ATAN_LO[id]) - x);
  return hx < 0 ? -r : r;
}

const PI = 3.1415926535897931160e+00, PI_LO = 1.2246467991473531772e-16, PI_O_2 = 1.5707963267948965580e+00, PI_O_4 = 7.8539816339744827900e-01;

export function atan2(y, x) {
  if (x !== x || y !== y) return NaN;
  if (x === 1) return atan(y);
  const hx = hiWord(x), hy = hiWord(y), ix = hx & 0x7fffffff, iy = hy & 0x7fffffff;
  const m = (hy < 0 ? 1 : 0) | (hx < 0 ? 2 : 0);   // bit0：y 的符号，bit1：x 的符号
  if (y === 0) return m === 0 || m === 1 ? y : m === 2 ? PI : -PI;
  if (x === 0) return hy < 0 ? -PI_O_2 : PI_O_2;
  if (ix === 0x7ff00000) {
    if (iy === 0x7ff00000) return [PI_O_4, -PI_O_4, 3 * PI_O_4, -3 * PI_O_4][m];
    return [0, -0, PI, -PI][m];
  }
  if (iy === 0x7ff00000) return hy < 0 ? -PI_O_2 : PI_O_2;
  const k = (iy - ix) >> 20;
  const z = k > 60 ? PI_O_2 + 0.5 * PI_LO : hx < 0 && k < -60 ? 0 : atan(Math.abs(y / x));
  switch (m) {
    case 0: return z;
    case 1: return -z;
    case 2: return PI - (z - PI_LO);
    default: return (z - PI_LO) - PI;
  }
}

// ---------- 指数与对数 ----------
const LN2_HI = 6.93147180369123816490e-01, LN2_LO = 1.90821492927058770002e-10, INV_LN2 = 1.44269504088896338700e+00;
const P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
  P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;
const TWOM1000 = 9.33263618503218878990e-302;

export function exp(x) {
  const hx0 = hiWord(x), neg = hx0 < 0, hx = hx0 & 0x7fffffff;
  if (hx >= 0x40862e42) {   // |x| ≥ 709.78
    if (x !== x) return x;
    if (x > 7.09782712893383973096e+02) return Infinity;
    if (x < -7.45133219101941108420e+02) return 0;
  }
  let hi = 0, lo = 0, k = 0;
  if (hx > 0x3fd62e42) {   // |x| > ln2 / 2
    if (hx < 0x3ff0a2b2) { hi = x - (neg ? -LN2_HI : LN2_HI); lo = neg ? -LN2_LO : LN2_LO; k = neg ? -1 : 1; }
    else { k = (INV_LN2 * x + (neg ? -0.5 : 0.5)) | 0; hi = x - k * LN2_HI; lo = k * LN2_LO; }
    x = hi - lo;
  } else if (hx < 0x3e300000) return 1 + x;   // |x| < 2^-28
  const t = x * x, c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k === 0) return 1 - ((x * c) / (c - 2) - x);
  const y = 1 - ((lo - (x * c) / (2 - c)) - hi);
  if (k >= -1021) return setHi(y, hiWord(y) + (k << 20));
  return setHi(y, hiWord(y) + ((k + 1000) << 20)) * TWOM1000;
}

const LG1 = 6.666666666666735130e-01, LG2 = 3.999999999940941908e-01, LG3 = 2.857142874366239149e-01, LG4 = 2.222219843214978396e-01,
  LG5 = 1.818357216161805012e-01, LG6 = 1.531383769920937332e-01, LG7 = 1.479819860511658591e-01;

export function log(x) {
  let hx = hiWord(x), k = 0;
  if (hx < 0x00100000) {   // x < 2^-1022
    if (x === 0) return -Infinity;
    if (hx < 0 || x !== x) return NaN;
    k -= 54; x *= 1.80143985094819840000e+16; hx = hiWord(x);
  }
  if (hx >= 0x7ff00000) return x + x;
  k += (hx >> 20) - 1023;
  hx &= 0x000fffff;
  const i0 = (hx + 0x95f64) & 0x100000;
  x = setHi(x, hx | (i0 ^ 0x3ff00000));   // 把 x 规整到 [√2/2, √2)
  k += i0 >> 20;
  const f = x - 1, dk = k;
  if ((0x000fffff & (2 + hx)) < 3) {   // |f| < 2^-20
    if (f === 0) return k === 0 ? 0 : dk * LN2_HI + dk * LN2_LO;
    const R = f * f * (0.5 - 0.33333333333333333 * f);
    return k === 0 ? f - R : dk * LN2_HI - ((R - dk * LN2_LO) - f);
  }
  const s = f / (2 + f), z = s * s, w = z * z;
  const t1 = w * (LG2 + w * (LG4 + w * LG6)), t2 = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7))), R = t2 + t1;
  if (((hx - 0x6147a) | (0x6b851 - hx)) > 0) {
    const hfsq = 0.5 * f * f;
    return k === 0 ? f - (hfsq - s * (hfsq + R)) : dk * LN2_HI - ((hfsq - (s * (hfsq + R) + dk * LN2_LO)) - f);
  }
  return k === 0 ? f - s * (f - R) : dk * LN2_HI - ((s * (f - R) - dk * LN2_LO) - f);
}

// 整数次幂用连乘（结果精确，2 的整数次幂、平方都不走近似）；非整数次幂只支持正底数。
export function pow(a, b) {
  if (b === (b | 0)) {
    let r = 1, base = a, n = b < 0 ? -b : b;
    while (n) { if (n & 1) r *= base; n >>>= 1; if (n) base *= base; }
    return b < 0 ? 1 / r : r;
  }
  if (a > 0) return exp(b * log(a));
  return a === 0 ? (b > 0 ? 0 : Infinity) : NaN;
}

// 规范同样不约束 Math.hypot 的算法；模拟里的距离远不会溢出，直接开方即可。
export function hypot(x, y) {
  return Math.sqrt(x * x + y * y);
}
