const cv=document.getElementById('c'),ctx=cv.getContext('2d');
const film=await(await fetch('film.json')).json();
await Promise.all([document.fonts.load('600 50px Sans'),document.fonts.load('400 26px Mono')]);
const images={},videos={};
const loadImage=src=>new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error(src));i.src=src});
for(const [key,src]of Object.entries(film.diagrams))images[key]=await loadImage(src);
const frameCache=new Map();
async function getFrame(key,local,dur){const m=film.media[key];if(!m)return null;const rate=Math.max(.65,Math.min(1.5,m.duration/dur));const f=Math.min(m.count,Math.max(1,Math.floor(local*rate*15)+1));const src=m.src+'/'+String(f).padStart(4,'0')+'.jpg';if(!frameCache.has(src)){const im=await loadImage(src);frameCache.set(src,im);if(frameCache.size>50)frameCache.delete(frameCache.keys().next().value);}return frameCache.get(src);}
let currentKey="";const C={bg:'#0b0c0e',panel:'#141619',line:'#2e3238',ink:'#eceae4',muted:'#8b9097',red:'#ff4a2e'};
const clamp=x=>Math.max(0,Math.min(1,x));
function rect(x,y,w,h,col){ctx.fillStyle=col;ctx.fillRect(x,y,w,h)}
function txt(s,x,y,size=40,col=C.ink,weight=500,font='Sans'){ctx.fillStyle=col;ctx.font=weight+' '+size+'px '+font;ctx.textAlign='left';ctx.fillText(s,x,y)}
function wrap(s,x,y,max,size=38,col=C.ink,line=1.25){let row='',yy=y;ctx.font='500 '+size+'px Sans';for(const word of s.split(' ')){const n=row?row+' '+word:word;if(ctx.measureText(n).width>max&&row){txt(row,x,yy,size,col);row=word;yy+=size*line}else row=n}if(row)txt(row,x,yy,size,col);return yy}
function line(x1,y1,x2,y2,p=1,col=C.red,width=3){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x1+(x2-x1)*clamp(p),y1+(y2-y1)*clamp(p));ctx.stroke()}
function imageFit(img,x,y,w,h){const iw=img.videoWidth||img.width,ih=img.videoHeight||img.height,s=Math.min(w/iw,h/ih);ctx.drawImage(img,x+(w-iw*s)/2,y+(h-ih*s)/2,iw*s,ih*s)}
function plate(v,x,y,w,h,t,caption='Live app · localhost'){rect(x-1,y-1,w+2,h+2,C.line);rect(x,y,w,h,C.panel);ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.filter='grayscale(1) contrast(1.08)';const sy=caption.includes('private')?0:Math.min(310,Math.max(0,(t-3)*90));const cropW=768,cropH=480;if(currentKey==='reviews')ctx.drawImage(v,720,sy*.8,560,480,x+(w-840)/2,y,840,h);else ctx.drawImage(v,344,sy*.8,cropW,cropH,x,y,w,h);ctx.restore();rect(x,y-30,7,14,C.red);txt(caption,x+20,y-16,23,C.muted,400,'Mono');const pulse=.5+.5*Math.sin(t*2);line(x,y+h+12,x+w*clamp(t/24),y+h+12,1,'#ff4a2e',2);}
function diagram(key,x,y,w,h,t){const im=images[key];if(!im)return;imageFit(im,x,y,w,h);}
function steps(items,x,y,w,t){items.forEach((it,i)=>{const yy=y+i*146;txt('0'+(i+1),x,yy,30,C.red,600,'Mono');wrap(it,x+70,yy,w-75,43,C.ink);if(i<items.length-1)line(x+16,yy+25,x+16,yy+95,clamp((t-i*.9)/.8),C.line,2)})}
async function seek(v,t){const target=Math.min(Math.max(.001,t),Math.max(.001,v.duration-.05));if(Math.abs(v.currentTime-target)<.002)return;await new Promise(resolve=>{let timer;const done=()=>{clearTimeout(timer);v.removeEventListener('seeked',done);resolve()};v.addEventListener('seeked',done,{once:true});timer=setTimeout(done,2000);v.currentTime=target;})}
function captions(t){const cue=film.cues.find(c=>t>=c.t0&&t<c.t1);if(!cue)return;let text=cue.text.replace(/\n/g,' ');ctx.font='600 42px Sans';let size=42;while(ctx.measureText(text).width>1750&&size>30){size--;ctx.font='600 '+size+'px Sans'}const w=ctx.measureText(text).width;rect((1920-w)/2-20,959,w+40,73,'#0b0c0e');txt(text,(1920-w)/2,1011,size,C.ink,600);}
window.DUR=120;window.EV=[];
window.render=async t=>{t=Math.min(119.999,Math.max(0,t));const section=film.sections.findLast(s=>t>=s.start)||film.sections[0],local=t-section.start,key=section.id,v=null;const n=clamp(local/section.dur);const frame=key==='engine'?null:await getFrame(section.media,local,section.dur);
currentKey=key;rect(0,0,1920,1080,C.bg);txt(section.finding,60,95,key==='hybrid'?56:60,C.ink,700);txt(section.label,61,135,22,C.muted,400,'Mono');
if(key==='hybrid'){
 diagram('hybrid',35,160,1040,790,local);plate(frame,1115,235,745,466,local,'Local app · private needs');
 txt('The boundary is enforced',1135,776,35,C.ink,650);wrap('Private model calls stop when on-device inference cannot be verified.',1135,824,675,32,C.muted);
 line(1080,330,1080,880,clamp(local/1.5),C.red,2);
}else if(key==='engine'){
 diagram('needs',35,165,1050,760,local);diagram('matrix',1130,175,730,665,local);
 txt('Source excerpt · scoring.ts',1146,877,22,C.muted,400,'Mono');txt('critical 5  /  must 3  /  prefer 1.2',1146,919,26,C.red,500,'Mono');
}else{
 plate(frame,60,205,1135,710,local,key==='evidence'?'Pipeline · result not captured':key==='fixes'?'Plan context · re-score schematic':key==='rank'?'Local app · group fit changes':'Live app · localhost');
 if(key==='plan'){
 steps(['Choose who is joining','Set the journey','Vet one place'],1255,285,610,local);wrap('Diet details: confirm directly with the venue.',1255,813,600,31,C.muted);
 }else if(key==='evidence')diagram('evidence',1228,180,650,710,local);
 else if(key==='fixes')diagram('rescore',1228,180,650,710,local);
 else if(key==='rank'){
 steps(['Compare with the same rules','Open the score explanation','Keep unknowns in view'],1255,285,610,local);txt('A score explains fit for this group.',1255,840,30,C.muted);
 }else if(key==='reviews'){
 const nodes=[['Visit',1290,300],['Share a check',1565,430],['Keep its date',1460,610],['Help the next family',1260,800]];
 nodes.forEach((a,i)=>{txt(a[0],a[1],a[2],35,i===3?C.red:C.ink,600);if(i<nodes.length-1)line(a[1]+10,a[2]+30,nodes[i+1][1]+10,nodes[i+1][2]-45,clamp((local-i*.6)/.8),C.line,3)});
 }
}
const lx=60,ly=1047;txt('INCLUSIWE',lx,ly,19,C.muted,500,'Mono');const mm=Math.floor((t+40)/60),ss=Math.floor((t+40)%60);txt(mm+':'+String(ss).padStart(2,'0'),1790,ly,22,C.muted,400,'Mono');captions(t);
};
window.TEXTS=t=>{const s=film.sections.findLast(s=>t>=s.start)||film.sections[0];return[{id:s.id+'-finding',text:s.finding,x0:60,y0:40,x1:1860,y1:110}]};
await window.render(0);window.READY=true;
