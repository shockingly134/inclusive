import{chromium}from'/Users/shananth/lemo-opuscar/node_modules/playwright-core/index.mjs';
import fs from'node:fs/promises';
const out='/Users/shananth/Documents/inclusive/inclusiwe-howitworks/documentary-demo';
const b=await chromium.launch({headless:true});const c=await b.newContext({viewport:{width:1600,height:1000},recordVideo:{dir:out,size:{width:1600,height:1000}}});const p=await c.newPage();await p.goto('http://localhost:3000',{waitUntil:'networkidle'});await p.waitForTimeout(1500);
async function click(l){if(await l.count()){await l.first().hover();await p.waitForTimeout(500);await l.first().click();await p.waitForTimeout(1600)}}
await click(p.getByRole('button',{name:'+ Wheelchair',exact:true}));await click(p.getByRole('button',{name:'+ Sensory',exact:true}));console.log('AFTERADD',await p.locator('body').innerText());await p.screenshot({path:out+'/planning.png'});
await click(p.getByRole('button',{name:'Vet →',exact:true}).first());await p.waitForTimeout(5000);console.log('VET',await p.locator('body').innerText());await p.screenshot({path:out+'/vet.png'});
await fs.writeFile(out+'/body.txt',await p.locator('body').innerText());await p.waitForTimeout(2000);const v=p.video();await c.close();await v.saveAs(out+'/01-planning-vet.webm');await b.close();
