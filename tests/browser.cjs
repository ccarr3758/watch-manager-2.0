const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..','public');
if(!process.env.TAILWIND_JS)throw Error('Set TAILWIND_JS to a local copy of the Tailwind 3.4.17 CDN script.');
const server=http.createServer((req,res)=>{const p=path.join(root,req.url==='/'?'index.html':req.url);if(!fs.existsSync(p)){res.writeHead(404);res.end();return}const mime=p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.png')?'image/png':'text/html';res.writeHead(200,{'Content-Type':mime});res.end(fs.readFileSync(p))});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),headless:true,args:['--no-sandbox']});
 try{
 for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
 const page=await browser.newPage({viewport,hasTouch:viewport.width<500,isMobile:viewport.width<500});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const url=r.request().url();if(url.startsWith('http://127.0.0.1:'))return r.continue();if(url.includes('cdn.tailwindcss.com'))return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(process.env.TAILWIND_JS)});return r.abort()});
 await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForTimeout(500);
 await page.evaluate(()=>{
  state=freshWorkspace();normalizeState();cloud.ready=true;cloud.user={id:'mock'};cloud.base=clone(state);cloud.revision=0;saveState=async()=>true;
  const canvas=document.createElement('canvas');canvas.width=450;canvas.height=600;const ctx=canvas.getContext('2d');ctx.fillStyle='#d6d2cb';ctx.fillRect(0,0,450,600);ctx.fillStyle='#473f36';ctx.fillRect(182,30,86,540);ctx.beginPath();ctx.arc(225,300,130,0,Math.PI*2);ctx.fillStyle='#918d83';ctx.fill();ctx.beginPath();ctx.arc(225,300,110,0,Math.PI*2);ctx.fillStyle='#f5eee1';ctx.fill();const pic=canvas.toDataURL('image/png');ctx.fillStyle='#7f9d90';ctx.fillRect(0,0,50,50);const second=canvas.toDataURL('image/png');
  const tiers=[{low:5,high:15,ask:12,quick:8},{low:15,high:30,ask:25,quick:18},{low:25,high:45,ask:40,quick:30},{low:45,high:70,ask:60,quick:48},{low:60,high:95,ask:80,quick:65}];
  state.watches=[{id:'test',model:'1975 Timex Mercury',modelRef:'16050',caliber:'M24',stage:'Testing',buyCost:13.88,partsCost:6,targetPrice:50,estimatedFeePct:10,photos:{found:second,finished:pic,extra_finished:[second]},checklist:Array(8).fill(false),marketResearch:{tiers,comparables:[],confidence:'Low',createdAt:new Date().toISOString(),summary:'Test fixture only'}}];
  renderAll();document.body.classList.remove('cloud-locked');document.getElementById('cloudGate').hidden=true;openWatchDetail('test');
 });
 await page.waitForTimeout(250);
 assert.equal(await page.locator('#wmEditor').isVisible(),false);
 assert.equal(await page.locator('#marketSlider').inputValue(),'3');
 assert((await page.locator('.watch-hero').boundingBox()).height>=300);
 assert((await page.locator('.watch-photo-toolbar').innerText()).includes('1 / 3'));
 await page.locator('[data-wm-next]').click();assert((await page.locator('.watch-photo-toolbar').innerText()).includes('2 / 3'));
 if(viewport.width<500){
  const cdp=await page.context().newCDPSession(page);
  async function swipe(selector,dir){
   const box=await page.locator(selector).boundingBox(),x=box.x+box.width*.5,y=box.y+box.height*.5;
   const start=await page.locator(selector).evaluate(el=>el.scrollLeft);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
   for(let i=1;i<=6;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dir*i*box.width*.065,y}]});await page.waitForTimeout(24)}
   const during=await page.locator(selector).evaluate(el=>el.scrollLeft);
   assert(Math.abs(during-start)>20,'photo moved before release');
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await page.waitForTimeout(700);
   const settled=await page.locator(selector).evaluate(el=>({left:el.scrollLeft,width:el.clientWidth}));
   assert(Math.abs(settled.left/settled.width-Math.round(settled.left/settled.width))<.04,'photo snapped to a page');
  }
  await swipe('#wmPhotoTrack',-1);assert.equal(await page.evaluate(()=>watchPhotoIndex),2);
  assert.equal(await page.locator('#wmLightbox').isVisible(),false);
  await page.locator('[data-wm-prev]').click();
  await page.locator('[data-wm-zoom]').click();await swipe('#wmViewerTrack',1);assert.equal(await page.evaluate(()=>watchPhotoIndex),0);await page.locator('#wmLightboxClose').click();assert.equal(await page.evaluate(()=>watchPhotoIndex),0);
 }
 await page.locator('[data-wm-zoom]').click();assert(await page.locator('#wmLightbox').isVisible());await page.locator('#wmZoomPlus').click();assert.equal(await page.locator('#wmZoomImage').evaluate(el=>el.style.width),'150%');await page.locator('#wmLightboxClose').click();
 await page.locator('[data-market-tier="0"]').click();assert.equal(await page.locator('#marketSlider').inputValue(),'0');assert((await page.locator('#marketPricing').innerText()).includes('$8.00'));assert.equal(await page.evaluate(()=>potentialSales()),60);assert.equal(await page.evaluate(()=>detailRecord().targetPrice),50);
 // A real click must be required before applying.
 page.once('dialog',d=>d.accept());await page.locator('[data-market-apply="quick"]').click();assert.equal(await page.evaluate(()=>detailRecord().targetPrice),8);assert.equal(await page.evaluate(()=>potentialSales()),60);
 await page.locator('#wmEditToggle').click();assert(await page.locator('#wmEditor').isVisible());assert(await page.locator('#wmPhotos').isVisible());
 page.once('dialog',d=>d.accept());await page.locator('#wmEditToggle').click();assert.equal(await page.locator('#marketSlider').inputValue(),'3');
 await page.evaluate(()=>{document.body.classList.toggle('light-mode');state.ledger.push({id:'loss',kind:'expense',label:'Mock expense',amount:-14.85,date:localDate()});showOverview()});assert.equal(await page.locator('#ovProfit').innerText(),'−$14.85');assert(await page.locator('#ovProfit').evaluate(el=>el.classList.contains('profit-negative')));
 assert(await page.locator('#watchModal .watch-detail-shell').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 assert.deepEqual(errors,[]);await page.close();console.log('PASS browser',viewport.width,'×',viewport.height);
 }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
