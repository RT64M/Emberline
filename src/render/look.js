// 画面风格偏好：完整 3D 模型（桌面默认）还是几何图形（手机默认）。主菜单、对局控制条、G 键共用这一份。
// 存在 localStorage；地址栏 ?mesh=0 / ?mesh=1 只管这一次打开、不改存下的偏好——但玩家亲手切换过一次，它就作废，
// 以玩家的选择为准（否则从带 ?mesh=1 的地址进菜单、切到几何再开战，对局仍会是 3D 模型）。
import { glAvailable } from './gl/device.js';

const KEY = 'emberline.mesh';
const fromUrl = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('mesh');
let once = fromUrl === '0' || fromUrl === '1' ? fromUrl === '1' : null;

// 手机：触屏为主、屏幕短边不超过 600 CSS 像素（平板、触屏笔记本不算）。手机上默认几何图形——
// 实测（2026-12-10，6 方无间断高压局）模型画风近景时绘制的 CPU 耗时约是几何的 2.5 倍，桌面上有余量，手机上没测过、留余量。
function isPhone() {
  if (typeof window === 'undefined' || !window.matchMedia || !window.screen) return false;
  return window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 600;
}

export function loadMeshPref() {
  if (once !== null) return once;
  try {
    const v = localStorage.getItem(KEY);
    if (v !== null) return v !== '0';   // 玩家选过就听玩家的
  } catch (e) { /* 读不了就按默认 */ }
  return !isPhone();
}

export function saveMeshPref(on) {
  // 即使浏览器禁止写入 localStorage，也让本页对局沿用刚在菜单里选的画面。
  once = !!on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* 存不了就只在本次生效 */ }
}

// 这台机器上能不能画 3D 模型：只有 WebGL 后端画得出；?render=canvas 强制原生 2D 时也不能。
// 对局里以渲染器实际拿到的后端为准（renderer.canMesh）；外壳还没有渲染器，用这个先问一句，结果记住。
let can = null;
export function meshAvailable() {
  if (can === null) can = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('render') === 'canvas') && glAvailable();
  return can;
}
