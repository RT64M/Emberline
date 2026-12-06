// 导演镜头体检：无画面跑一局，统计换场节奏（有没有没到位就切走）与景别分布。
//   node tools/director-bench.mjs [--seed 7] [--secs 900] [--size 1440x860] [--factions veil,helios,lumen,ash]
import { createWorld, step } from '../src/sim/world.js';
import { createCamera } from '../src/render/camera.js';
import { createDirector } from '../src/ui/director.js';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const seed = Number(arg('seed', 7)), secs = Number(arg('secs', 900));
const [vw, vh] = arg('size', '1440x860').split('x').map(Number);
const factions = arg('factions', 'helios,veil,lumen,ash').split(',');
const NEAR = 0.12, ZTOL = 0.22, FAR = 0.6, FPS = 60;   // 到位：离目标不到屏幕短边 12%、缩放差 ±22%；换场：目标一下跳出屏幕长边 60%

const w = createWorld({ seed, factions, map: 'ring' });
const cam = createCamera();
cam.vw = vw; cam.vh = vh;
const dir = createDirector(cam);
dir.setWorld(w);
const st = dir.state;
let acc = 0, ptx = st.tx, pty = st.ty, ptz = st.tz, arrivedAt = -1, t = 0;
const shots = [], labels = {}, bands = { overview: 0, wide: 0, mid: 0, close: 0 };
const ov = Math.min(vw, vh) / (w.size * 1.02);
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
  const lb = st.label.split(' · ')[0];
  labels[lb] = (labels[lb] || 0) + realDt;
  bands[cam.zoom < ov * 1.3 ? 'overview' : cam.zoom < 0.42 ? 'wide' : cam.zoom < 0.8 ? 'mid' : 'close'] += realDt;
}
const pct = (o) => Object.entries(o).map(([k, v]) => `${k} ${Math.round((v / t) * 100)}%`).join('  ');
console.log(`seed ${seed}  ${vw}×${vh}  ${Math.round(t)}s`);
console.log(`换场 ${shots.length} 次（平均 ${(t / Math.max(1, shots.length)).toFixed(1)}s 一次）  没到位就切走 ${shots.filter((s) => !s.arrived).length}  到位不足 1.5s 就切走 ${shots.filter((s) => s.arrived && s.held < 1.5).length}`);
console.log(`景别  ${pct(bands)}`);
console.log(`镜头  ${pct(labels)}`);
