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
 renderAll=()=>{};switchTab=()=>{};toast=()=>{};let saves=0,draftWrites=0,draftClears=0;saveState=async()=>{saves++;return true};writeDraft=()=>{draftWrites++};clearDraft=()=>{draftClears++};
 const w={...intakeRecord({...freshIntake(),model:'Gold watch',buy:'4',shipping:'.19',tax:'.32',purchaseDate:'2026-12-09',source:'Whatnot order #1637002387',photos:{found:'original',extra_found:['second'],movement:'movement',finished:'finished'}},'original-id'),lotId:'lot-a',lotIndex:2,lotCount:2,partsCost:2,serviceHistory:[{note:'preserve'}],marketResearch:{value:45}};
 w.purchaseDate='2020-01-01';state.watches=[w];const original=clone(w);
 openReceive(w.id);assert(flow.receiving);assert.equal(flow.d.model,'Gold watch');assert.equal(flow.d.photos.found,'original');assert.equal(flow.d.buy,'4');assert.equal(flow.d.receivedDate,localDate());assert(!$('flowBody').innerHTML.includes('Add a lot of watches'));assert(!questionPlan()[0].body().includes('Assemble from parts bin'));assert(!questionPlan().some(x=>x.id==='purchase'));assert(questionPlan().some(x=>x.id==='receipt'));
 flow.d.model='Corrected Timex';flow.d.caliber='M24';flow.d.movementType='Mechanical · pin-lever';flow.d.condition='Good';flow.d.running='Running';flow.d.crystal='Clear';flow.d.photos.extra_found.push('arrival');flow.d.notes='Confirmed on receipt';flow.d.receivedDate='1900-01-01';assert.throws(()=>applyReceipt(w,flow.d));assert.equal(w.stage,'Sourced');
 flow.d.receivedDate=localDate();persistDraft();assert.equal(draftWrites,0);
 flow.step=questionPlan().length-1;await guideAdvance();assert.equal(saves,1);assert.equal(draftClears,0);assert.equal(state.watches.length,1);assert.equal(w.id,original.id);assert.equal(w.stage,'Bench');assert.equal(w.receivedDate,localDate());assert.equal(w.model,'Corrected Timex');assert.equal(w.condition,'Good');assert.equal(w.running,'Running');assert.equal(w.tasks[5],'Not needed');assert.equal(w.photos.found,'original');assert.equal(w.photos.extra_found.length,2);
 for(const k of ['buyCost','purchasePrice','inboundShipping','purchaseTax','purchaseDate','source','lotId','lotIndex','lotCount','partsCost','marketResearch','serviceHistory','checklist'])assert.equal(JSON.stringify(w[k]),JSON.stringify(original[k]),k);
 assert.equal(flow.d.watchId,w.id);assert.equal(flow.d.message,'Watch received');assert.throws(()=>applyReceipt(w,receiveDraft(w)));assert.equal(state.watches.length,1);assert.equal(saves,1);
 const other={...clone(original),id:'other'};state.watches.push(other);openReceive(other.id);flow.d.model='Unsaved';flow.dirty=true;closeFlow(true);assert.equal(other.model,original.model);assert.equal(other.stage,'Sourced');assert.equal(draftWrites,0);assert.equal(state.ledger.length,0);assert.equal(state.bankBalance,0);
 console.log('PASS receipt prefill, date validation, same record, no draft contamination, original cost/lot/photo/history preservation, duplicate protection and cancel');
})()`;
vm.runInContext(tests,context).catch(e=>{console.error(e);process.exitCode=1});
