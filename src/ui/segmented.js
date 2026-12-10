// 分段开关：几个互斥选项排成等宽的一条，选中那段下面垫一块会滑过去的底（.seg-thumb）。纯 DOM 组件，不认识游戏里的任何东西。
// 骨架样式在 app/style.css 的「分段开关」；配色与字号由所在位置定（对局控制条在 style.css，主菜单在 shell/shell.css）。
// 交互按单选组（radiogroup）：Tab 只停在选中的那段，方向键换选，空格 / 回车选中当前段；
// 鼠标或手指点选不抢焦点——否则焦点留在按钮上，之后按回车会再触发一次（对局里的快捷键也会被它截走）。
//   options: [{ value, label, icon }]，icon 是代码里写死的 SVG 字符串（不接用户输入）
//   onChange(value)：只在玩家改选时调；外部用 set() 同步状态时不调
export function createSegmented({ options, value, label = '', className = '', onChange }) {
  const root = document.createElement('div');
  root.className = className ? `seg ${className}` : 'seg';
  root.setAttribute('role', 'radiogroup');
  if (label) { root.setAttribute('aria-label', label); root.title = label; }
  root.style.setProperty('--n', options.length);
  const thumb = document.createElement('i');
  thumb.className = 'seg-thumb';
  thumb.setAttribute('aria-hidden', 'true');
  root.append(thumb);

  let cur, disabled = false;
  const btns = options.map((o) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'seg-opt';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', o.label);
    if (o.icon) b.insertAdjacentHTML('beforeend', o.icon);
    const t = document.createElement('span');
    t.textContent = o.label;
    b.append(t);
    b.addEventListener('mousedown', (e) => e.preventDefault());   // 点选不抢焦点
    b.addEventListener('click', () => choose(o.value));
    root.append(b);
    return b;
  });
  const indexOf = (v) => options.findIndex((o) => o.value === v);

  function paint(v) {
    cur = v;
    const i = Math.max(0, indexOf(v));
    root.style.setProperty('--i', i);
    btns.forEach((b, k) => {
      b.classList.toggle('on', k === i);
      b.setAttribute('aria-checked', String(k === i));
      b.tabIndex = k === i && !disabled ? 0 : -1;
    });
  }
  function choose(v, focus) {
    if (disabled || indexOf(v) < 0) return;
    if (v !== cur) {
      paint(v);
      if (onChange) onChange(v);
    }
    if (focus) btns[indexOf(v)].focus();
  }

  root.addEventListener('keydown', (e) => {
    if (disabled || e.metaKey || e.ctrlKey || e.altKey) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const at = btns.indexOf(document.activeElement);
    if (step) choose(options[(indexOf(cur) + step + options.length) % options.length].value, true);
    else if ((e.key === ' ' || e.key === 'Enter') && at >= 0) choose(options[at].value, true);
    else return;
    // 自己处理掉的键不再往外传：主菜单的方向键导航、对局里空格暂停都不该同时生效
    e.preventDefault();
    e.stopPropagation();
  });

  paint(value);
  // 初始位置直接摆好，挂上页面之后再打开滑动动画（否则一出现就从第一段滑过来）
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('seg-anim')));

  return {
    el: root,
    get value() { return cur; },
    // 按外部状态对齐：不调 onChange；状态没变时什么也不做，可以每帧调
    set(v) { if (v !== cur && indexOf(v) >= 0) paint(v); },
    // 当作玩家选了它（快捷键用）：会调 onChange
    pick(v) { choose(v); },
    setDisabled(d) {
      disabled = !!d;
      root.setAttribute('aria-disabled', String(disabled));
      btns.forEach((b) => { b.disabled = disabled; });
      paint(cur);
    },
  };
}
