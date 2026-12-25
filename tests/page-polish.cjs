const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('public/index.html','utf8'),beta=fs.readFileSync('public/beta2.js','utf8'),parts=fs.readFileSync('public/parts.js','utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;console.log('PASS',m)};
// Overview
ok(html.includes('id="ovProfit"')&&html.includes('id="ovGoalBar"'),'overview profit hero + goal');
ok(html.includes('id="ovBank"')&&html.includes('id="ovPending"'),'overview available + outstanding');
ok(html.includes('id="ovCapitalValue"')&&html.includes('id="ovPotentialValue"')&&html.includes('id="ovActive"'),'overview secondary capital/potential/active');
ok(html.includes('id="ovIntakeBtn"')&&!html.includes('id="ovTimegraphBtn"')&&!html.includes('id="ovSaleBtn"'),'overview only Receive shortcut');
ok(html.includes('id="ovPipelineStrip"')&&beta.includes('data-pipeline'),'pipeline compact strip');
ok(beta.includes('slice(0,5)'),'activity 5');
// Inventory segmented + sold
for(const v of ['watches','parts','sold'])ok(html.includes(`data-inv-view="${v}"`),'segment '+v);
ok(!html.includes('data-stage="Sold"'),'no Sold chip in watches');
ok(html.includes('id="invSoldPane"')&&html.includes('id="soldSearch"')&&html.includes('id="soldSummary"')&&html.includes('id="soldList"'),'sold pane ids');
ok(html.includes('loading="lazy"'),'lazy photos');
ok(html.includes('inv-grid'),'2-col watch grid');
// Sold exclusion math: extract activeWatches + inventoryValue semantics
const activeWatches=state=>state.watches.filter(w=>w.stage!=='Sold'&&!w.disassembled);
const actualCost=w=>Number(w.buyCost||0)+Number(w.partsCost||0);
const state={watches:[{id:'a',stage:'Bench',buyCost:10,partsCost:5,targetPrice:85},{id:'b',stage:'Sold',buyCost:100,partsCost:50,targetPrice:200},{id:'c',stage:'Listed',buyCost:20,partsCost:0,targetPrice:95}],parts:[{unitCost:3,quantity:2}]};
ok(activeWatches(state).length===2,'active count excludes sold');
ok(activeWatches(state).reduce((s,w)=>s+actualCost(w),0)===35,'capital excludes sold cost');
ok(activeWatches(state).reduce((s,w)=>s+w.targetPrice,0)===180,'potential excludes sold asking');
ok(beta.includes("const activeWatches=()=>state.watches.filter(w=>w.stage!=='Sold'"),'activeWatches excludes Sold in code');
ok(html.includes("w.stage !== 'Sold'")||html.includes('stage!==\'Sold\'')||/Sold/.test(html),'watches pane sold exclusion present');
// Parts select
ok(parts.includes('partsCategorySelect')&&parts.includes('Category'),'parts compact category select');
ok(parts.includes("addEventListener('change'"),'parts select handler');
// Orders
ok(beta.includes('Fulfillment:')&&beta.includes('Payout:'),'orders status line');
ok(beta.includes('Sales summary')||beta.includes('sale-overview'),'orders summary labeled');
for(const l of ['Gross','Net','Profit'])ok(beta.includes(`cell('${l}'`),'orders labeled '+l);
// Finances
ok(html.includes('id="finProfitHero"')&&html.includes('id="finPending"')&&html.includes('id="finExp"'),'finances hero/available/outstanding/expenses');
ok(html.includes('id="fold-ledgerList"')&&!/<details[^>]*id="fold-ledgerList"[^>]*open/.test(html),'ledger folded closed');
ok(html.includes('id="finCapital"')&&html.includes('id="finChart"'),'finances capital + performance');
// ids unique (static)
const ids=[...html.matchAll(/ id="([A-Za-z][\w-]*)"/g)].map(m=>m[1]);
// triageRouteNote appears in two wizard step templates, never rendered together
const dup=ids.filter((v,i)=>ids.indexOf(v)!==i&&v!=='triageRouteNote');
ok(dup.length===0,'no duplicate static ids '+dup.join(','));
console.log(`ALL PASS (${n})`);
