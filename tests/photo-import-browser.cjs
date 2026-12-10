const {chromium}=require('playwright');const fs=require('fs');const assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});try{
 const p=await b.newPage();let errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.setContent('<div id="flowBody"></div><div id="watchModal"><input id="wmId" value="w1"><div id="wmPhotos"></div></div>');
 await p.addScriptTag({content:`
 var $=id=>document.getElementById(id),cloud={ready:true,saving:false,epoch:1,client:{auth:{getSession:async()=>({data:{session:{access_token:'mock'}}})}}},testMode=false;
 var flow={serial:1,step:10,lotIndex:0,d:{photos:{}}},wmPhotos={},currentEpoch=e=>e===cloud.epoch,toast=()=>{},persistDraft=()=>{};
 var photoField=()=>'',renderFlow=()=>$('flowBody').innerHTML=photoField('found','As found'),renderWmPhotos=()=>$('wmPhotos').innerHTML='';
 window.fetch=async()=>{const c=document.createElement('canvas');c.width=600;c.height=300;const x=c.getContext('2d');x.fillStyle='red';x.fillRect(0,0,300,300);x.fillStyle='blue';x.fillRect(300,0,300,300);return new Response(await new Promise(r=>c.toBlob(r,'image/png')))};
 `});
 await p.addScriptTag({content:fs.readFileSync('public/photo-import.js','utf8')});await p.evaluate(()=>{renderFlow();renderWmPhotos()});
 async function load(scope){await p.locator(scope+' [data-ebay-photo]').click();await p.locator('[data-url]').fill('https://i.ebayimg.com/images/a.jpg');await p.locator('[data-load]').click();await p.locator('[data-preview]').waitFor({state:'visible'})}
 await load('#flowBody');await p.getByLabel('Right crop edge').fill('50');await p.locator('[data-use]').click();
 let pic=await p.evaluate(()=>flow.d.photos.found);assert(pic.startsWith('data:image/jpeg'));let dim=await p.evaluate(async src=>{const i=new Image();i.src=src;await i.decode();return [i.naturalWidth,i.naturalHeight]},pic);assert.deepEqual(dim,[300,300]);
 await load('#wmPhotos');await p.locator('[data-use]').click();assert((await p.evaluate(()=>wmPhotos.found)).startsWith('data:image/jpeg'));
 await load('#wmPhotos');await p.locator('[data-use]').click();assert.equal(await p.evaluate(()=>wmPhotos.extra_found.length),1);
 await p.locator('#wmPhotos [data-paste-photo]').click();
 await p.evaluate(async()=>{const c=document.createElement('canvas');c.width=80;c.height=120;const dt=new DataTransfer();dt.items.add(new File([await new Promise(r=>c.toBlob(r,'image/png'))],'copied.png',{type:'image/png'}));document.querySelector('[data-paste-area]').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}))});
 await p.locator('[data-preview]').waitFor({state:'visible'});await p.locator('[data-use]').click();assert.equal(await p.evaluate(()=>wmPhotos.extra_found.length),2);
 await load('#flowBody');await p.evaluate(()=>flow.lotIndex++);await p.locator('[data-use]').click();assert.equal(await p.locator('[data-status]').innerText(),'Watch changed. Close and reopen importer.');await p.locator('[data-close]').click();assert.equal(await p.evaluate(()=>flow.d.photos.extra_found),undefined);assert.deepEqual(errors,[]);
 console.log('PASS browser crop, intake, existing watch, append and stale lot guard');
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
