/* Offline workflow regression harness. Does not use production Supabase. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..','public');
const nodes=new Map();
function element(id=''){return {id,style:{},value:'',textContent:'',innerHTML:'',hidden:false,isConnected:true,classList:{add(){},remove(){},toggle(){},contains(){return true}},addEventListener(){},querySelector(){return element()},querySelectorAll(){return []},closest(){return element()},after(){},append(){},remove(){},focus(){},previousElementSibling:{textContent:''},setAttribute(){},removeAttribute(){}}}
const document={getElementById:id=>{if(!nodes.has(id))nodes.set(id,element(id));return nodes.get(id)},querySelector:()=>element(),querySelectorAll:()=>[],createElement:()=>element(),createComment:()=>element(),addEventListener(){},body:element(),head:element()};
const context=vm.createContext({document,window:{},globalThis:null,console,Date,Math,JSON,Number,Map,Set,Array,Boolean,Object,String,RegExp,Error,Promise,navigator:{onLine:true},setTimeout(){},clearTimeout(){},clearInterval(){},setInterval(){},confirm:()=>true,localStorage:{getItem(){return null},setItem(){},removeItem(){}},assert,crypto:require('node:crypto').webcrypto});context.globalThis=context;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');const main=html.match(/<script>([\s\S]*?)<\/script>/)[1];vm.runInContext(main,context);vm.runInContext(fs.readFileSync(path.join(root,'beta2.js'),'utf8'),context);
const tests=String.raw`
state=freshWorkspace();normalizeState();cloud.ready=true;
state.orders=[{id:'one',model:'1969 Timex Viscount',gross:95,net:83.74,profit:56.70,platform:'Facebook Marketplace',saleDate:'2026-12-08',fulfillment:'Awaiting shipment'},{id:'two',model:'Loss',gross:20,net:15,profit:-5,paidOut:true,saleDate:'2026-12-09'},{id:'three',model:'Reversed',gross:100,net:90,profit:50,reversed:{reason:'Canceled'}}];
assert.equal(marginText(state.orders[0]),'59.7%');assert.equal(marginText(state.orders[1]),'-25.0%');assert.equal(marginText({gross:0,profit:0}),'—');
renderOrders2();let h=$('ordersList').innerHTML;assert(h.includes('59.7%'));assert(h.includes('−$5.00'));assert(h.includes('profit-negative'));assert(h.includes('Awaiting shipment'));assert(h.includes('data-reverse="one"'));assert(h.includes('Show reversed (1)'));assert(!h.includes('Canceled'));assert(h.indexOf('Loss')<h.indexOf('1969 Timex Viscount'));assert(h.includes('45.0%'));showReversed=true;renderOrders2();assert($('ordersList').innerHTML.includes('Canceled'));assert($('ordersList').innerHTML.includes('45.0%'));
console.log('PASS sale margin, weighted aggregate, loss formatting, reversed exclusion, chronological list and actions');
`;vm.runInContext(tests,context);
