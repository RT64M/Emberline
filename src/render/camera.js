// 相机：世界坐标 ↔ 屏幕坐标，以及面向导演镜头的电影级运镜（弧线转场 + 速度前馈临界阻尼跟踪）。
// zoom 的单位是「每个世界单位多少 CSS 像素」。

// 运镜运动学参数表（集中可调）
export const CAM_MOTION = {
  minDur: 0.72,        // 最短转场时长（秒，近中距换景）
  maxDur: 1.65,        // 最长转场时长（秒，跨星域大转场）
  distRef: 3.0,        // 跨度达到几个视口长边时取满转场时长
  zoomRef: 1.5,        // 对数缩放变化达到多少时取满转场时长
  arcThreshold: 0.8,   // 跨度超过多少个视口长边才启用「先微拉再落」的抛物线变焦弧
  arcMax: 0.36,        // 抛物线中段最大额外拉远幅度（对数空间，约缩到 0.70 倍）
  arcSpan: 3.2,        // 跨度达到几个视口长边时取满弧高
  posFreq: 4.5,        // 跟踪期位置临界阻尼角频率（配合速度前馈，无滞后无超调；偏低让镜头沉稳不跟着小抖）
  zoomFreq: 3.4,       // 跟踪期缩放临界阻尼角频率（略柔于位置，推拉更具呼吸感）
  followFreq: 8.8,     // 单舰跟随模式的位置阻尼角频率
  followVelSmooth: 6,  // 单舰跟随时目标速度估计的低通平滑速率（滤掉模拟步与渲染帧不同步造成的逐帧速度跳变）
  velSmooth: 2.5,      // 目标速度估计的低通平滑速率（够低才不会把目标微抖放大成来回摆）
  speedBoostMax: 1.55, // 高流速（4×/8×）下转场速度的温和倍率上限，避免迟钝也不致眩晕
  maxDt: 0.1,          // 单帧现实时间步长上限
  maxTrackDt: 0.22,    // 高流速跟踪时的单帧等效步长上限
  shakeDecay: 6,       // 镜头震动衰减速率
  shakeStop: 0.2,      // 震动低于此像素值直接归零
};

// 电影级缓动曲线：起落速度与加速度均为零（五次 S 曲线），另提供更果断的抢拍曲线与柔和开场曲线。
const CURVES = {
  cinema: (u) => u * u * u * (u * (u * 6 - 15) + 10),
  brisk: (u) => {
    const s = u * u * u * (u * (u * 6 - 15) + 10);
    const out = 1 - (1 - u) * (1 - u) * (1 - u);
    return s * 0.55 + out * 0.45;
  },
  gentle: (u) => {
    const s = u * u * (3 - 2 * u);
    return s * s * (3 - 2 * s);
  },
};

// 带目标速度前馈的临界阻尼弹簧：无超调、大步长绝对稳定，追踪匀速移动编队时稳态滞后为零。
function dampTrack(cur, vel, target, tvel, freq, dt) {
  const fdt = freq * dt;
  if (fdt > 20) return [target, tvel];
  const d = cur - target;
  const rv = vel - tvel;
  const e = Math.exp(-fdt);
  const next = target + (d + (rv + freq * d) * dt) * e;
  const nextVel = tvel + (rv - freq * (rv + freq * d) * dt) * e;
  return [next, nextVel];
}

export function createCamera() {
  // 内部运动状态：仅通过公开运镜方法读写，手动接管 / zoomAt / fit 时自动清空
  let tr = null;
  let vx = 0, vy = 0, vlz = 0;
  let hasPrev = false, ptx = 0, pty = 0;
  let tvx = 0, tvy = 0;

  const cam = {
    x: 0, y: 0, zoom: 0.2, vw: 1, vh: 1, shake: 0, sx: 0, sy: 0,
    maxZoom: 3.2, fitSize: 0,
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
      this.zoom = Math.min(this.vw, this.vh) / (size * 1.02);
    },

    // 启动一段带 S 曲线缓动与抛物线微拉弧线的转场；终点在 stepMotion 中实时追踪移动目标。
    startTransition(toX, toY, toZoom, opts = {}) {
      const z0 = Math.max(1e-4, this.zoom);
      const z1 = this.clampZoom(toZoom);
      const viewMax = Math.max(1, Math.max(this.vw, this.vh));
      const span = Math.hypot(toX - this.x, toY - this.y) * Math.min(z0, z1) / viewMax;
      const dz = Math.abs(Math.log(z1 / z0));
      const frac = Math.min(1, Math.max(span / CAM_MOTION.distRef, dz / CAM_MOTION.zoomRef));
      const dur = opts.duration ?? (CAM_MOTION.minDur + (CAM_MOTION.maxDur - CAM_MOTION.minDur) * Math.sqrt(frac));

      // 仅在横向跨度足够大时启用「先轻抬再落入」弧线，且绝不低于全局最小倍率
      let arc = opts.arc;
      if (arc === undefined) {
        if (span > CAM_MOTION.arcThreshold) {
          const k = Math.min(1, (span - CAM_MOTION.arcThreshold) / (CAM_MOTION.arcSpan - CAM_MOTION.arcThreshold));
          arc = CAM_MOTION.arcMax * k;
        } else {
          arc = 0;
        }
      }
      const slz = Math.log(z0), elz = Math.log(z1);
      const midLz = (slz + elz) * 0.5;
      const minLz = Math.log(this.minZoom * 1.12);
      arc = Math.max(0, Math.min(arc, Math.max(0, midLz - minLz)));

      tr = {
        t: 0,
        dur: Math.max(0.25, dur),
        sx: this.x,
        sy: this.y,
        slz,
        arc,
        curve: CURVES[opts.curve] ? opts.curve : 'cinema',
      };
      vx = 0; vy = 0; vlz = 0;
      hasPrev = true; ptx = toX; pty = toY;
      tvx = 0; tvy = 0;
    },

    // 推进一帧自动运镜：转场中按弧线精准落向实时目标；到位后由速度前馈临界阻尼弹簧平滑跟踪。
    stepMotion(tx, ty, tz, realDt, simDt = 0, opts = {}) {
      const rdt = Math.min(CAM_MOTION.maxDt, Math.max(0, realDt));
      if (rdt <= 0) return;
      const targetZ = this.clampZoom(tz);
      const targetLz = Math.log(targetZ);

      const trackScale = opts.tracking ? 1 : 3;
      const dt = Math.min(CAM_MOTION.maxTrackDt, Math.max(rdt, simDt / trackScale));

      // 估计目标平滑速度（按现实时间 rdt 计算，避免 30Hz 模拟与 60Hz 渲染交替造成的估算抖动）
      if (hasPrev) {
        const vk = 1 - Math.exp(-rdt * CAM_MOTION.velSmooth);
        const rawVx = (tx - ptx) / rdt;
        const rawVy = (ty - pty) / rdt;
        // 仅在小步连续移动时采纳速度前馈，防止大跳变产生尖峰
        const jumpPx = Math.hypot(tx - ptx, ty - pty) * Math.min(this.zoom, targetZ);
        if (jumpPx < Math.max(this.vw, this.vh) * 0.25) {
          tvx += (rawVx - tvx) * vk;
          tvy += (rawVy - tvy) * vk;
        } else {
          tvx = 0; tvy = 0;
        }
      } else {
        hasPrev = true;
      }
      ptx = tx; pty = ty;

      if (tr) {
        const rate = simDt > rdt * 1.5 ? Math.min(CAM_MOTION.speedBoostMax, 1 + (simDt / rdt - 1) * 0.1) : 1;
        tr.t += rdt * rate;
        const u = Math.min(1, tr.t / tr.dur);
        const s = CURVES[tr.curve](u);
        const sinU = Math.sin(Math.PI * u);
        this.x = tr.sx + (tx - tr.sx) * s;
        this.y = tr.sy + (ty - tr.sy) * s;
        const nlz = Math.min(Math.log(this.maxZoom), Math.max(Math.log(this.minZoom),
          tr.slz + (targetLz - tr.slz) * s - tr.arc * sinU * sinU));
        this.zoom = this.clampZoom(Math.exp(nlz));
        if (u >= 1) {
          // S 曲线终点相对目标的切线速度为零：直接继承目标速度交接，绝无缩放或位移超调
          tr = null;
          vx = tvx;
          vy = tvy;
          vlz = 0;
        }
        return;
      }

      const pFreq = opts.posFreq ?? CAM_MOTION.posFreq;
      const zFreq = opts.zoomFreq ?? CAM_MOTION.zoomFreq;
      [this.x, vx] = dampTrack(this.x, vx, tx, tvx, pFreq, dt);
      [this.y, vy] = dampTrack(this.y, vy, ty, tvy, pFreq, dt);
      const curLz = Math.log(Math.max(1e-4, this.zoom));
      let nextLz;
      // 缩放不加速度前馈：导演给的景别目标要么不动、要么整段平滑滑行，前馈只会在目标停下后多冲一截再弹回
      [nextLz, vlz] = dampTrack(curLz, vlz, targetLz, 0, zFreq, dt);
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

    // 衰减镜头震动
    decayShake(realDt) {
      const rdt = Math.min(CAM_MOTION.maxDt, Math.max(0, realDt));
      this.shake *= Math.exp(-rdt * CAM_MOTION.shakeDecay);
      if (this.shake < CAM_MOTION.shakeStop) this.shake = 0;
    },

    get inTransition() { return tr !== null; },
    get transitionProgress() { return tr ? Math.min(1, tr.t / tr.dur) : 1; },
  };

  return cam;
}
