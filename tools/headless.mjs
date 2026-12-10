// 无画面运行器。
//   node tools/headless.mjs --seed 7 --factions helios,veil      单局摘要
//   node tools/headless.mjs --seed 7 --check                     同种子跑两遍比对哈希
//   node tools/headless.mjs --runs 20 --factions helios,veil     批量胜率与局长
//   node tools/headless.mjs --matrix --runs 10                   所有势力两两对战
//   node tools/headless.mjs --ai mybot,default --runs 20          按势力顺序指定 AI（sim/ai/brains 里的名字），其余用法照旧
//   node tools/headless.mjs --versus mybot,default --runs 2       两套 AI 对打：16 种势力组合 × runs 个种子 × 左右换边
//   加 --trace 每 30 秒打印一行局势
//   加 --endless 跑无间断模式（不会结束，配合 --max 指定跑多少秒）
//   加 --endgame classic|core|invasion 指定终局机制（不写按种子抽）
import { createWorld, step, hashWorld } from '../src/sim/world.js';
import { FACTIONS, UNIT_DEFS } from '../src/data/index.js';
import { tr } from '../src/i18n/lang.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
const flag = (k) => args.includes('--' + k);

const seed = Number(opt('seed', 1));
const n = opt('n', null);
const all = Object.keys(FACTIONS);
const factions = n ? Array.from({ length: Number(n) }, (_, i) => all[i % all.length]) : opt('factions', 'helios,veil').split(',');
const maxTime = Number(opt('max', 1500));
const ai = opt('ai', null)?.split(',') ?? null;
const endless = flag('endless');
const endgame = opt('endgame', null);
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function run(seed, factions, trace, brains = ai) {
  const w = createWorld({ seed, factions, ai: brains, endless, endgame });
  let firstHit = 0, peakUnits = 0, peakProj = 0;
  const hulls = {};
  const H = (id) => (hulls[id] ||= { built: 0, lost: 0, killed: 0 });
  const t0 = performance.now();
  while (!w.over && w.time < maxTime) {
    step(w);
    if (!firstHit) for (const e of w.events) if (e.t === 'hit' || e.t === 'death') { firstHit = w.time; break; }
    for (const e of w.events) {
      if (e.t === 'built') H(e.u.defId).built++;
      else if (e.t === 'death' && e.killer) { H(e.u.defId).lost++; H(e.killer.defId).killed += e.u.value; }
    }
    if (w.units.length > peakUnits) peakUnits = w.units.length;
    if (w.projectiles.length > peakProj) peakProj = w.projectiles.length;
    if (trace) {
      for (const e of w.events) {
        if (e.t === 'eliminated') console.log(`  ${fmt(w.time)} ✖ ${tr(w.factions[e.f].short)} 出局（击毁者：${e.by >= 0 ? tr(w.factions[e.by].short) : '自燃'}）`);
        if (e.t === 'death' && e.u.prod) console.log(`  ${fmt(w.time)} ▼ ${tr(w.factions[e.u.f].short)} 失去${tr(e.u.def.name)}`);
        if (e.t === 'finale') console.log(`  ${fmt(w.time)} ☢ 终局决战：全场停产`);
        if (e.t === 'burn') console.log(`  ${fmt(w.time)} ☢ 母星开始自燃`);
        if (e.t === 'reinforce') console.log(`  ${fmt(w.time)} ✚ ${tr(w.factions[e.f].short)} 增援 ${e.ships} 艘（${tr(e.cond.text)}）`);
        if (e.t === 'exile') console.log(`  ${fmt(w.time)} ▼ ${tr(w.factions[e.f].short)} 母星陷落，流亡`);
        if (e.t === 'restored') console.log(`  ${fmt(w.time)} ▲ ${tr(w.factions[e.f].short)} 复国`);
        if (e.t === 'coreRise') console.log(`  ${fmt(w.time)} ◎ 星核升起`);
        if (e.t === 'coreProgress') console.log(`  ${fmt(w.time)} ◎ ${tr(w.factions[e.f].short)} 星核进度 ${e.p * 100}%`);
        if (e.t === 'swBuild') console.log(`  ${fmt(w.time)} ✦ ${tr(w.factions[e.f].short)} 开工建造 Lv6 武器`);
        if (e.t === 'swLost') console.log(`  ${fmt(w.time)} ✦ ${tr(w.factions[e.f].short)} 的 Lv6 武器被摧毁（${e.phase}）`);
        if (e.t === 'swFire') console.log(`  ${fmt(w.time)} ✦ ${tr(w.factions[e.f].short)} Lv6 开火：${e.mode === 'base' ? '重创 ' + tr(w.factions[e.to].short) + ' 母星' : '打舰队'}`);
        if (e.t === 'invArrive') console.log(`  ${fmt(w.time)} ☣ 入侵者到达，总兵力 ${Math.round(e.total)}`);
        if (e.t === 'invWave') console.log(`  ${fmt(w.time)} ☣ 入侵部队 ${e.n} 艘 → ${tr(w.factions[e.goal].short)}`);
        if (e.t === 'invRage') console.log(`  ${fmt(w.time)} ☣ 入侵者狂暴${e.k ? ` ×${e.k}` : ''}`);
        if (e.t === 'invMotherDown') console.log(`  ${fmt(w.time)} ☣ 母舰被击毁`);
      }
      if (w.tick % 900 === 0) {
        console.log(`  ${fmt(w.time)} ` + w.factions.filter((F) => !F.invader).map((F) => F.alive
          ? `${tr(F.short)} 战力${Math.round(F.strength)} 舰${F.ships} 设施${F.facs.length} 节点${F.nodes} 建造×${F.buildMul.toFixed(2)} 收入${F.income.toFixed(1)} 存款${Math.round(F.credits)} 母星${Math.round((F.home.hp / F.home.maxHp) * 100)}% ${F.ai.stance}`
          : `${tr(F.short)} ✖`).join(' | ') + ` | 弹药${w.projectiles.length}`);
      }
    }
  }
  const ms = performance.now() - t0;
  return { w, firstHit, peakUnits, peakProj, ms, hulls, hash: hashWorld(w) };
}

function summary(r) {
  const { w } = r;
  console.log(`种子 ${w.seed}｜${w.factions.filter((F) => !F.invader).map((F) => label(F.id, F.brain.id)).join(' vs ')}`);
  console.log(`终局：${tr(w.endgame.def.name)}｜胜者：${w.winner >= 0 ? tr(w.factions[w.winner].name) : '未分胜负'}（${w.endHow || '-'}）｜时长 ${fmt(w.time)}｜首次交火 ${r.firstHit.toFixed(1)}s`);
  if (w.invasion) console.log(`入侵：${w.invasion.result || w.invasion.phase}｜得分 ` + w.factions.filter((F) => !F.invader).map((F) => `${tr(F.short)} ${F.score.toFixed(1)}（${F.invKills}）`).join(' '));
  console.log(`峰值：单位 ${r.peakUnits}，弹药 ${r.peakProj}｜${w.tick} 步用时 ${r.ms.toFixed(0)}ms（${(r.ms / w.tick).toFixed(3)} ms/步）`);
  for (const F of w.factions) {
    if (F.invader) { console.log(`  ${tr(F.short)} 击毁${F.stats.kills} 伤害${Math.round(F.stats.dmg)}`); continue; }
    const s = F.stats;
    console.log(`  ${tr(F.short).padEnd(4, '　')} 建造${s.built} 损失${s.lost} 击毁${s.kills} 失去设施${s.facLost} 拦截${s.intercepts} 伤害${Math.round(s.dmg)}${F.alive ? '' : `  ✖ ${fmt(F.diedAt)}`}`);
  }
  if (flag('hulls')) for (const [id, h] of Object.entries(r.hulls)) {
    const d = UNIT_DEFS[id];
    console.log(`    ${id.padEnd(20)} 造${String(h.built).padStart(4)} 损${String(h.lost).padStart(4)} 击毁价值${String(h.killed).padStart(6)}  每造价击毁${d.cost && h.built ? (h.killed / (h.built * d.cost)).toFixed(2) : '-'}`);
  }
  console.log(`状态哈希 ${r.hash}`);
}

// 势力名后面带上非默认的 AI 名
const label = (f, brain) => tr(FACTIONS[f].short) + (brain && brain !== 'default' ? `[${brain}]` : '');

function batch(factions, runs, quiet, brains = ai) {
  const wins = factions.map(() => 0);
  let total = 0, first = 0, undecided = 0, minT = Infinity, maxT = 0;
  for (let i = 0; i < runs; i++) {
    // 轮换出生位，抵消地图朝向带来的偏差
    const rot = factions.map((_, k) => factions[(k + i) % factions.length]);
    const rotAi = brains && factions.map((_, k) => brains[(k + i) % factions.length]);
    const r = run(seed + i, rot, false, rotAi);
    if (r.w.winner >= 0) wins[(r.w.winner + i) % factions.length]++; else undecided++;
    total += r.w.time; first += r.firstHit;
    minT = Math.min(minT, r.w.time); maxT = Math.max(maxT, r.w.time);
  }
  const line = factions.map((f, i) => `${label(f, brains?.[i])} ${wins[i]}`).join(' : ');
  if (!quiet) console.log(`${runs} 局｜${line}｜未决 ${undecided}｜平均 ${fmt(total / runs)}（${fmt(minT)}–${fmt(maxT)}）｜首战 ${(first / runs).toFixed(1)}s`);
  return { wins, avg: total / runs, line, minT, maxT, first: first / runs };
}

if (flag('check')) {
  const a = run(seed, factions, false), b = run(seed, factions, false);
  summary(a);
  console.log(a.hash === b.hash ? `✔ 可复现：两次运行哈希一致（${a.hash}）` : `✘ 不一致：${a.hash} ≠ ${b.hash}`);
  process.exit(a.hash === b.hash ? 0 : 1);
} else if (opt('versus', null)) {
  // 两套 AI 轮流执掌每一种势力组合（含同势力内战），每个种子再左右换出生位各打一局：
  // 势力强弱、出生位优劣对双方完全对称，同一套 AI 自己打自己必然平分。
  const pair = opt('versus').split(',');
  if (pair.length !== 2) throw new Error('--versus 需要两个 AI 名字，例如 --versus mybot,default');
  const runs = Number(opt('runs', 2));
  const score = [0, 0];
  let games = 0;
  for (const a of all) for (const b of all) {
    const won = [0, 0];
    for (let i = 0; i < runs; i++) for (const swap of [false, true]) {
      const r = run(seed + i, swap ? [b, a] : [a, b], false, swap ? [pair[1], pair[0]] : pair);
      if (r.w.winner >= 0) won[(r.w.winner === 0) === !swap ? 0 : 1]++;
      games++;
    }
    score[0] += won[0]; score[1] += won[1];
    console.log(`${label(a, pair[0])} ${won[0]} : ${label(b, pair[1])} ${won[1]}`);
  }
  console.log(`${games} 局｜${pair[0]} ${score[0]} : ${pair[1]} ${score[1]}｜未决 ${games - score[0] - score[1]}`);
} else if (flag('matrix')) {
  const runs = Number(opt('runs', 10));
  const score = Object.fromEntries(all.map((f) => [f, 0]));
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const r = batch([all[i], all[j]], runs, true);
    score[all[i]] += r.wins[0]; score[all[j]] += r.wins[1];
    console.log(`${r.line}｜平均 ${fmt(r.avg)}（${fmt(r.minT)}–${fmt(r.maxT)}）｜首战 ${r.first.toFixed(1)}s`);
  }
  console.log('总胜场：' + all.map((f) => `${tr(FACTIONS[f].short)} ${score[f]}`).join('，'));
} else if (opt('runs', null)) {
  batch(factions, Number(opt('runs')), false);
} else {
  summary(run(seed, factions, flag('trace')));
}
