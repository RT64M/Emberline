// 音乐开关的图标：开是一个八分音符，关是同一个音符加一道斜杠。封面左上角与对局控制条共用，图标只在这里定义。
// 按钮上只画图标，文字（「音乐 开 / 关」）放进 title 与 aria-label，由调用方按各自文案表传入。
const NOTE = '<path d="M6.2 12.2V3.4l7-1.6v8.6" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>'
  + '<ellipse cx="4.4" cy="12.3" rx="2" ry="1.55" fill="currentColor"/>'
  + '<ellipse cx="11.4" cy="10.5" rx="2" ry="1.55" fill="currentColor"/>';
const SLASH = '<path d="M2 2 14.5 14.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>';

const svg = (on) => `<svg class="music-ico" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">${on ? NOTE : `<g opacity=".55">${NOTE}</g>${SLASH}`}</svg>`;

// 把按钮画成当前状态：text = { on, off }
export function paintMusicButton(button, on, text) {
  const label = on ? text.on : text.off;
  if (button.dataset.music === String(on)) return;   // 每帧刷新时状态没变就不重写 DOM
  button.dataset.music = String(on);
  button.innerHTML = svg(on);
  button.title = label + ' (B)';
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-pressed', String(on));
}
