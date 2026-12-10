// 导演镜头体检：无画面跑一局，统计换场节奏（有没有没到位就切走）与景别分布。
//   node tools/director-bench.mjs [--seed 7] [--secs 900] [--size 1440x860] [--factions veil,helios,lumen,ash] [--endgame core|invasion]
import { createWorld, step } from '../src/sim/world.js';
import { createCamera } from '../src/render/camera.js';
import { createDirector } from '../src/ui/director.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const seed = Number(arg('seed', 7)), secs = Number(arg('secs', 900));
const [vw, vh] = arg('size', '1440x860').split('x').map(Number);
const factions = arg('factions', 'helios,veil,lumen,ash').split(',');
const NEAR = 0.12, ZTOL = 0.22, FAR = 0.6, FPS = 60;   // 到位：离目标不到屏幕短边 12%、缩放差 ±22%；换场：目标一下跳出屏幕长边 60%

const w = createWorld({ seed, factions, map: 'ring', endgame: arg('endgame', null) });
const cam = createCamera();
cam.vw = vw; cam.vh = vh;
const dir = createDirector(cam);
dir.setWorld(w);
const st = dir.state;
let acc = 0, ptx = st.tx, pty = st.ty, ptz = st.tz, arrivedAt = -1, t = 0;
const shots = [], labels = {}, bands = { overview: 0, wide: 0, mid: 0, close: 0 };
const ov = Math.min(vw, vh) / (w.size * 1.02);
// 晃动：非转场期镜头屏幕速度（px/s）在 0.15s 窗口内反向且幅度超过阈值记一次；同框：一端在画面内的交火对里两端都在画面内的比例
let pcx = cam.x, pcy = cam.y, pvx = 0, pvy = 0, wobble = 0, trackT = 0, pairIn = 0, pairAll = 0, nextPair = 0;
const WOB = 6;
const onScreen = (u) => { const sx = cam.toScreenX(u.x), sy = cam.toScreenY(u.y); return sx > 0 && sx < vw && sy > 0 && sy < vh; };
while (t < secs && !w.over) {
  const realDt = 1 / FPS;
  acc += realDt;
  let simDt = 0;
  while (acc >= w.dt) { step(w); dir.onEvents(w.events); acc -= w.dt; simDt += w.dt; }
  dir.update(realDt, simDt);
  t += realDt;
  if (Math.hypot(st.tx - ptx, st.ty - pty) * Math.min(st.tz, ptz) > Math.max(vw, vh) * FAR) {
    shots.push({ arrived: arrivedAt >= 0, held: arrivedAt >= 0 ? t - arrivedAt : 0 });
    arrivedAt = -1;
  }
  ptx = st.tx; pty = st.ty; ptz = st.tz;
  if (arrivedAt < 0 && Math.hypot(st.tx - cam.x, st.ty - cam.y) * cam.zoom < Math.min(vw, vh) * NEAR && Math.abs(Math.log(st.tz / cam.zoom)) < ZTOL) arrivedAt = t;
  if (!cam.inTransition && st.mode === 'auto') {
    const vxp = (cam.x - pcx) * cam.zoom / realDt, vyp = (cam.y - pcy) * cam.zoom / realDt;
    if ((Math.abs(vxp) > WOB && Math.abs(pvx) > WOB && Math.sign(vxp) !== Math.sign(pvx)) ||
      (Math.abs(vyp) > WOB && Math.abs(pvy) > WOB && Math.sign(vyp) !== Math.sign(pvy))) wobble++;
    if (Math.abs(vxp) > WOB) pvx = vxp;
    if (Math.abs(vyp) > WOB) pvy = vyp;
    trackT += realDt;
  } else { pvx = 0; pvy = 0; }
  pcx = cam.x; pcy = cam.y;
  if (t >= nextPair && !st.label.startsWith('全') && cam.zoom > ov * 1.3) {
    nextPair = t + 0.5;
    for (const u of w.units) {
      if (!u.alive || !u.mounts) continue;
      for (const m of u.mounts) {
        if (!m.tgt?.alive || m.w.kind === 'pd') continue;
        const a = onScreen(u), b = onScreen(m.tgt);
        if (a || b) { pairAll++; if (a && b) pairIn++; }
        break;
      }
    }
  }
  const lb = st.label.split(' · ')[0];
  labels[lb] = (labels[lb] || 0) + realDt;
  bands[cam.zoom < ov * 1.3 ? 'overview' : cam.zoom < 0.42 ? 'wide' : cam.zoom < 0.8 ? 'mid' : 'close'] += realDt;
}
const pct = (o) => Object.entries(o).map(([k, v]) => `${k} ${Math.round((v / t) * 100)}%`).join('  ');
console.log(`seed ${seed}  ${vw}×${vh}  ${Math.round(t)}s`);
console.log(`换场 ${shots.length} 次（平均 ${(t / Math.max(1, shots.length)).toFixed(1)}s 一次）  没到位就切走 ${shots.filter((s) => !s.arrived).length}  到位不足 1.5s 就切走 ${shots.filter((s) => s.arrived && s.held < 1.5).length}`);
console.log(`晃动反向 ${(wobble / Math.max(1, trackT) * 60).toFixed(1)} 次/分钟  交战双方同框 ${Math.round(pairIn / Math.max(1, pairAll) * 100)}%`);
console.log(`景别  ${pct(bands)}`);
console.log(`镜头  ${pct(labels)}`);
