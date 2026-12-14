// 独立于模拟的模型表现。坐标始终来自渲染插值，尾迹只读已经经过的位置。
import { MAT } from './gl/materials.js';
import { WEAPONS } from '../data/index.js';
const kinds = {helios:0, veil:1, lumen:2, ash:3, abyss:4};
const tau = 2*Math.PI;
const mix = (a,b,f) => a+(b-a)*f;

export function createModelLight(ctx) {
  const draw=ctx.material;
  let paths=new WeakMap();
  const flare=(x,y,r,c,a)=>draw(MAT.FLARE,x,y,r*1.65,r,0,c,a);
  function ray(x,y,tx,ty,w,c,a,t,type=MAT.BEAM,kind=0) {
    const dx=tx-x,dy=ty-y;
    draw(type,(x+tx)*.5,(y+ty)*.5,Math.hypot(dx,dy)*.5,w,Math.atan2(dy,dx),c,a,t,kind);
  }
  function missilePath(p,x,y,w,c,t) {
    let path=paths.get(p);
    if(!path) {path=[];paths.set(p,path)}
    if(path.length && t<path[path.length-1].t)path.length=0;
    const prev=path[path.length-1];
    if(!prev || t-prev.t>=.026)path.push({x,y,t});
    while(path.length && t-path[0].t>.46)path.shift();
    let bx=x,by=y;
    for(let i=path.length-1;i>=0;i--){
      const v=path[i],fade=1-(t-v.t)/.46;
      ray(v.x,v.y,bx,by,w*(1.7-fade),c,.46*fade*fade,0);
      bx=v.x;by=v.y;
    }
  }
  function crown(x,y,r,c,opacity,t,kind){
    if(kind===4){
      ctx.save();
      ctx.globalCompositeOperation='source-over';
    }
    draw(MAT.CROWN,x,y,r,r,kind===2?t*.08:0,c,opacity,t%tau,kind);
    if(kind===4)ctx.restore();
  }
  function charge(x,y,r,P,q,t){
    const kind=kinds[P.style]??0;
    if(kind===4){
      const s=r*(1.9+.91*q);
      draw(MAT.DISC,x,y,s,s*.57,-.31,P.color,q,t*8%tau);
      crown(x,y,s*.68,P.color,.23+.77*q,t*9,kind);
      for(let i=0;i<18;i++){
        const f=(t*1.35+.618*i)%1,d=s*(1.27-f),a=i*2.4+f*2.8;
        draw(MAT.SHARD,x+d*Math.cos(a),y+d*Math.sin(a),s*.13,s*.027,a-.73,
          i%3?P.color:'#bba4ff',Math.sin(f*Math.PI)*q,t);
      }
      return;
    }
    crown(x,y,r*(2.5-.65*q),P.color,.16+.78*q,t*7,kind);
    const n=kind===2?6:kind===1?5:10;
    for(let i=0;i<n;i++){
      const a=i*tau/n+t*(kind===1?-1:1),d=(t*1.6+i*.37)%1;
      const s=r*(1.9-1.6*d);
      draw(MAT.SHARD,x+Math.cos(a)*s,y+Math.sin(a)*s,r*(kind===2?.35:.22),r*.084,a,P.color,
        Math.sin(d*Math.PI)*q,t);
    }
  }
  function gravityOrb(x,y,r,a,c,phase,opacity){
    draw(MAT.FLARE,x,y,r*1.95,r*1.48,a,c,opacity*.62);
    ctx.save();
    ctx.globalCompositeOperation='source-over';
    draw(MAT.GRAV_ORB,x,y,r,r,a,c,opacity,phase);
    ctx.restore();
  }
  function missile(x,y,r,a,c,t,type,opacity=1){
    const acid=type===3,doom=type===2;
    const dx=Math.cos(a),dy=Math.sin(a);
    const len=r*(acid?2.54:doom?4.1:3.72),width=r*(acid?2.1:doom?2.15:1.75);
    const hot=acid?'#b8ff65':'#ff8844';
    const s=len*.82;
    const jets=acid?1:type+1;
    for(let i=0;i<jets;i++){
      const offset=(i-(jets-1)*.5)*width*(doom?.63:.8);
      const bx=x-dx*s-dy*offset,by=y-dy*s+dx*offset;
      const tail=len*(2.25+.28*Math.sin(t+i)+(i===1&&doom?1.26:0));
      ray(bx-dx*tail,by-dy*tail,bx+dx*r,by+dy*r,r*(jets===1?2.45:1.29),
        i===1?c:hot,(doom?.54:.69)*opacity,t+i,MAT.FLOW,acid?1:3);
      flare(bx,by,r*2.82,hot,(doom?.26:.42)*opacity);
    }
    ctx.save();
    ctx.globalCompositeOperation='source-over';
    draw(MAT.MISSILE,x,y,len,width,a,c,1,t,type);
    ctx.restore();
    if(doom)flare(x+dx*len*.68,y+dy*len*.68,r*3.5,c,.55);
  }
  function projectiles(w,palette,alpha,px,x0,y0,x1,y1) {
    const time=w.time-(1-alpha)*w.dt;
    for(const p of w.projectiles){
      if(!p.alive)continue;
      const x=mix(p.px,p.x,alpha),y=mix(p.py,p.y,alpha);
      const P=palette[p.f],kind=kinds[P.style]??0;
      const heavy=p.w.super, size=p.w.size||1;
      const r=Math.max(size*(heavy?1.64:1.04),(heavy?2.45:p.missile?1.42:.88)*px);
      const speed=Math.hypot(p.vx,p.vy)||1,dx=p.vx/speed,dy=p.vy/speed;
      const len=Math.max(speed*(heavy?.16:p.missile?.093:.047),r*(heavy?12:p.missile?9:7));
      const margin=len+360;
      if(x<x0-margin||x>x1+margin||y<y0-margin||y>y1+margin)continue;
      const a=Math.atan2(dy,dx),phase=(time*19+(p.id||0))%tau;
      // 远景同屏数量增多，压低叠加亮度，保留弹头轮廓。
      const strength=heavy?1:Math.min(1,.39+1.17/px);
      if(p.missile){
        const type=heavy?2:p.w===WEAPONS.acid_bomb?3:p.w===WEAPONS.torpedo?1:0;
        missilePath(p,x,y,r*2.35,P.color,time);
        missile(x,y,r,a,P.color,phase,type,strength);
        continue;
      }
      if(p.w.well && !heavy){
        const s=r*5.4,trail=Math.max(s*5,speed*.17);
        ray(x-dx*trail,y-dy*trail,x,y,s*1.15,P.color,strength,phase,MAT.GRAV_ORB,1);
        gravityOrb(x,y,s,a,P.color,phase,1);
        continue;
      }
      if(p.w.well && heavy){
        const s=r*8.6,trail=Math.max(2.85*s,speed*.3);
        for(const side of [-1,1]){
          const d=side*s*.44;
          ray(x-dx*trail-dy*d,y-dy*trail+dx*d,x,y,s*.69,
            side<0?'#ab90ff':P.color,.83,phase,MAT.FLOW,4);
        }
        ctx.save();
        ctx.globalCompositeOperation='source-over';
        draw(MAT.ECLIPSE,x,y,s,s,a-.32,P.color,1,time*9%tau,.48);
        ctx.restore();
        continue;
      }
      ray(x-dx*len,y-dy*len,x+dx*r,y+dy*r,r*(heavy?4.2:3.1),P.color,(heavy?.62:.93)*strength,phase,MAT.FLOW,kind);
      if(heavy){
        flare(x,y,r*10,P.color,.23);
        crown(x,y,r*5.25,P.color,1,phase,0);
      }else if(kind===1){
        const s=r*2.65;
        draw(MAT.VORTEX,x,y,s,s*.86,a,P.color,.67,phase);
      }else if(size>=2.5)flare(x,y,r*4.6,P.color,.31*strength);
    }
  }
  function beam(x,y,tx,ty,width,col,k,t){
    ray(x,y,tx,ty,width*4.85,col,Math.min(1,k*1.35),t*32%tau);
    flare(x,y,width*9,col,k*.8);
    flare(tx,ty,width*12,col,k);
  }
  function particle(p,k,px,palette){
    const t=1-k,x=p.x,y=p.y;
    switch(p.k){
      case 'spark':
        if(p.vx*p.vx+p.vy*p.vy<400)return false;
        ray(x-p.vx*.052,y-p.vy*.052,x,y,Math.max(p.size,px)*1.85,p.color,.83*k,t*6,MAT.FLOW,3);
        break;
      case 'chunk': case 'shard': {
        const s=Math.max(p.size,1.5*px);
        draw(MAT.SHARD,x,y,s*1.44,s,p.rot,p.k==='shard'?p.color:k>.67?'#ffebba':k>.38?'#ff8b37':'#a84020',Math.min(1,k*1.6),p.rot);
        break;
      }
      case 'fireball': case 'puff': case 'smoke': case 'mote': {
        const hot=p.k==='fireball',smoke=p.k==='smoke';
        const s=Math.max(p.size*(hot?.34+Math.sqrt(t)*.98:.51+1.35*t),px*2);
        const c=hot?(p.c?.[t<.25?0:t<.55?1:2]||'#ff7227'):p.color;
        const seed=(p.size*.081+p.life*4.16)%17;
        draw(MAT.CLOUD,x,y,s,s,seed,c,k*(hot?.63:smoke?.35:.23),t,hot?0:1,seed);
        if(hot&&t<.36)flare(x,y,s*2.1,c,(.36-t)*.94);
        break;
      }
      case 'ring': case 'implode': {
        const inward=p.k==='implode',s=p.size*(inward?k*k:1-k*k)*1.21;
        if(s<px*6)return false;
        draw(MAT.SHOCK,x,y,s,s,0,p.color,(inward?t:k)*.86,t);
        break;
      }
      case 'flash': case 'pop':
        if(p.rupture){
          draw(MAT.RUPTURE,x,y,p.size,p.size,-.31,p.color,Math.min(1,1.66*k),t);
          break;
        }
        if(p.launchFaction!=null){
          const kind=kinds[palette[p.launchFaction].style]??0;
          crown(x,y,p.size*(.42+.72*t),p.color,k,p.t*17,kind);
          break;
        }
        if(p.impactFaction!=null){
          const kind=kinds[palette[p.impactFaction].style]??0;
          if(kind===4){
            // 让已展开的奇点露出黑芯，避免叠加第二个旋涡。
            draw(MAT.SHOCK,x,y,p.size*2.87*(1-k*k),p.size*2.87*(1-k*k),0,'#b4a1ff',k*.52,t);
            break;
          }
          const r=p.size*(.34+.9*Math.sqrt(t));
          crown(x,y,r,p.color,k,t*9,kind);
          if(kind===3){
            for(let i=0;i<7;i++){
              const a=i*2.4,d=r*(.16+.26*t)*(1+.2*Math.cos(i));
              draw(MAT.CLOUD,x+Math.cos(a)*d,y+Math.sin(a)*d,r*.49,r*.49,a,'#ff5425',.66*k,t,0,i);
            }
          }
          break;
        }
        flare(x,y,Math.max(p.size,5*px),p.color,k*(p.blastLight?.15:p.size>100?.37:.72));
        break;
      case 'flare':
        draw(MAT.FLARE,x,y,p.size*2.1,p.size*.28,0,p.color,k*.9);
        break;
      case 'shieldhit': case 'fieldhit':
        if(p.u.alive && (p.k==='fieldhit'||p.u.shield>0)){
          draw(MAT.SHELL,p.u.x,p.u.y,p.size,p.size,0,p.color||'#74dfff',.87,t,p.ang,1);
        }
        return false;
      case 'sbeam': case 'laser': case 'tracer': {
        const w=Math.max(px,p.k==='sbeam'?p.size*(.6+2.6*k*k):1.24);
        if(p.wid==='devour_beam'||p.wid==='sun_lance'){
          const kind=p.wid==='devour_beam'?1:2;
          const size=Math.max(6*px,p.size*(3.6+4.4*k));
          ray(x,y,p.x2,p.y2,size,p.color,Math.min(1,k*1.5),p.t*15,MAT.CURRENT,kind);
          crown(x,y,size*.93,p.color,k,p.t*13,kind);
          crown(p.x2,p.y2,size*(1.6+t),p.color,k,p.t*9,kind);
          flare(p.x2,p.y2,size*1.85,p.color,k*.6);
        }else if(p.k==='tracer'){
          const f=Math.min(1,t*1.45),b=Math.max(0,f-.42);
          ray(mix(x,p.x2,b),mix(y,p.y2,b),mix(x,p.x2,f),mix(y,p.y2,f),3*w,p.color,k,0,MAT.FLOW);
        }else beam(x,y,p.x2,p.y2,w,p.color,k,p.t);
        break;
      }
      case 'zap': flare(p.x2,p.y2,Math.max(7*px,12*p.size),p.color,k);return false;
      case 'swthread':
        ray(x,y,p.x2,p.y2,Math.max(6*px,p.size*4),p.color,t*.83,p.t*24);
        break;
      default:return false;
    }
    return true;
  }
  return {projectiles,particle,flare,ray,beam,charge,missile,gravityOrb,clear(){paths=new WeakMap()}};
}
