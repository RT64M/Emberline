// 深渊的普通引力井。底层画旋涡，舰船上方只留少量碎屑和电光。
import { MAT } from './gl/materials.js';

export function gravityBase(ctx,g,t,color) {
  const age=t-g.born,left=g.until-t;
  if(age<0 || left<=0)return;
  const r=g.r,spin=g.id*2.39996%(Math.PI*2);
  const alpha=Math.min(1,.32+age*7,left*8);
  ctx.material(MAT.WELL,g.x,g.y,r,r,spin,color,alpha,age,0,left);
  const core=r*(.2+.013*Math.sin(age*12))*(.5+.5*alpha);
  ctx.material(MAT.GRAV_ORB,g.x,g.y,core,core,0,color,alpha,age*8);
}

export function gravityGlow(ctx,g,t,px,color) {
  const age=t-g.born,left=g.until-t,r=g.r;
  if(age<0 || left<=0)return;
  const opening=Math.min(1,age/.31),closing=Math.max(0,1-left/.48);
  const release=closing*closing*(3-2*closing);
  const scale=(.21+.79*opening)*(1-.84*release);
  const alpha=Math.min(1,age*9,left*7);
  const spin=g.id*2.39996+(age*2.7+release*3)*.41;
  const count=r<45*px?12:44;
  for(let i=0;i<count;i++){
    const q=(i*.618034+age*(.52+i%3*.061))%1;
    const d=.105+.87*(1-q*q)*scale;
    const a=spin+2.55*Math.log(d+.09)+(i%4)*Math.PI*.5+.14*Math.sin(i*12.23);
    const x=g.x+r*d*Math.cos(a),y=g.y+r*d*Math.sin(a);
    const size=Math.max(1.2*px,r*(.008+i%3*.004))*(1-.5*q);
    const fade=alpha*Math.sin(q*Math.PI);
    ctx.material(MAT.SHARD,x,y,size*(1+4*q),size,a+1.23,i%4?'#a1ff60':'#edffda',fade,age*9+i);
  }
  // 交错的细弧从井沿向核心聚拢，角度和相位跟随每一口井。
  if(r<42*px)return;
  for(let j=0;j<3;j++){
    const a=spin+j*2.0944+age*.64;
    const pulse=.5+.5*Math.sin(13*age+j*4+g.id);
    let x=g.x+Math.cos(a)*r*.13,y=g.y+Math.sin(a)*r*.13;
    for(let i=1;i<=13;i++){
      const u=i/13,d=r*(.13+u*.58*scale);
      const b=a+u*1.58+.084*Math.sin(i*13.97+age*24+j*32);
      const nx=g.x+Math.cos(b)*d,ny=g.y+Math.sin(b)*d;
      ctx.material(MAT.BEAM,(x+nx)/2,(y+ny)/2,Math.hypot(nx-x,ny-y)*.51,
        Math.max(3*px,r*.025),Math.atan2(ny-y,nx-x),color,alpha*pulse*pulse*(1-u)*.51,age*18);
      x=nx;y=ny;
    }
  }
}

// 旗舰在命中后迅速展开。作用圈不动，最后半秒仅把盘面和喷流压回中心。
function singularityPhase(g,t){
  const age=t-g.born,left=g.until-t;
  if(age<0 || left<=0)return null;
  const open=1-Math.max(0,1-age/.31)**3;
  const close=Math.max(0,1-left/.52)**2;
  const heat=Math.min(1,age/(g.until-g.born));
  const spin=age*2.7+heat*heat*3.1+close*4.4;
  const angle=-.31+.084*Math.sin(2.6*age);
  const scale=(.22+.78*open)*(1-.94*close);
  return {angle,spin,heat,scale,open,close};
}

export function singularityBase(ctx,g,t,color){
  const phase=singularityPhase(g,t);
  if(!phase)return;
  const {angle,spin,heat,scale}=phase,r=g.r*scale;
  ctx.material(MAT.ECLIPSE,g.x,g.y,r,r,angle,color,1,spin,heat);
}

export function singularityGlow(ctx,g,t,px,color){
  const phase=singularityPhase(g,t);
  if(!phase)return;
  const {angle,spin,heat,scale,open,close}=phase;
  const r=g.r,active=.3+.7*open;
  // 外缘和落入盘面的光屑在舰体上方，黑色遮挡留在舰体下方。
  ctx.material(MAT.SHOCK,g.x,g.y,r*1.21,r*1.21,0,color,active*(.39+.26*heat),heat);
  for(let i=0;i<88;i++){
    const f=(i*.618034+spin*(.092+.007*(i%4)))%1;
    const d=r*(.26+.73*(1-f*f))*scale;
    const a=angle+i*1.784+f*2.2+f*f*3.8;
    const length=(r*(.012+.036*f*f)+px)*(.58+heat);
    const alpha=active*Math.sin(f*Math.PI)*(.78+.18*Math.cos(i));
    ctx.material(MAT.SHARD,g.x+Math.cos(a)*d,g.y+Math.sin(a)*d,
      length,Math.max(px*1.16,r*.004),a-1.32,
      i%5===0?'#b3a5ff':i%3?color:'#f4ffce',alpha,spin+i);
  }
  // 盘面轴向喷流，坍缩前相向收回。
  const axis=angle+Math.PI*.5;
  for(const sign of [-1,1]){
    const s=sign*scale*r;
    const x=g.x+Math.cos(axis)*s*.58,y=g.y+Math.sin(axis)*s*.58;
    ctx.material(MAT.FLOW,x,y,Math.abs(s)*.34,Math.abs(s)*.092,
      axis+(sign>0?Math.PI:0),'#a08aff',(.21+.21*heat)*open,spin*3,4);
  }
  if(close>0)ctx.material(MAT.FLARE,g.x,g.y,r,r*.44,angle,color,close*1.3);
}
