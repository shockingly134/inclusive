import * as THREE from '/node_modules/three/build/three.module.js';
import {clamp,lerp,ss} from '/core/lib.js';
await Promise.all([document.fonts.load('600 60px Sans'),document.fonts.load('400 40px Mono')]);
const facts=await (await fetch('facts.json')).json();
const scene=new THREE.Scene();scene.background=new THREE.Color('#f6f1e5');
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(1920,1080);renderer.setPixelRatio(1);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.outputColorSpace=THREE.SRGBColorSpace;
document.body.append(renderer.domElement);
const camera=new THREE.PerspectiveCamera(34,1920/1080,.1,80);
const sun=new THREE.DirectionalLight(0xffead0,3);sun.position.set(-5,7,4);sun.castShadow=true;sun.shadow.mapSize.set(4096,4096);Object.assign(sun.shadow.camera,{left:-9,right:9,top:8,bottom:-8,near:.1,far:28});sun.shadow.bias=-.0002;sun.shadow.normalBias=.015;scene.add(sun,new THREE.HemisphereLight(0xe5efff,0xd7b991,2.1));
const mat=(c)=>new THREE.MeshStandardMaterial({color:c,roughness:.92});
const desk=new THREE.Mesh(new THREE.BoxGeometry(15,.16,8),mat('#dcc6a5'));desk.position.y=-.13;desk.receiveShadow=true;scene.add(desk);
const ground=new THREE.Mesh(new THREE.BoxGeometry(13,.025,6.8),mat('#ebece5'));ground.position.y=-.025;ground.receiveShadow=true;scene.add(ground);
const dots=new THREE.InstancedMesh(new THREE.CircleGeometry(.008,8),new THREE.MeshBasicMaterial({color:'#c7c9bb'}),1600);const dummy=new THREE.Object3D();let dn=0;
for(let x=-6.2;x<6.3;x+=.25)for(let z=-3.1;z<3.2;z+=.25){dummy.position.set(x,-.009,z);dummy.rotation.x=-Math.PI/2;dummy.updateMatrix();dots.setMatrixAt(dn++,dummy.matrix)}dots.count=dn;scene.add(dots);
function slab(w,h,d,c){const s=new THREE.Shape(),r=.07;s.moveTo(-w/2+r,-h/2);s.lineTo(w/2-r,-h/2);s.quadraticCurveTo(w/2,-h/2,w/2,-h/2+r);s.lineTo(w/2,h/2-r);s.quadraticCurveTo(w/2,h/2,w/2-r,h/2);s.lineTo(-w/2+r,h/2);s.quadraticCurveTo(-w/2,h/2,-w/2,h/2-r);s.lineTo(-w/2,-h/2+r);s.quadraticCurveTo(-w/2,-h/2,-w/2+r,-h/2);const m=new THREE.Mesh(new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.012,bevelThickness:.012,curveSegments:12}),mat(c));m.rotation.x=-Math.PI/2;m.castShadow=true;m.receiveShadow=true;return m}
const stations=[[-3.5,0],[0,-.35],[3.5,.1]];
function makePrint(i){const cv=document.createElement('canvas');cv.width=1500;cv.height=900;const g=cv.getContext('2d');
 g.fillStyle='#fffefb';g.fillRect(0,0,1500,900);g.fillStyle='#52645e';g.font='30px Mono';g.fillText('INCLUSIWE  /  LOCAL AUTOMATED CHECKS',80,86);
 g.fillStyle='#0b4233';g.font='600 88px Sans';g.fillText(facts.cases[i].title,80,213);g.strokeStyle='#d8dfd4';g.lineWidth=3;g.beginPath();g.moveTo(80,258);g.lineTo(1420,258);g.stroke();
 if(i<2){g.font='34px Mono';g.fillStyle='#52645e';g.fillText(i===0?'EXPECTED: ON DEVICE':'EXPECTED: EXACT SOURCE MATCH',80,340);g.font='500 54px Sans';g.fillStyle='#0b4233';g.fillText(i===0?'Cloud response detected':'Quote absent from source',80,435);g.fillStyle='#e4f4ec';g.beginPath();g.roundRect(80,495,1080,150,25);g.fill();g.fillStyle='#0b6249';g.font='600 78px Sans';g.fillText(facts.cases[i].status,125,600);g.font='31px Mono';g.fillStyle='#52645e';g.fillText(facts.cases[i].file,80,755)}
 else{g.fillStyle='#0b6249';g.font='600 240px Sans';g.fillText(String(facts.passed),75,550);g.font='600 90px Sans';g.fillStyle='#0b4233';g.fillText('tests passed',455,530);g.font='40px Mono';g.fillStyle='#52645e';g.fillText('Privacy · Evidence · Scoring',80,690);g.font='32px Mono';g.fillText('npm test   /   0 failed',80,775)}
 return new THREE.CanvasTexture(cv)}
const cards=stations.map(([x,z],i)=>{const group=new THREE.Group();group.position.set(x,.12,z);group.add(slab(3,1.8,.06,'#fffefb'));const tx=makePrint(i);tx.colorSpace=THREE.SRGBColorSpace;tx.anisotropy=8;const p=new THREE.Mesh(new THREE.PlaneGeometry(2.90,1.74),new THREE.MeshBasicMaterial({map:tx}));p.rotation.x=-Math.PI/2;p.position.y=.075;group.add(p);scene.add(group);return group});
// A small pixel guide, built from individual solid pixels, travels between the checks.
const guide=new THREE.Group(),sprite=['..oooo..','.oooooo.','.okooko.','.oooooo.','..tttt..','.tttttt.','tttttttt','..tttt..','..i.ii..','..i..i..'];
const materials={o:mat('#e6a249'),k:mat('#12271e'),t:mat('#126f76'),i:mat('#263d36')};
sprite.forEach((row,y)=>[...row].forEach((c,x)=>{if(c==='.')return;const p=new THREE.Mesh(new THREE.BoxGeometry(.055,.055,.06),materials[c]);p.position.set((x-3.5)*.055,(10-y)*.055,0);p.castShadow=true;guide.add(p)}));scene.add(guide);
// Desk props give the cards a physical scale without competing with their text.
const pen=new THREE.Mesh(new THREE.CylinderGeometry(.025,.025,1.25,16),mat('#0b4233'));pen.rotation.z=Math.PI/2;pen.rotation.y=.5;pen.position.set(-4.8,.06,-1.5);pen.castShadow=true;scene.add(pen);
const mug=new THREE.Mesh(new THREE.CylinderGeometry(.30,.26,.40,40),mat('#f7f1e6'));mug.position.set(5.8,.20,-2);mug.castShadow=true;scene.add(mug);const coffee=new THREE.Mesh(new THREE.CircleGeometry(.265,40),mat('#684c37'));coffee.rotation.x=-Math.PI/2;coffee.position.set(5.8,.405,-2);scene.add(coffee);
const sticker=slab(.8,.65,.03,'#ead28d');sticker.position.set(-5.8,.015,1.7);sticker.rotation.z=.15;scene.add(sticker);
function blend(a,b,t){return a.map((v,i)=>lerp(v,b[i],ss(clamp(t))))}
window.DUR=9;window.EV=[];
window.render=t=>{t=clamp(t,0,8.999);let target,eye;
 const a=[-3.5,.10,0],b=[0,.10,-.35],c=[3.5,.10,.1];
 if(t<2.55){target=a;eye=[-3.25+Math.sin(t*.3)*.20,3.3,2.10-t*.06]}
 else if(t<3.15){const p=(t-2.55)/.60;target=blend(a,b,p);eye=blend([-3.2,3.3,1.95],[.15,3.5,1.75],p)}
 else if(t<5.55){target=b;eye=[.15-(t-3.15)*.08,3.5,1.75]}
 else if(t<6.15){const p=(t-5.55)/.60;target=blend(b,c,p);eye=blend([-.05,3.5,1.75],[3.65,3.5,2.2],p)}
 else if(t<7.8){target=c;eye=[3.65,3.5,2.2]}
 else{const p=(t-7.8)/1.2;target=blend(c,[0,0,0],p);eye=blend([3.65,3.5,2.2],[.5,9.4,5.2],p)}
 camera.position.fromArray(eye);camera.lookAt(...target);
 let gx=-2.40,gz=.65,hop=0;if(t>2.50&&t<3.2){const q=clamp((t-2.5)/.7);gx=lerp(-2.4,1.1,ss(q));gz=lerp(.65,.30,q);hop=Math.sin(q*Math.PI)*.65}else if(t>=3.2&&t<5.5){gx=1.1;gz=.30}else if(t>=5.5){const q=clamp((t-5.5)/.7);gx=lerp(1.1,4.60,ss(q));gz=lerp(.30,.75,q);hop=Math.sin(q*Math.PI)*.65}
 guide.position.set(gx,.20+hop,gz);guide.rotation.y=-.15;guide.scale.y=1+hop*.15;
 renderer.render(scene,camera);
};window.render(0);window.READY=true;
