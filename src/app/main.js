// 入口：解析 URL、固定步长主循环、把模拟 / 渲染 / 界面接起来。
import { FACTIONS, MAPS, applyOverrides } from '../data/index.js';
import { createWorld, step, hashWorld } from '../sim/world.js';
import { brainIds } from '../sim/ai/index.js';
import { createCamera } from '../render/camera.js';
import { createRenderer } from '../render/renderer.js';
import { createEffects } from '../render/effects.js';
import { createDirector } from '../ui/director.js';
import { bindInput } from '../ui/input.js';
import { createHud } from '../ui/hud.js';
import { createAudio } from '../ui/audio.js';

const params = new URLSearchParams(location.search);
const all = Object.keys(FACTIONS);

function parseFactions() {
  const list = (params.get('factions') || '').split(',').map((s) => s.trim()).filter((s) => FACTIONS[s]);
  if (list.length >= 2) return list;
  const n = Math.min(6, Math.max(2, parseInt(params.get('n'), 10) || 4));
  return Array.from({ length: n }, (_, i) => all[i % all.length]);
}

// ?ai=mybot,default：按势力顺序指定 AI（sim/ai/brains 里的名字），不认识的或空着的用 default
function parseBrains() {
  const known = new Set(brainIds());
  return (params.get('ai') || '').split(',').map((s) => s.trim()).map((s) => (known.has(s) ? s : 'default'));
}

// ?data={"balance":{...}} 可在不改代码的情况下覆盖任意数据表
if (params.get('data')) { try { applyOverrides(JSON.parse(params.get('data'))); } catch (e) { console.warn('data 参数无效', e); } }

const canvas = document.getElementById('stage');
const cam = createCamera();
// ?render=canvas 强制用原生 Canvas 2D 绘制（默认 WebGL，不支持时自动退回）
const renderer = createRenderer(canvas, { backend: params.get('render') === 'canvas' ? 'canvas' : 'webgl' });
const effects = createEffects();
const director = createDirector(cam);
const audio = createAudio(cam);

const app = {
  world: null,
  speeds: [0.5, 1, 2, 4, 8],
  speed: [0.5, 1, 2, 4, 8].includes(Number(params.get('speed'))) ? Number(params.get('speed')) : 1,
  paused: false, soundOn: audio.on,
  factions: parseFactions(),
  brains: parseBrains(),
  map: MAPS[params.get('map')] ? params.get('map') : 'ring',
  endless: params.get('mode') === 'endless',   // 无间断模式（balance.endless）
  endgame: params.get('endgame'),   // 指定终局机制（data/endgames.js）；不写或不认识就按种子抽
  seed: params.get('seed') ? parseInt(params.get('seed'), 10) >>> 0 : (Math.random() * 1e9) >>> 0,
  endShown: false, flagIdx: 0,

  setSpeed(s) { this.speed = s; this.paused = false; },
  togglePause() { this.paused = !this.paused; },
  toggleSound() { this.soundOn = audio.toggle(); },
  get meshOn() { return renderer.meshOn; },
  canMesh: renderer.canMesh,
  toggleMesh() { renderer.setMesh(!renderer.meshOn); },
  restart(newSeed) {
    if (newSeed) this.seed = (Math.random() * 1e9) >>> 0;
    start();
  },
  // 缩放到全局视野
  overview() { director.setManual(); cam.fit(this.world.size); },
  // 依次跟随场上最值钱的几艘舰，优先正在交战的
  followFlagship() {
    const w = this.world;
    const list = w.units.filter((u) => u.alive && !u.isStructure && u.cls !== 'S')
      .sort((a, b) => (b.value + (w.time - b.lastHit < 3 ? 1000 : 0)) - (a.value + (w.time - a.lastHit < 3 ? 1000 : 0)) || a.id - b.id);
    if (list.length) director.followUnit(list[this.flagIdx++ % Math.min(list.length, 8)]);
  },
};
const hud = createHud(document.getElementById('hud'), cam, director, app);

function start() {
  app.world = createWorld({ seed: app.seed, factions: app.factions, map: app.map, ai: app.brains, endless: app.endless, endgame: app.endgame });
  app.endShown = false;
  app.paused = false;
  effects.clear();
  renderer.setWorld(app.world);
  director.setWorld(app.world);
  hud.setWorld(app.world);
  const q = new URLSearchParams(location.search);
  q.set('seed', app.seed);
  // 直接双击打开（file://）时个别浏览器不允许改地址栏，失败就算了
  try { history.replaceState(null, '', location.pathname + '?' + q.toString()); } catch (e) { /* 不影响运行 */ }
  // 方便在控制台里核对可复现性
  window.emberline = {
    app, cam, director, effects, renderer: renderer.backend, view: renderer,
    hash: () => hashWorld(app.world),
    // 调试：直接快进若干秒（不等动画帧）
    advance: (secs) => { const w = app.world; for (let i = 0; i < secs * 30 && !w.over; i++) { tick(w); effects.update(w.dt, w); director.update(w.dt, w.dt); } return w.time; },
  };
}

// 推进一步模拟，并把这一步的事件分发给特效、导演、界面、音效
function tick(w) {
  step(w);
  // 只有发生在镜头附近的爆炸与主炮才晃镜头
  effects.mesh = renderer.meshOn;   // Lv6 特效按当前视图选几何或模型画法
  const shake = effects.onEvents(w.events, w, (x, y) => Math.hypot(x - cam.x, y - cam.y) * cam.zoom < cam.vw);
  if (shake) cam.shake = Math.max(cam.shake, shake * Math.min(1.5, cam.zoom * 2));
  director.onEvents(w.events);
  hud.onEvents(w.events);
  audio.onEvents(w.events);
}

let last = performance.now(), acc = 0;
function frame(now) {
  const realDt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const w = app.world;
  let simDt = 0;
  // 结算后再演几秒让爆炸放完，然后停表
  const running = !app.paused && (!w.over || w.time < w.endTime + 5);
  if (running) {
    acc += realDt * app.speed;
    let steps = 0;
    while (acc >= w.dt && steps < 16) {
      tick(w);
      acc -= w.dt;
      steps++;
    }
    if (steps === 16) acc = 0;   // 跟不上时丢弃积压，避免越积越多
    simDt = steps * w.dt;
    effects.update(simDt, w);
    if (effects.screen.kick) { cam.shake = Math.max(cam.shake, effects.screen.kick * Math.min(1.5, cam.zoom * 2)); effects.screen.kick = 0; }
  }
  const alpha = running ? acc / w.dt : 1;
  director.update(realDt, simDt, alpha);
  audio.update(w, realDt);
  renderer.draw(w, cam, alpha, { effects, follow: director.followed, time: now / 1000 });
  hud.refresh(realDt);
  if (w.over && !app.endShown && w.time >= w.endTime + 3.5) { app.endShown = true; hud.showEnd(); }
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => renderer.resize(cam));
renderer.resize(cam);
bindInput(canvas, cam, director, app);
start();
requestAnimationFrame(frame);
