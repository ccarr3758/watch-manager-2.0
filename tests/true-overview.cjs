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
ok(api.includes('payload.sellerMetrics = { ...metrics')&&api.includes('payload.listingMatches')&&!api.includes('payload.watches'),'only sellerMetrics/listingMatches replaced, never watches');
ok(api.includes("revision=eq.' + rev"),'revision-guarded write');
// History: append, dedupe same fetchedAt, seed previous latest, cap 336, totals-only.
const snap=(h,clicks)=>({fetchedAt:new Date(Date.UTC(2026,11,1)+h*3600000).toISOString(),windowDays:7,totals:{activeListings:11,clicks,saves:10,inquiries:1},listings:[{title:'x',clicks}]});
let hist=ingest.appendSellerMetricsHistory([],snap(0,100),snap(1,120));
ok(hist.length===2&&hist[0].totals.clicks===100&&hist[1].totals.clicks===120,'history seeds previous latest then appends');
ok(!('listings' in hist[1]),'history snapshots are totals-only (no payload bloat)');
hist=ingest.appendSellerMetricsHistory(hist,snap(1,120),snap(1,125));
ok(hist.length===2&&hist[1].totals.clicks===125,'same fetchedAt deduped, newest wins');
hist=ingest.appendSellerMetricsHistory(hist,null,snap(0,90));
ok(hist.length===2&&hist[0].totals.clicks===90,'out-of-order snapshot sorted and deduped');
const many=Array.from({length:400},(_,i)=>snap(i,i));
hist=ingest.appendSellerMetricsHistory(many,null,snap(400,400));
ok(hist.length===336&&ingest.MAX_HISTORY===336,'history capped at 336 (14d hourly)');
ok(hist[0].totals.clicks===65&&hist[335].totals.clicks===400,'cap keeps newest snapshots');
ok(ingest.appendSellerMetricsHistory('junk',{fetchedAt:'nope'},snap(2,5)).length===1,'invalid history entries ignored');
ok(api.includes('sellerMetricsHistory'),'ingest writes sellerMetricsHistory');
// Overview trends: deltas, sparkline, expandable per-listing list.
for(const id of ['ovMktClicksDelta','ovMktSavesDelta','ovMktInquiriesDelta','ovMktSpark','ovMktListings','ovMktListingsSummary','ovMktListingRows'])ok(html.includes(`id="${id}"`),'trend id '+id);
ok(beta.includes('state.sellerMetricsHistory')&&beta.includes('function sellerBaseline'),'reads history with 24h baseline');
ok(beta.includes('diff<12*3600000||diff>36*3600000'),'baseline only within 12-36h of latest');
ok(beta.includes("'vs ~24h ago'")&&beta.includes('is-up')&&beta.includes('is-down'),'delta labels and tones');
ok(beta.includes('function sellerSparkline')&&beta.includes('<svg viewBox="0 0 100 28"')&&beta.includes('<polyline'),'inline SVG clicks sparkline');
ok(beta.includes('points.length<2'),'sparkline hidden until 2 snapshots');
ok(html.includes('<details id="ovMktListings"'),'per-listing list expandable');
ok(beta.includes("All listings ('+sorted.length+')"),'listing count in summary');
ok(beta.includes('(Number(b.clicks)||0)-(Number(a.clicks)||0)'),'listings sorted by clicks');
ok(beta.includes('ov-listing-row')&&beta.includes(' clicks · '),'per-listing clicks/saves/inquiries rows');
console.log(`ALL PASS (${n})`);
