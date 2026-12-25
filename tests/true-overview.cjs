const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('public/index.html','utf8'),beta=fs.readFileSync('public/beta2.js','utf8'),api=fs.readFileSync('api/agent-ingest.js','utf8');
let n=0;const ok=(c,m)=>{assert(c,m);n++;console.log('PASS',m)};
// No Receive on Overview; Workflows hub remains the entry.
ok(!html.includes('ovIntakeBtn')&&!html.includes('+ Receive watch</button>\n      <!-- Recent'),'no Receive button on Overview');
ok(html.includes('id="openWizardBtn"'),'Workflows hub button kept');
// Marketplace section: em dashes + unavailable copy, no fictional zeros.
for(const id of ['ovMarket','ovMktActive','ovMktClicks','ovMktSaves','ovMktInquiries','ovMktTop','ovMktUnavailable','ovMarketStale'])ok(html.includes(`id="${id}"`),'marketplace id '+id);
ok(html.includes('Marketplace data not yet available'),'unavailable copy');
ok(html.includes('id="ovMktClicks" class="stat-value">—<'),'clicks default em dash, not zero');
ok(beta.includes('state.sellerMetrics')&&beta.includes('function showMarketplace()'),'reads state.sellerMetrics');
ok(beta.includes('may be stale')&&beta.includes('sellerStaleLabel'),'staleness label');
ok(beta.includes('Top listing'),'top listing line');
// Marketplace strip: short label, minmax(0) columns, nowrap clipped labels — no overlap.
ok(html.includes('>Listings<span class="ov-sr-only"> active</span>')&&!html.includes('>Active listings<'),'label shortened to Listings, full name for screen readers');
ok(html.includes('.ov-market-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))'),'market columns minmax(0,1fr)');
ok(html.includes('.ov-market-grid .ov-stat{min-width:0;padding:0 6px;overflow:hidden}'),'market stats min-width 0 and clipped');
ok(/\.ov-market-grid \.stat-label\{[^}]*font-size:8\.5px[^}]*white-space:nowrap[^}]*overflow:hidden/.test(html),'market labels smaller, nowrap, clipped');
// Sales section from recorded orders.
for(const id of ['ovSales','ovSalesCount','ovSalesGross','ovSalesAvg','ovAwaitShip','ovAwaitPayout'])ok(html.includes(`id="${id}"`),'sales id '+id);
ok(beta.includes("o.fulfillment==='Awaiting shipment'"),'awaiting shipment from fulfillment');
ok(beta.includes('activeOrders().filter(o=>!o.paidOut)'),'awaiting payout from unpaid orders');
ok(beta.includes('m.count?money(m.profit/m.count):\'—\''),'avg profit em dash when no sales');
ok(beta.includes('slice(0,3)'),'activity 3');
// Ingest endpoint: auth, validation, provenance, env documented.
process.env.AGENT_INGEST_TOKEN='test-token-123';
const ingest=require('../api/agent-ingest.js');
ok(ingest.authorized({headers:{authorization:'Bearer test-token-123'}})===true,'bearer token accepted');
ok(ingest.authorized({headers:{authorization:'Bearer wrong'}})===false,'wrong token rejected');
ok(ingest.authorized({headers:{}})===false,'missing token rejected');
const good=ingest.validateSellerMetrics({source:'facebook-marketplace',fetchedAt:'2026-12-25T21:00:00Z',windowDays:7,totals:{activeListings:11,clicks:5936,saves:177,inquiries:7},listings:[{id:'1',title:'1972 Timex Marlin',price:110,clicks:591,saves:19,inquiries:4}]});
ok(good.totals.clicks===5936&&good.listings[0].title.includes('Marlin'),'valid metrics normalized');
ok(ingest.validateSellerMetrics({fetchedAt:'2026-12-25T21:00:00Z',totals:{clicks:5}}).windowDays===7,'windowDays defaults 7');
for(const [label,bad] of [
 ['no fetchedAt',{totals:{clicks:1}}],
 ['future fetchedAt',{fetchedAt:'2999-01-01T00:00:00Z',totals:{clicks:1}}],
 ['empty totals',{fetchedAt:'2026-12-25T21:00:00Z',totals:{}}],
 ['negative clicks',{fetchedAt:'2026-12-25T21:00:00Z',totals:{clicks:-1}}],
 ['fractional saves',{fetchedAt:'2026-12-25T21:00:00Z',totals:{saves:1.5}}],
 ['listing without title',{fetchedAt:'2026-12-25T21:00:00Z',totals:{clicks:1},listings:[{clicks:1}]}],
 ['too many listings',{fetchedAt:'2026-12-25T21:00:00Z',totals:{clicks:1},listings:Array(101).fill({title:'x'})}],
]){let threw=false;try{ingest.validateSellerMetrics(bad)}catch{threw=true}ok(threw,'rejects '+label)}
ok(api.includes('AGENT_INGEST_TOKEN')&&api.includes('SUPABASE_SERVICE_ROLE_KEY')&&api.includes('SECOND_ERA_OWNER_EMAIL'),'env documented in header');
ok(api.includes("via: 'agent-ingest'")&&api.includes('provenance'),'provenance stamped');
ok(api.includes('sellerMetrics: { ...metrics')&&!api.includes('payload.watches'),'only sellerMetrics replaced');
ok(api.includes("revision=eq.' + rev"),'revision-guarded write');
console.log(`ALL PASS (${n})`);
