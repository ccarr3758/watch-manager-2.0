const {chromium}=require('playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'../public');
const server=http.createServer((req,res)=>{const p=path.join(root,req.url==='/'?'index.html':req.url);if(!fs.existsSync(p)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(p))});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}});await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:')?r.continue():r.abort());
 await page.goto('http://127.0.0.1:'+server.address().port);
 await page.evaluate(()=>{cloud.ready=true;cloud.user={id:'mock'};state=freshWorkspace();normalizeState();saveState=async()=>true;integrationRequest=async(action)=>{if(action==='market-models')return {models:[{id:'gemini-3-flash-preview'},{id:'gemini-flash-latest'}]};throw Error('Gemini quota unavailable (Google HTTP 429)')}});
 await page.locator('#accMarketRefresh').evaluate(b=>b.click());await page.locator('#accMarketModel').evaluate(el=>el.value='gemini-3-flash-preview');
 await page.locator('#accMarketTest').evaluate(b=>b.click());
 assert.match(await page.locator('#accMarketStatus').textContent(),/429/);
 assert.equal(await page.locator('#accMarketTest').isEnabled(),true);
 await page.evaluate(()=>{integrationRequest=async()=>({connected:true,lens:true,quota:{remaining:100,limit:250},model:'gemini-3-flash-preview',verificationVersion:3,checks:{text:'passed',image:'passed',search:'passed'},verification:'mock-proof'})});
 await page.locator('#accMarketTest').evaluate(b=>b.click());
 assert.match(await page.locator('#accMarketStatus').textContent(),/Lens account verified/);
 assert.equal(await page.locator('#accGeminiSave').count(),1);
 console.log('PASS Chromium market test button: failure, retry, success, existing Gemini button retained');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
