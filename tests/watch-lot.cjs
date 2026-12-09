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
 openFlow('watch-lot');assert.equal(questionPlan().length,1);
 Object.assign(flow.d,{count:'3',buy:'50.01',shipping:'6.01',tax:'1.01',source:'Whatnot',lotModel0:'Timex Electric',lotType0:'Electric',lotModel1:'Timex Dynabeat',lotType1:'Dynabeat'});
 const d=flow.d; assert.equal(lotError(d),'');assert.equal(questionPlan().length,5);
 assert.equal(lotRecords(d).map(w=>Math.round(w.buyCost*100)).reduce((a,b)=>a+b),5703);
 for(const k of ['purchasePrice','inboundShipping','purchaseTax'])assert.equal(Math.round(sum(lotRecords(d),w=>w[k])*100),k==='purchasePrice'?5001:k==='inboundShipping'?601:101);
 assert.equal(new Set(lotRecords(d).map(w=>w.buyCost)).size,1);
 for(const count of [0,1,2.5,101])assert(lotError({...d,count}));
 assert(lotError({...d,buy:'1.001'}));assert(lotError({...d,buy:''}));
 await finishFlow();assert.equal(saves,1);assert.equal(state.watches.length,3);assert.equal(state.ledger.length,0);assert.equal(state.bankBalance,0);assert.equal(inventoryValue(),57.03);assert.equal(state.watches[0].movementType,'Electric');assert.equal(state.watches[1].movementType,'Dynabeat');assert.equal(state.watches[2].model,'Unidentified watch 3');
 flow={kind:'watch-lot',d,step:4};await finishFlow();assert.equal(saves,1);assert.equal(state.watches.length,3);
 const w=state.watches[0];flow={kind:'sale',d:{watchId:w.id,gross:'50',fees:'5',shipping:'0',other:'0',date:localDate(),platform:'Local',paid:false}};await finishFlow();assert.equal(state.orders[0].profit,25.99);assert.equal(state.watches[1].stage,'Sourced');assert(validWorkspace(state));
 console.log('PASS lot intake, cent allocation, single save, duplicate protection, individual sale and workspace validation');
})()`;
vm.runInContext(tests,context).catch(e=>{console.error(e);process.exitCode=1});
