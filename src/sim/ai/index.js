import { BRAINS, makeChallenge, referenceSeat, isolatedSeats } from './brains/index.js';
import { assess } from './perception.js';

// 规则可共享，记忆只能属于本局本席位。
function compose(id, contest, parallel) {
  if (contest && id === "default") { const seat=referenceSeat(parallel); if(seat) return {id,seat}; }
  if (id === 'challenge') return { id, seat:makeChallenge(parallel) };
  const brain = Object.hasOwn(BRAINS, id) && BRAINS[id];
  if (!brain) throw new Error(`未知 AI：${id}（可选：${Object.keys(BRAINS).join(', ')}）`);
  const out = { ...brain, id };
  return out;
}

// ids：与参战势力同序的 AI 名字，缺的或空的用 default。
export function resolveBrains(ids, n) {
  const out=[], parallel=isolatedSeats(ids,n)>=2;
  try {
    for(let i=0;i<n;i++) out.push(compose(ids?.[i]||'default',ids?.includes('challenge'),parallel));
    return out;
  } catch(e) { for(const brain of out) brain.seat?.dispose(); throw e; }
}

export const brainIds = () => Object.keys(BRAINS);

export function initBrainState(F) {
  F.ai = {
    threat: 0, threatX: 0, threatY: 0, threatBy: -1, homeStr: 0,
    enemyShare: { S: 0.34, M: 0.33, L: 0.33 }, want: null, lastLaunch: -999,
    focus: -1, stance: F.invader ? 'attack' : 'muster', techMode: 'even',
    // 兼容原生策略；玩家和 HUD 直接读写 F.tech.share。
    get techShare() { return F.tech.share; },
    set techShare(value) { F.tech.share = value; },
  };
}

export function strategic(world, sample) {
  const every = world.cfg.ai.thinkEvery;
  for (const F of world.factions) {
    if (!F.alive || F.exile || (world.tick + F.idx * world.cfg.factionStagger) % every !== 0) continue;   // 流亡中由 exile 系统直接指挥回防
    // 仅让本步首个行动席复用刚才的同席采样。行动后战场可能已经改变。
    assess(world, F, sample?.faction === F ? sample.threat : undefined);
    sample = undefined;
    if (F.brain.seat) { F.brain.seat.run(world, F, 'think'); continue; }
    F.brain.prepare?.(world, F);
    F.brain.economy.think(world, F);
    F.brain.command.think(world, F);
  }
}

export function squads(world) {
  const list = world.squads;
  let k = 0;
  for (let i = 0; i < list.length; i++) {
    const sq = list[i];
    if (sq.dead) continue;
    const ms = sq.members;
    let n = 0, active = 0, str = 0;
    for (let j = 0; j < ms.length; j++) {
      const u = ms[j];
      if (!u.alive) continue;
      ms[n++] = u;
      // 撤退中的舰不算能当场作战的兵力
      if (u.ai.state === 'retreat') continue;
      active++;
      str += u.value * (u.hp / u.maxHp);
    }
    ms.length = n;
    if (n === 0 && sq.role !== 'reserve' && !sq.keep) { sq.dead = true; continue; }   // keep：建筑的舰载机编队，空着也留着（systems/invasion.js）
    list[k++] = sq;
    sq.str = str;
    if (active === 0) continue;
    // The host computes canonical squad centers for sensors and production, never from guest data.
    const brain = world.factions[sq.f].brain;
    if (!brain.seat) brain.combat.squad(world,sq);
    else {
      const r=world.cfg.ai.formation.joinDistance;
      const activeMembers=ms.filter(u=>u.ai.state!=='retreat');
      const near=sq.role==='reserve'?activeMembers:activeMembers.filter(u=>{
        const dx=u.x-sq.ax, dy=u.y-sq.ay;
        return dx*dx+dy*dy<=r*r;
      });
      const center=near.length?near:activeMembers;
      sq.cx=center.reduce((v,u)=>v+u.x,0)/center.length;
      sq.cy=center.reduce((v,u)=>v+u.y,0)/center.length;
      sq.speed=Math.min(...center.map(u=>u.def.speed));
    }
  }
  list.length = k;
}

export function ships(world) {
  let frame;
  for (const F of world.factions) if (F.brain.seat?.begin && F.alive) {
    // All workers decode the common frame concurrently. No AI callback is allowed
    // to act on pre-commit orders from an earlier seat.
    const wait=!!frame;
    frame ??= {joins:[]};
    F.brain.seat.begin(world,F,wait,frame);
  }
  for (const F of world.factions) if (F.brain.seat && F.alive) F.brain.seat.run(world,F,'frame',frame);
  for (const u of world.units) {
    if (!u.alive || !u.mobile || u.isStructure) continue;
    const F = world.factions[u.f];
    if (!F.alive && !F.invader) { u.ctl.speed = 0; continue; }   // 入侵者不算参战势力（alive 为假），但它的舰照常行动
    if (!F.brain.seat) F.brain.combat.ship(world, u, F);
    else if (u.hangarParent && !u.hangarParent.alive) u.hangarParent = null;
  }
}

export function disposeBrains(world) {
  for (const F of world.factions) F.brain.seat?.dispose();
}
