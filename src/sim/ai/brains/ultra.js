// 只在开局读一次离线策略。对手特征来自公开阵容；不读种子、敌方指令或未来随机数。
import { autoTarget } from '../../control.js';
import { cruiseFactor, interceptOrbit } from '../kit.js';
import { foe } from '../../relations.js';
import basic from './basic.js';
import expert from './expert.js';
import { policy } from './policy.js';
import { WEAPONS } from '../../../data/index.js';
import { clamp, hypot } from '../../math.js';

export const plans = {
  corridor: { scouts:4, light:1, income:1, tech:0.23, siege:1.55, fleet:0.55, heavy:1.2, assault:true, early:0.22, corridor:true },
  tempo: { scouts:4, light:2, income:1, tech:0.31, siege:1.6, fleet:1, heavy:1.4, assault:true, early:0.15 },
  assault: { scouts:3, light:1, income:1, tech:0.29, siege:1.75, fleet:1, heavy:1, assault:true },
  growth:   { scouts:6, light:6, income:1.55, tech:0.65, siege:1.3, fleet:1, heavy:1.2 },
  pressure: { scouts:4, light:1, income:1.1, tech:0.24, siege:2.5, fleet:1.6, heavy:0.6 },
  capital:  { scouts:5, light:0.4, income:1.2, tech:0.9, siege:0.7, fleet:0.8, heavy:3 },
  denial:   { scouts:8, light:30, income:2, tech:0.4, siege:0.9, fleet:1.2, heavy:0.9 },
};

export function matchup(factions,seat) {
  return factions[seat]+'/'+(factions.length===2?factions[1-seat]:'multi');
}

function prepare(w,F) {
  const ai=F.ai;
  if (!ai.plan) {
    const key=matchup(w.factions.slice(0,w.sides).map(E=>E.id),F.idx);
    ai.plan=plans[policy[key]]||plans.growth;
  }
  const p=ai.plan;
  expert.prepare(w,F,p.scouts,p.income);
  let rival=0;
  for (const E of w.factions) if (E!==F && E.alive) rival=Math.max(rival,E.strength);
  if(p.corridor) {
    ai.front=null;
    let score=-Infinity;
    for(const E of w.factions) {
      if(!E.alive || !E.home.alive || !foe(w,F.idx,E.idx))continue;
      const d=hypot(E.home.x-F.home.x,E.home.y-F.home.y);
      const s=(1+E.nodes*0.1)*(E.id==='ash'?1.65:1)/(1+d/3000);
      if(s>score) { ai.front=E; score=s; }
    }
  }
  ai.advantage=(F.strength+150)/(rival+150);
}

function economy(w,F) {
  expert.economy.think(w,F);
  if (!F.tech.current || F.tech.current.started || !F.ai.techMode || w.finale) return;
  const {forecast,advantage,plan,threat}=F.ai;
  // 先争取中型舰，受压时恢复短期补员，优势期提前转向高阶。
  const urgent=threat>F.ai.homeStr || forecast.guard>0.3;
  F.tech.share=urgent ? 0.06 : F.tech.level===1 ? (plan.early ?? 0.85) :
    clamp(plan.tech*(advantage<0.7 ? 0.5 : 1),0.1,0.9);
}

function hullWeight(F,h) {
  const ai=F.ai, m=ai.forecast;
  if (!m) return 1;
  const pd=h.mounts.filter(a=>WEAPONS[a.w]?.kind==='pd').length;
  const screen=1+Math.min(pd,2)*m.missile;
  const mix=h.cls==='L' ? ai.plan.heavy : h.cls==='S' ? ai.plan.light : 1;
  // 早期优先补充斥候。灰烬中型舰利用射程，维尔遇重舰时多造刺蜂。
  if (h.cls==='S' && ai.routes?.size<ai.plan.scouts && ai.advantage>0.6) {
    if (F.id==='veil') return h.cost>20 ? 2+6*m.heavy : 4+4*m.light;
    return ai.plan.light*5;
  }
  let fit=1;
  if (F.id==='helios') fit=h.armor>=10 ? 2 : 1+m.light*h.counters.S;
  if (F.id==='veil') fit=h.hangar ? 2.5 : 1+h.speed/200*m.heavy;
  if (F.id==='lumen') fit=1+(h.shield||0)/h.hp+2*m.missile*pd;
  if (F.id==='ash') fit=h.prefRange>=1000 ? 2.4 : 0.7+2*m.light;
  return expert.hullWeight(F,h)*screen*mix*fit;
}

function objective(w,F,sq,type,x,y,owner,unit,node,other) {
  let score=expert.objective(w,F,sq,type,x,y,owner,unit,node,other);
  const {plan,advantage,forecast}=F.ai;
  if (!plan || w.finale) return score;
  const nearby=hypot(sq.cx-x,sq.cy-y)<1800;
  if (node) score*=node.type.income ? plan.income : node.type.buildRate ? 1.6 : 1;
  if (unit?.prod) score*=F.id==='veil'||F.id==='ash'?2:1.3;
  if (unit?.isHome) score*=plan.siege*clamp(advantage,0.4,2)*(unit.hp<unit.maxHp*0.4?3:1);
  if (other) score*=plan.fleet*(nearby?1.35:0.7);
  if (forecast.guard>0 && hypot(x-F.home.x,y-F.home.y)<1800) score*=1+forecast.guard;
  return score;
}
function ship(w,u,F) {
  if (F.ai.plan?.assault && F.id!=='ash' && !F.exile && !u.hangarParent && u.value &&
      !F.ai.routes?.has(u) && u.ai.state!=='retreat' && u.cls!=='L' && autoTarget(F,u.squad) &&
      !w.core?.warned && !w.nodesFrozen) basic.combat.ship(w,u,F);
  else expert.combat.ship(w,u,F);
  const ai=F.ai;
  if (!ai.plan?.corridor || !autoTarget(F,u.squad) || F.exile || w.finale || w.nodesFrozen ||
      u.hangarParent || !u.value || ai.routes?.has(u) || u.ai.state==='retreat' ||
      u.ai.state==='recover' || F.siege.active || u.squad?.recalled) return;
  const c=u.ctl, focus=u.ai.focus;
  const close=focus?.alive && hypot(focus.x-u.x,focus.y-u.y)-focus.radius<u.def.prefRange;
  const core=w.core?.warned && w.core.prog[F.idx]<1;
  if(core) {
    if (hypot(w.cx-u.x,w.cy-u.y)<w.core.r*0.72 && close) return;
    c.x=w.cx; c.y=w.cy;
  } else {
    if(!ai.front?.home.alive || close || w.time<75 || u.squad?.role!=='strike') return;
    // Outranged pursuers cut across to the opponent's orbit instead of following a retreat.
    const n=u.squad.order.node;
    const orbit=n && n.owner!==F.idx && !n.dead ? n : ai.front.body;
    interceptOrbit(orbit,u.x,u.y,u.def.speed,12,c);
  }
  c.face=NaN;
  c.speed=u.def.speed*cruiseFactor(w,u);
}
export default { ...expert, prepare, economy:{think:economy}, objective, hullWeight, combat:{...expert.combat,ship} };
