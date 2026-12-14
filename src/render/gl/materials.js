// 模型模式专用的片元材质。沿用通用顶点格式，透明片元保持画家顺序。
// 局部坐标为 [-1,1]，p 为材质、时间、变体、像素半径。q.xy 为附加参数。
export const MAT = Object.freeze({
  FLOW:2, BEAM:3, CLOUD:4, SHOCK:5, SHELL:6, FLARE:7, VORTEX:8, SHARD:9, DISC:10, ROCK:11,
  MISSILE:12, CURRENT:13, CROWN:14, GRAV_ORB:15, WELL:16,
  ECLIPSE:17, RUPTURE:18,
});
export const MATERIALS = `
float sat(float v){return clamp(v,0.,1.);}
float bell(float x){return exp2(-x*x);}
float hash3(vec3 p){
  p=fract(p*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  return fract((p.x+p.y)*p.z);
}
float field(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  vec2 b=vec2(0.,1.);
  return mix(mix(mix(hash3(i),hash3(i+b.yxx),f.x),mix(hash3(i+b.xyx),hash3(i+b.yyx),f.x),f.y),
             mix(mix(hash3(i+b.xxy),hash3(i+b.yxy),f.x),mix(hash3(i+b.xyy),hash3(i+b.yyy),f.x),f.y),f.z);
}
float fbm(vec3 p){
  return .52*field(p)+.26*field(p.yzx*2.08+7.)+.135*field(p.zxy*4.31+23.)+
         .062*field(p*9.17+12.)+.023*field(p*21.43);
}
// 弹体单独做遮挡，尾焰和辉光留在加色层。k 依次为蜂群、重型、灭世、酸蚀。
vec4 missile(vec2 p,vec3 c,float t,float k,float px){
  float x=p.x,y=abs(p.y),aa=min(.22,.7/px);
  if(k>2.5){
    float r=length(p*vec2(1.05,1.24));
    float n=field(vec3(p*5.,sin(t)));
    float d=r+.08*sin(6.*atan(p.y,x+.0001)+t)+.14*(n-.5);
    vec3 shell=mix(c*.36,vec3(.69,1.,.28),sat(n*1.6-.32));
    return vec4(shell*(.53+bell(d*2.)+.5*bell((d-.77)*19.))+c*bell((p.y+.3)*10.),
      1.-smoothstep(.88-aa,.88+aa,d));
  }
  float heavy=step(.5,k),doom=step(1.5,k);
  float hull=(.36+.13*heavy+.09*doom)*min(1.,(1.-x)*(1.75+heavy));
  float fin=min(.94-abs(x+.67)*1.24,(x+.94)*5.);
  float side=min(.81-abs(x+.17)*.45,(.47-x)*2.1)*doom;
  float d=max(hull,max(fin,side))-y;
  float shade=.56-.46*p.y+.4*bell((p.y+.15)*10.);
  vec3 metal=mix(vec3(.74,.82,.92),vec3(.38,.41,.49),doom)*shade;
  if(y>hull || x<-.68)metal=vec3(.15,.19,.25)*shade+c*.34;
  if(x>.43 || abs(x+.47)<.08)metal=c*shade;
  if(abs(x-.38)<.028 || abs(x+.6)<.04)metal*=.27;
  float lamp=bell((y-.59)*18.)*doom+bell(p.y*14.)*bell((x-.22)*4.);
  metal+=vec3(1.,.43,.12)*lamp*(1.3+.38*sin(t-x*9.));
  metal+=vec3(1.,.89,.59)*bell((x+.86)*18.)*bell(y*2.);
  return vec4(metal,1.-smoothstep(-aa,aa,max(-d,-.92-x)));
}
// 两束光共用沿束坐标。维尔为不规则缠绕的触丝，辉晶为分光后重新汇聚的棱面。
vec3 current(vec2 p,vec3 c,float t,float k){
  float x=.5+.5*p.x,y=abs(p.y),span=sin(3.14159*x);
  if(k<1.5){
    float n=field(vec3(x*16.,p.y*6.,t*.38));
    float a=26.*x+t*1.4+n*2.;
    float w=(.27+.24*n)*span;
    float thread=bell((p.y-w*sin(a))*24.)+bell((p.y-w*sin(a+2.1))*31.)+
                 bell((p.y-w*sin(a+4.2))*21.);
    float stream=bell(y/(.05+.28*n))*(.62+.49*sin(48.*x+t*2.));
    return c*(.52*bell(y*2.2)+thread*.83+stream)+vec3(1.,.62,.92)*(stream*.5+.32*thread*n);
  }
  float gap=min(.48,2.2*min(x,1.-x));
  float seam=abs(y-gap),front=abs(fract(x*6.-t*.32)-.5);
  float diamond=bell((front+y*.95-.4)*31.)*span;
  float core=bell(y*12.);
  return c*(.33*bell(y*2.3)+.86*bell(seam*36.)+.62*diamond)+
    vec3(.32,.68,1.)*bell((y-gap*.78)*43.)+vec3(.97,1.,1.)*(1.32*core+.28*diamond);
}
// 五种随蓄能收拢、命中展开的光纹，也用作新星与奇点的飞行核心。
vec4 crown(vec2 p,vec3 c,float t,float k,float px){
  float a=atan(p.y,p.x+.00001),r=length(p);
  float fine=min(px*.85,55.);
  float light=0.;
  if(k<.5){
    float heat=field(vec3(p*6.,sin(t)));
    float d=r-.38+.19*(heat-.5);
    light=bell(d*13.)+.65*bell(d*4.)+.75*bell(p.y*38.)*bell(p.x*2.);
    light+=pow(.5+.5*cos(a*12.+t+heat*5.),5.)*bell((r-.45)*5.);
    float spikes=pow(.5+.5*cos(a*8.+t*.22),20.)*bell((r-.56)*4.);
    return vec4(vec3(1.,.28,.03)*light*.78+c*(.23*bell(d*8.)+.77*spikes)+
      vec3(1.,.86,.52)*bell(r*3.9)*1.46,1.);
  }else if(k<1.5){
    float d=r-.44-.19*cos(a*5.+t+r*5.);
    light=bell(d*fine)+.63*bell(d*8.)+.71*bell((r-.42+.17*sin(a*5.+t))*21.);
  }else if(k<2.5){
    float b=mod(a+.523599,1.047198)-.523599;
    float hex=r*cos(b);
    light=bell((hex-.5)*fine)+.62*bell((hex-.39)*fine);
    light+=bell(sin(3.*a)*16.)*bell((r-.52)*4.)*1.7;
  }else if(k<3.5){
    float n=field(vec3(p*7.,sin(t)));
    float d=r-.53-.36*(n-.5);
    light=bell(d*7.)*(.44+n)+.8*bell(d*23.);
    light+=pow(.5+.5*sin(a*24.+n*9.),8.)*bell((r-.67)*6.);
    c=mix(c,vec3(1.,.51,.08),n);
  }else{
    float spin=3.*a+t+12.*r;
    light=bell((r-.38)*fine)*1.8+bell((r-.54+.16*sin(spin))*16.)+.42*bell((r-.43)*6.);
    return vec4((c+.25)*light,sat(light+1.-smoothstep(.32,.41,r)));
  }
  return vec4(c*(light+.48*bell(r*3.))+vec3(.94,1.,1.)*bell(r*6.),1.);
}
// 引力炮的飞行体与井心共用竖瞳。深色部分在普通混合层遮住背后的尾迹。
vec4 gravityOrb(vec2 p,vec3 c,float t,float px){
  float r=length(p),a=atan(p.y,p.x+.0001);
  float slit=length(p*vec2(4.2,1.3));
  float eye=1.-smoothstep(.42,.54,slit);
  float d=r-.58+.034*sin(6.*a+t);
  float rim=bell(d*min(24.,px));
  float flare=pow(.5+.5*cos(a*8.+t+5.*r),5.)*bell((r-.61)*5.);
  float iris=bell((r-.29)*5.)*(.76+.18*sin(22.*a+t+7.*r));
  vec3 light=c*(iris+rim*.58)+vec3(.76,1.,.51)*(rim+.53*flare+.63*bell((slit-.51)*8.));
  return vec4(light*(1.-eye),sat(1.-smoothstep(.56,.74,r)+flare));
}
// 引力井铺在舰船下方。外缘固定在实际范围上，内部的流线由外向内加速。
vec4 gravityWell(vec2 p,vec3 c,float age,float left,float px){
  float r=length(p),a=atan(p.y,p.x+.0001);
  if(r>1.)return vec4(0.);
  float release=1.-smoothstep(0.,.48,left);
  float phase=age*2.7+release*3.;
  float twist=a-2.55*log(r+.09)-phase*.41;
  vec2 uv=vec2(cos(twist),sin(twist));
  float n=fbm(vec3(uv*3.2,8.*r+phase));
  float f=twist*4.+1.72*(n-.5);
  float arm=pow(sat(.5+.5*cos(f)),6.);
  float veins=bell(sin(f*1.5+3.*n)*6.);
  float dust=field(vec3(uv*21.,r*56.+phase*6.));
  float wake=arm*(.18+1.12*n*n)+veins*(.07+.28*dust);
  float radius=mix(.13,1.1,smoothstep(0.,.31,age))*(1.-release*.84);
  float mass=(1.-smoothstep(radius-.21,radius,r))*smoothstep(.03,.16,r);
  float ripple=bell((r-radius*.85)*26.)*(1.-smoothstep(.18,.48,age)+release);
  float edge=bell((r-.988)*min(122.,px))*(.36+.36*pow(.5+.5*cos(a*6.-phase),8.));
  float flash=bell((r-.155)*min(64.,px))*(.84+.16*sin(phase*4.));
  float mist=(.16+.56*arm)*n*(1.-r);
  vec3 light=c*(wake*.78+mist)+vec3(.06,.48,.51)*(.17+veins)*n;
  light=light*mass+vec3(.74,1.,.58)*(flash+edge*.69)+c*(edge+.68*ripple);
  float shade=(.42+.52*bell(r*2.1))*(1.-smoothstep(.82,1.,r));
  return vec4(light,sat(shade+edge+flash+wake*mass+ripple));
}
// 旗舰奇点。远侧的盘面被弯到黑芯上下，近侧的高温气流横过下缘。
vec4 eclipse(vec2 p,vec3 c,float t,float heat,float px){
  float r=length(p);
  if(r>1.)return vec4(0.);
  float a=atan(p.y,p.x+.00001);
  float h=.236+.012*sin(t*3.);
  float fine=min(172.,px*.92);
  float horizon=bell((r-h)*fine);
  float bend=exp(-p.x*p.x*10.);
  vec2 disk=vec2(p.x,(p.y-.138*bend)*4.85);
  float d=length(disk);
  float az=atan(disk.y,disk.x+.00001);
  float spin=az-t+4.8*log(.1+d);
  vec2 flow=vec2(cos(spin),sin(spin));
  float gas=fbm(vec3(flow*3.,d*18.));
  float streak=.5+.5*sin(172.*d+gas*9.);
  float band=1.-smoothstep(.26,.97,d);
  float diskLight=band*(.12+gas*1.27+streak*.31)*(.89-.46*p.x)*smoothstep(.06,.14,r);
  float arc=length(p*vec2(1.,1.15));
  float lens=bell((arc-.34)*18.)*(.54-.37*sin(a))+
             bell((arc-.29)*fine)*.84;
  float noise=field(vec3(cos(a-t),sin(a-t),arc*28.)*3.);
  float corona=bell((r-h)*16.)*(.48+noise);
  float stream=a*3.+log(.08+r)*11.-t*1.3;
  float halo=pow(sat(.5+.5*cos(stream+noise)),4.)*bell((r-.55)*4.);
  float cover=1.-smoothstep(.88,1.,r);
  float outside=smoothstep(h-.008,h+.005,r);
  float energy=outside*(lens*(.39+noise*.78)+.29*corona+.33*halo)+diskLight;
  vec3 cold=vec3(.39,.21,1.);
  vec3 hot=mix(c,vec3(.94,1.,.76),sat(energy*.35+heat*.21));
  vec3 light=hot*energy+vec3(.94,1.,.83)*horizon*1.9;
  light+=cold*outside*(.67*bell((arc-.41)*14.)*(.24+noise)+.5*halo+.18*corona);
  // 极向喷流，临近坍缩时收窄，黑芯始终保留。
  float jet=bell((p.x+.008*sin(54.*p.y+t*6.))/(.009+.027*r))*(1.-r);
  light+=(c+.42)*jet*outside*(.55+.86*heat);
  float opacity=sat(1.-smoothstep(.27,.75,r)+energy*1.62+jet*2.+halo*.45);
  return vec4(1.-exp2(-light*(1.59+heat*.49)),opacity*cover);
}
// 坍缩后的一次冲击波，外层撕裂，内层留下细碎的径向余辉。
vec4 rupture(vec2 p,vec3 c,float t,float px){
  float r=length(p),a=atan(p.y,p.x+.00001);
  if(r>1.)return vec4(0.);
  float q=1.-(1.-t)*(1.-t);
  vec2 dir=vec2(cos(a),sin(a));
  float n=fbm(vec3(dir*6.,r*9.-q*5.));
  float front=r-q*(.78+.22*(n-.5));
  float ring=bell(front*min(79.,px))+.53*bell(front*16.);
  float rays=pow(sat(field(vec3(dir*61.,t))*1.07),4.)*bell((r-.54*q)*5.);
  float ion=bell((r-.52*q)*10.)*n;
  float blast=bell(p.y*85.)*bell(p.x*2.7)*bell(t*3.)+bell(r*7.)*bell(t*4.);
  vec3 light=c*(ring+.75*ion)+vec3(.45,.32,1.)*(ion+.7*bell((front+.08)*27.));
  light+=vec3(.91,1.,.72)*(rays*2.1+ring*.53+blast*1.56);
  return vec4(1.-exp2(-light*1.35),1.-smoothstep(.88,1.,r));
}
vec4 surface(){
  vec2 p=v_loc;
  vec3 c=v_col.rgb;
  float id=v_p.x,t=v_p.y,k=v_p.z,px=max(1.,v_p.w);
  float r=length(p),x=p.x*.5+.5,y=abs(p.y);
  if(id<2.5){
    // 有限长度的光锥，末端向前收尖。不同阵营使用脉冲、游丝、棱晶、灼焰。
    float head=bell((x-.8)*8.);
    float w=.042+.115*x+.14*head;
    float f=sin(28.*x-t);
    float edge=1.-smoothstep(.82,.99,x);
    float core=bell(y/w)*(.18+.82*x);
    float halo=bell(y/(w*2.9))*.54;
    float side=0.;
    if(k<.5)side=bell((y-.24)*16.)*smoothstep(.35,.68,x)*.64;
    else if(k<1.5)side=bell((p.y-.34*sin(t+x*11.)*(1.-x))*9.)*.8;
    else if(k<2.5)side=bell((y-.48*(1.-abs(x-.64)*2.5))*18.)*.89;
    else if(k<3.5)side=bell(y/.36)*(.52+.33*f);
    else side=bell((y-.32-.12*f)*14.)*.76;
    return vec4((c*(halo+core+side)+vec3(1.,.95,.87)*core*(.56+head))*edge*smoothstep(.0,.54,x),1.);
  }
  if(id<3.5){
    float a=x*24.-t;
    float fil=sin(a)*.25*sin(x*3.14159);
    float strands=bell((y-abs(fil))*27.);
    float pulse=pow(.5+.5*cos(x*15.-t),6.);
    float core=bell(y*12.)*(.72+.28*pulse);
    return vec4(c*(.29*bell(y*2.6)+.62*bell(y*6.)+.54*strands+core)+vec3(.96,1.,1.)*core,1.);
  }
  if(id<4.5){
    // 火团、烟尘共用随时间翻卷的三维密度场。
    float d=fbm(vec3(p*(3.4-1.6*t),t*1.9+v_q.x));
    float l=sat(1.-r+(d-.53)*1.12)*(1.-smoothstep(.76,1.,r));
    if(k>.5)return vec4(c*(.23+1.1*d),l*l);
    float heat=l*(1.33-t*.87);
    vec3 temp=mix(c*.34,c*1.18,smoothstep(.17,.61,heat));
    temp=mix(temp,vec3(1.,.95,.82),smoothstep(.76,1.22,heat));
    return vec4(temp,smoothstep(.1,.94,heat));
  }
  if(id<5.5){
    float noise=field(vec3(p*15.,t))-.5;
    float d=r-.827+.034*noise;
    float line=bell(d*min(96.,px*.77));
    return vec4(c*(.4*bell(d*13.)+.24*bell((d+.1)*29.))+
                mix(c,vec3(1.),.45)*line*(.8+noise*.7),1.);
  }
  if(id<6.5){
    if(r>1.)return vec4(0.);
    float z=sqrt(max(0.,1.-r*r));
    vec2 h=p*(1.37-.52*z)*min(10.,px/10.);
    vec2 cell=vec2(1.,1.73205);
    vec2 a=mod(h,cell)-.5*cell,b=mod(h+.5*cell,cell)-.5*cell;
    vec2 uv=abs(dot(a,a)<dot(b,b)?a:b);
    float border=max(uv.x,dot(uv,vec2(.5,.866025)));
    float hex=smoothstep(.433,.495,border);
    float wave=bell((length(p-vec2(cos(k),sin(k)))-t*2.)*5.);
    float strength=v_q.x>.5?(wave*.94+.14)*sat(1.-t):.075;
    float edge=pow(1.-z,2.);
    return vec4(c,(.22+hex*.86+edge)*strength+.21*edge);
  }
  if(id<7.5){
    float ray=bell(p.y*40.)*bell(p.x*3.)+.66*bell(p.x*38.)*bell(p.y*7.);
    float burst=bell(r*7.)+.24*bell(r*2.8);
    return vec4(c*(burst+ray*.7)+vec3(1.)*bell(r*18.),1.);
  }
  if(id<8.5){
    float a=atan(p.y,p.x+.00001)*3.+t+10.*r;
    float swirl=bell((r-.51+.12*sin(a))*15.);
    return vec4(c*(swirl+.55*bell((r-.5)*5.))+vec3(.95,1.,.91)*bell(r*4.),1.);
  }
  if(id>17.5)return rupture(p,c,t,px);
  if(id>16.5)return eclipse(p,c,t,k,px);
  if(id>15.5)return gravityWell(p,c,t,v_q.x,px);
  if(id>14.5){
    if(k<.5)return gravityOrb(p,c,t,px);
    float wave=sin(x*15.-t);
    float spread=(.12+.46*abs(wave))*(1.-x*x);
    float silk=bell((y-spread)*min(25.,px*1.6));
    float mist=bell(y*2.7)*field(vec3(p*5.,sin(t)));
    vec3 stream=c*(.6*mist+silk)+vec3(.47,1.,.86)*bell(y*14.)*(.46+.33*wave);
    return vec4(stream,smoothstep(.0,.58,x)*(1.-smoothstep(.88,1.,x)));
  }
  if(id>13.5)return crown(p,c,t,k,px);
  if(id>12.5)return vec4(current(p,c,t,k),1.);
  if(id>11.5)return missile(p,c,t,k,px);
  if(id>10.5){
    // 岩体局部明暗与凹坑。外圈渐隐到三角网的原始轮廓。
    vec3 n=vec3(p,sqrt(max(0.,1.-r*r)));
    vec3 q=vec3(p*5.,t);
    float dust=fbm(q+.48*field(q*3.1));
    float layer=field(q*12.);
    vec2 g=p*3.6;
    float pit=1.,slope=0.;
    for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
      vec2 cell=floor(g)+vec2(float(i),float(j));
      vec2 rel=g-cell-vec2(hash3(vec3(cell,t)),hash3(vec3(cell+4.,t)));
      float d=length(rel)/(.09+.33*hash3(vec3(cell,t+5.)));
      if(d<pit){pit=d;slope=dot(rel,vec2(.55,.75))*2.;}
    }
    float sunlight=sat(dot(n,normalize(vec3(-.57,-.53,.59))));
    float height=(dust-.48)*.82+(layer-.5)*.24;
    float detail=(.52+height)*(1.-.6*(1.-smoothstep(.72,1.,pit)))+
      slope*(1.-smoothstep(.55,1.,pit))+.35*bell((pit-.86)*16.);
    return vec4(c*(.14+sunlight)*detail,.68*(1.-smoothstep(.69,1.,r)));
  }
  if(id>9.5){
    // 远侧盘面在视界上方形成弯曲的次像，近侧盘面横穿黑芯。
    vec2 pos=p*vec2(4.4,2.4);
    float bend=exp(-pos.x*pos.x*.42);
    float d=length(vec2(pos.x,(pos.y-.14*bend)*4.85));
    float a=atan(pos.y*4.85,pos.x+.0001);
    float arc=length(pos*vec2(1.,1.16));
    float disk=smoothstep(.72,1.58,d)*(1.-smoothstep(1.7,4.36,d));
    float flow=a+d*2.7-t;
    float grain=field(vec3(cos(flow)*3.,sin(flow)*3.,d*14.));
    float streak=.36+.64*grain+.16*sin(d*56.+grain*3.);
    float back=bell((arc-1.42)*4.)*(.28+.72*smoothstep(.04,.67,-pos.y));
    float ray=bell((length(pos)-1.065)*28.);
    float light=disk*streak+back*(.4+grain*.56)+ray*.66;
    light*=.83+.42*sat(.5-pos.x*.3);
    return vec4(mix(c,vec3(1.,.96,.72),sat(light*light))*(light+.16*disk),1.);
  }
  // 随滚转改变明暗的分面晶屑
  float d=abs(p.x)+abs(p.y)*1.5;
  float lit=(p.y>.0?.43:.95)+.16*sin(t);
  return vec4(c*lit+vec3(.6)*bell(p.y*19.),1.-smoothstep(.8,1.,d));
}
`;
