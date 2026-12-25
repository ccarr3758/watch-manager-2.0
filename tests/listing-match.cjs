const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync('public/index.html','utf8'),beta=fs.readFileSync('public/beta2.js','utf8'),api=fs.readFileSync('api/agent-ingest.js','utf8');
const LM=require('../public/listing-match.js');
let n=0;const ok=(c,m)=>{assert(c,m);n++;console.log('PASS',m)};

// The 11 active listings (2026-12-24) vs a synthetic inventory shaped like
// Cameron's: matching is client-side because ingest cannot read watches.
const listings=[
 {listingId:'1197268942636404',title:"1972 Vintage Timex Marlin Men's Mechanical Day Date Watch | Serviced & Regulated",price:110,watchHint:'1972 Marlin champagne blue hands'},
 {listingId:'1195519089619287',title:'Vintage Timex Self-Wind Automatic Watch – Champagne Crosshair Dial, Serviced',price:65},
 {listingId:'1215606807598522',title:'1970 Timex Mechanical Watch – Silver Sunburst Dial, Gold-Tone Case',price:65},
 {listingId:'1031198989507731',title:'1970 Timex Viscount Automatic Watch – Champagne Sunburst Dial, Serviced M32',price:115},
 {listingId:'1550177373618193',title:'Vintage Timex Electric Watch – Cushion Case, Champagne Dial, Date, Running',price:65},
 {listingId:'1207573035093981',title:'1978 Timex Mercury Mechanical Field Watch – Black Military Dial, Red Seconds, M105',price:115},
 {listingId:'1460923936072844',title:'1974 Timex Diver Automatic Watch – Original Bezel, Gradient Dial, Serviced M32',price:145},
 {listingId:'1827156765002970',title:'1970s Timex Mechanical Watch – UFO Case, Champagne Sunburst Dial, Serviced',price:115},
 {listingId:'1170021792673197',title:"Timex Women's Quartz Dive-Style Watch – Adjustable Bracelet, Running",price:25},
 {listingId:'1887168912294368',title:"1972 Timex Electric M69 Women's Watch – Black Dial, Silver Bracelet, New Battery",price:30},
 {listingId:'928128876956856',title:'Vintage Pulsar Quartz Watch – Gold Sunburst TV Dial, Integrated Bracelet, Like New',price:65},
];
const watches=[
 {id:'w-marlin',watchNumber:'SE-000010',displayName:'1972 Timex Marlin Mechanical Day-Date',family:'Marlin',year:'1972',targetPrice:110,stage:'Testing',timingApproved:true},
 {id:'w-crosshair',displayName:'Timex Self-Wind Automatic Crosshair',dialText:'Self-Wind',targetPrice:65,stage:'Testing',timingApproved:true},
 {id:'w-silver',displayName:'1970 Timex Mechanical Silver Sunburst',year:'1970',targetPrice:65,stage:'Sourced'},
 {id:'w-viscount',displayName:'1970 Timex Viscount Automatic',family:'Viscount',caliber:'M32',year:'1970',targetPrice:115,stage:'Testing',timingApproved:true},
 {id:'w-electric',displayName:'Timex Electric Cushion Case',family:'Electric',targetPrice:65,stage:'Testing',functionalApproved:true},
 {id:'w-mercury',displayName:'1978 Timex Mercury Field',family:'Mercury',caliber:'M105',year:'1978',targetPrice:115,stage:'Testing',timingApproved:true},
 {id:'w-diver',displayName:'1974 Timex Diver Automatic',family:'Diver',caliber:'M32',year:'1974',targetPrice:145,stage:'Testing',timingApproved:true},
 {id:'w-ufo',displayName:'1970s Timex UFO Case Mechanical',family:'UFO',targetPrice:115,stage:'Testing',timingApproved:true},
 {id:'w-quartz',displayName:"Timex Women's Quartz Dive",targetPrice:25,stage:'Testing',functionalApproved:true},
 {id:'w-m69',displayName:"1972 Timex Electric M69 Women's",family:'Electric',caliber:'M69',year:'1972',targetPrice:30,stage:'Testing',functionalApproved:true},
 {id:'w-pulsar',displayName:'Pulsar Quartz Gold TV Dial',brand:'Pulsar',targetPrice:65,stage:'Testing',functionalApproved:true},
 {id:'w-ready',displayName:'1969 Timex Sprite',family:'Sprite',targetPrice:75,stage:'Testing',timingApproved:true},
 {id:'w-sold',displayName:'1972 Timex Marlin Sold',family:'Marlin',year:'1972',targetPrice:110,stage:'Sold'},
 {id:'w-donor',displayName:'Timex Mercury donor',family:'Mercury',category:'Parts / donor',stage:'Sourced'},
];
const expected=['w-marlin','w-crosshair','w-silver','w-viscount','w-electric','w-mercury','w-diver','w-ufo','w-quartz','w-m69','w-pulsar'];
const claimed=new Set();
listings.forEach((l,i)=>{
  const {suggested,confidence}=LM.suggest(l,watches,claimed);
  ok(suggested&&suggested.watch.id===expected[i],`suggests ${expected[i]} for ${l.listingId} (${confidence}, ${suggested?suggested.score:0})`);
  if(suggested)claimed.add(suggested.watch.id);
});
ok(LM.suggest(listings[0],watches).ranked.every(r=>r.watch.id!=='w-sold'&&r.watch.id!=='w-donor'),'sold/donor never suggested');
ok(LM.suggest({listingId:'x',title:'Random unrelated thing',price:999},watches).suggested===null,'no confident suggestion for unrelated listing');

// Pending / dismiss / apply lifecycle.
const state={watches:JSON.parse(JSON.stringify(watches)),listingMatches:{items:listings}};
ok(LM.pendingListings(state).length===11,'all 11 pending before review');
LM.dismiss(state,'1170021792673197');
ok(LM.pendingListings(state).length===10,'dismissed listing leaves pending');
const w=LM.applyMatch(state,listings[0],'w-marlin','2026-12-25');
ok(w.stage==='Listed'&&w.listings.length===1,'confirm sets Listed stage + one channel entry');
const entry=w.listings[0];
ok(entry.platform==='Facebook Marketplace'&&entry.listingId==='1197268942636404'&&entry.status==='Listed'&&entry.price===110&&entry.updated==='2026-12-25','entry shape platform/listingId/status/price/updated');
ok(entry.url==='https://www.facebook.com/marketplace/item/1197268942636404','entry url constructed from listingId');
ok(LM.pendingListings(state).length===9,'matched listing leaves pending (re-push cannot resurrect)');
let threw=false;try{LM.applyMatch(state,listings[0],'w-viscount','2026-12-25')}catch{threw=true}
ok(threw,'same listing cannot match a second watch');
threw=false;try{LM.applyMatch(state,listings[1],'w-sold','2026-12-25')}catch{threw=true}
ok(threw,'sold watch cannot be matched');
// Re-match same watch/platform replaces channel, keeps other platforms.
w.listings.push({platform:'eBay',status:'Listed',price:120});
LM.applyMatch(state,{...listings[0],price:105},'w-marlin','2026-12-26');
ok(w.listings.length===2&&w.listings.find(l=>l.platform==='Facebook Marketplace').price===105,'re-confirm updates price, keeps eBay entry');
// Ready-to-list: sellable, no live listing; matched/dismissed watches excluded by listing presence.
const ready=LM.readyToList(state,x=>x.stage==='Testing'&&(x.timingApproved||x.functionalApproved)?'Ready to list':x.stage);
ok(ready.some(x=>x.id==='w-ready'),'ready watch with no listing surfaced');
ok(!ready.some(x=>x.id==='w-marlin'||x.id==='w-sold'||x.id==='w-donor'),'listed/sold/donor not in ready list');

// Ingest: listingMatches validation + either/or payloads.
process.env.AGENT_INGEST_TOKEN='test-token-123';
const ingest=require('../api/agent-ingest.js');
const good=ingest.validateListingMatches([{listingId:'1197268942636404',title:'1972 Marlin',price:'$110',watchHint:{year:'1972',family:'Marlin',keywords:'blue hands'}}]);
ok(good[0].price===110&&good[0].url.endsWith('/1197268942636404')&&good[0].watchHint.includes('Marlin'),'listingMatches normalized, $ price + hint object');
ok(ingest.validateListingMatches(listings).length===11,'all 11 active listings validate');
for(const [label,bad] of [
 ['not array',{}],
 ['missing id',[{title:'x'}]],
 ['bad id',[{listingId:'a/b',title:'x'}]],
 ['duplicate id',[{listingId:'1',title:'x'},{listingId:'1',title:'y'}]],
 ['missing title',[{listingId:'1'}]],
 ['negative price',[{listingId:'1',title:'x',price:-5}]],
 ['foreign url',[{listingId:'1',title:'x',url:'https://evil.example/item/1'}]],
 ['too many',Array(101).fill({listingId:'1',title:'x'})],
]){let t=false;try{ingest.validateListingMatches(bad)}catch{t=true}ok(t,'ingest rejects '+label)}
ok(api.includes('payload.listingMatches')&&api.includes('listingMatchDismissed'),'ingest replaces pending list, never touches dismissals');
ok(api.includes('hasMetrics')&&api.includes('hasMatches')&&api.includes('sellerMetrics and/or listingMatches'),'either payload accepted');
ok(!api.includes('payload.watches'),'ingest still cannot touch watches');

// UI wiring.
for(const id of ['ovMatchReview','ovMatchCount','ovMatchRows','ovMatchReady','ovMatchReadyRows'])ok(html.includes(`id="${id}"`),'match UI id '+id);
ok(html.includes('src="listing-match.js?v=')&&html.indexOf('src="listing-match.js')<html.indexOf('src="beta2.js'),'listing-match loaded before beta2, cache-busted');
ok(beta.includes('showMarketplace();showListingMatches();'),'match review renders with Overview');
ok(beta.includes('data-match-confirm')&&beta.includes('data-match-dismiss')&&beta.includes('data-match-select'),'confirm/dismiss/change controls');
ok(beta.includes('SecondEraListingMatch.applyMatch(state,listing,watchId,localDate())'),'confirm writes via applyMatch');
ok(beta.includes("commit2('Matched"),'confirm saves through commit2');
ok(beta.includes('Ready to list · no live listing')||html.includes('Ready to list · no live listing'),'ready-to-list section labeled');
ok(beta.includes('No confident suggestion'),'low-confidence state shown, never auto-matched');
console.log(`ALL PASS (${n})`);
