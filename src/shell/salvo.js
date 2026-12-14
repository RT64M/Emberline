// 展厅只编排镜头内的动作与事件，使用实战的单位、弹体和光效。
import { WEAPONS } from '../data/index.js';
import { createProjectile } from '../sim/entities.js';
import { SHIP_VIS } from '../render/shapes.js';

const ships = {
  nova_cannon: ['helios_flagship',0], devour_beam: ['veil_flagship',1],
  sun_lance: ['lumen_flagship',2], doom_torpedo: ['ash_flagship',3],
  singularity: ['void_mothership',4], grav_well: ['void_maw',4],
};
const missiles = ['swarm_missile','torpedo','acid_bomb'];
export const salvos = Object.fromEntries([...missiles,...Object.keys(ships)].map(key=>{
  const name=WEAPONS[key].name;
  if(key==='grav_well')return [key,['引力炮 · 引力井','Gravity Cannon · Gravity Well']];
  return [key,[name.zh,name.en]];
}));

export function salvo(w,key,add,cues){
  const def=WEAPONS[key],ship=ships[key];
  if(def.well)return gravityScene(w,key,add,cues);
  if(!ship){
    const count=key==='swarm_missile'?6:key==='torpedo'?2:3;
    const f=key==='acid_bomb'?1:3;
    const span=key==='swarm_missile'?310:375;
    const shots=Array.from({length:count},(_,i)=>createProjectile(w,def,f,0,0,0,null,null));
    return {span,duration:2.7,still:1.32,motion(t){
      for(const [i,p] of shots.entries()){
        const q=t/2.7, lane=i-(count-1)*.5;
        const bend=lane*span*.068, phase=q*5.2+.65*i;
        const x=span*((q-.5)*1.44-(i%3)*.06+.06);
        const y=bend+span*.046*Math.sin(phase);
        Object.assign(p,{x,y,px:x,py:y,vx:span*1.44/2.7,vy:span*.046*5.2*Math.cos(phase)/2.7});
      }
    }};
  }
  const [id,f]=ship,source=add(id,f,-320),target=add(f?'helios_battleship':'ash_arsenal',f?0:3,293,0,Math.PI);
  const m=source.mounts.find(m=>m.wid===key);
  const x=source.x+m.ox*SHIP_VIS,y=0,tx=target.x,ty=0;
  const start=1.15,flight=def.kind==='beam'?0:(tx-x)/def.speed,hit=start+flight;
  let shot;
  const event={t:'fire',k:def.kind,w:key,x,y,tx,ty,ang:0,f,sup:true,width:def.width};
  cues.push([start,event,()=>{
    if(def.kind==='beam')w.beams.push({u:source,m,t:target,tx,ty,life:.22,ttl:.22,f,width:def.width});
  }]);
  if(flight){
    shot=createProjectile(w,def,f,x,y,0,target,source);
    shot.alive=false;
    cues.push([hit,{t:'impact',x:tx,y:ty,size:def.size,blast:def.blast||0,f,sup:true}]);
  }
  return {span:1020,duration:hit+1.5,still:start+(flight?flight*.52:.24),motion(t){
    m.tgt=t<start?target:null;
    m.cd=t<start?def.cd*.45*(1-t/start):def.cd;
    if(shot){
      shot.alive=t>=start&&t<hit;
      shot.x=shot.px=x+Math.min(1,Math.max(0,(t-start)/flight))*(tx-x);
      shot.vx=def.speed;
    }
  }};
}

// 展台的舰船运动仅用于表现吸入方向，不写入对战。开井与消散沿用实战的事件和时长。
function gravityScene(w,key,add,cues){
  const [id,f]=ships[key],def=WEAPONS[key],sup=!!def.super;
  // 同一镜头和落点，直接比较两种引力场的实际范围。
  const source=add(id,f,-510),m=source.mounts.find(m=>m.w===def);
  const x=source.x+m.ox*SHIP_VIS,y=m.oy*SHIP_VIS,tx=210,ty=y;
  const start=sup?1.15:.88,hit=start+(tx-x)/def.speed,end=hit+def.well.life;
  const well={...def.well,id:w.nextId++,kind:'well',f,x:tx,y:ty,born:hit,until:end};
  const positions=sup?[[258,-194],[-204,252],[-249,-193],[278,129],[-324,72],[72,324]]:
    [[138,-92],[-114,127],[-132,-112],[158,79]];
  const fleet=positions.map(([dx,dy],i)=>
    ({dx,dy,u:add(i%2?'helios_frigate':'helios_cruiser',0,tx+dx,ty+dy,Math.PI+i*.22)}));
  const shot=createProjectile(w,def,f,x,y,0,null,source);
  shot.alive=false;
  w.invasion={f};
  cues.push([start,{t:'fire',k:def.kind,w:m.wid,x,y,f,ang:0,sup}],
    [hit,{t:'well',well},()=>w.wells.push(well)],
    [hit,{t:'impact',x:tx,y:ty,size:def.size,blast:0,f,sup}]);
  if(well.collapse)cues.push([end,{t:'collapse',f,x:tx,y:ty,r:well.collapse.blast}]);
  cues.push([end,{t:'wellEnd',well},()=>{w.wells.length=0}]);
  return {span:1380,duration:end+(sup?1.5:.87),still:hit+(sup?1.12:.7),motion(t){
    m.cd=t<start?(start-t)*(sup?def.cd*.45/start:1):def.cd;
    m.tgt=t<start?fleet[0].u:null;
    shot.alive=t>=start&&t<hit;
    shot.x=shot.px=x+def.speed*Math.max(0,Math.min(hit,t)-start);
    const q=Math.max(0,Math.min(1,(t-hit)/def.well.life));
    for(const {dx,dy,u} of fleet){
      const pull=1-.28*q-.26*q*q;
      u.x=u.px=tx+dx*pull;
      u.y=u.py=ty+dy*pull;
    }
  }};
}
