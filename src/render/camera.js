// 用真实秒和屏幕上的位移来规划运镜。模拟加速只改变被摄物的速度。
export const CAM_MOTION = {
  minDur: 0.94, maxDur: 2.45,
  cutSpan: 0.68,       // 相对较宽的那端，视野重叠太少就剪接
  cutLogZoom: 1.33,    // 大于约 3.8 倍的景别跳跃，开场除外
  posFreq: 7.0, zoomFreq: 5.2, followFreq: 8.8,
  velSmooth: 4.5, followVelSmooth: 6,
  maxDt: 0.1, shakeDecay: 6, shakeStop: 0.15,
};

const ease = t => t * t * t * (10 + t * (6 * t - 15));

// 临界阻尼的解析解。target 是本帧末位置，先反推帧首的相对位移。
// 从而一个已经和主体同速的镜头，在任意帧率下都能保持相对静止。
function dampTrack(cur, vel, target, tvel, freq, dt) {
  const d = cur - target + tvel * dt;
  const rv = vel - tvel, a = rv + freq * d;
  const e = Math.exp(-freq * dt);
  return [target + (d + a * dt) * e, tvel + (rv - freq * a * dt) * e];
}

export function createCamera() {
  // 内部运动状态：仅通过公开运镜方法读写，手动接管 / zoomAt / fit 时自动清空
  let tr = null;
  let vx = 0, vy = 0, vlz = 0;
  let hasPrev = false, ptx = 0, pty = 0;
  let tvx = 0, tvy = 0;

  const cam = {
    x: 0, y: 0, zoom: 0.2, vw: 1, vh: 1, shake: 0, sx: 0, sy: 0,
    maxZoom: 3.2, fitSize: 0, lastEdit: null, reducedMotion: false,
    // 最小缩放 = 当前视口装下整张地图时的 0.8 倍，随窗口尺寸实时变化（只在 fit 时算一次的话，
    // 窗口变化后导演的全局镜头会算出低于旧下限的目标，镜头永远到不了位，导演就一直卡在全局）
    get minZoom() { return this.fitSize ? (Math.min(this.vw, this.vh) / (this.fitSize * 1.02)) * 0.8 : 0.04; },

    toScreenX(wx) { return (wx - this.x) * this.zoom + this.vw / 2; },
    toScreenY(wy) { return (wy - this.y) * this.zoom + this.vh / 2; },
    toWorldX(sx) { return (sx - this.vw / 2) / this.zoom + this.x; },
    toWorldY(sy) { return (sy - this.vh / 2) / this.zoom + this.y; },

    clampZoom(z) {
      return Math.min(this.maxZoom, Math.max(this.minZoom, z));
    },

    // 立即中止一切自动转场与惯性速度（玩家拖拽、滚轮或切换模式时调用）
    stopMotion() {
      tr = null;
      vx = 0; vy = 0; vlz = 0;
      hasPrev = false; tvx = 0; tvy = 0;
    },

    // 以屏幕上某点为中心缩放
    zoomAt(sx, sy, factor) {
      this.stopMotion();
      const wx = this.toWorldX(sx), wy = this.toWorldY(sy);
      this.zoom = this.clampZoom(this.zoom * factor);
      this.x = wx - (sx - this.vw / 2) / this.zoom;
      this.y = wy - (sy - this.vh / 2) / this.zoom;
    },

    fit(size) {
      this.stopMotion();
      this.x = size / 2; this.y = size / 2;
      this.fitSize = size;
      this.shakeTime = this.shake = this.sx = this.sy = 0;
      this.lastEdit = null;
      this.zoom = Math.min(this.vw, this.vh) / (size * 1.02);
    },

    // 远场直接剪接。近场将位移按视口宽、高分别归一化，竖屏横移与横屏纵移也受约束。
    startTransition(toX, toY, toZoom, opts = {}) {
      const z0 = this.clampZoom(this.zoom), z1 = this.clampZoom(toZoom);
      const span = Math.hypot((toX - this.x) / this.vw, (toY - this.y) / this.vh) * Math.min(z0, z1);
      const dz = Math.abs(Math.log(z1 / z0));
      this.stopMotion();
      if (opts.cut || (this.reducedMotion && (span > 0.18 || dz > 0.32)) ||
          (!opts.establish && (span > CAM_MOTION.cutSpan || dz > CAM_MOTION.cutLogZoom))) {
        this.lastEdit = 'cut';
        this.x = toX; this.y = toY; this.zoom = z1;
        this.shake = this.sx = this.sy = 0;
        return;
      }
      this.lastEdit = 'move';
      const duration = 0.78 + span * 1.32 + dz * 0.64;
      const dur = opts.duration ?? Math.min(CAM_MOTION.maxDur, Math.max(CAM_MOTION.minDur,
        opts.curve === 'brisk' ? duration * 0.84 : duration));
      tr = { t: 0, dur: Math.max(0.25, dur), sx: this.x, sy: this.y, z0 };
      hasPrev = true; ptx = toX; pty = toY;
    },

    stepMotion(tx, ty, tz, realDt, simDt = 0, opts = {}) {
      const dt = Math.min(CAM_MOTION.maxDt, Math.max(0, realDt));
      if (!dt) return;
      const targetZ = this.clampZoom(tz);
      if (hasPrev) {
        const k = 1 - Math.exp(-dt * CAM_MOTION.velSmooth);
        tvx += ((tx - ptx) / dt - tvx) * k;
        tvy += ((ty - pty) / dt - tvy) * k;
      }
      hasPrev = true; ptx = tx; pty = ty;
      if (tr) {
        tr.t += dt;
        const u = Math.min(1, tr.t / tr.dur), s = ease(u);
        const z = this.clampZoom(tr.z0 * Math.pow(targetZ / tr.z0, s));
        // 推近时让目标在屏幕上沿直线入画。拉远时让起点沿相反路径退出。
        // 直接插值世界坐标会在放大时先把主体推到画外，再猛地追上。
        const p = targetZ > tr.z0 ? 1 - (1 - s) * tr.z0 / z : s * targetZ / z;
        this.x = tr.sx + (tx - tr.sx) * p;
        this.y = tr.sy + (ty - tr.sy) * p;
        this.zoom = z;
        if (u >= 1) {
          tr = null;
          vx = tvx * (opts.feed ?? 0); vy = tvy * (opts.feed ?? 0); vlz = 0;
        }
        return;
      }
      const freq = opts.posFreq ?? CAM_MOTION.posFreq;
      const feed = opts.feed ?? 0;
      [this.x, vx] = dampTrack(this.x, vx, tx, tvx * feed, freq, dt);
      [this.y, vy] = dampTrack(this.y, vy, ty, tvy * feed, freq, dt);
      let nextLz;
      [nextLz, vlz] = dampTrack(Math.log(this.zoom), vlz, Math.log(targetZ), 0,
        opts.zoomFreq ?? CAM_MOTION.zoomFreq, dt);
      this.zoom = this.clampZoom(Math.exp(nextLz));
    },

    // 单舰跟随专用的平滑阻尼步进
    stepFollow(tx, ty, realDt) {
      const rdt = Math.min(CAM_MOTION.maxDt, Math.max(0, realDt));
      if (rdt <= 0) return;
      tr = null;
      if (hasPrev) {
        const jump = Math.hypot(tx - ptx, ty - pty) * this.zoom;
        if (jump > Math.max(this.vw, this.vh) * 0.3) { tvx = 0; tvy = 0; }
        else {
          const vk = 1 - Math.exp(-rdt * CAM_MOTION.followVelSmooth);
          tvx += ((tx - ptx) / rdt - tvx) * vk;
          tvy += ((ty - pty) / rdt - tvy) * vk;
        }
      } else { hasPrev = true; tvx = 0; tvy = 0; }
      ptx = tx; pty = ty;
      [this.x, vx] = dampTrack(this.x, vx, tx, tvx, CAM_MOTION.followFreq, rdt);
      [this.y, vy] = dampTrack(this.y, vy, ty, tvy, CAM_MOTION.followFreq, rdt);
    },

    // 有限幅度的衰减振动，按时间采样，暂停后不会随机抖动。
    shakeTime: 0,
    decayShake(realDt) {
      const rdt = Math.min(CAM_MOTION.maxDt, Math.max(0, realDt));
      this.shakeTime += rdt;
      this.shake *= Math.exp(-rdt * CAM_MOTION.shakeDecay);
      if (this.reducedMotion || this.shake < CAM_MOTION.shakeStop) this.shake = 0;
      const a = Math.min(5, this.shake * 0.38), t = this.shakeTime;
      this.sx = a * (0.7 * Math.sin(41 * t) + 0.3 * Math.sin(67 * t));
      this.sy = a * (0.6 * Math.cos(53 * t) + 0.4 * Math.cos(31 * t));
    },

    get inTransition() { return tr !== null; },
    get transitionProgress() { return tr ? Math.min(1, tr.t / tr.dur) : 1; },
  };

  return cam;
}
