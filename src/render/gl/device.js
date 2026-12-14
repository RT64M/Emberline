import { MATERIALS } from './materials.js';
// 通用图元在 WebGL1 / 2 共用一条路径。支持 VAO 时逐面模型另用紧凑顶点流，深度值保留原遮挡顺序。
// 混合只用一种 GL 状态（预乘 alpha 的 over：src + dst·(1 − srcA)）：加法混合（Canvas 的 lighter）的图元在着色器里把输出 alpha 置 0，
// 就成了 src + dst，与 lighter 完全相同。两种混合交替出现也不必打断批次。
// 抗锯齿：圆、圆弧、线段、矩形、光晕在片元着色器里按像素覆盖率算（与 Canvas 2D 的解析抗锯齿同一思路）；任意多边形靠多重采样。
// 同一次 fill / stroke 里的各段要像 Canvas 2D 那样取并集（交叠处只上一次色）：每次调用分到一个深度值，按提交顺序递减，
// 深度测试用「小于」——同一次调用里后画的片元被先画的挡掉，后面的调用深度更小，总能画上去。

const VS = `
attribute vec2 a_pos; attribute vec2 a_loc; attribute vec4 a_p; attribute vec4 a_q; attribute vec4 a_col; attribute float a_mode;
uniform vec2 u_res;
varying vec2 v_loc; varying vec4 v_p; varying vec4 v_q; varying vec4 v_col; varying float v_mode;
void main() {
  v_loc = a_loc; v_p = a_p; v_q = a_q; v_col = a_col; v_mode = a_mode;
  gl_Position = vec4(a_pos.x * u_res.x - 1.0, 1.0 - a_pos.y * u_res.y, a_q.w, 1.0);
}`;

// 各模式的参数（loc / p / q 的含义）：
// q.w 是这个图元所属调用的深度（见文件头）。
//   0 实心网格     loc.x = 沿线累计长度（虚线用）                  q = 虚线（实长, 空长, 偏移）
//   1 圆 / 圆环    loc = 相对圆心的像素偏移  p = (中线半径, 半线宽, 起始角, 方向)  q = 虚线
//   2 线段         loc = (沿线, 法向) 像素   p = (长度, 半线宽, 端点 0 平 / 1 圆 / 2 方)  q = 虚线
//   3 轴对齐矩形   loc = 相对左上角的像素   p = (宽, 高)
//   4 光晕         loc ∈ [-1, 1]²，半径方向按 renderer.js glow() 的四次衰减
//   5 贴图         loc = 纹理坐标
//   6 贴图圆盘     loc ∈ [-1, 1]²，p = (像素半径, 图集里这一格的 u, v, 边长)（边缘按覆盖率抗锯齿）
//   7 文字         loc = 纹理坐标，取文字图集（常驻第 1 号纹理单元，与其它贴图互不打断批次）
// 模式号再加 8 表示加法混合。
const FS = (detail) => `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_tex; uniform sampler2D u_atlas;
varying vec2 v_loc; varying vec4 v_p; varying vec4 v_q; varying vec4 v_col; varying float v_mode;
${detail ? MATERIALS : ""}
float cover(float t, float lo, float hi) { return clamp(min(t + 0.5, hi) - max(t - 0.5, lo), 0.0, 1.0); }
float dashAt(float s) {
  if (v_q.x <= 0.0) return 1.0;
  float per = v_q.x + v_q.y;
  float ph = mod(s + v_q.z, per);
  return min(1.0, cover(ph, 0.0, v_q.x) + cover(ph, per, per + v_q.x));
}
void main() {
  #ifdef MODEL_LIGHT
  if(v_mode>15.5){
    vec4 frag=surface();
    float opacity=sat(frag.a*v_col.a);
    if(opacity<.002) discard;
    gl_FragColor=vec4(frag.rgb*opacity,v_mode>23.5?0.:opacity);
    return;
  }
  #endif
  float m = v_mode, add = 0.0;
  if (m > 7.5) { add = 1.0; m -= 8.0; }
  vec4 c = vec4(v_col.rgb * v_col.a, v_col.a);
  float a = 1.0;
  if (m < 0.5) {
    a = dashAt(v_loc.x);
  } else if (m < 1.5) {
    float d = length(v_loc);
    a = cover(d, v_p.x - v_p.y, v_p.x + v_p.y);
    if (v_q.x > 0.0) {
      float rel = mod((atan(v_loc.y, v_loc.x) - v_p.z) * v_p.w, 6.28318531);
      a *= dashAt(rel * v_p.x);
    }
  } else if (m < 2.5) {
    float cv = cover(v_loc.y, -v_p.y, v_p.y);
    if (v_p.z > 1.5) cv *= cover(v_loc.x, -v_p.y, v_p.x + v_p.y);
    else if (v_p.z > 0.5) { float du = v_loc.x - clamp(v_loc.x, 0.0, v_p.x); cv = min(cv, clamp(v_p.y - length(vec2(du, v_loc.y)) + 0.5, 0.0, 1.0)); }
    else cv *= cover(v_loc.x, 0.0, v_p.x);
    a = cv * dashAt(v_loc.x);
  } else if (m < 3.5) {
    a = cover(v_loc.x, 0.0, v_p.x) * cover(v_loc.y, 0.0, v_p.y);
  } else if (m < 4.5) {
    float t = length(v_loc);
    float q = max(0.0, 1.0-t);
    a = q*q*(0.25+0.75*q*q);
  } else if (m < 5.5) {
    c = texture2D(u_tex, v_loc) * v_col.a;
  } else if (m < 6.5) {
    c = texture2D(u_tex, v_p.yz + clamp(v_loc * 0.5 + 0.5, 0.0, 1.0) * v_p.w) * v_col.a;   // 夹在本格内（相当于单张贴图时的边缘夹取）
    a = clamp(v_p.x - length(v_loc) * v_p.x + 0.5, 0.0, 1.0);
  } else {
    c = texture2D(u_atlas, v_loc) * v_col.a;
  }
  if (a < 0.002) discard;   // 覆盖不到的片元不写深度，免得挡住同一次调用里相邻的段
  gl_FragColor = vec4(c.rgb * a, c.a * a * (1.0 - add));
}`;

// 模型不需要纹理、路径和虚线参数，也没有共享顶点。每顶点只传 xyz 和 RGBA8。
const MESH_VS = `
attribute vec3 a_pos;
attribute vec4 a_col;
uniform vec2 u_res;
varying mediump vec4 v_col;
void main(){
  gl_Position = vec4(a_pos.x * u_res.x - 1.0, 1.0 - a_pos.y * u_res.y, a_pos.z, 1.0);
  v_col = a_col;
}`;
const MESH_FS = `
varying mediump vec4 v_col;
void main(){ gl_FragColor = v_col; }`;

export const MODE = { SOLID: 0, RING: 1, SEG: 2, BOX: 3, GLOW: 4, IMAGE: 5, DISC_TEX: 6, TEXT: 7, MATERIAL: 16 };
const STRIDE = 14;            // 每顶点 14 个 32 位槽：pos2 loc2 p4 q4 col(4×u8) mode
const MAX_VERTS = 65536;      // 16 位索引的上限，攒满就先画一批

// 取上下文：WebGL2 → WebGL1；只能给软件模拟的 WebGL 时不要（failIfMajorPerformanceCaveat），由上层退回原生 2D
const ATTRS = { alpha: false, antialias: true, depth: true, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, failIfMajorPerformanceCaveat: true };
function getGL(canvas) {
  let gl = null;
  try { gl = canvas.getContext('webgl2', ATTRS); } catch (e) { gl = null; }
  if (gl) return { gl, kind: 'webgl2' };
  try { gl = canvas.getContext('webgl', ATTRS) || canvas.getContext('experimental-webgl', ATTRS); } catch (e) { gl = null; }
  return gl ? { gl, kind: 'webgl' } : null;
}

// 不建设备、只问一句「这台机器能不能走 WebGL 后端」：在一块临时画布上按同样的条件取一次上下文，问完立刻释放。
// 外壳靠它决定菜单里要不要给「3D 模型」这个选项（3D 模型只有 WebGL 后端画得出）。
export function glAvailable() {
  if (typeof document === 'undefined') return false;
  const got = getGL(document.createElement('canvas'));
  if (!got) return false;
  const lose = got.gl.getExtension('WEBGL_lose_context');
  if (lose) lose.loseContext();
  return true;
}

export function createDevice(canvas) {
  const got = getGL(canvas);
  if (!got) return null;
  const { gl, kind } = got;

  let cap = 8192, f32 = new Float32Array(cap * STRIDE), u32 = new Uint32Array(f32.buffer), idx = new Uint16Array(cap * 3);
  let nv = 0, ni = 0, prog = null, vbo = null, ibo = null, uRes = null, white = null;
  let tex = null, atlas = null, frameOpen = false, depthBits = 16, zLeft = 0;

  let meshProgram, meshRes, meshVao, meshBuffer, bindVao;
  let mesh = new Float32Array(0), colors, meshCount = 0;

  const dev = {
    kind, gl, lost: false, gen: 0, W: 0, H: 0,
  };
  // 当前图元的参数（prim 设好，同一图元的各顶点共用）与当前调用的深度（group 设好）
  let P0 = 0, P1 = 0, P2 = 0, P3 = 0, Q0 = 0, Q1 = 0, Q2 = 0, Z = 0, COL = 0, MODE_ = 0, ADD = 0;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('着色器编译失败：' + gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs, names) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    names.forEach((name, i) => gl.bindAttribLocation(p, i, name));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('着色器链接失败：' + gl.getProgramInfoLog(p));
    return p;
  }
  // 平面画风的程序不包含材质分支。只在第一次绘制模型时创建高画质程序。
  let simple, detail;
  function makeProgram(rich) {
    const source = (rich ? '#define MODEL_LIGHT\n' : '') + FS(rich);
    const id = program(VS, source, ['a_pos', 'a_loc', 'a_p', 'a_q', 'a_col', 'a_mode']);
    gl.useProgram(id);
    gl.uniform1i(gl.getUniformLocation(id, 'u_tex'), 0);
    gl.uniform1i(gl.getUniformLocation(id, 'u_atlas'), 1);
    return {id, res:gl.getUniformLocation(id, 'u_res')};
  }
  dev.materials = on => {
    if(dev.lost) return false;
    if(on && detail === undefined){
      try { detail = makeProgram(true); }
      catch(error) { detail = null; console.warn('保留基础模型渲染', error); }
    }
    const selected = on && detail || simple;
    if(prog !== selected.id){
      prog = selected.id;
      uRes = selected.res;
      gl.useProgram(prog);
    }
    return selected === detail;
  };
  function init() {
    // 每次上下文恢复都重新询问扩展；没有 VAO 的老设备仍走通用路径。
    const ext = kind === 'webgl2' ? null : gl.getExtension('OES_vertex_array_object');
    meshProgram = null;
    if (kind === 'webgl2' || ext) {
      bindVao = ext ? v => ext.bindVertexArrayOES(v) : v => gl.bindVertexArray(v);
      meshProgram = program(MESH_VS, MESH_FS, ['a_pos', 'a_col']);
      meshRes = gl.getUniformLocation(meshProgram, 'u_res');
      meshVao = ext ? ext.createVertexArrayOES() : gl.createVertexArray();
      bindVao(meshVao);
      meshBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, meshBuffer);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
      gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 12);
      gl.enableVertexAttribArray(0);
      gl.enableVertexAttribArray(1);
      bindVao(null);
    }
    simple = makeProgram(false);
    detail = undefined;
    prog = simple.id;
    uRes = simple.res;
    vbo = gl.createBuffer();
    ibo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    const B = STRIDE * 4;
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, B, 0);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, B, 8);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, B, 16);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, B, 32);
    gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, B, 48);
    gl.vertexAttribPointer(5, 1, gl.FLOAT, false, B, 52);
    for (let i = 0; i < 6; i++) gl.enableVertexAttribArray(i);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    depthBits = Math.max(16, gl.getParameter(gl.DEPTH_BITS) || 16);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    white = makeTexture(1, 1, new Uint8Array([255, 255, 255, 255]));
    ADD = 0; tex = atlas = null; resetBatch(); frameOpen = false;
    dev.gen++;
  }

  function makeTexture(w, h, data) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data || null);
    return t;   // 改动了纹理绑定也无妨：flush 每次都会重新绑这一批要用的纹理
  }

  // 丢失与恢复：丢失期间所有绘制直接跳过；恢复后重建着色器、缓冲，gen 加一让各处的纹理缓存失效重建
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dev.lost = true; resetBatch(); frameOpen = false; });
  canvas.addEventListener('webglcontextrestored', () => { dev.lost = false; init(); });

  function beginFrame() {
    frameOpen = true;
    dev.W = canvas.width; dev.H = canvas.height;
    gl.viewport(0, 0, dev.W, dev.H);
    gl.uniform2f(uRes, 2 / dev.W, 2 / dev.H);
    gl.clearColor(0, 0, 0, 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);   // 移动端分块 GPU 上先清屏能省掉把上一帧读回片上的开销
    resetDepth();
  }
  // 深度值从 1 往 -1 逐次递减；每档留足深度缓冲的分辨率（16 位缓冲也够一帧几万次调用）。用完就先画掉、清深度重来。
  const Z_STEPS = () => Math.min(1 << 22, (1 << depthBits) - 2) - 1;
  let zSteps = 1;
  function resetDepth() { zSteps = Z_STEPS(); zLeft = zSteps; }
  dev.group = () => {
    if (zLeft <= 0) { flush(); if (!dev.lost) { gl.clear(gl.DEPTH_BUFFER_BIT); } resetDepth(); }
    Z = (zLeft / zSteps) * 1.98 - 0.99;
    zLeft--;
  };

  function resetBatch() {
    meshCount = nv = ni = 0;
  }

  function flush() {
    if (dev.lost || (!ni && !meshCount)) { resetBatch(); return; }
    if (ni) {
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, f32.subarray(0, nv * STRIDE), gl.STREAM_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx.subarray(0, ni), gl.STREAM_DRAW);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, atlas || white);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex || white);
    }
    // 不透明模型先画一次。它们写入的深度只挡住本来就会被完全覆盖的旧片元。
    // 半透明模型、加法混合与其余图元仍严格依次提交，避免改变混合结果。
    if (meshCount) {
      gl.bindBuffer(gl.ARRAY_BUFFER, meshBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.subarray(0, meshCount * 4), gl.STREAM_DRAW);
      gl.useProgram(meshProgram);
      gl.uniform2f(meshRes, 2 / dev.W, 2 / dev.H);
      bindVao(meshVao);
      gl.drawArrays(gl.TRIANGLES, 0, meshCount);
      bindVao(null);
      gl.useProgram(prog);
    }
    if (ni) gl.drawElements(gl.TRIANGLES, ni, gl.UNSIGNED_SHORT, 0);
    resetBatch();
  }

  function grow(nVerts, nIdx) {
    while (cap < MAX_VERTS && (nv + nVerts > cap || ni + nIdx > cap * 3)) cap *= 2;
    if (f32.length < cap * STRIDE) {
      const nf = new Float32Array(cap * STRIDE); nf.set(f32.subarray(0, nv * STRIDE)); f32 = nf; u32 = new Uint32Array(f32.buffer);
      const nidx = new Uint16Array(cap * 3); nidx.set(idx.subarray(0, ni)); idx = nidx;
    }
  }

  // 预留 nVerts 个顶点、nIdx 个索引，返回首个顶点的编号；放不下就先画掉当前一批。丢失期间返回 -1。
  dev.reserve = (nVerts, nIdx) => {
    if (dev.lost) return -1;
    if (!frameOpen) beginFrame();
    if (nv + nVerts > cap || ni + nIdx > cap * 3) {
      grow(nVerts, nIdx);
      if (nv + nVerts > cap || ni + nIdx > cap * 3) flush();
    }
    return nv;
  };
  dev.vert = (x, y, lx, ly) => {
    const o = nv * STRIDE;
    f32[o] = x; f32[o + 1] = y; f32[o + 2] = lx; f32[o + 3] = ly;
    f32[o + 4] = P0; f32[o + 5] = P1; f32[o + 6] = P2; f32[o + 7] = P3;
    f32[o + 8] = Q0; f32[o + 9] = Q1; f32[o + 10] = Q2; f32[o + 11] = Z;
    u32[o + 12] = COL; f32[o + 13] = MODE_ + ADD;
    nv++;
  };
  // 逐面着色三角网的快速路径（context2d 的 triangles）：n 个互不共用顶点的实心三角形，pts 先经仿射变换 (a b c d e f) 到设备像素，
  // cols 每个三角形一个 RGBA8（alpha 位换成 A）。等价于逐个 prim + vert + tri，只是省掉逐顶点的函数调用。加法混合与无 VAO 设备走原来的通用路径。
  dev.meshTris = (pts, cols, n, a, b, c, d, e, f, A) => {
    if (meshProgram && !ADD && A === (255 << 24)) {
      const count = n * 3;
      if (meshCount + count > 262144) flush();
      const needed = (meshCount + count) * 4;
      if (needed > mesh.length) {
        let size = Math.max(65536, mesh.length);
        while (size < needed) size *= 2;
        const next = new Float32Array(size);
        next.set(mesh.subarray(0, meshCount * 4));
        mesh = next;
        colors = new Uint32Array(mesh.buffer);
      }
      let o = meshCount * 4;
      for (let i = 0, p = 0; i < n; i++) {
        const col = (cols[i] & 0xffffff) | A;
        for (let k = 0; k < 3; k++, p += 2) {
          const x = pts[p], y = pts[p + 1];
          mesh[o++] = a * x + c * y + e;
          mesh[o++] = b * x + d * y + f;
          mesh[o++] = Z;
          colors[o++] = col;
        }
      }
      meshCount += count;
      return;
    }
    if (dev.reserve(n * 3, n * 3) < 0) return;
    const z = Z;
    for (let i = 0, p = 0; i < n; i++) {
      const col = ((cols[i] & 0xffffff) | A) >>> 0;
      for (let k = 0; k < 3; k++, p += 2) {
        const x = pts[p], y = pts[p + 1], o = nv * STRIDE;
        f32[o] = a * x + c * y + e; f32[o + 1] = b * x + d * y + f;
        f32[o + 2] = 0; f32[o + 3] = 0; f32[o + 4] = 0; f32[o + 5] = 0; f32[o + 6] = 0; f32[o + 7] = 0;
        f32[o + 8] = 0; f32[o + 9] = 0; f32[o + 10] = 0; f32[o + 11] = z;
        u32[o + 12] = col; f32[o + 13] = MODE.SOLID + ADD;
        idx[ni++] = nv++;
      }
    }
  };
  dev.tri = (a, b, c) => { idx[ni++] = a; idx[ni++] = b; idx[ni++] = c; };
  dev.quad = (b) => { idx[ni++] = b; idx[ni++] = b + 1; idx[ni++] = b + 2; idx[ni++] = b; idx[ni++] = b + 2; idx[ni++] = b + 3; };
  dev.prim = (mode, col, p0 = 0, p1 = 0, p2 = 0, p3 = 0, q0 = 0, q1 = 0, q2 = 0) => {
    MODE_ = mode; COL = col; P0 = p0; P1 = p1; P2 = p2; P3 = p3; Q0 = q0; Q1 = q1; Q2 = q2;
  };

  dev.setBlend = (b) => { ADD = b === 'add' ? 8 : 0; };   // 只改之后顶点的模式号，不换 GL 状态（见文件头）
  dev.setTexture = (t) => { if (t !== tex) { flush(); tex = t; } };
  dev.setAtlas = (t) => { if (t !== atlas) { flush(); atlas = t; } };

  // 由画布 / 图片建纹理（内容按预乘 alpha 上传）
  dev.textureFrom = (src) => {
    const t = makeTexture(1, 1, null);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    return t;
  };
  dev.emptyTexture = (w, h) => makeTexture(w, h, null);
  dev.uploadSub = (t, x, y, src) => {
    if (dev.lost) return;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, src);
  };
  dev.flush = flush;
  // 开帧（清屏、取画布尺寸）。视口裁剪要用到 W / H，所以每次绘制前先调它
  dev.open = () => { if (!frameOpen && !dev.lost) beginFrame(); };
  // 一帧结束：把剩下的一批画掉，下一次绘制时重新开帧（清屏、按画布尺寸设视口）
  dev.commit = () => { flush(); frameOpen = false; };

  init();
  return dev;
}
