import { createModel, ngon, rect, place, strip, band } from './build.js';
import { PROFILES } from '../profiles.js';

const TAU = Math.PI * 2;
const surfaces = {
  helios: ['deck','plate','paint','gold'],
  veil: ['carapace','chitin','flesh','sac'],
  lumen: ['ceramic','inlay','crystal','lamp'],
  ash: ['gunmetal','dark','rust','hazard'],
  abyss: ['obsidian','char','rune','fel'],
  neutral: ['plate','dark','deck','glass']
};
// 单次提交，层次从外露部件到舰底。小型轮廓也可单独做低细节模型。
function stack(...layers) {
  const n = layers.reduce((sum,m)=>sum+m.n,0);
  const pts = new Float32Array(n*6), nrm = new Float32Array(n*3), mat = [];
  let i = 0;
  for (const m of layers) {
    pts.set(m.pts,6*i); nrm.set(m.nrm,3*i);
    mat.push(...m.mat); i+=m.n;
  }
  return {n,pts,nrm,mat,shades:new Map(),free:true};
}
export function refitHull(style,shape,model) {
  const poly = PROFILES[shape];
  if (!poly) return model;
  const [top,side,accent] = surfaces[style];
  const base = createModel(), trim = createModel();
  const width = Math.max(...poly.map(p=>p[1]));
  const small = ['dart','drone','bomber','wisp','raider','imp'].includes(shape);
  const flag = ['queen','dreadnought','archfiend','spire','herald'].includes(shape);
  const n = small ? 2 : flag ? 6 : 4;
  // 多层薄边承托自由造型，暗隔缝让上层甲板在逆光时仍有轮廓。
  if(model.free){
    const inner=(x,y)=>poly.map(([a,b])=>[a*x,b*y]);
    base.layer(poly,{top:side,side:'dark',z1:.052,bevel:.032});
    base.layer(inner(.978,.961),{top,side:accent,z1:.082,ridge:.055,bevel:.023});
    base.layer(inner(.917,.883),{top:'dark',side,z1:.095,bevel:.034});
  }else base.layer(poly,{top,side,z1:.075,ridge:.08,bevel:.055});
  // 原有分件作为上层，内收自由造型的部分，给边缘留出色阶。
  if (model.free) {
    const sx = style==='veil'?.86:.94, sy = style==='lumen'?.83:.9;
    for(let i=0;i<model.pts.length;i+=2){model.pts[i]*=sx;model.pts[i+1]*=sy}
    for(let i=0;i<model.nrm.length;i+=3){
      const x=model.nrm[i]/sx, y=model.nrm[i+1]/sy, z=model.nrm[i+2], h=Math.hypot(x,y,z)||1;
      model.nrm.set([x/h,y/h,z/h],i);
    }
  }
  trim.mirror(s=>{
    const Y=p=>p.map(([x,y])=>[x,y*s]);
    const rail=(path,w,mat)=>trim.decal(strip(Y(path),w),.33,mat);
    if(flag && style==='ash'){
      const plate=[[.13,.53],[.34,.283],[.76,.29],[.85,.405],[.727,.619],[.28,.651]];
      trim.layer(Y(plate),{top:'rust',side:'gunmetal',bevel:.044,z1:.12});
      trim.layer(Y([[.248,.536],[.397,.355],[.745,.36],[.66,.56],[.31,.586]]),{top:'gunmetal',side:'dark',bevel:.019,z1:.074});
      for(let j=0;j<4;j++)for(let row=0;row<2;row++){
        const x=.354+j*.083-row*.032,y=.409+row*.088;
        trim.decal(Y(rect(x,x+.061,y,y+.056)),.145,'dark');
        trim.decal(Y(rect(x+.01,x+.047,y+.009,y+.023)),.16,j===0?'gold':'copper');
      }
      rail([[.74,.61],[.64,.63],[.39,.64]],.012,'hazard');
    }
    if(flag && style==='veil'){
      trim.shell(Y([[-.98,.31],[-.61,.62],[-.28,.82],[-.48,.87],[-.79,.67]]),{top:'pearl',side:'chitin',h:.103,round:.056,rings:2});
      rail([[-.93,.395],[-.655,.638],[-.478,.77]],[.004,.018,.006],'flesh');
      for(let i=0;i<4;i++)trim.decal(ngon(-.715+.065*i,s*(.617+i*.046),.014,6),.2,'sac');
      trim.gem(Y([[.64,.33],[1.16,.272],[.995,.387],[.72,.389]]),[.95,s*.346,.112],{mat:'pearl'});
      rail([[.76,.33],[1.12,.286]],.009,'sac');
    }
    if(flag && style==='helios'){
      for(let j=0;j<5;j++){
        const x=-.68+.107*j;
        rail([[x,.197],[x+.026,.267]],.017,'dark');
        rail([[x+.031,.205],[x+.052,.266]],.006,'hull');
      }
      rail([[.14,.085],[.25,.134],[.48,.134]],.011,'dark');
      for(let i=0;i<4;i++)rail([[.235+i*.056,.177],[.26+i*.056,.177]],.011,'glass');
    }
    if(style==='helios'){
      const h=small?.28:width*.66;
      const path=small?[[-.61,.48],[-.26,.28],[.29,.135]]:[[-.79,h],[-.25,h],[.04,h*.84],[.46,h*.64]];
      rail(path,.049,'dark');rail(path,.028,'paint');
      if(!small){
        trim.layer(Y([[-.87,h-.12],[-.62,h-.13],[-.48,h-.05],[-.84,h-.05]]),{bevel:.017,top:'deck',side:'plate'});
        for(let i=0;i<n;i++)rail([[-.8+i*.083,h],[-.755+i*.083,h]],.012,i%3?'gold':'core');
        rail([[.74,.116],[.45,.16],[.27,.14]],.017,'gold');
      }
    } else if(style==='veil'){
      for(let i=0;i<n;i++){
        const t=i/n,x=.32-t*1.04,y=width*(.32+.28*Math.sin(t*3));
        const p=Y([[x+.15,y*.57],[x+.02,y],[x-.2,y+.081],[x-.06,y-.048]]);
        trim.gem(p,[x,y*s*.9,.27],{z0:.19,mat:'pearl'});
        rail([[x+.09,y*.72],[x,y],[x-.16,y+.065]],[.015,.021,.005],'flesh');
        trim.decal(ngon(x,y*s,small?.025:.03,6),.33,'sac');
      }
    } else if(style==='lumen'){
      const y=width*.75;
      const fin=Y([[.45,y*.47],[-.14,y*1.12],[-.8,y*.84],[-.25,y*.68]]);
      trim.gem(fin,[-.17,y*.88*s,.145],{mat:'opal'});
      rail([[.38,y*.54],[-.15,y*1.07],[-.64,y*.85]],[.005,.018,.006],'lamp');
      rail([[-.61,.09],[.02,.16],[.82,.043]],[.013,.028,.004],'crystal');
    } else if(style==='ash'){
      const y=small?.39:width*.64,x=small?-.58:-.78;
      const length=small?.31:flag?.65:.52;
      trim.layer(Y(rect(x,x+length,y-.1,y+.09)),{bevel:.035,top:'rust',side:'gunmetal'});
      trim.decal(Y(rect(x+.03,x+length-.03,y-.055,y+.055)),.26,'dark');
      for(let i=0;i<n;i++){
        const a=x+.05+(length-.06)*i/n;
        rail([[a,y+.04],[a+.044,y-.04]],.018,i<2?'hazard':'copper');
      }
      if(!small) rail([[.37,.11],[.65,.115],[.94,.11]],.021,'paint');
    } else {
      const h=width*.69;
      const line=[[-.78,h*.49],[-.32,h],[.015,h*.71],[.46,h*.91],[.78,h*.64]];
      rail(line,.057,'void');rail(line,[.004,.025,.014,.025,.004],'rune');
      for(const [x,y] of line.slice(1,4)) trim.gem(ngon(x,y*s,.052,4),[x+.012,y*s,.14],{mat:'fel'});
    }
  });
  const shell=base.finish(), detail=trim.finish();
  // 按剪影建底的旧模型不重复提交同一底面。
  const mesh=model.free?stack(detail,model,shell):stack(detail,model);
  mesh.lod=stack(detail,shell);
  return mesh;
}

// 各类设施有不同的剪影延伸件。中央留给节点原有的机械结构和工作动画。
export function refitStation(style,kind,model,level=1){
  if(!model)return null;
  const [top,side,accent,lit]=surfaces[style], m=createModel();
  const home=kind==='home', dock=['dock','starport','yard','hive','factory','gate','abyss_forge'].includes(kind);
  const sides={helios:8,veil:5,lumen:6,ash:4,abyss:5,neutral:3}[style];
  const count=home?sides:kind==='relay'?3:kind==='repair'?4:kind==='forge'?6:dock?2:kind==='citadel'?8:4;
  const R=home?.72+.058*level:dock?.93:kind==='platform'?.81:.91;
  for(let i=0;i<count;i++){
    const a=TAU*i/count+(dock?Math.PI/2:Math.PI/count), w=home?.145:dock?.16:.105;
    const at=p=>place(p,a);
    const jewel=(d,r,mat)=>m.decal(at(ngon(d,0,r,6)),.14,mat);
    if(home||kind==='citadel'||kind==='forge'){
      const arc=2.28/count;
      m.layer(band(0,0,R-.071,R,a-arc,a+arc,5),{bevel:.012,top,side});
      m.decal(band(0,0,R-.04,R-.025,a-arc*.74,a+arc*.39,4),.12,accent);
    }
    if(style==='veil'){
      m.shell(at(ngon(R-.036,0,w,9,0,.62)),{round:w*.48,h:.08,rings:2,top,side});
      jewel(R,.037,lit);
    }else if(style==='lumen'||style==='abyss'){
      const P=at([[R+w,0],[R-.038,w*.65],[R-w*1.65,0],[R-.038,-w*.65]]);
      m.gem(P,[Math.cos(a)*R,Math.sin(a)*R,.125],{mat:style==='lumen'?'opal':'obsidian'});
      jewel(R,.033,lit);
    }else{
      m.layer(at(rect(R-w,R+.065,-w*.54,w*.54)),{bevel:.025,top,side});
      m.decal(at(rect(R-.089,R-.046,-w*.45,w*.45)),.12,accent);
      for(const y of [-.03,.03])m.decal(at(rect(R+.006,R+.031,y-.012,y+.012)),.13,lit);
    }
  }
  // 中心部件在不同级别分别展开。辉晶留出中央晶体，机械阵营加深平台的纵深。
  if(home){
    if(style==='ash'){
      const n=level>2?8:4;
      m.layer(ngon(0,0,.224,n,Math.PI/n),{bevel:.036,top:'gunmetal',side:'rust'});
      m.decal(ngon(0,0,.14,n,Math.PI/n),.13,'dark');
      for(let j=-2;j<=2;j++){
        const x=j*.043,h=.122-Math.abs(j)*.017;
        m.decal(rect(x-.012,x+.012,-h,h),.16,j===0?'gold':'copper');
      }
    }
    if(style==='helios'||style==='lumen'){
      for(let j=0;j<sides;j++){
        const a=j*TAU/sides+Math.PI/sides;
        m.decal(band(0,0,.347,.369,a-.21,a+.21,4),.15,side);
        for(let l=0;l<level;l++)m.decal(band(0,0,.35,.366,a-.18+l*.068,a-.146+l*.068,2),.16,lit);
      }
    }
    if(style==='veil'){
      for(let i=0;i<8;i++){
        const a=i*TAU/8, x=.32*Math.cos(a),y=.32*Math.sin(a);
        m.gem(ngon(x,y,.069,7),[x,y,.12],{mat:'pearl'});
        m.decal(ngon(x,y,.023,6),.15,'sac');
      }
    }
  }
  const fitted=stack(m.finish(),model);
  fitted.free=model.free;
  return fitted;
}
