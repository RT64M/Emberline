// 页面入口：先上封面与菜单，选好了再把对局交给 app/main.js。
// main.js 在载入的那一刻读地址栏参数并直接开战，所以这里的做法是「把选择写进地址栏，然后才载入它」——对局入口一行不用改。
import { createCover } from './cover.js';
import { createMenu } from './menu.js';
import { loadConfig, saveConfig, toQuery, menuQuery, hasMatchParams } from './config.js';
import { LANG } from '../i18n/lang.js';
import { S } from './text.js';
import { sound } from '../ui/sound/engine.js';

const launch = () => import('../app/main.js');
const toMenu = () => { window.location.href = window.location.pathname + menuQuery(); };   // 去掉对局参数重新打开，就回到封面

// 对局界面是 main.js 那边建的；这里只在它建好之后往控制条和结算页各添一个返回菜单的按钮
function mountBackLinks() {
  const button = (cls, text) => {
    const b = document.createElement('button');
    b.className = cls;
    b.textContent = text;
    b.title = S.inGame.menuTitle;
    b.onclick = toMenu;
    return b;
  };
  const bar = document.querySelector('#hud .controls');
  if (bar) bar.insertBefore(button('btn sh-menu', S.inGame.menu), bar.lastElementChild);
  else document.body.append(button('btn sh-menu sh-float', S.inGame.menu));
  const end = document.querySelector('#hud .end');
  if (!end) return;
  new MutationObserver(() => {
    const acts = end.querySelector('.acts');
    if (acts && !acts.querySelector('.sh-menu')) acts.append(button('btn big sh-menu', S.inGame.back));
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
  sound.music('bgm_menu');   // 首次打开还没有用户手势时，等第一次点击再响
  // 右上角的音乐开关（与对局里的「音乐」按钮、B 键是同一个开关）
  const bMusic = document.createElement('button');
  bMusic.className = 'sh-link sh-music';
  const paint = () => { bMusic.textContent = sound.musicOn ? S.music.on : S.music.off; };
  bMusic.onclick = () => { sound.setMusic(!sound.musicOn); paint(); };
  paint();
  shell.append(bMusic);
  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === 'INPUT') return;
    if (e.key.toLowerCase() === 'b') bMusic.onclick();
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

if (hasMatchParams(window.location.search)) launch().then(mountBackLinks);
else showShell();
