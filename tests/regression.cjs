/* Offline workflow regression harness. Does not use production Supabase. */
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..','public');
const nodes=new Map();
function element(id=''){return {id,style:{},value:'',textContent:'',innerHTML:'',hidden:false,isConnected:true,classList:{add(){},remove(){},toggle(){},contains(){return true}},addEventListener(){},querySelector(){return element()},querySelectorAll(){return []},closest(){return element()},after(){},append(){},remove(){},focus(){},previousElementSibling:{textContent:''},setAttribute(){},removeAttribute(){}}}
const document={getElementById:id=>{if(!nodes.has(id))nodes.set(id,element(id));return nodes.get(id)},querySelector:()=>element(),querySelectorAll:()=>[],createElement:()=>element(),createComment:()=>element(),addEventListener(){},body:element(),head:element()};
const context=vm.createContext({document,window:{},globalThis:null,console,Date,Math,JSON,Number,Map,Set,Array,Boolean,Object,String,RegExp,Error,Promise,navigator:{onLine:true},setTimeout(){},clearTimeout(){},clearInterval(){},setInterval(){},confirm:()=>true,localStorage:{getItem(){return null},setItem(){},removeItem(){}},assert,crypto:require('node:crypto').webcrypto});context.globalThis=context;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');const main=html.match(/<script>([\s\S]*?)<\/script>/)[1];vm.runInContext(main,context);vm.runInContext(fs.readFileSync(path.join(root,'bank.js'),'utf8'),context);vm.runInContext(fs.readFileSync(path.join(root,'beta2.js'),'utf8'),context);
const tests=String.raw`
(async()=>{
 state=freshWorkspace();normalizeState();cloud.ready=true;cloud.user={id:'test'};cloud.base=clone(state);cloud.revision=0;
 assert.equal(state.goal,1700);assert.equal(state.parts.length,0);assert.equal(inferCaliber('M24'),'Mechanical · pin-lever');
 const render=renderAll;renderAll=()=>{};renderFlow=()=>{};switchTab=()=>{};toast=()=>{};saveState=async()=>true;clearDraft=()=>{};
 const newIntake=()=>({model:'1975 Timex Mercury',code:'1605002475',modelRef:'16050',caliber:'M24',year:'1975',movementType:'Mechanical · pin-lever',category:'Standard vintage',condition:'Good',running:'Running',crystal:'Clear',caseCondition:'Light wear',dialCondition:'Clean',buy:'8.99',shipping:'4.89',tax:'0',parts:'6',target:'50',fee:'10',shipOut:'0',source:'Whatnot',purchaseDate:localDate(),platform:'Facebook Marketplace',lug:'',crystalSize:'28.8',notes:'',photos:{found:'',movement:'',finished:''}});
 flow={kind:'intake',d:newIntake(),step:0,serial:1};await finishFlow();const w=state.watches[0];assert.equal(w.buyCost,13.88);assert.equal(w.partsCost,0);assert.equal(w.estimatedPartsCost,6);assert.equal(w.tasks[5],'Not needed');
 flow={kind:'restoration',d:{watchId:w.id},step:1};initializeWatch();const list=questionPlan();assert.equal(list[1].id,'bench-plan');assert(!list.some(x=>x.group==='Inspect'));assert(list[1].body().includes('Case cleaned'));
 flow.d.tasks=Array(8).fill('Done');flow.d.parts='6';flow.d.ready=true;flow.d.partsNeeded='';await finishFlow();assert.equal(w.stage,'Testing');assert.equal(w.partsCost,6);
 flow={kind:'timing',d:{watchId:w.id},step:1};initializeWatch();assert(!questionPlan().some(x=>x.id==='movement'));flow.d.rates=[10,-18,-8,24,14,8];assert.equal(timingStats().mean,5);assert.equal(timingStats().spread,42);flow.d.decision='Approve';await finishFlow();assert(w.timingApproved);assert.equal(w.avgRate,5);
 flow={kind:'listing',d:{watchId:w.id},step:1};initializeWatch();flow.d.title='Timex';flow.d.description='Factual';flow.d.photos.finished='data:image/jpeg;base64,QQ==';assert(readiness(w).every(x=>x[0]));flow.d.confirm=false;await finishFlow();assert.equal(w.stage,'Testing');
 flow={kind:'sale',d:{watchId:w.id},step:1};initializeWatch();Object.assign(flow.d,{gross:'45',fees:'4',shipping:'0',other:'0',paid:false,date:localDate(),platform:'Facebook Marketplace'});await finishFlow();const sale=state.orders[0];assert.equal(w.stage,'Sold');assert.equal(sale.preSaleStage,'Testing');assert.equal(sale.net,41);assert(Math.abs(sale.profit-21.12)<.001);assert.equal(pendingNet(),41);assert.equal(state.bankBalance,0);
 let run;dialog=(title,body,handler)=>{run=handler};const fake={querySelector(s){let v=s.includes('reason')?'Test sale / recording error':s.includes('stage')?'Testing':'0';return {value:v}},remove(){}};reverseSale(sale.id);await run({target:{closest:()=>true}},fake);assert(sale.reversed);assert.equal(w.stage,'Testing');assert.equal(pendingNet(),0);assert.equal(stats().gross,0);assert.equal(state.bankBalance,0);assert.equal(state.ledger.find(l=>l.kind==='sale').reversed,true);
 const before=state.ledger.length;reverseSale(sale.id);assert.equal(state.ledger.length,before);
 state.parts=[{id:'p',name:'M24 dial assembly',type:'Complete dial + movement + hands',quantity:2,unitCost:8}];flow={kind:'intake',d:{...newIntake(),idMethod:'parts',partIds:['p'],buy:'8',shipping:'0'},step:0,serial:2};await finishFlow();assert.equal(state.parts[0].quantity,1);assert.equal(state.watches[0].buyCost,8);assert.equal(state.watches[0].components.length,1);
 state.ledger.push({id:'a',label:'Tool',kind:'expense',amount:-5,date:localDate(),matchedBankId:'tx'});state.bankFeed.transactions=[{id:'tx',amount:5,date:localDate(),pending:false,classification:'overhead',matchedLedgerId:'a'},{id:'tx2',amount:3,date:localDate(),pending:false,classification:'overhead'},{id:'tx3',amount:10,date:localDate(),pending:false,classification:'inventory'}];assert.equal(stats().overhead,8);
 state.bankFeed.accounts=[{id:'1',available:100,current:100},{id:'2',available:25,current:25}];assert.equal(bankCash(),125);
 state.orders.push({id:'other',gross:10,net:9,profit:5,paidOut:false,saleDate:localDate()});assert.equal(pendingNet(),9);assert.equal(bankCash()+pendingNet(),134);
 assert.equal(validWorkspace(state),true);
 // Build every major wizard's question plan without runtime failures.
 for(const kind of ['restoration','timing','listing','sale']){flow={kind,d:{watchId:w.id},step:1};initializeWatch();for(const q of questionPlan())q.body();}
 state.bankFeed.mapping={'expense':'expenses'};
 state.bankFeed.transactions=[
 {id:'x1',accountId:'main',amount:20,date:localDate(),name:'Primary to Restoration Cost'},
 {id:'x2',accountId:'expense',amount:-20,date:localDate(),name:'Primary to Restoration Cost'},
 {id:'x3',accountId:'expense',amount:7,date:localDate(),name:'Office supplies',category:'GENERAL_MERCHANDISE'},
 {id:'x4',accountId:'expense',amount:99,date:localDate(),name:'Amazon',category:'GENERAL_MERCHANDISE'}];
 autoFileBank();assert.equal(state.bankFeed.transactions[0].classification,'transfer');assert.equal(state.bankFeed.transactions[1].classification,'transfer');assert.equal(state.bankFeed.transactions[2].classification,'overhead');assert(!state.bankFeed.transactions[3].classification);autoFileBank();assert.equal(state.bankFeed.transactions[2].classification,'overhead');
 assert.equal(bankGroups(state.bankFeed.transactions).length,3);
 assert.equal(bankGroups(state.bankFeed.transactions)[0].peer.id,'x2');
 assert(bankFeedHtml().includes('bank-item'));assert(!bankFeedHtml().includes('b2-table'));
 // Beta 5: the valuation slider, actual asking price and serviced projections are independent.
 const tiers=[{low:5,high:15,ask:12,quick:8},{low:15,high:30,ask:25,quick:18},{low:25,high:45,ask:40,quick:30},{low:45,high:70,ask:60,quick:48},{low:60,high:95,ask:80,quick:65}];
 w.marketResearch={tiers,comparables:[],createdAt:new Date().toISOString()};
 marketTier=0;assert.equal(servicedPrice(w),60);assert.equal(potentialSales(),60);
 const expected=projectedAt(w,60);assert.equal(projectedProfit(),expected);w.targetPrice=15;marketTier=4;assert.equal(potentialSales(),60);assert.equal(projectedProfit(),expected);
 assert.equal(projectionCoverage(),'1 of 2 valued · serviced only');w.marketResearch.invalidated=true;assert.equal(potentialSales(),0);assert.equal(projectionMoney(0),'—');w.marketResearch.invalidated=false;
 assert.equal(profitTone(-14.85),'profit-negative');assert.equal(profitTone(1),'profit-positive');assert.equal(profitTone(-0.001),'profit-neutral');assert.equal(profitTone(0),'profit-neutral');assert.equal(money(-14.85),'−$14.85');assert.equal(money(-.001),'$0.00');
 assert.equal(photoList({found:'a',finished:'b',extra_finished:['c'],movement:'d'}).map(p=>p.src).join(','),'b,c,a,d');
 console.log('PASS: serviced-only projections, condition tier independence, photo ordering, currency formatting and profit tones');
 console.log('PASS: intake/actual vs estimated, restoration, timing, listing, sale, reversal, stock assembly, bank reconciliation and workspace compatibility');
})()
`;
vm.runInContext(tests,context).catch(e=>{console.error(e);process.exitCode=1});
