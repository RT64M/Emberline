// 只控制表现层。用实际帧间隔捕获 GPU / 合成压力，用主线程耗时提前为输入和合成留余量。
// 两次调档之间留出稳定期，恢复比降档慢；切后台、断点和载入造成的单帧延迟不计入。
export function createFrameBudget(mode) {
  let level = mode === 'lite' ? 3 : 0;
  let debt = 0, stable = 0, cooldown = 0;
  const fixed = mode === 'full' || mode === 'lite';
  return {
    get level() { return level; },
    sample(interval, cpu, hidden, model = false) {
      if (fixed) return;
      // 模型模式优先保留材质、原分辨率和细节。切回几何时重新测量。
      if (model) { level = debt = stable = cooldown = 0; return; }
      if (hidden || interval <= 0 || interval > 250) {
        debt = stable = 0;
        return;
      }
      const elapsed = Math.min(interval, 50);
      if (cooldown > 0) { cooldown -= elapsed; return; }
      const late = interval > 20 || cpu > 13;
      debt = Math.max(0, debt + (late ? (interval > 29 || cpu > 18 ? 3 : 2) : -0.5));
      stable = late || cpu > 9 ? 0 : stable + elapsed;
      if (debt >= 12 && level < 3) {
        level++;
        cooldown = 650;
      } else if (stable >= 6000 && level > 0) {
        level--;
        cooldown = 1000;
      } else {
        debt = Math.min(debt, 12);
        return;
      }
      debt = stable = 0;
    },
  };
}

// 画布内部分辨率独立于 CSS、相机和鼠标坐标。额外限制超大屏幕的填充量。
export function pixelRatio(level, ratio, width, height) {
  const native = Math.min(ratio || 1, 2);
  if (!level) return native;
  const scale = [1, .85, .72, .60][level];
  const limit = [Infinity, 2600000, 1700000, 1050000][level];
  const floor = Math.min(native, .75);
  return Math.max(floor, Math.min(native * scale, Math.sqrt(limit / Math.max(1, width * height))));
}
