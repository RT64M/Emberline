// 可复用的形状路径：浏览器原生 Path2D 之外，再把每条绘制指令记一份到 .cmds 上，
// 这样 Canvas 2D 直接用原生路径，WebGL 后端（render/gl）按记下的指令自己出几何。
// 指令格式：['M', x, y] / ['L', x, y] / ['A', x, y, r, a0, a1, ccw] / ['Z']
export function recordPath(build) {
  const native = typeof Path2D === 'function' ? new Path2D() : null;
  const cmds = [];
  build({
    moveTo(x, y) { if (native) native.moveTo(x, y); cmds.push(['M', x, y]); },
    lineTo(x, y) { if (native) native.lineTo(x, y); cmds.push(['L', x, y]); },
    arc(x, y, r, a0, a1, ccw = false) { if (native) native.arc(x, y, r, a0, a1, ccw); cmds.push(['A', x, y, r, a0, a1, ccw]); },
    closePath() { if (native) native.closePath(); cmds.push(['Z']); },
  });
  const p = native || {};
  p.cmds = cmds;
  return p;
}
