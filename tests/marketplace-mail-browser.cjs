const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=process.env.APP_FIXTURE;if(!root)throw Error('Set APP_FIXTURE to a complete Beta 6.5.7 public directory overlaid with this update.');
const server=http.createServer((req,res)=>{const p=path.join(root,new URL(req.url,'http://localhost').pathname==='/'?'index.html':new URL(req.url,'http://localhost').pathname.slice(1));if(!fs.existsSync(p)){res.writeHead(404);res.end();return}res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(p))});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
  for(const width of [390,1280]){
   const p=await browser.newPage({viewport:{width,height:844}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(()=>{window.lucide={createIcons(){}};window.tailwind={config:{}}});
   await p.route('**/*',r=>{
    if(r.request().url().startsWith('http://127.0.0.1:'))return r.continue();
    return r.fulfill({contentType:'text/javascript',body:''})
   });
   await p.goto('http://127.0.0.1:'+server.address().port);await p.addStyleTag({content:'.hidden,[hidden]{display:none!important}'});await p.waitForTimeout(100);
   await p.evaluate(()=>{
    state=freshWorkspace();normalizeState();cloud.ready=true;cloud.user={id:'mock'};cloud.base=clone(state);cloud.revision=0;cloud.client={auth:{getSession:async()=>({data:{session:{access_token:'mock'}}})}};saveState=async()=>true;
    state.watches=[{id:'w',model:'Vintage Timex Mercury',caliber:'M24',buyCost:15,partsCost:6,stage:'Listed',platform:'Facebook Marketplace',listings:[{platform:'Facebook Marketplace',title:'Vintage Timex Mercury',status:'Listed'}]}];
    state.marketplaceMail={lastChecked:new Date().toISOString(),autoSales:false,events:[{id:'test-email',type:'sale',status:'review',subject:'Marketplace: You sold an item',title:'Vintage Timex Mercury',orderRef:'12345',date:localDate(),gross:50,net:45}]};
    document.body.classList.remove('cloud-locked');document.getElementById('cloudGate').hidden=true;renderAll();switchTab('orders');
   });
   assert((await p.locator('#marketplaceMailInbox').innerText()).includes('1 to review'));
   let fault='invalid-status';
   await p.route('**/api/marketplace-mail',async r=>{
    const a=r.request().postDataJSON().action;
    if(a==='status')return r.fulfill({json:fault==='invalid-status'?{}:{connected:true,provider:'gmail'}});
    return r.fulfill({status:403,json:{error:'Enable Gmail API and retry.',code:'MAIL_PERMISSION'}});
   });
   await p.evaluate(()=>{switchTab('accounts')});
   await p.locator('[data-mail-action="status"]').click();
   await p.waitForTimeout(100);
   assert((await p.locator('#marketplaceMailSettings').innerText()).includes('Not checked'));
   fault='scan';await p.locator('[data-mail-action="status"]').click();
   await p.waitForTimeout(100);
   assert((await p.locator('#marketplaceMailSettings').innerText()).includes('Connected · Gmail'));
   await p.evaluate(()=>switchTab('orders'));
   await p.locator('#marketplaceMailInbox details').evaluate(el=>el.open=true);
   await p.locator('[data-mail-action="sync"]').click();
   await p.waitForTimeout(100);
   assert((await p.locator('#marketplaceMailInbox').innerText()).includes('Connected · Gmail'));
   assert((await p.locator('#marketplaceMailInbox').innerText()).includes('Enable Gmail API and retry.'));

   await p.locator('[data-mail-action="review:test-email"]').click();assert.equal(await p.locator('.b2-overlay [name="watch"]').inputValue(),'w');
   p.once('dialog',d=>d.accept());await p.locator('.b2-overlay [data-mail-action="record"]').click();await p.waitForTimeout(100);
   assert.equal(await p.evaluate(()=>state.orders.length),1);assert.equal(await p.evaluate(()=>state.orders[0].profit),24);assert.equal(await p.evaluate(()=>state.bankBalance),0);assert.equal(await p.evaluate(()=>state.watches[0].stage),'Sold');assert((await p.locator('#marketplaceMailInbox').innerText()).includes('0 to review'));
   assert((await p.locator('#ordersList').innerText()).includes('Awaiting shipment'));assert.deepEqual(errors,[]);
   await p.close();console.log('PASS browser Marketplace email review '+width+'px');
  }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
