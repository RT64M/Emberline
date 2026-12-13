// 纯表现层。所有运动直接由模拟时间求值，快进和暂停不积累帧误差。
import { PROFILES } from './profiles.js';
import { MODELS, shadeModel, structureOf } from './models/index.js';
const TAU=Math.PI*2;
const clip=x=>Math.min(1,Math.max(0,x));
const path=(c,p)=>{c.beginPath();for(let i=0;i<p.length;i++)i?c.lineTo(...p[i]):c.moveTo(...p[i]);c.closePath()};
const arc=(c,r,a,b,w,col,alpha)=>{
  c.globalAlpha=clip(alpha); c.strokeStyle=col;c.lineWidth=w;
  c.beginPath();c.arc(0,0,r,a,b);c.stroke();
};
const ray=(c,x,y,X,Y,w,col,alpha)=>{
  c.globalAlpha=clip(alpha);c.strokeStyle=col;c.lineWidth=w;
  c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
};

// 只切一次。顶点在舰体本地坐标系中，用同一个斜切平面分割三角网和几何外形。
const fragments=new Map();
const cut=(poly,sign)=>halfPlane(poly,([x,y])=>sign*(x+.22*y+.075));
function halfPlane(poly,value) {
  const out=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length], da=value(a),db=value(b);
    if(da>=0)out.push(a);
    if((da<0)!==(db<0)){
      const f=da/(da-db);
      out.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]);
    }
  }
  return out;
}
function fragment(shape,sign){
  const key=shape+sign;
  if(fragments.has(key))return fragments.get(key);
  const m=splitModel(MODELS[shape],p=>cut(p,sign));
  m.poly=cut(PROFILES[shape],sign);
  fragments.set(key,m);return m;
}
function splitModel(original,slice){
  const pts=[],mat=[],nrm=[];
  for(let i=0;i<original.n;i++){
    const j=i*6,u=original.pts;
    const p=slice([[u[j],u[j+1]],[u[j+2],u[j+3]],[u[j+4],u[j+5]]]);
    for(let k=1;k+1<p.length;k++){
      pts.push(...p[0],...p[k],...p[k+1]);mat.push(original.mat[i]);
      nrm.push(...original.nrm.subarray(i*3,i*3+3));
    }
  }
  return {pts:new Float32Array(pts),mat,nrm:new Float32Array(nrm),n:mat.length,shades:new Map()};
}
export function breakApart(c,p,px,mesh,glow) {
  if(p.size<6*px || !PROFILES[p.shape])return;
  const k=1-p.t/p.life,f=1-Math.exp(-p.t*.95),heat=clip(1-p.t/1.35);
  c.save();c.translate(p.x+p.dx*f,p.y+p.dy*f);c.rotate(p.angle);c.scale(p.size,p.size);
  for(const s of [-1,1]){
    const m=fragment(p.shape,s),a=f*(s<0?-.79:.57)*p.turn;
    c.save();c.translate(s*f*1.04,-s*f*.42*p.turn);c.rotate(a);
    c.globalCompositeOperation='source-over';c.globalAlpha=k*k;
    if(mesh)c.triangles(m.pts,shadeModel(m,p.color,p.angle+a),m.n);
    else{path(c,m.poly);c.fillStyle='#132237';c.fill();c.strokeStyle=p.color;c.lineWidth=px/p.size;c.stroke()}
    c.globalCompositeOperation='lighter';
    const h=(s<0?.46:.39)*heat;
    if(h>0){
      ray(c,-.075+h*.22,-h,-.075-h*.22,h,.04,'#ff9348',heat);
      if(mesh){c.globalAlpha=heat*.72;c.drawImage(glow('#ff7031'),-.43,-.65,.78,1.3)}
    }
    c.restore();
  }
  c.restore();
}

// 保留母星毁灭时的科技等级和阵营材质。沿六条径向裂缝剖开，主爆前先露出熔融内缘。
const sectors=new WeakMap(), delta=TAU/6;
function pieces(home){
  if(sectors.has(home))return sectors.get(home);
  const six=Array.from({length:6},(_,i)=>{
    const a=delta*i,b=a+delta;
    const ax=Math.cos(a),ay=Math.sin(a),bx=Math.cos(b),by=Math.sin(b);
    return splitModel(home,p=>halfPlane(halfPlane(p,([x,y])=>ax*y-ay*x),([x,y])=>by*x-bx*y));
  });
  sectors.set(home,six);return six;
}
export function breakStation(c,p,px,style,glow,mesh){
  if(p.size<4*px)return;
  const home=mesh&&structureOf(style,{isHome:true},null,null,p.level);
  const plates=home&&pieces(home),t=p.t,s=clip(t/1.4),q=Math.max(0,t-1.4);
  const heat=Math.sin(Math.PI*s*.6)*Math.exp(-1.6*q),alpha=(1-.25*s)*clip(1-q/2.63)**1.4;
  c.save();c.translate(p.x,p.y);c.rotate(p.angle);c.scale(p.size,p.size);
  for(let i=0;i<6;i++){
    const a=i*delta,m=a+delta*.5;
    const d=.086*s*s+(1-Math.exp(-q*1.25))*(1.68+.72*Math.sin(i*2.7));
    const turn=(i%2?1:-1)*d*(.23+.05*i);
    c.save();c.translate(Math.cos(m)*d,Math.sin(m)*d);c.rotate(turn);
    c.globalCompositeOperation='source-over';c.globalAlpha=alpha;
    if(plates){
      const o=plates[i];
      c.triangles(o.pts,shadeModel(o,p.color,p.angle+turn),o.n);
    }else{
      c.beginPath();c.moveTo(0,0);c.arc(0,0,1,a,a+delta);c.closePath();
      c.fillStyle='#192137';c.strokeStyle=p.color;c.lineWidth=px*1.4/p.size;c.fill();c.stroke();
    }
    c.globalCompositeOperation='lighter';
    const len=clip(1.75*s-i*.093);
    ray(c,0,0,Math.cos(a)*len,Math.sin(a)*len,Math.max(px/p.size,.018),'#ffb167',heat);
    c.restore();
  }
  if(mesh){
    c.globalCompositeOperation='lighter';c.globalAlpha=heat;
    const r=1.27*s+.06;
    c.drawImage(glow('#ff7a39'),-r,-r,r*2,r*2);
  }
  c.restore();
}

export function aperture(c,p,px,mesh,glow) {
  const q=p.t/p.life, strength=Math.min(1,q*10,(1-q)*4);
  if(strength<=0)return;
  c.save();c.translate(p.x,p.y);c.rotate(p.angle);
  const r=p.size*strength,w=r*(.07+.075*Math.sin(q*Math.PI));
  if(mesh){
    c.globalAlpha=.6*strength;c.drawImage(glow(p.color),-w*4,-r*1.5,8*w,3*r);
    c.drawImage(glow('#c5ebff'),-w,-r,w*2,r*2);
  }
  for(const side of [-1,1]){
    for(let j=0;j<(mesh?4:1);j++){
      c.beginPath();c.moveTo(0,-r);
      for(let i=1;i<=24;i++){
        const u=i/24,f=Math.sin(u*Math.PI);
        const x=side*f*w*(.55+j*.25+(mesh?.16*Math.sin(u*19+j+q*13):0));
        c.lineTo(x,r*(2*u-1));
      }
      c.lineWidth=Math.max(px*1.3,r*.008);c.strokeStyle=j?p.color:'#edfcff';c.globalAlpha=(j?.55:.9)*strength;c.stroke();
    }
    for(let i=0;i<13;i++){
      const u=(q*2+i*.618)%1,y=r*Math.sin(i*9.87)*.93;
      ray(c,side*u*w*3,y,side*u*w*3+w*.19,y,px*1.3,p.color,strength*(1-u));
    }
  }
  c.restore();
}
export function breakShield(c,p,px,mesh) {
  c.save();c.translate(p.x,p.y);c.rotate(p.angle);
  for(let i=0;i<22;i++){
    const a=TAU*i/22,t=p.t-.112*(1-Math.cos(a));
    if(t<0){arc(c,p.size,a,a+.26,1.6*px,'#c7fcff',.78);continue}
    const k=clip(1-t/.76);
    if(k<=0)continue;
    const d=p.size*(1+t*(.74+.55*Math.sin(i*4.77)))+t*34;
    c.save();c.rotate(a);c.translate(d,0);c.rotate(t*Math.sin(i*2.7)*5);
    c.scale(p.size,p.size);
    path(c,[[-.015,-.096],[.045,-.046],[-.022,.114]]);
    c.globalAlpha=k*.78;c.fillStyle='#85deff';if(mesh)c.fill();
    c.strokeStyle='#dbfaff';c.lineWidth=.85*px/p.size;c.stroke();c.restore();
  }
  c.restore();
}

// 按舰型分配线稿，让几何画风的甲板在近景保留充足留白。
export function etch(c,style,col,lw,t) {
  const line=(x,y,X,Y,a=.58)=>ray(c,x,y,X,Y,lw,col,a);
  c.save();
  for(const s of [-1,1]){
    if(style==='helios'){
      line(-.62,.24*s,-.22,.24*s);line(-.22,.24*s,.48,.08*s);
    }else if(style==='veil'){
      for(const x of [-.42,-.15,.12])line(x-.1,0,x,.31*s,.48);
    }else if(style==='lumen'){
      line(-.54,0,-.08,.22*s);line(-.08,.22*s,.7,0);
    }else if(style==='ash'){
      for(let j=0;j<3;j++)line(-.62+j*.14,.16*s,-.57+j*.14,.36*s);
      line(.18,.09*s,.65,.09*s);
    }else line(-.51,0,-.08,.36*s,.65);
  }
  line(-.24,0,.045,0,.75+.2*Math.sin(t*2));c.restore();
}

export function stationLights(c,x,y,r,px,color,time,kind,mesh,level=1){
  if(r<10*px)return;
  const home=kind==='home', repair=kind==='repair', forge=kind==='forge';
  const n=home?level+2:repair?4:forge?6:3;
  c.save();c.translate(x,y);c.globalCompositeOperation='lighter';
  c.rotate(time*(home?.068:forge?-.27:.16));
  for(let i=0;i<n;i++){
    const a=i*TAU/n,len=TAU/n,k=.57+.28*Math.sin(time*1.6+i);
    arc(c,r*(home?1.12:1.04),a,a+len*.38,Math.max(px,r*.014),color,k);
    if(mesh && r>15*px){
      arc(c,r*(home?1.12:1.04),a,a+len*.054,Math.max(px*1.65,r*.022),'#f5faff',.78);
      arc(c,r*.27,a-time*.35,a-time*.35+len*.66,Math.max(px,r*.027),forge?'#ff9b55':color,.7);
    }
    if(home||repair){
      const o=r*(home?1.12:1.04);
      ray(c,o*Math.cos(a),o*Math.sin(a),(o+3*px)*Math.cos(a),(o+3*px)*Math.sin(a),1.25*px,color,.85);
    }
  }
  if(repair){const f=(time*.52)%1;arc(c,r*(1.12+.55*f),0,TAU,px,'#84ffe4',.43*(1-f))}
  c.restore();
}

export function plasmaDisc(c,glow,g,h,time,px,col,k,mesh){
  if(h<4*px)return;
  c.save();c.translate(g.x,g.y);c.rotate(-.27);
  const count=mesh?32:4;
  if(mesh){
    c.globalAlpha=.35*k;c.drawImage(glow(col),-h*4,-h*.25,h*8,h*1.27);
    c.globalAlpha=.33*k;c.drawImage(glow('#bdffd6'),-h*2.65,-h*.18,h*2.6,h*.93);
  }
  for(let i=0;i<count;i++){
    const u=i/count,r=h*(1.56+2.35*u);
    const start=i*2.4+time*(1.3-.91*u),span=mesh?1.1+(i%6)*.52:3.86;
    c.strokeStyle=mesh?(i%4?col:'#fff7c9'):col;
    c.lineWidth=Math.max(px,mesh?h*(i%3?.026:.068):1.6*px);
    c.globalAlpha=k*(mesh?.45-.24*u:.53);
    c.beginPath();
    for(let j=0;j<=32;j++){
      const a=start+span*j/32,x=r*Math.cos(a),s=Math.sin(a);
      const y=s*(r*.146+(s<0?Math.exp(-x*x/(h*h*2.16))*h*(1.05+u*.44):0));
      if(j)c.lineTo(x,y);else c.moveTo(x,y);
    }
    c.stroke();
  }
  c.restore();
}
