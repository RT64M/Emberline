import { salvos, salvo } from './salvo.js';
// 星港使用正式渲染、单位定义和声音引擎。独立的展台时间与事件不会进入对战。
import { HULLS, UNIT_DEFS, FACTIONS, ENDGAMES, NODE_TYPES, BALANCE, TIERS, SUPERWEAPONS } from '../data/index.js';
import { LANG, tr } from '../i18n/lang.js';
import { createUnit } from '../sim/entities.js';
import { createRenderer } from '../render/renderer.js';
import { createEffects } from '../render/effects.js';
import { createCamera } from '../render/camera.js';
import { createAudio } from '../ui/audio.js';
import { sound } from '../ui/sound/engine.js';
import { soundOf } from '../ui/sound/voices.js';
import { menuQuery } from './config.js';

const zh=LANG==='zh';
const groups=[...Object.values(FACTIONS),ENDGAMES.invasion.invader];
const ids=[...Object.keys(FACTIONS),'void'];
const shows={
  ...salvos,
  trails:['五色航迹','Light trails'],
  jump:['增援跃迁','Fleet arrival'], shield:['护盾过载','Shield overload'],
  wreck:['旗舰解体','Flagship breakup'], hole:['黑洞','Black hole'],
  shower:['流星雨','Meteor shower'], comet:['冰晶彗星','Ice comet'], rocks:['小行星带','Asteroid belt'],
  core:['星核升起','Stellar core'],
  arrival:['深渊入场','Abyss arrival'],field:['力场破裂','Field fracture'],
  fallout:['基地崩解','Base collapse'],impact:['陨石撞击','Meteor impact'],
  recovery:['基地重建','Base restored'],link:['接管中继站','Relay capture'],
  ...Object.fromEntries(Object.values(SUPERWEAPONS).map(d=>[d.kind,[d.name.zh,d.name.en]]))
};
const label=key=>key==='helios_home'?(zh?'赫利俄斯基地':'Helios Base'):shows[key]?.[zh?0:1] || tr((UNIT_DEFS[key] || NODE_TYPES[key]).name);
const at=(x=0,y=0)=>({x,y,px:x,py:y});

export function exhibit(f,key,level){
  const w={cx:0,cy:0,size:20000,cfg:BALANCE,time:0,dt:1/30,nextId:1,units:[],bodies:[],nodes:[],asteroids:[],meteors:[],beams:[],projectiles:[],wells:[],
    factions:groups.map((def,idx)=>({idx,def,color:def.color,tech:{level}}))};
  const add=(id,i=f,x=0,y=0,a=0)=>createUnit(w,id,i,x,y,a);
  const cues=[];
  let still=0,span=420,hero=null,motion=()=>{},duration=0;
  if(UNIT_DEFS[key]){
    hero=add(key);
    span=hero.radius*(hero.isStructure?2.7:4.15);
    if(key.endsWith('_superweapon')){w.factions[f].sw={phase:'ready',u:hero};span*=1.46}
    if(hero.mobile)hero.vx=hero.def.speed*.63;
  }else if(NODE_TYPES[key]){
    w.nodes.push({...at(),id:1,type:NODE_TYPES[key],typeId:key,owner:f,value:1,progress:0});
    span=119;
  }else if(salvos[key]){
    const scene=salvo(w,key,add,cues);
    ({span,duration,motion}=scene);
    still=scene.still;
  }else if(key==='trails'){
    // 展厅独立的循环轨迹，复用实战的材质、插值和粒子。
    span=1020; duration=2;
    for(let i=0;i<5;i++){
      const y=(i-2)*66;
      const p={id:i+1,f:i,alive:true,...at(-320,y),vx:330,vy:0,missile:i===3,
        w:{size:4.7,super:i===0,well:i===4}};
      w.projectiles.push(p);
    }
    motion=t=>{
      for(const p of w.projectiles){
        const q=Math.min(1,t*.5), y=(p.f-2)*66, bend=p.f===3?17:0;
        Object.assign(p,at(640*q-320,y+bend*Math.sin(q*7)));
        p.vy=bend*3.5*Math.cos(q*7);
      }
    };
  }else if(key==='jump'){
    const units=['helios_flagship','helios_cruiser','helios_cruiser','helios_frigate','helios_frigate','helios_interceptor','helios_interceptor']
      .map((id,i)=>add(id,0,[202,32,32,-80,-80,-149,-149][i],[0,-98,98,-186,186,-49,49][i],0));
    cues.push([.04,{t:'reinforce',f:0,x:0,y:0,ang:0,units}]);span=810;duration=3.6;
  }else if(key==='shield'){
    const a=add('helios_cruiser',0,-178),u=add('lumen_archon',2,155,0,Math.PI);
    for(const t of [.4,.82,1.24,1.66,2.08])cues.push([t,{t:'fire',w:'lance',x:a.x,y:0,f:a.f,k:'beam' },()=>{
      w.beams.push({u:a,m:a.mounts[0],t:u,life:.32,ttl:.32,width:3.4,f:0});
      u.lastHit=w.time;
      u.shield=t>=1.66?0:Math.max(1,u.maxShield*(1-t/2));
    }]);
    for(const t of [.4,.82,1.24,1.66])cues.push([t,{t:'shield',u,ax:a.x,ay:0,broke:t>=1.66}]);
    span=568;duration=3.2;
  }else if(key==='wreck'){
    const u=add('ash_flagship',3,0,0,-.26);u.vx=42;u.hp*=.23;
    add('ash_raider',3,-198,86,-.25);add('ash_reaver',3,190,-92,-.26);
    cues.push([.88,{t:'death',u},()=>{u.alive=false}]);span=664;duration=4.2;
  }else if(key==='arrival'){
    w.invasion={f:4};
    const units=['void_mothership','void_maw','void_stalker','void_stalker','void_mite','void_mite']
      .map((id,i)=>add(id,4,[80,-205,234,234,-81,-81][i],[0,0,-155,155,-163,163][i],Math.PI));
    cues.push([.05,{t:'invWave',f:4,x:0,y:0,units}]);span=1040;duration=3.45;
  }else if(key==='field'){
    w.invasion={f:4};
    const u=add('void_maw',4,0,0,Math.PI);
    for(let i=1;i<=4;i++)cues.push([.49*i,{t:'field',u,x:0,y:0,ax:-520,ay:Math.sin(i*3.8)*390,broke:i===4},()=>{
      u.field.hp=u.field.max*(1-i/4);u.field.lastHit=w.time;u.field.up=i<4;
    }]);
    span=1420;duration=3.3;
  }else if(key==='fallout'){
    const u=add('helios_home',0);
    cues.push([.81,{t:'death',u},()=>{u.alive=false}]);
    span=1530;duration=5.1;
  }else if(key==='impact'){
    const rock={...at(94,16),seed:14,r:96,hp:31,maxHp:100,hitAt:0};
    w.asteroids.push(rock);
    const m={seed:332,r:19,vx:668,vy:134};w.meteors.push(m);
    motion=t=>{const x=(t-.78)*m.vx;Object.assign(m,at(x,x*.2))};
    cues.push([.78,{t:'meteorHit',x:0,y:0,r:m.r,ang:.2},()=>{w.meteors.length=0;rock.hitAt=w.time}],
      [.85,{t:'rockBreak',x:94,y:16,r:rock.r,ang:.2},()=>{w.asteroids.length=0}]);
    span=840;duration=3.24;
  }else if(key==='recovery'){
    const u=add('lumen_home',2);
    u.alive=false;
    for(let i=0;i<6;i++)add('lumen_wisp',2,235*Math.cos(i*Math.PI/3),235*Math.sin(i*Math.PI/3),Math.PI+i*Math.PI/3);
    cues.push([.56,{t:'restored',f:2,x:0,y:0},()=>{u.alive=true}]);span=935;duration=3.5;
  }else if(key==='link'){
    const n={...at(),id:1,type:NODE_TYPES.relay,typeId:'relay',owner:-1,value:1,progress:0,capturer:1};
    w.nodes.push(n);
    motion=t=>{n.progress=t<1.6?t/1.6:0};
    cues.push([1.6,{t:'node',f:1,n},()=>{n.owner=1;n.capturer=-1}]);span=310;duration=3.8;
  }else if(key==='hole'){
    w.invasion={f:4};w.wells.push({kind:'hole',...at(),horizon:87,born:-4,grow:2,until:1e6,r:512});span=810;
  }else if(key==='core'){
    w.core={...at(),phase:'open',holder:-1,r:560};w.endgame={def:{color:'#78e8ff'}};
    cues.push([.08,{t:'coreRise',x:0,y:0}]);span=768;
  }else if(key==='rocks'){
    for(let i=0;i<11;i++)w.asteroids.push({...at(i?200*Math.cos(i*2.4)*(1+i*.086):0,i?Math.sin(i*2.4)*(101+11*i):0),seed:1714+i*124,r:i?23+i*2:110,hp:i?100:38,maxHp:100,hitAt:0});
    span=795;
  }else if(key==='comet'){
    w.comet={id:4,phase:'pass',ex:356,ey:-62,...at(356,-62),dx:.9798,dy:-.2,len:3200,speed:0,t0:0,radius:103};
    span=1380;
  }else if(key==='shower'){
    for(let i=0;i<24;i++)w.meteors.push({seed:122+i,r:4+i%6*2,vx:795+i*22,vy:270+i*7});
    motion=t=>w.meteors.forEach((m,i)=>{
      const x=((i*.618+t*m.vx/2400)%1-.5)*1840;
      Object.assign(m,at(x,x*.34+Math.sin(i*4.12)*396));
    });
    span=1500;
  }else{
    // 用实战的时间、尺寸与事件结构，展示舰队模式的四种终局特效。
    const i=ids.findIndex(id=>SUPERWEAPONS[id]?.kind===key);
    if(i<0)throw Error('Unknown exhibit '+key);
    const def=SUPERWEAPONS[ids[i]],src=add(def.structure,i,-1730),start=.44,hitIn=BALANCE.superweapon.delay;
    const tx=585,ty=0;
    w.factions[i].sw={u:src,phase:'ready'};
    const units=Array.from({length:9},(_,j)=>{
      const x=key==='lance'?(j-4)*267:Math.cos(j*2.39)*(j+3)*85;
      const y=key==='lance'?Math.sin(4*j)*128:Math.sin(j*2.39)*(j+3)*74;
      return add(i===0?'ash_arsenal':'helios_battleship',i===0?3:0,tx+x,y,Math.PI);
    });
    const ev={...def,t:'swFire',mode:'fleet',f:i,x:src.x,y:src.y,tx,ty,ang:0,units,hitIn};
    cues.push([start,ev,()=>{w.factions[i].sw.phase='cooldown'}]);
    if(key==='bloom'){
      ev.dur=def.ticks*def.every;
      for(let j=0;j<def.ticks;j++)cues.push([start+hitIn+j*def.every,{t:'swPulse',i:j,f:i,x:tx,y:ty,r:def.radius}]);
    }
    if(key==='barrage'){
      ev.shells=Array.from({length:def.shells},(_,j)=>{
        const a=j*2.4,r=Math.sqrt((j*.75488)%1)*def.radius,dt=hitIn+def.dur*j/def.shells;
        const x=tx+Math.cos(a)*r,y=ty+Math.sin(a)*r;
        cues.push([start+dt,{t:'swShell',f:i,x,y,r:def.blast}]);
        return {x,y,dt};
      });
    }
    span=4930;duration=start+hitIn+(ev.dur||0)+2.73;
  }
  cues.sort((a,b)=>a[0]-b[0]);
  return {w,span,hero,duration,still,advance(dt,send){
    w.time+=dt;motion(w.time);
    for(const b of w.beams)b.ttl-=dt;
    w.beams=w.beams.filter(b=>b.ttl>0);
    const events=[];
    while(cues.length&&cues[0][0]<=w.time){
      const [,ev,run]=cues.shift();run?.();events.push(ev);
    }
    if(events.length)send(events);
  }};
}

export function openAtlas(preview=false){
  const cam=createCamera(),canvas=document.getElementById('stage');
  const view=createRenderer(canvas,{backend:new URLSearchParams(location.search).get('render')==='canvas'?'canvas':'webgl'});
  if(preview)view.setMesh(true,false);
  const effects=createEffects({fancy:()=>view.meshOn}),audio=createAudio(cam);
  const root=document.createElement('main');
  root.id='atlas';
  root.innerHTML=`<header><button class="back">←　${zh?'返回':'Back'}</button><strong>EMBERLINE</strong><button class="mode"></button></header>
   <div class="fleet"></div><footer><div class="identity"><small></small><h1></h1></div>
   <div class="instruments"><button class="prev" aria-label="${zh?'上一个':'Previous'}">‹</button><select aria-label="${zh?'展品':'Exhibit'}"></select><button class="next" aria-label="${zh?'下一个':'Next'}">›</button></div>
   <div class="transport"><button class="audition"></button><button class="level"></button><button class="again">${zh?'重播':'Replay'}</button><button class="freeze"></button><button class="sound"></button><button class="music"></button></div></footer>`;
  document.body.append(root);
  const el=q=>root.querySelector(q),select=el('select');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  cam.reducedMotion=reduced;
  let f=0,level=5,pause=reduced,ex,key,angle=0,drag=null;
  const setText=()=>{
    el('.freeze').textContent=pause?(zh?'播放':'Play'):(zh?'暂停':'Pause');
    el('.mode').textContent=view.meshOn?(zh?'切换至几何':'Show shapes'):(zh?'切换至模型':'Show models');
    el('.sound').textContent=(zh?'音效 ':'SFX ')+(sound.on?'●':'○');
    el('.music').textContent=(zh?'音乐 ':'Music ')+(sound.musicOn?'●':'○');
    el('.level').textContent='Lv. '+level+' ↻';
  };
  let samples=[],voice=0;
  function paintSample(){
    const b=el('.audition');
    b.hidden=!samples.length||!sound.on;
    b.textContent=(zh?'试听':'Listen')+(samples.length>1?' '+(voice+1)+'/'+samples.length:'');
  }
  el('.audition').onclick=()=>{
    if(!samples.length)return;
    const ev=samples[voice];voice=(voice+1)%samples.length;paintSample();
    // AudioContext 在首次按下时唤醒，等本次用户手势完成后试听。
    requestAnimationFrame(()=>audio.onEvents([ev]));
  };
  let redraw=true,prevAngle=NaN;
  function fit(){
    redraw=true;
    view.resize(cam);
    const top=el('.fleet').getBoundingClientRect().bottom, bottom=el('footer').getBoundingClientRect().top;
    const H=Math.max(80,bottom-top);
    const fitHeight=shows[key]?1.53:ex.hero?.isStructure?1:ex.hero?.maxShield?1.06:1.24;
    cam.zoom=Math.max(.025,Math.min(cam.vw*.84,H*fitHeight)/ex.span);
    cam.y=(cam.vh-top-bottom)/2/cam.zoom;
    cam.fitSize=0;
  }
  function show(){
    key=select.value;
    ex=exhibit(f,key,level);angle=0;
    view.setWorld(ex.w);effects.clear();
    voice=0;
    samples=[...new Set((ex.hero?.def.mounts||[]).map(m=>m.w))]
      .filter(w=>soundOf({w})).map(w=>({t:'fire',w,x:0,y:0}));
    if(ex.hero?.def.superweapon)samples.unshift({t:'swFire',kind:SUPERWEAPONS[ids[f]].kind,x:0,y:0});
    if(!samples.length && ex.hero)samples.push({t:'built',u:ex.hero});
    if(ex.w.nodes.length&&!shows[key])samples.push({t:'node',n:ex.w.nodes[0]});
    paintSample();
    el('small').textContent=String(select.selectedIndex+1).padStart(2,'0')+'  /  '+select.length+'　 ·　'+(groups[f]?tr(groups[f].name):(zh?'动态演示':'Scenes'));
    el('h1').textContent=label(key);
    el('.level').hidden=!ex.hero?.isHome;
    el('.again').hidden=!shows[key];
    setText();fit();
    if(pause && ex.still){
      for(let left=ex.still;left>0;left-=1/30)simulate(Math.min(left,1/30));
    }
    if(pause && key==='trails')simulate(.9);
    if(pause && key==='jump'){simulate(.05);simulate(1.13)}
    if(pause && key==='shield'){simulate(.41);simulate(.12)}
    if(pause && key==='recovery')simulate(1.5);
    if(pause && key==='field')simulate(.53);
  }
  function change(idx){
    f=idx;level=5;
    const id=ids[f],fac=groups[f];
    const list=fac?Object.keys(HULLS).filter(k=>k.startsWith(id+'_')).reverse():Object.keys(shows);
    if(id==='void')list.push('void_gate','void_forge','void_outpost');
    else if(fac)list.push(fac.home,fac.facility,...fac.platforms,id+'_battery',id+'_citadel','node_dock','node_yard',id+'_superweapon','relay','forge','repair');
    if(fac){
      const demos=Object.keys(salvos).filter(k=>list.some(h=>HULLS[h]?.mounts.some(m=>m.w===k)));
      list.splice(1,0,...demos);
    }
    if(preview && fac?.home && list.includes(fac.home))list.unshift(...list.splice(list.indexOf(fac.home),1));
    select.replaceChildren(...list.map(k=>new Option(label(k),k)));
    root.style.setProperty('--tone',fac?.color||'#94d6ff');
    [...el('.fleet').children].forEach((b,j)=>b.setAttribute('aria-pressed',String(j===f)));
    show();
  }
  for(const [i,name] of [...groups.map(g=>tr(g.short)),zh?'特效':'Scenes'].entries()){
    const b=document.createElement('button');b.textContent=name;b.onclick=()=>change(i);el('.fleet').append(b);
  }
  const step=d=> {select.selectedIndex=(select.selectedIndex+d+select.length)%select.length;show()};
  select.onchange=show;el('.next').onclick=()=>step(1);el('.prev').onclick=()=>step(-1);
  el('.level').onclick=()=>{level=level%TIERS.length+1;show()};
  el('.again').onclick=()=>{pause=false;show()};
  el('.sound').onclick=()=>{audio.toggle();setText();paintSample();fit()};
  el('.music').onclick=()=>{audio.toggleMusic();setText()};
  el('.back').onclick=()=>location.href=preview?'./index.html':location.pathname+menuQuery();
  el('.mode').hidden=!view.canMesh;
  el('.mode').onclick=()=>{view.setMesh(!view.meshOn,false);if(shows[key] && !salvos[key])show();else{redraw=true;setText()}};
  el('.freeze').onclick=()=>{pause=!pause;setText()};
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape')el('.back').click();
    if(e.target===select||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='ArrowRight')step(1);
    if(e.key==='ArrowLeft')step(-1);
    if(e.key.toLowerCase()==='g')el('.mode').click();
  });
  canvas.onpointerdown=e=>{drag={x:e.clientX,a:angle};canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(drag)angle=drag.a+(e.clientX-drag.x)*.011};
  canvas.onlostpointercapture=()=>drag=null;
  function simulate(dt){
    effects.mesh=view.meshOn;
    effects.update(dt,ex.w);
    ex.advance(dt,events=>{effects.onEvents(events,ex.w);if(!pause)audio.onEvents(events)});
  }
  let last=performance.now();
  function frame(now){
    const dt=Math.max(0,Math.min(.075,(now-last)/1000));last=now;
    if(!pause){
      if(ex.duration  && ex.w.time>=ex.duration)show();
      simulate(dt);
    }
    const t=ex.w.time;
    if(ex.hero)ex.hero.rot=angle-.17+(reduced?0:.18*Math.sin(t*.43));
    if(pause && !drag && !redraw && angle===prevAngle){audio.update(ex.w,dt);requestAnimationFrame(frame);return}
    redraw=false;prevAngle=angle;
    audio.update(ex.w,dt);
    view.draw(ex.w,cam,1,{time:t,clean:true,exhibit:true,effects});
    requestAnimationFrame(frame);
  }
  change(0);window.addEventListener('resize',fit);requestAnimationFrame(frame);
}
