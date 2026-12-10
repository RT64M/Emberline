// 画面风格开关：完整 3D 模型 / 几何图形。主菜单右上角与对局控制条各放一个，选项与图标只在这里定义；文案由调用方传入（两边各有文案表）。
// 状态本身不在这里：对局里是渲染器的 meshOn，主菜单里是 render/look.js 存下的偏好。
import { createSegmented } from './segmented.js';

const ICON = {
  // 立方体：顶面最亮、侧面次之，示意逐面打光的 3D 模型
  mesh: '<svg class="seg-ico" viewBox="0 0 16 16" aria-hidden="true">'
    + '<path d="M8 1.7 14 5.1 8 8.5 2 5.1z" fill="currentColor" fill-opacity=".5"/>'
    + '<path d="M8 8.5 14 5.1v6.8L8 15.3z" fill="currentColor" fill-opacity=".2"/>'
    + '<path d="M8 1.7 14 5.1v6.8L8 15.3 2 11.9V5.1zM2 5.1l6 3.4 6-3.4M8 8.5v6.8" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/></svg>',
  // 箭头形的平面轮廓：几何图形画法里舰船就是这样一块描边多边形
  flat: '<svg class="seg-ico" viewBox="0 0 16 16" aria-hidden="true">'
    + '<path d="M14.2 8 2.8 13.4 5.4 8 2.8 2.6z" fill="currentColor" fill-opacity=".14" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>',
};

// text: { mesh, flat, title }；on: 初始是否 3D 模型；onChange(on) 玩家改选时调用
export function createLookSwitch({ text, on, className = '', onChange }) {
  const seg = createSegmented({
    className: className ? `look ${className}` : 'look',
    label: text.title,
    value: on ? 'mesh' : 'flat',
    options: [
      { value: 'mesh', label: text.mesh, icon: ICON.mesh },
      { value: 'flat', label: text.flat, icon: ICON.flat },
    ],
    onChange: (v) => onChange(v === 'mesh'),
  });
  return {
    el: seg.el,
    get on() { return seg.value === 'mesh'; },
    set: (v) => seg.set(v ? 'mesh' : 'flat'),
    toggle: () => seg.pick(seg.value === 'mesh' ? 'flat' : 'mesh'),
    setDisabled: seg.setDisabled,
  };
}
