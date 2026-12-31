// Fragments for the pooled sprites in magic.ts. c is emitted light; increasing
// opacity also occludes the scene (steel, smoke and ice). p spans [-1, 1].
// A projectile sits at (.5, 0), leaving the back of its quad for the wake.
const shot = `
  vec2 q=vec2(2.*p.x-1.,p.y);
  float d=length(q), tail=max(-q.x,0.);
  float wake=detail*smoothstep(0.,.44,tail)*exp(-tail*.76)*smoothstep(0.,.075,phase);
  fade=(1.-smoothstep(.64,1.,length(vec2(max(0.,q.x),q.y))))*smoothstep(-1.,-.72,p.x);
`

export const arrow = `
  float x=(p.x-.5)*5., y=abs(p.y);
  float shaft=max(y-.071,max(-x-2.,x+.09));
  float barb=max(y+.58*x-.18,.21*y-x-.4);
  float plume=max(y-.29,max(x+1.31+.92*y,-x-1.89-.65*y));
  float edge=min(shaft,min(barb,plume));
  vec3 steel=p.y>0.?vec3(1.,.99,.85):vec3(.37,.49,.62);
  vec3 wood=mix(vec3(.64,.32,.09),vec3(1.,.88,.53),step(0.,p.y));
  vec3 feather=mix(vec3(1.,.26,.04),vec3(1.,.92,.62),step(.65,fract(x*7.+y*4.)));
  vec3 surface=barb<shaft?steel:wood;
  if(plume<min(barb,shaft))surface=feather;
  opacity=1.-smoothstep(.012,.09,edge);
  c=surface*(1.-smoothstep(-.035,.018,edge));
  float wake=.6*line(y,7.)*smoothstep(1.4,2.4,-x)*smoothstep(0.,.05,phase);
  c+=hue*(wake*detail+.48*exp(-length(vec2(x,p.y))*3.));
  fade=(1.-smoothstep(.72,1.,abs(p.x)))*(1.-smoothstep(.57,.95,y));
`

export const star = `${shot}
  vec2 blade=rot(phase*20.+.3)*q;
  vec2 v=abs(blade);
  float edge=max(v.x,v.y)+2.5*min(v.x,v.y)-.61;
  float hole=abs(d-.11);
  opacity=(1.-smoothstep(.0,.075,edge))*smoothstep(.068,.106,d);
  float facet=step(0.,blade.x*blade.y*(v.x-v.y));
  vec3 metal=mix(vec3(.17,.22,.42),vec3(.83,.93,1.),facet);
  c=metal*opacity*(1.-smoothstep(-.102,.0,edge))+vec3(.81,.92,1.)*line(hole,45.);
  c+=hue*(.56*line(d-.48,9.)*(.7+.5*sin(4.*atan(q.y,q.x)-phase*80.))
          +wake*(line(q.y-.18,19.)+line(q.y+.18,19.)));
`

export const wave = `${shot}
  float x=q.x+1.1*q.y*q.y-.12;
  float edge=line(x,21.)+.32*line(x+.17,39.);
  float inside=1.-smoothstep(-.015,.012,x);
  float streak=.5+.5*cos(59.*x+24.*q.y-t*14.);
  c=hue*(edge+inside*exp(-abs(x)*4.)*(.74+.31*streak)+.54*line(x,5.));
  c+=vec3(1.,.98,.7)*(line(x,64.)+line(x+.07,45.)*.46);
  c*=1.-smoothstep(.34,.86,abs(q.y));
`

export const fireball = `${shot}
  vec3 n=texture2D(noise,q*vec2(.27,.51)+vec2(t*1.12,0.)).rgb;
  float plume=abs(q.y+(n.r-.5)*.45)-.46+.18*tail+.42*(n.g-.5);
  float flame=(1.-smoothstep(-.12,.08,plume))*wake*2.;
  float core=d+.2*(n.b-.5)+.09*(n.g-.5);
  float heat=flame+1.-smoothstep(.14,.55,core);
  c=hue*(heat+1.52*exp(-d*3.5)+.72*line(core-.42,21.));
  c+=vec3(1.,.64,.07)*heat*heat+vec3(1.,1.,.8)*(1.-smoothstep(.06,.31,core));
`

export const frost = `${shot}
  float theta=mod(atan(q.y,q.x)+phase*3.,1.0472)-.5236;
  vec2 v=d*vec2(cos(theta),abs(sin(theta)));
  float crystal=abs(v.x-.33)+v.y*2.4;
  float branch=max(abs(v.y-v.x+.31)-.019,v.x-.45);
  float arms=1.-smoothstep(.29,.36,crystal);
  float shards=fract(tail*2.8-t*6.);
  float dust=abs(shards-.5)+abs(q.y+.36*sin(6.*tail-t*12.))*2.;
  c=hue*(.91*exp(-d*3.)+arms+line(crystal-.32,28.)+.48*line(d-.53,52.)
       +wake*(line(q.y,6.)+1.8*line(dust,5.)));
  c+=vec3(.91,1.,1.)*(arms*line(v.y,25.)+line(branch,38.)+exp(-d*7.));
`

export const chase = `${shot}
  float twist=cos(5.*q.x+t*11.);
  float shell=d-.38-.05*cos(3.*atan(q.y,q.x)-t*8.);
  float threads=line(abs(q.y)-abs(twist)*.26,22.);
  float energy=exp(-d*3.9)+line(shell,20.)+.51*line(shell+.16,15.);
  c=hue*(energy*1.65+wake*(1.35*threads+line(q.y,5.)));
  c+=vec3(.85,1.,.63)*(line(d,6.)+.46*line(shell,50.)+.35*wake*threads);
`

// Sword, dual daggers, ice sword and heel all leave a tapered blade of light.
const arc = `
  float w=1.-smoothstep(.21,.92,abs(q.x));
  float b=q.y-.58*q.x*q.x+.26;
  c+=w*(hue*(line(b,8.)+.53*line(b-.125,36.))+vec3(.9,.96,1.)*line(b,60.));
`
export const cleave = `vec2 q=rot(.84+phase*.64)*p;${arc}
  c+=hue*w*line(b-.23,22.)*.38;
`
export const kick = `vec2 q=rot(.19+.55*phase)*p;${arc}`
export const cut = `for(int i=0;i<2;i++){
  vec2 q=rot(i==0?.72:-.72)*p;
  q.y-=.31-phase*.22;
  ${arc}
}`
export const iceBlade = `vec2 q=rot(-.36-.37*phase)*p;${arc}
  float chip=abs(fract(q.x*7.)-.5)+abs(b-.2-.11*sin(q.x*16.)-.24*phase)*5.;
  c+=hue*w*(1.-smoothstep(.1,.32,chip));
`

export const thrust = `
  vec2 q=p-vec2(.15,0.);
  float rays=abs(sin(atan(q.y,q.x)*5.));
  float shock=length(q)-.11-.31*phase;
  c=hue*(.75*line(shock,20.)+line(rays,6.)+.74*line(p.y,12.))*(1.-smoothstep(.1,.82,r));
  c+=vec3(1.,.94,.78)*exp(-length(q)*8.);
`

export const smash = `${thrust}
  float bolt=texture2D(noise,p*.76+t*.31).g-.5;
  c+=hue*line(shock-.15+bolt*.34,57.);
`

export const jab = `
  float y=abs(p.y), tip=p.x+.58*y-.45*phase;
  float rim=line(tip,34.)+.42*line(tip+.15,25.);
  c=hue*(rim+line(y,7.)+.46*line(tip,9.))+vec3(.98,.96,.78)*line(tip,74.);
  c*=1.-smoothstep(.24,.8,y);
`

export const guard = `
  float facet=r*cos(mod(a+.5236,1.0472)-.5236);
  float rim=line(facet-.67,105.)+.44*line(facet-.61,90.);
  float arc=texture2D(noise,p*.73+t*.45).g-.5;
  float zap=line(facet-.69+arc*.33,57.);
  c=hue*(rim+zap+.5*line(facet-.66,11.)+.09*(1.-smoothstep(.6,.67,facet)));
  c+=vec3(.89,.97,1.)*(.58*rim+zap);
`

export const tackle = `
  float x=p.x+.57*p.y*p.y-.52;
  float n=texture2D(noise,p*.49+t*.63).g-.5;
  float spark=line(abs(p.y)-.42+.23*n+.12*p.x,75.);
  float rim=line(x,26.)+.53*line(x+.12,40.);
  c=hue*(rim+.6*line(x,7.)+spark)+vec3(.83,.96,1.)*(.53*rim+spark);
`

export const tiger = `
  float y=p.y-.14*p.x+.18*p.x*p.x;
  float claw=abs(fract(y*3.2+.5)-.5);
  float w=(1.-smoothstep(.31,.44,abs(y)))*(1.-smoothstep(.23,.9,abs(p.x+.48*y)));
  c=w*(hue*(line(claw,6.)+.6*line(claw,2.))+vec3(1.,.92,.5)*line(claw,27.));
  c+=w*vec3(1.,.36,.12)*line(claw-.26,17.);
`

export const spin = `
  float s=sin(a*2.-phase*8.);
  float sweep=line(r-.76+.055*s,42.)+.45*line(r-.57-.08*s,41.);
  float rim=line(r-.84-.04*s,92.)*smoothstep(-.28,.9,cos(a*3.-phase*13.));
  c=hue*((sweep+.59*line(r-.71,12.))*(.68+.61*s)+rim)+vec3(.88,1.,.68)*sweep*.5;
`

export const shift = `
  float n=texture2D(noise,vec2(p.x*.94,p.y*.07+phase*.48)).r;
  float slit=line(abs(p.x)-(.15+.49*phase)*(1.-.73*p.y*p.y),28.);
  float streak=smoothstep(.48,.83,n)*line(p.x,2.3)*(.55+.45*cos(87.*p.x));
  c=hue*(slit+streak+.34*line(p.x,3.))+vec3(.89,1.,.76)*(.68*streak+.4*slit);
`

export const veil = `
  vec3 n=texture2D(noise,p*.51-vec2(.0,phase*.46)).rgb;
  float plume=r+.51*(n.r-.5)+.27*(n.b-.5)-.23-.59*sqrt(phase);
  float mist=1.-smoothstep(-.2,.17,plume);
  float head=length(p-vec2(.07,.43))-.15;
  float body=length((p-vec2(.0,.025))*vec2(1.68,1.))-.36;
  vec2 limb=vec2(abs(p.x)-.22+.18*p.y,p.y);
  float arms=length(limb*vec2(3.35,1.))-.31;
  float legs=length(vec2(abs(p.x)-.08+p.y*.14,p.y+.42)*vec2(2.8,1.))-.39;
  float silhouette=min(min(head,body),min(arms,legs));
  float ghost=1.-smoothstep(-.03,.03,silhouette+.18*(n.r-.5)+phase*.1);
  opacity=.78*mist;
  c=hue*(opacity*(.35+n.g*.83)+.36*line(plume,18.))*(1.-.77*ghost);
`

export const blast = `
  vec3 n=texture2D(noise,p*.63-vec2(.0,phase*.46)).rgb;
  float front=.16+.66*sqrt(phase);
  float flare=r-front+.38*(n.r-.5)+.21*(n.b-.5);
  float flame=line(flare,8.);
  float core=line(r-front*.74,18.);
  c=hue*(flame*1.38+core+.53*line(r-front,4.));
  float sparks=line(flare-.19,8.)*smoothstep(.72,.89,n.g);
  c+=vec3(1.,.56,.08)*(flame*flame+core*.69+sparks)+vec3(1.,.98,.68)*line(flare,38.);
`

// Two staggered ranks of faceted ice, rooted at the bottom of the sprite.
export const spikes = `
  float y=.5+.5*p.y;
  float n=texture2D(noise,p*.45+vec2(.0,phase*.14)).b;
  c=hue*line(y-.07,9.)*(.33+n);
  for(int i=0;i<2;i++){
    float row=float(i), u=(p.x+1.)*3.5-y*.56+row*.47;
    float id=floor(u), x=fract(u)-.5+.16*y*cos(id*3.7);
    float grow=smoothstep(-.08,.14,phase-id*.026)*(1.-smoothstep(.63,1.,phase));
    float h=(.74+.13*cos(id*4.)-.32*row)*grow;
    float edge=abs(x)+.46*y/max(.001,h)-.46;
    float mask=(1.-smoothstep(-.018,.025,edge))*step(0.,id);
    vec3 facet=mix(hue*.58,vec3(.72,.95,1.),step(x,.08-y*.14));
    facet*=.66+.34*smoothstep(.07,.43,y+row*.22);
    facet+=vec3(.68,.92,1.)*line(edge,29.)+hue*(n-.43);
    c=mix(c,facet,mask);
    opacity=max(opacity,.82*mask);
  }
  fade=1.-smoothstep(.87,1.,abs(p.x));
`
