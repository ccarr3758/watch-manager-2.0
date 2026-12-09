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
 state=freshWorkspace();normalizeState();cloud.ready=true;cloud.user={id:'test'};cloud.base=clone(state);cloud.revision=0;
 renderAll=()=>{};renderFlow=()=>{};switchTab=()=>{};toast=()=>{};saveState=async()=>true;clearDraft=()=>{};
 for(const type of ['Electric','Dynabeat','Quartz','Mechanical · pin-lever']){
  const model='Test '+type;
  flow={kind:'intake',step:0,d:{idMethod:'manual',model,code:'',modelRef:'',caliber:'',year:'',movementType:type,category:'Standard vintage',condition:'Good',running:'Running',crystal:'Clear',caseCondition:'Clean',dialCondition:'Clean',buy:'10',shipping:'0',tax:'0',parts:'5',target:'50',fee:'10',shipOut:'0',source:'Lot',purchaseDate:localDate(),platform:'Facebook Marketplace',lug:'',crystalSize:'',notes:'',photos:{}}};
  const options=questionPlan().find(x=>x.id==='movement').body();
  assert(options.includes('data-value="Electric"'));assert(options.includes('data-value="Dynabeat"'));assert(options.includes('data-value="Quartz"'));
  await finishFlow();const w=state.watches[0];assert.equal(w.movementType,type);
  flow={kind:'restoration',step:1,d:{watchId:w.id}};initializeWatch();Object.assign(flow.d,{tasks:Array(8).fill('Done'),parts:'5',ready:true,partsNeeded:''});await finishFlow();
  assert.equal(stageDisplay(w),usesFunctionalTiming(type)?'Ready for functional check':'Ready for timegraph');
  flow={kind:'timing',step:1,d:{watchId:w.id}};initializeWatch();const q=questionPlan();
  if(usesFunctionalTiming(type)){
   assert(q.some(x=>x.id==='quartz-run'));assert(!q.some(x=>x.id==='rate-0'));flow.d.decision='Approve';
   assert(questionPlan().find(x=>x.id==='save-test').validate());
   Object.assign(flow.d,{quartzRunning:true,quartzSet:true,quartzObserved:true,observation:'24 hours, +5 seconds'});
   assert.equal(questionPlan().find(x=>x.id==='save-test').validate(),'');
   await finishFlow();assert(w.functionalApproved);assert(!w.timingApproved);assert.equal(w.avgRate,null);assert.equal(w.timingHistory[0].movementType,type);assert.equal(w.timingHistory[0].observation,'24 hours, +5 seconds');assert(!w.timingHistory[0].positions);assert.equal(listingTimingSentence(w),'');
   flow={kind:'listing',step:1,d:{watchId:w.id}};initializeWatch();assert(listingCopy().includes(type+' function checked.'));if(type!=='Quartz')assert(!listingCopy().includes('Quartz'));
  }else{
   assert.equal(q.filter(x=>x.id.startsWith('rate-')).length,6);flow.d.rates=[1,2,3,4,5,6];flow.d.decision='Approve';await finishFlow();assert(w.timingApproved);assert(!w.functionalApproved);assert.equal(w.avgRate,3.5);
  }
  assert.equal(stageDisplay(w),'Ready to list');
 }
 assert.equal(state.watches.length,4);assert(validWorkspace(state));console.log('PASS Electric and Dynabeat intake, persistence, bench stage, functional approval, listing and mechanical/quartz regression');
})()`;
vm.runInContext(tests,context).catch(e=>{console.error(e);process.exitCode=1});
