/* Offline workflow regression harness. Does not use production Supabase. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..','public');
const nodes=new Map();
function element(id=''){return {id,style:{},value:'',textContent:'',innerHTML:'',hidden:false,isConnected:true,classList:{add(){},remove(){},toggle(){},contains(){return true}},addEventListener(){},querySelector(){return element()},querySelectorAll(){return []},closest(){return element()},after(){},append(){},remove(){},focus(){},previousElementSibling:{textContent:''},setAttribute(){},removeAttribute(){}}}
const document={getElementById:id=>{if(!nodes.has(id))nodes.set(id,element(id));return nodes.get(id)},querySelector:()=>element(),querySelectorAll:()=>[],createElement:()=>element(),createComment:()=>element(),addEventListener(){},body:element(),head:element()};
const context=vm.createContext({document,window:{},globalThis:null,console,Date,Math,JSON,Number,Map,Set,Array,Boolean,Object,String,RegExp,Error,Promise,navigator:{onLine:true},setTimeout(){},clearTimeout(){},clearInterval(){},setInterval(){},confirm:()=>true,localStorage:{getItem(){return null},setItem(){},removeItem(){}},assert,crypto:require('node:crypto').webcrypto});context.globalThis=context;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');const main=html.match(/<script>([\s\S]*?)<\/script>/)[1];vm.runInContext(main,context);vm.runInContext(fs.readFileSync(path.join(root,'beta2.js'),'utf8'),context);
const tests=String.raw`
(async()=>{
 state=freshWorkspace();normalizeState();cloud.ready=true;cloud.user={id:'test'};cloud.base=clone(state);
 renderAll=()=>{};switchTab=()=>{};toast=()=>{};let saves=0;saveState=async()=>{saves++;return true};clearDraft=()=>{};
 openFlow('intake');assert($('flowBody').innerHTML.includes('Add a lot of watches'));
 openFlow('watch-lot');assert.equal(questionPlan().length,3);
 assert($('flowBody').innerHTML.includes('Number of watches'));assert(!$('flowBody').innerHTML.includes('Total lot purchase price'));
 flow.d.count='3';await guideAdvance();assert.equal(questionPlan()[flow.step].id,'lot-price');
 flow.d.buy='50.01';await guideAdvance();assert.equal(questionPlan()[flow.step].id,'lot-extras');
 Object.assign(flow.d,{shipping:'6.01',tax:'1.01',source:'Whatnot'});
 const d=flow.d;assert.equal(lotError(d),'');await guideAdvance();
 for(let i=0;i<3;i++){
  assert.equal(flow.kind,'intake');assert.equal(flow.lotIndex,i);assert($('flowSub').textContent.includes('Watch '+(i+1)+' of 3'));
  assert(!questionPlan()[0].body().includes('Assemble from parts bin'));
  flow.d.idMethod=i===0?'code':i===1?'photo':'manual';await guideAdvance();
  if(i===0){assert.equal(questionPlan()[flow.step].id,'code');flow.d.code='801506972';const dec=decodeCode(flow.d.code)[0];Object.assign(flow.d,dec);await guideAdvance();}
  if(i===1){assert.equal(questionPlan()[flow.step].id,'photo-id');flow.d.photos.found='data:image/jpeg;base64,example';await guideAdvance();}
  assert.equal(questionPlan()[flow.step].id,'identity');
  flow.d.model=['Timex Electric','Timex Dynabeat','Unidentified watch 3'][i];await guideAdvance();
  if(questionPlan()[flow.step].id==='movement'){flow.d.movementType=['Electric','Dynabeat','Unconfirmed'][i];await guideAdvance();}
  assert.equal(questionPlan()[flow.step].id,'category');flow.d.category=i===2?'Parts / donor':'Standard vintage';await guideAdvance();
  if(i!==2){
   assert.equal(questionPlan()[flow.step].id,'running');flow.d.running='Running';await guideAdvance();
   assert.equal(questionPlan()[flow.step].id,'crystal');flow.d.crystal='Clear';await guideAdvance();
   assert.equal(questionPlan()[flow.step].id,'appearance');flow.d.condition='Good';await guideAdvance();
   assert.equal(questionPlan()[flow.step].id,'parts');flow.d.parts='5';await guideAdvance();
   assert.equal(questionPlan()[flow.step].id,'target');flow.d.target='60';await guideAdvance();
  }else{assert.equal(questionPlan()[flow.step].id,'donor');flow.d.notes='Donor';await guideAdvance();}
  assert(!questionPlan().some(x=>x.id==='purchase'));
  if(questionPlan()[flow.step].id==='as-found')await guideAdvance();
  assert.equal(questionPlan()[flow.step].id,'review');await guideAdvance();
  assert.equal(saves,0);assert.equal(state.watches.length,0);
 }
 assert(flow.lotReview);assert.equal(questionPlan()[0].id,'lot-review');
 assert(lotBack());assert.equal(flow.lotIndex,2);assert.equal(questionPlan()[flow.step].id,'review');await guideAdvance();assert(flow.lotReview);
 assert.equal(lotRecords(d).map(w=>Math.round(w.buyCost*100)).reduce((a,b)=>a+b),5703);
 for(const k of ['purchasePrice','inboundShipping','purchaseTax'])assert.equal(Math.round(sum(lotRecords(d),w=>w[k])*100),k==='purchasePrice'?5001:k==='inboundShipping'?601:101);
 assert.equal(new Set(lotRecords(d).map(w=>w.buyCost)).size,1);
 for(const count of [0,1,2.5,101])assert(lotError({...d,count}));
 assert(lotError({...d,buy:'1.001'}));assert(lotError({...d,buy:''}));
 await guideAdvance();assert.equal(saves,1);assert.equal(state.watches.length,3);assert.equal(state.ledger.length,0);assert.equal(state.bankBalance,0);assert.equal(inventoryValue(),57.03);assert.equal(state.watches[0].movementType,'Electric');assert.equal(state.watches[1].movementType,'Dynabeat');assert.equal(state.watches[2].model,'Unidentified watch 3');assert.equal(state.watches[0].condition,'Good');assert.equal(state.watches[0].estimatedPartsCost,5);assert.equal(state.watches[0].tasks[5],'Not needed');assert.equal(state.watches[1].photos.found,'data:image/jpeg;base64,example');
 openLotReview(d);await finishFlow();assert.equal(saves,1);assert.equal(state.watches.length,3);
 const w=state.watches[0];flow={kind:'sale',d:{watchId:w.id,gross:'50',fees:'5',shipping:'0',other:'0',date:localDate(),platform:'Local',paid:false}};await finishFlow();assert.equal(state.orders[0].profit,25.99);assert.equal(state.watches[1].stage,'Sourced');assert(validWorkspace(state));
 console.log('PASS lot intake, cent allocation, single save, duplicate protection, individual sale and workspace validation');
})()`;
vm.runInContext(tests,context).catch(e=>{console.error(e);process.exitCode=1});
