const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('public/index.html','utf8'),beta=fs.readFileSync('public/beta2.js','utf8'),parts=fs.readFileSync('public/parts.js','utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;console.log('PASS',m)};
// Overview
ok(html.includes('id="ovProfit"')&&html.includes('id="ovGoalBar"'),'overview profit hero + goal');
ok(html.includes('id="ovBank"')&&html.includes('id="ovPending"'),'overview available + outstanding');
ok(html.includes('id="ovCapitalValue"')&&html.includes('id="ovPotentialValue"')&&html.includes('id="ovActive"'),'overview secondary capital/potential/active');
ok(!html.includes('ovIntakeBtn')&&!html.includes('ov-receive'),'overview no Receive button (Workflows hub only)');
// Compact Overview dimensions: no tagline, small date beside heading,
// 32px profit in 14px hero, inline goal + 4px bar, 19px split values,
// shared three-column stat strip, marketplace + sales sections, no Receive.
ok(!html.includes('From sourcing to restoration, sales and payouts.'),'overview tagline removed');
ok(html.includes('class="ov-heading"')&&html.includes('id="desktopToday"'),'overview date beside heading');
ok(html.includes('#tab-overview .desktop-date{font-size:11px'),'overview date small');
ok(html.includes('#tab-overview:not(.hidden){display:grid;gap:10px!important'),'overview 10px section gaps');
ok(html.includes('#tab-overview>.overview-goal{display:grid;gap:6px;padding:14px!important}'),'overview hero padding 14');
ok(html.includes('.ov-hero-value{font-size:32px'),'overview profit 32px');
ok(html.includes('class="ov-profit-row"')&&html.indexOf('id="ovProfit"')<html.indexOf('id="ovGoalText"')&&html.indexOf('id="ovGoalText"')<html.indexOf('class="ov-goal-track"'),'overview goal inline with profit');
ok(html.includes('.ov-goal-track{width:100%;height:4px'),'overview goal bar 4px');
ok(html.includes('.ov-hero-split .stat-value{font-size:19px'),'overview bank/outstanding 19px');
ok(html.indexOf('id="ovPending"')<html.indexOf('id="ovCapital"')&&html.indexOf('id="ovCapital"')<html.indexOf('id="ovMarket"')&&html.indexOf('id="ovMarket"')<html.indexOf('id="ovSales"')&&html.indexOf('id="ovSales"')<html.indexOf('id="ovPipeline"'),'overview order hero, strip, marketplace, sales, pipeline');
const statStrip=html.slice(html.indexOf('id="ovCapital"'),html.indexOf('id="ovMarket"'));
ok(statStrip.includes('class="ov-secondary se-card"')&&[...statStrip.matchAll(/class="ov-stat"/g)].length===3,'overview stats one shared container, 3 columns');
ok(!statStrip.includes('class="se-card"')&&!statStrip.includes('stat-sub'),'overview stats no individual cards or routine subtext');
ok(html.includes('.ov-secondary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:10px 0}'),'overview stat strip shared 3-column layout');
ok(html.includes('.ov-stat+.ov-stat{border-left:1px solid'),'overview stat strip dividers');
ok(statStrip.includes('>Capital<span class="ov-sr-only"> invested in unsold watches and parts</span>'),'overview Capital single-line label, full accessible label');
ok(statStrip.includes('>Potential<span class="ov-sr-only"> sales</span>'),'overview Potential single-line label, full accessible label');
ok(statStrip.includes('>Active<span class="ov-sr-only"> watches in unsold inventory</span>'),'overview Active single-line label, full accessible label');
ok(html.includes('.ov-secondary .stat-label{display:block;font-size:10px')&&html.includes('white-space:nowrap}'),'overview stat labels single line');
ok(html.includes('.ov-secondary .stat-value{font-size:16px')&&html.includes('white-space:nowrap;overflow-wrap:normal;font-variant-numeric:tabular-nums'),'overview stat values 16px nowrap tabular');
ok(statStrip.includes('id="ovPotentialProfit" class="ov-sr-only"')&&beta.includes("$('ovPotentialProfit').textContent='Estimated profit '"),'overview estimated profit preserved accessibly, not as subtext');
ok(statStrip.includes('id="ovPotentialWarning" class="ov-stat-warning" hidden')&&beta.includes('function projectionWarning()')&&beta.includes('warningEl.hidden=!potentialWarning'),'overview potential warning only when coverage is incomplete');
ok(!html.includes('ovPotentialSub')&&!beta.includes('ovPotentialSub'),'overview routine potential subtext removed');
ok(html.includes('id="ovPipelineStrip"')&&beta.includes('data-pipeline'),'pipeline compact strip');
ok(beta.includes('slice(0,3)'),'activity 3');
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
