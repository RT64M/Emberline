// 快舰各领一个任务。只改变本席的飞行指令，集火、碰撞和占领仍由原系统判定。
import { autoTarget } from '../../control.js';
import { cruiseFactor, hostileStrength, interceptOrbit } from '../kit.js';
import { hypot } from '../../math.js';

export function assignRoutes(w,F,limit,priority=1) {
  const ai=F.ai;
  const previous=ai.routes;
  const routes=ai.routes=new Map();
  if (w.finale || w.nodesFrozen || w.core?.warned ||
      F.siege.active || ai.threat>ai.homeStr+200 || ai.forecast.guard>0.5) return;
  const targets=[];
  for (const n of w.nodes) {
    if (n.dead || n.owner===F.idx) continue;
    const danger=hostileStrength(w,n.x,n.y,900,F.idx);
    if (danger>160) continue;
    const benefit=n.type.income ? priority*n.value*1.6 :
      n.type.buildRate ? 2 : n.type.structure==='node_yard' ? 2.4 : n.type.weight;
    targets.push({n,value:benefit*(n.owner>=0?1.4:1)/(1+danger/35)});
  }
  const scouts=w.units.filter(u=>u.f===F.idx && u.alive && !u.isStructure && u.value &&
    u.cls==='S' && autoTarget(F,u.squad) && u.ai.state!=='retreat' && !u.squad?.recalled);
  scouts.sort((a,b)=>Number(previous?.has(b)??false)-Number(previous?.has(a)??false) ||
    b.def.speed-a.def.speed || a.id-b.id);
  const ahead={};
  for (const u of scouts) {
    if (routes.size>=limit || !targets.length) break;
    let best=-1,score=0;
    for (let k=0;k<targets.length;k++) {
      const {n,value}=targets[k];
      const eta=interceptOrbit(n,u.x,u.y,u.def.speed,15,ahead);
      const distance=hypot(ahead.x-u.x,ahead.y-u.y);
      const committed=previous?.get(u)===n;
      const progress=n.capturer===F.idx?n.progress:0;
      const s=value*(committed?2:1)*(1+progress*4)/(2+eta+distance/150);
      if (s>score) { best=k; score=s; }
    }
    if (best>=0) routes.set(u,targets.splice(best,1)[0].n);
  }
}

export function steerScout(w,u,F) {
  const n=F.ai.routes?.get(u);
  if (!n || !autoTarget(F,u.squad) || n.dead || n.owner===F.idx || F.exile || w.nodesFrozen || w.finale ||
      u.ai.state==='retreat' || u.squad?.recalled) return;
  const c=u.ctl, d=hypot(n.x-u.x,n.y-u.y);
  c.face=NaN;
  c.speed=u.def.speed*cruiseFactor(w,u);
  if (d<320) { c.x=n.x; c.y=n.y; c.speed=Math.min(c.speed,d*1.6); }
  else interceptOrbit(n,u.x,u.y,c.speed,5,c);
}
