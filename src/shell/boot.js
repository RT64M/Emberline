// 页面入口：先上封面与菜单，选好了再把对局交给 app/main.js。
// main.js 在载入的那一刻读地址栏参数并直接开战，所以这里的做法是「把选择写进地址栏，然后才载入它」——对局入口一行不用改。
import { createCover } from './cover.js';
import { createMenu } from './menu.js';
import { ATLAS_ENABLED, loadConfig, saveConfig, toQuery, menuQuery, hasMatchParams } from './config.js';
import { LANG } from '../i18n/lang.js';
import { S } from './text.js';
import { loadMeshPref, saveMeshPref, meshAvailable } from '../render/look.js';
import { createLookSwitch } from '../ui/lookswitch.js';
import { sound } from '../ui/sound/engine.js';
import { BGM } from '../ui/sound/clips.js';
import { paintMusicButton } from '../ui/musicicon.js';

const challenge = new URLSearchParams(location.search).get('ai')?.split(',').some(id => id.trim() === 'challenge');

async function launch() {
  if (challenge) {
    if (!import.meta.emberOffline && location.pathname.endsWith('/dev.html')) {
      throw Error('Local challenge preview is unavailable in the public build.');
    } else throw Error('Use dev.html for local challenge matches');
  }
  return import('../app/main.js');
}
const toMenu = () => { window.location.href = window.location.pathname + menuQuery(); };   // 去掉对局参数重新打开，就回到封面

// 对局界面是 main.js 那边建的；这里只在它建好之后往控制条和结算页各添一个返回菜单的按钮
function menuButton(cls, text) {
  const b = document.createElement('button');
  b.className = cls;
  b.textContent = text;
  b.title = S.inGame.menuTitle;
  b.onclick = toMenu;
  return b;
}
function mountBackLinks() {
  const bar = document.querySelector('#hud .controls');
  if (bar) bar.insertBefore(menuButton('btn sh-menu', S.inGame.menu), bar.lastElementChild);
  else document.body.append(menuButton('btn sh-menu sh-float', S.inGame.menu));
  const end = document.querySelector('#hud .end');
  if (!end) return;
  new MutationObserver(() => {
    const acts = end.querySelector('.acts');
    if (acts && !acts.querySelector('.sh-menu')) acts.append(menuButton('btn big sh-menu', S.inGame.back));
  }).observe(end, { childList: true });
}

function showShell() {
  const shell = document.createElement('div');
  shell.id = 'shell';
  const canvas = document.createElement('canvas');
  const ui = document.createElement('div');
  ui.className = 'sh-ui';
  shell.append(canvas, ui);
  document.body.append(shell);
  const cover = createCover(canvas);
  cover.start();
  // 右上角的画面风格开关：完整 3D 模型 / 几何图形，存下来带进对局（与对局控制条的开关、G 键是同一份偏好，见 render/look.js）。
  // 这台机器画不了 3D 模型（没有可用的 WebGL，或 ?render=canvas）时不放：对局里也只有几何图形，控制条上同样不显示
  const look = meshAvailable() && createLookSwitch({ text: S.look, on: loadMeshPref(), onChange: saveMeshPref });
  if (look) {
    const box = document.createElement('div');
    box.className = 'sh-look';
    const cap = document.createElement('em');
    cap.textContent = S.look.caption;
    cap.setAttribute('aria-hidden', 'true');
    box.append(cap, look.el);
    shell.append(box);
  }
  // 背景音乐从封面就开始放，进对局接着放不断开（首次打开还没有用户手势时，等第一次点击再响）。
  // 左上角的音乐开关与对局里的「音乐」按钮、B 键是同一个开关
  sound.music(BGM);
  const bMusic = document.createElement('button');
  bMusic.className = 'sh-link sh-music';
  const paintMusic = () => paintMusicButton(bMusic, sound.musicOn, S.music);
  bMusic.onclick = () => { sound.setMusic(!sound.musicOn); paintMusic(); };
  paintMusic();
  shell.append(bMusic);
  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (look && k === 'g') look.toggle();
    else if (k === 'b') bMusic.onclick();
  };
  window.addEventListener('keydown', onKey);

  createMenu(ui, loadConfig(), {
    onStart(cfg) {
      saveConfig(cfg);
      cover.ignite();
      shell.classList.add('sh-leaving');
      const url = window.location.pathname + '?' + toQuery(cfg);
      setTimeout(async () => {
        // 个别浏览器在 file:// 下不让改地址栏：那就带着参数重新打开，走「地址里已有参数」那条路
        try { window.history.replaceState(null, '', url); } catch (e) { window.location.href = url; return; }
        try {
          await launch();
          mountBackLinks();
          window.removeEventListener('keydown', onKey);
          shell.classList.add('sh-gone');
          setTimeout(() => { cover.stop(); shell.remove(); }, 800);
        } catch (e) {
          console.error(e);
          ui.innerHTML = `<p class="sh-fail">${S.loadFailed}</p>`;
          shell.classList.remove('sh-leaving');
        }
      }, 420);
    },
  });
}

// 页面语言与标题跟着界面语言走（样式里按 html[lang] 微调字距）
document.documentElement.lang = LANG;
document.title = S.pageTitle;

if (ATLAS_ENABLED && new URLSearchParams(location.search).get('atlas') === '1') {
  import('./atlas.js').then(m=>m.openAtlas());
} else if (hasMatchParams(window.location.search)) {
  launch().then(mountBackLinks).catch(error => {
    console.error(error);
    const message = document.createElement('p');
    message.className = 'sh-fail';
    message.setAttribute('role', 'alert');
    message.textContent = challenge ? S.challengeFailed : S.loadFailed;
    message.append(' ', menuButton('btn', S.inGame.back));
    document.body.append(message);
  });
} else showShell();
