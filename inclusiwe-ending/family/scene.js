import {makeComp} from './gl.js';
import {layer,clear,line,fill,dab,ellipse,handCircle,smooth,text,CAM,BOIL,sx,sy} from './crayon.js';
import {group,clearGroup,part,curve,tube} from './rig.js';
import {person,ahma,rabbit} from './cast.js';
import {PAL} from './pal.js';
import {clamp,lerp,ss} from '/core/lib.js';
await Promise.all([document.fonts.load('700 70px Gaegu'),document.fonts.load('400 55px "Patrick Hand"')]);
const comp=makeComp(document.getElementById('gl')),BG=layer(),LN=layer(),C=group(),K=PAL.crayon;
const ease=(t,a,b)=>ss(clamp((t-a)/(b-a)));
const lo=(seed,w=5)=>({seed,w,col:K.ink,boil:.5});
const fo=(col,seed,p=.8)=>({col,seed,p,gap:8,w:10,ang:.65,over:2,boil:0});
const base=[{id:'grand',x:620,y:860,s:1.38,child:true,seed:700,top:K.saffron,bottom:K.sky,hair:'short'}, {id:'parent',x:800,y:800,s:1.52,seed:800,top:K.green,bottom:K.sky,hair:'bob'}, {id:'boy',x:970,y:860,s:1.42,child:true,seed:900,top:K.coral,bottom:K.sky,hair:'short'}, {id:'mei',x:1160,y:805,s:1.46,seed:1000,top:K.saffron,bottom:K.teal,hair:'bob'}, {id:'sara',x:1400,y:805,s:1.47,seed:1100,top:K.sky,bottom:K.teal,hair:'long'}, {id:'friend',x:1600,y:800,s:1.40,seed:1200,top:K.teal,bottom:K.sky,hair:'short'}];
function surroundings(t){
 line(LN,[[120,875],[1800,875]],{...lo(33,5),draw:ease(t,0,.55)});
 // Sun, distant foliage and a shaded bench retain the opening's modest crayon box.
 fill(BG,ellipse(1630,180,84,84,48),fo(K.saffron,34,.45));line(LN,handCircle(1630,180,84,35,0,48),lo(35,4));
 for(let i=0;i<7;i++){const a=i*Math.PI*2/7;line(LN,[[1630+Math.cos(a)*104,180+Math.sin(a)*104],[1630+Math.cos(a)*124,180+Math.sin(a)*124]],lo(40+i,4))}
 for(const [x,y,sd]of [[120,770,60],[1810,790,80]]){line(LN,[[x,y+85],[x+8,y-190]],lo(sd,6));for(let i=0;i<5;i++){const yy=y-i*47;fill(BG,ellipse(x+(i%2?32:-32),yy,49,20,24,0,Math.PI*2,i%2?-.5:.5),fo(K.green,sd+i+1,.48))}}
 line(LN,[[270,925],[1700,925]],{...lo(102,3),p:.3});
}
function phone(t){const x=1780,y=700;const q=ease(t,2.0,2.7);
 line(LN,[[x,y+65],[x-85,945]],{...lo(200),draw:q});line(LN,[[x,y+65],[x+70,945]],{...lo(201),draw:q});line(LN,[[x,y+65],[x,930]],{...lo(202),draw:q});
 const p=[[x-36,y-70],[x+36,y-70],[x+36,y+60],[x-36,y+60]];fill(BG,p,{...fo(K.ink,203,.90),draw:q});line(LN,[...p,p[0]],{...lo(204),draw:q});
 if(t>2.7){dab(LN,sx(x),sy(y-33),7,{col:K.sky,p:1,seed:205,gap:2,w:4});const ct=t<3.25?'3':t<3.8?'2':t<4.35?'1':'';if(ct)text(LN,ct,sx(x),sy(y+35),{font:'Gaegu',weight:700,size:48*CAM.s,col:K.white,seed:206,p:1,boil:0})}
}
window.DUR=7;window.EV=[];
window.render=t=>{const shot=Math.min(t,4.4),p=ease(shot,0,3.4);CAM.x=lerp(1000,1005,p);CAM.y=lerp(535,540,p);CAM.s=lerp(.91,.97,p);BOIL.step=Math.floor(shot*12);BOIL.amp=t>4.4?.35:.7;[BG,LN].forEach(clear);clearGroup(C);surroundings(shot);
 const arrival=ease(shot,.15,2.65),ax=lerp(35,410,arrival);ahma(C,{x:ax,y:805,s:1.30,seed:600,expr:'smile',wave:false,wheelAngle:(ax-35)/86});
 base.forEach((o,i)=>{const a=ease(shot,.35+i*.19,2.3+i*.19),side=i<3?-1:1;const x=lerp(o.x+side*(290+i*25),o.x,a),walk=(1-a)*Math.sin(a*Math.PI);const bob=Math.abs(Math.sin(shot*10+i))*5*walk;let arms;
 const wave=ease(shot,2.8+i*.03,3.2+i*.03)*(1-ease(shot,3.9,4.3));
 if(!o.child){arms={R:[[34,-200],[lerp(50,78,wave),lerp(-155,-235,wave)],[lerp(54,95,wave),lerp(-108,-295,wave)]]}}
 const talk=o.id==='grand'&&shot>.3&&shot<2.3&&Math.floor(shot*7)%2===0;
 person(C,{...o,x,y:o.y-bob,hairCol:K.brown,expr:'smile',look:.1,arms,talk,gait:shot*10+i,walk:walk*12,hold:o.id==='boy'?(P)=>rabbit(C,P,0,-80,920,1,.83):undefined});
 });phone(shot);
 comp.paperCam(CAM.x,CAM.y,CAM.s);comp.begin(PAL.paper);comp.crayon(BG.c);comp.crayon(LN.c);comp.knock(C.k.c);comp.crayon(C.f.c);comp.crayon(C.l.c);comp.finish({vig:.10,emb:.55});
 const photo=ease(t,4.4,5.1);document.getElementById('photo').style.transform='scale('+lerp(1,.87,photo)+') rotate('+lerp(0,-2,photo)+'deg)';document.getElementById('rim').style.borderWidth=(18*photo)+'px';document.getElementById('photo').style.boxShadow='0px '+(25*photo)+'px '+(55*photo)+'px rgba(11,66,51,'+(.17*photo)+')';
};window.render(0);window.READY=true;
