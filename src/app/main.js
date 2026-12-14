// 入口：解析 URL、固定步长主循环、把模拟 / 渲染 / 界面接起来。
import { FACTIONS, MAPS, SIDES, SPEEDS, validSpeed } from '../data/index.js';
import { createWorld, step, hashWorld } from '../sim/world.js';
import { delegateAll, fullyDelegated } from '../sim/player.js';
import { brainIds, disposeBrains } from '../sim/ai/index.js';
import { createCamera } from '../render/camera.js';
import { createRenderer } from '../render/renderer.js';
import { createEffects } from '../render/effects.js';
import { createDirector } from '../ui/director.js';
import { createOrders } from './orders.js';
import { bindInput } from '../ui/input.js';
import { createHud } from '../ui/hud.js';
import { createAudio } from '../ui/audio.js';
import { createFrameBudget } from './frame-budget.js';

const params = new URLSearchParams(location.search);
const budget = createFrameBudget(params.get('quality'));
const all = Object.keys(FACTIONS);

function parseFactions() {
  const list = (params.get('factions') || '').split(',').map((s) => s.trim()).filter((s) => FACTIONS[s]);
  if (list.length >= 2) return list;
  const n = Math.min(SIDES.max, Math.max(SIDES.min, parseInt(params.get('n'), 10) || 4));
  return Array.from({ length: n }, (_, i) => all[i % all.length]);
}

// 普通战局统一使用一档。旧版混合链接取第一席，开发版挑战预览保留独立席位。
function parseBrains(n) {
  const known = new Set(brainIds());
  const ids = (params.get('ai') || '').split(',').map(s => s.trim()).map(id => known.has(id) ? id : 'default');
  // 离线报告的换边复盘只在明确标记的观战链接中生效，不改变编排和旧存档。
  if (params.get('ladder')==='1' && !params.has('player') && ids.length===n &&
      ids.every(id=>['basic','default','expert','ultra'].includes(id))) return ids;
  return ids.includes('challenge') ? ids : Array(n).fill(ids[0]);
}

if (params.has('data')) console.warn('基础数值已锁定，已忽略 data 参数');

const canvas = document.getElementById('stage');
const cam = createCamera();
// ?render=canvas 强制用原生 Canvas 2D 绘制（默认 WebGL，不支持时自动退回）
const renderer = createRenderer(canvas, { backend: params.get('render') === 'canvas' ? 'canvas' : 'webgl' });
const effects = createEffects({ fancy: () => renderer.meshOn, pressure: () => budget.level });
const director = createDirector(cam);
const motionPref = window.matchMedia('(prefers-reduced-motion: reduce)');
cam.reducedMotion = motionPref.matches;
motionPref.addEventListener?.('change', e => { cam.reducedMotion = e.matches; });
const audio = createAudio(cam);

const factions = parseFactions();
const app = {
  world: null,
  speeds: SPEEDS,
  speed: validSpeed(params.get('speed')),
  paused: false, soundOn: audio.on, musicOn: audio.musicOn,
  factions,
  brains: parseBrains(factions.length),
  player: Number(params.get('player')) - 1,   // 地址栏席位从 1 起，缺省观战
  map: MAPS[params.get('map')] ? params.get('map') : 'ring',
  endless: params.get('mode') === 'endless',   // 无间断模式（balance.endless）
  endgame: params.get('endgame'),   // 指定终局机制（data/endgames.js）；不写或不认识就按种子抽
  seed: params.get('seed') ? parseInt(params.get('seed'), 10) >>> 0 : (Math.random() * 1e9) >>> 0,
  // ?at=秒：打开后先快进到这个时间再开始（只对打开时的第一局生效；快进时不放特效与声音）
  startAt: Math.max(0, Number(params.get('at')) || 0),
  endShown: false, endHold: 0, flagIdx: 0, clean: params.get('cinema') === '1',

  setSpeed(s) { this.speed = s; this.paused = false; },
  togglePause() { this.paused = !this.paused; },
  toggleSound() { this.soundOn = audio.toggle(); },
  toggleMusic() { this.musicOn = audio.toggleMusic(); },
  get meshOn() { return renderer.meshOn; },
  canMesh: renderer.canMesh,
  toggleMesh() {
    renderer.setMesh(!renderer.meshOn);
    budget.sample(0, 0, true, renderer.meshOn);
    applyQuality();
  },
  watch() {
    const w = this.world;
    if (!this.orders || w.over || (!fullyDelegated(w) && !delegateAll(w))) return;
    input.reset();
    this.orders = null;
    if (!w.tick) {
      director.setWorld(w);
      this.paused = false;
      this.clean = params.get('cinema') === '1';
    } else director.setAuto();
    hud.setMode();
  },
  commandSeat() {
    const w = this.world;
    if (this.orders || !w.player?.alive || w.over) return;
    input.reset();
    this.orders = createOrders(w);
    hud.setMode();
    this.camera.view('base');
  },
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
  const watching = app.world?.player && !app.orders;
  if (app.world) disposeBrains(app.world);
  app.world = createWorld({ seed: app.seed, factions: app.factions, map: app.map, ai: app.brains, player: app.player, endless: app.endless, endgame: app.endgame });
  if (app.world.endgameNote) console.info(`endgame=${app.world.endgameNote.wanted} needs at least ${app.world.endgameNote.minSides} sides; drew ${app.world.endgame.id} instead`);
  input.reset();
  if (watching) delegateAll(app.world);
  app.orders = app.world.player && !watching ? createOrders(app.world) : null;
  app.endShown = false;
  app.endHold = 0;
  acc = 0;
  effects.clear();
  if (app.startAt) {
    const w = app.world;
    while (!w.over && w.time < app.startAt) step(w);
    app.startAt = 0;
  }
  app.paused = !!app.orders && !app.world.over;
  renderer.setWorld(app.world);
  director.setWorld(app.world);
  if (app.orders) {
    const F = app.world.player;
    director.setManual();
    cam.x = F.rally.x;
    cam.y = F.rally.y;
    cam.zoom = cam.clampZoom(Math.min(cam.vw, cam.vh) / 2800);
  }
  hud.setWorld(app.world);
  if (app.orders && !app.world.tick) app.command.frameStart(cam,app.world.player);
  const q = new URLSearchParams(location.search);
  q.set('seed', app.seed);
  // 直接双击打开（file://）时个别浏览器不允许改地址栏，失败就算了
  try { history.replaceState(null, '', location.pathname + '?' + q.toString()); } catch (e) { /* 不影响运行 */ }
  // 方便在控制台里核对可复现性
  window.emberline = {
    app, cam, director, effects, budget, renderer: renderer.backend, view: renderer,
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
  const shake = effects.onEvents(w.events, w, (x, y) => Math.abs(x - cam.x) * cam.zoom < cam.vw * 0.55 &&
    Math.abs(y - cam.y) * cam.zoom < cam.vh * 0.55);
  if (shake) cam.shake = Math.max(cam.shake, shake * Math.min(1.5, cam.zoom * 2));
  director.onEvents(w.events);
  hud.onEvents(w.events);
  audio.onEvents(w.events);
}

let last = performance.now(), acc = 0;
function frame(now) {
  const started = performance.now(), interval = now - last;
  const realDt = Math.max(0, Math.min(0.1, interval / 1000));
  last = now;
  const w = app.world;
  input.update(realDt);
  let simDt = 0;
  // 结算后再演几秒让爆炸放完，然后停表
  const running = !app.paused && (!w.over || w.time < w.endTime + 5);
  if (running) {
    acc += realDt * app.speed;
    let steps = 0;
    // 先完成 60Hz 下应推进的步数。延迟后的额外追帧分摊到后续帧，给输入、绘制和合成留时间。
    const normal = Math.ceil(app.speed / (60 * w.dt));
    while (acc >= w.dt && steps < 16) {
      tick(w);
      acc -= w.dt;
      steps++;
      if (acc >= w.dt && steps >= normal && performance.now() - started >= 8) break;
    }
    // 最多保留 16 步的时间债；从不跳过模拟中的某一步。
    acc = Math.min(acc, 16 * w.dt);
    simDt = steps * w.dt;
    if (simDt > 0) effects.update(simDt, w);
    if (effects.screen.kick) { cam.shake = Math.max(cam.shake, effects.screen.kick * Math.min(1.5, cam.zoom * 2)); effects.screen.kick = 0; }
  }
  const alpha = running ? Math.min(1, acc / w.dt) : 1;
  director.update(realDt, simDt, alpha, { paused: app.paused, speed: app.speed });
  audio.update(w, realDt);   // 持续音（黑洞低吼）跟着镜头调音量与声像
  app.orders?.prune();
  renderer.draw(w, cam, alpha, { orders: app.orders, effects, clean: app.clean, follow: director.followed, time: now / 1000 });
  hud.refresh(realDt);
  if (w.over && !app.paused) app.endHold += realDt;
  const ending = director.state.mode === 'auto' && !app.orders;
  const framed = director.state.cue?.kind === 'over' && director.state.dwell >= 2.2;
  if (w.over && !app.endShown && w.time >= w.endTime + 3.5 &&
      (!ending || (app.endHold >= 3.5 && framed) || app.endHold >= 7)) {
    app.endShown = true;
    hud.showEnd();
  }
  const previous = budget.level;
  budget.sample(interval, performance.now() - started, document.hidden, renderer.meshOn);
  if (budget.level !== previous) applyQuality();
  requestAnimationFrame(frame);
}

function applyQuality() {
  renderer.resize(cam, budget.level);
  document.getElementById('hud').classList.toggle('low-cost', budget.level > 0);
}

window.addEventListener('resize', applyQuality);
applyQuality();
const input = bindInput(canvas, cam, director, app);
start();
requestAnimationFrame(frame);
