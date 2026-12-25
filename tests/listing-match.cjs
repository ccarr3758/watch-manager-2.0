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
// Suggestions require model/family/caliber evidence: crosshair, silver
// sunburst and women's quartz have only descriptive traits in inventory,
// so they get no suggestion (Cameron adds them as Listed instead).
const expected=['w-marlin',null,null,'w-viscount','w-electric','w-mercury','w-diver','w-ufo',null,'w-m69','w-pulsar'];
const claimed=new Set();
listings.forEach((l,i)=>{
  const {suggested,confidence}=LM.suggest(l,watches,claimed);
  ok((suggested?suggested.watch.id:null)===expected[i],`suggests ${expected[i]} for ${l.listingId} (${confidence}, ${suggested?suggested.score:0})`);
  if(suggested)claimed.add(suggested.watch.id);
});
ok(LM.suggest(listings[0],watches).ranked.every(r=>r.watch.id!=='w-sold'&&r.watch.id!=='w-donor'),'sold/donor never suggested');
ok(LM.suggest({listingId:'x',title:'Random unrelated thing',price:999},watches).suggested===null,'no confident suggestion for unrelated listing');
// Cameron screenshot regression: 1972 Marlin must not suggest the 1972
// Timex Electric (SE-000001) on year alone; women's quartz must not
// suggest a generic ladies watch on one word + price.
const screenshotInv=[
 {id:'se1',watchNumber:'SE-000001',displayName:'Timex Electric',family:'Electric',caliber:'M69',year:'1972',targetPrice:50,stage:'Testing'},
 {id:'se2',watchNumber:'SE-000002',displayName:"Mid 2000's Ladies",targetPrice:25,stage:'Sourced'},
 {id:'se15',watchNumber:'SE-000015',displayName:'Vintage Timex watch head 1 of 6',targetPrice:75,stage:'Testing'},
];
ok(LM.suggest(listings[0],screenshotInv).suggested===null,'Marlin does not suggest Timex Electric on year alone');
ok(LM.suggest(listings[8],screenshotInv).suggested===null,"women's quartz does not suggest generic ladies watch on word+price");
ok(LM.suggest(listings[2],[{id:'g',displayName:'1970 Timex Mechanical',year:'1970',targetPrice:65,stage:'Listed'}]).suggested===null,'year+price+stage alone never suggest');
ok(LM.suggest(listings[2],[{id:'g',displayName:'Timex Sunburst Dial',targetPrice:65,stage:'Listed'}]).suggested===null,'descriptive sunburst trait alone never suggests');
ok(LM.suggest(listings[6],[{id:'g',displayName:'Timex Electric',family:'Electric',caliber:'M32',year:'1974',targetPrice:145,stage:'Listed'}]).suggested===null,'conflicting model cancels caliber evidence (Diver vs Electric M32)');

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

// Title parsing for import-as-Listed.
const parsed=listings.map(l=>LM.parseListingTitle(l.title));
ok(parsed[0].year==='1972'&&parsed[0].brand==='Timex'&&parsed[0].family==='Marlin'&&parsed[0].calendar==='day-date'&&parsed[0].movementType==='Mechanical · pin-lever','parse Marlin year/brand/family/calendar/movement');
ok(parsed[0].displayName==='1972 Timex Marlin Mechanical Day-Date','parse Marlin display name: '+parsed[0].displayName);
ok(parsed[1].brand==='Timex'&&parsed[1].movementType==='Automatic · pin-lever'&&parsed[1].calendar===''&&parsed[1].displayName.includes('Self-Wind'),'parse Self-Wind automatic, calendar unknown not invented');
ok(parsed[3].family==='Viscount'&&parsed[3].caliber==='M32'&&parsed[3].movementType==='Automatic · pin-lever','parse Viscount caliber M32');
ok(parsed[4].family==='Electric'&&parsed[4].movementType==='Electric'&&parsed[4].calendar==='date','parse Electric cushion date');
ok(parsed[5].family==='Mercury'&&parsed[5].caliber==='M105'&&parsed[5].movementType==='Mechanical · pin-lever'&&parsed[5].year==='1978','parse Mercury M105');
ok(parsed[6].family==='Diver'&&parsed[6].movementType==='Automatic · pin-lever','parse Diver automatic');
ok(parsed[7].family==='UFO'&&parsed[7].year===''&&parsed[7].movementType==='Mechanical · pin-lever','parse UFO, 1970s decade is not a year');
ok(parsed[8].movementType==='Quartz'&&parsed[8].displayName.includes("Women's"),"parse women's quartz");
ok(parsed[9].caliber==='M69'&&parsed[9].movementType==='Electric'&&parsed[9].year==='1972','parse Electric M69');
ok(parsed[10].brand==='Pulsar'&&parsed[10].movementType==='Quartz','parse Pulsar quartz');
ok(LM.parseListingTitle('Mystery watch').brand===''&&LM.parseListingTitle('Mystery watch').movementType==='Unconfirmed','unknown title stays unknown');

// Add to inventory as Listed (single + bulk).
const importState={watches:[],listingMatches:{items:listings},listingMatchDismissed:['1197268942636404']};
let seq=0;const idGen=()=>'imported-'+(++seq);
const added=LM.addListingAsWatch(importState,listings[0],'2026-12-25',idGen);
ok(added.stage==='Listed'&&added.targetPrice===110&&added.source==='Marketplace import','imported watch Listed, asking=listing price, source Marketplace import');
ok(added.costUnknown===true&&added.buyCost===null&&added.partsCost===null&&added.purchaseDate==='','imported cost unknown, never invented');
ok(added.listings.length===1&&added.listings[0].listingId==='1197268942636404'&&added.listings[0].url.endsWith('/1197268942636404')&&added.listings[0].status==='Listed'&&added.listings[0].matchSource==='marketplace-import','imported listing entry id/url/status');
ok(added.family==='Marlin'&&added.year===1972&&added.calendar==='day-date','imported identity fields parsed');
ok(LM.pendingListings(importState).length===10&&importState.listingMatchDismissed.length===0,'imported listing leaves pending, dismissal cleared');
threw=false;try{LM.addListingAsWatch(importState,listings[0],'2026-12-25',idGen)}catch{threw=true}
ok(threw,'same listing cannot be imported twice');
const bulk=LM.addAllUnmatched(importState,'2026-12-25',idGen);
ok(bulk.length===10&&importState.watches.length===11&&LM.pendingListings(importState).length===0,'bulk add all unmatched creates the rest');
ok(bulk.every(w=>w.stage==='Listed'&&w.costUnknown&&w.listings[0].status==='Listed'),'bulk watches all Listed with unknown cost');
ok(LM.addAllUnmatched(importState,'2026-12-25',idGen).length===0,'bulk re-run creates no duplicates');
ok(new Set(importState.watches.map(w=>w.id)).size===11,'imported watch ids unique');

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
for(const id of ['ovMatchReview','ovMatchCount','ovMatchRows','ovMatchReady','ovMatchReadyRows','ovMatchDetails','ovMatchAddAll'])ok(html.includes(`id="${id}"`),'match UI id '+id);
ok(html.includes('src="listing-match.js?v=')&&html.indexOf('src="listing-match.js')<html.indexOf('src="beta2.js'),'listing-match loaded before beta2, cache-busted');
ok(beta.includes('showMarketplace();showListingMatches();'),'match review renders with Overview');
ok(beta.includes('data-match-confirm')&&beta.includes('data-match-dismiss')&&beta.includes('data-match-candidate'),'confirm/dismiss/change controls');
ok(beta.includes('LM.applyMatch(state,listing,watchId,localDate())'),'confirm writes via applyMatch');
ok(beta.includes('commit2(msg,null,doConfirm)'),'confirm saves through commit2 with conflict-replay op');
ok(beta.includes('Ready to list · no live listing')||html.includes('Ready to list · no live listing'),'ready-to-list section labeled');
ok(beta.includes('No inventory match'),'short no-evidence status shown, never auto-matched');
ok(beta.includes('data-match-add=')&&beta.includes('ov-match-text')&&beta.includes("'Add as Listed'"),'per-listing Add as Listed secondary');
ok(beta.includes('LM.addListingAsWatch(state,listing,localDate(),uid)'),'add writes via addListingAsWatch');
ok(html.includes('data-match-add-all')&&beta.includes("'Add all '+pending.length+' as Listed'"),'bulk add-all button labeled');
ok(beta.includes('SecondEraListingMatch.addAllUnmatched(state,localDate(),uid)')&&beta.includes("confirm('Add all "),'bulk add confirms before creating watches');
// Collapsed by default behind tap-to-expand; static <details> keeps open
// state across re-renders.
ok(/<details id="ovMatchDetails"[^>]*>/.test(html)&&!/<details id="ovMatchDetails"[^>]*\bopen\b/.test(html),'match queue collapsed by default');
ok(html.includes('<summary><span class="stat-label">Match listings to inventory</span>'),'tap-to-expand summary header');
// Compact cards: two-line plain title with a small link icon, price chip,
// one gold 44px primary, quiet text secondaries, picker hidden until asked.
ok(beta.includes('<article class="ov-match-row">')&&beta.includes('class="ov-match-price"'),'collapsed match cards compact with price chip');
ok(/\.ov-match-title\{[^}]*-webkit-line-clamp:2[^}]*overflow:hidden/.test(html),'match title clamps to two lines');
ok(beta.includes('class="ov-match-link"')&&/\.ov-match-link\{[^}]*text-decoration:none/.test(html)&&!html.includes('.ov-match-title a{'),'small link icon, title not underlined');
ok(/\.ov-match-primary\{[^}]*min-height:44px[^}]*background:#c8944b/.test(html),'gold primary action is 44px');
ok(beta.includes('data-match-existing=')&&!beta.includes('>Match existing</button>')&&beta.includes("'Skip'"),'slot replaces Match existing text; Skip secondary');
ok(/\.ov-match-text\{[^}]*min-height:44px[^}]*border:0[^}]*background:transparent/.test(html),'secondary actions are quiet text buttons');
ok(beta.includes("'Suggested · '+LM.watchName(suggested.watch)")&&beta.includes('ov-match-primary')&&beta.includes('data-match-confirm="'),'suggestion shown and fills slot, Confirm primary');
ok(beta.includes('data-match-picker=')&&beta.includes('const picker=pickerOpen?')&&beta.includes('aria-expanded='),'inventory picker hidden until slot tapped');
ok(beta.includes('matchExistingOpen.has(id)?matchExistingOpen.delete(id):matchExistingOpen.add(id)'),'slot toggles picker and survives re-renders');
ok(!beta.includes('No model match in inventory — add it as Listed, or pick a watch yourself.'),'repeated per-listing explanation removed');
ok(/\.ov-match-bulk\{[^}]*display:inline-flex[^}]*min-height:36px/.test(html)&&!/\.ov-match-bulk\{[^}]*[^-]width:100%/.test(html),'bulk add-all is a smaller secondary button');
// No page widening: section capped, picker select min-width 0, actions wrap.
ok(html.includes('#ovMatchReview{max-width:100%;min-width:0;box-sizing:border-box;overflow:hidden}'),'match section cannot widen page');
ok(/\.ov-match-actions\{[^}]*flex-wrap:wrap[^}]*max-width:100%;min-width:0\}/.test(html),'match actions wrap within card');
ok(/\.ov-match-grid\{[^}]*display:grid[^}]*max-width:100%;min-width:0/.test(html)&&!beta.includes('data-match-select'),'candidate photo grid replaces native select, width-capped');
ok(/\.ov-match-row\{[^}]*max-width:100%;min-width:0/.test(html),'compact match cards width-capped');
// Visual matching: optional listing photo + candidate photo grid.
const withImg=ingest.validateListingMatches([{listingId:'1',title:'x',imageUrl:'https://scontent-iad3-1.xx.fbcdn.net/v/t45.5328-4/123_n.jpg?oh=abc&oe=def'}]);
ok(withImg[0].imageUrl.includes('fbcdn.net'),'fbcdn imageUrl stored');
ok(ingest.validateListingMatches([{listingId:'1',title:'x'}])[0].imageUrl==='','missing imageUrl degrades to empty, still valid');
ok(ingest.validateListingMatches([{listingId:'1',title:'x',image_url:'https://scontent.xx.fbcdn.net/a.jpg'}])[0].imageUrl.includes('fbcdn'),'image_url alias accepted');
for(const [label,bad] of [
 ['http image',[{listingId:'1',title:'x',imageUrl:'http://scontent.xx.fbcdn.net/a.jpg'}]],
 ['foreign image host',[{listingId:'1',title:'x',imageUrl:'https://evil.example/a.jpg'}]],
 ['lookalike host',[{listingId:'1',title:'x',imageUrl:'https://fbcdn.net.evil.example/a.jpg'}]],
 ['data url image',[{listingId:'1',title:'x',imageUrl:'data:image/jpeg;base64,AAAA'}]],
]){let t=false;try{ingest.validateListingMatches(bad)}catch{t=true}ok(t,'ingest rejects '+label)}
ok(LM.watchPhoto({photos:{finished:'F',found:'A',movement:'M'}})==='F','watchPhoto prefers finished');
ok(LM.watchPhoto({photos:{found:'A',movement:'M'}})==='A'&&LM.watchPhoto({photos:{movement:'M'}})==='M','watchPhoto falls back found then movement');
ok(LM.watchPhoto({})===''&&LM.watchPhoto({photos:{}})==='','watchPhoto empty without photos (placeholder)');
ok(beta.includes('ov-match-thumbwrap')&&beta.includes('listingPhotoSrc(listing)')&&beta.includes('onerror="this.remove()"'),'listing thumbnail prefers stored photo, graceful missing/broken fallback');
ok(/\.ov-match-thumb\{[^}]*width:64px;height:64px;object-fit:cover/.test(html),'listing thumb 64px object-fit cover');
ok(beta.includes('loading="lazy"'),'match photos lazy-loaded');
ok(beta.includes('ov-match-cand')&&beta.includes('LM.watchPhoto(w)')&&beta.includes('is-selected'),'candidate photo grid with selected highlight');
ok(beta.includes('data-match-candidate-watch')&&beta.includes('matchSelections[id]=String(ds.matchCandidateWatch'),'tap candidate selects watch');
ok(beta.includes('data-match-chosen')&&beta.includes('ds.matchChosen||matchSelections[id]'),'confirm uses chosen candidate/suggestion');
ok(beta.includes('cardOpen&&matchExistingOpen.has')&&beta.includes('!pickerOpen?\'\':ranked.map'),'candidate grid only rendered while card+picker open');

// Cameron match-card design: tap card expands to listing photo -> arrow ->
// selectable gray slot; tap slot opens inventory grid; selecting fills slot.
ok(beta.includes('data-match-card=')&&beta.includes('matchCardOpen.has')&&beta.includes("if(!cardOpen)return '<article class=\"ov-match-row\">'+head+'</article>';"),'card tap expands, collapsed stays compact');
ok(beta.includes('ds.matchCard')&&beta.includes('matchCardOpen.add(id)')&&beta.includes('matchCardOpen.delete(id);matchExistingOpen.delete(id)'),'card toggle handler, closing also closes picker');
ok(beta.includes('ov-match-compare')&&beta.includes('ov-match-mainwrap')&&beta.includes('ov-match-arrow')&&beta.includes('→'),'expanded compare: main photo, arrow, slot');
ok(/\.ov-match-compare\{[^}]*grid-template-columns:minmax\(0,1fr\) auto minmax\(0,1fr\)[^}]*max-width:100%;min-width:0/.test(html),'compare grid width-capped, no page widening');
ok(/\.ov-match-main\{[^}]*width:100%;height:100%;object-fit:cover/.test(html)&&/\.ov-match-mainwrap\{[^}]*aspect-ratio:1/.test(html),'listing main photo large square cover');
ok(beta.includes('ov-match-slot-q')&&beta.includes('Choose a watch')&&beta.includes('Tap to pick from inventory'),'empty gray slot shows watch + ?');
ok(/\.ov-match-slot-photo\{[^}]*background:#64748b2e[^}]*border:1\.5px dashed/.test(html),'empty slot is gray dashed box');
ok(beta.includes("chosenWatch?' is-filled':''")&&beta.includes('LM.watchPhoto(chosenWatch)')&&beta.includes('LM.watchName(chosenWatch)'),'filled slot shows watch photo + name');
ok(beta.includes('matchSelections[id]=String(ds.matchCandidateWatch||\'\');matchExistingOpen.delete(id)'),'selecting candidate fills slot and closes grid');
ok(beta.includes('chosenWatch?\'<button type="button" class="ov-match-primary')&&beta.includes("'Confirm match'"),'Confirm match primary only when slot filled');
ok(beta.includes("busyLabel==='Confirming…'")&&beta.includes("busyLabel==='Adding…'")&&beta.includes("busyLabel==='Skipping…'"),'each action shows its own pending label');
ok(/\.ov-match-toggle\{[^}]*min-height:64px/.test(html)&&/\.ov-match-slot\{[^}]*min-height:44px/.test(html),'card toggle and slot are 44px+ targets');

// Listing photo carried into the watch record (Cameron: Add as Listed did
// not use the listing photo as the watch photo).
const IMG='https://scontent-iad3-1.xx.fbcdn.net/v/t45.5328-4/marlin_n.jpg?oh=abc&oe=def';
const IMG2='https://scontent-iad3-1.xx.fbcdn.net/v/t45.5328-4/marlin_n.jpg?oh=xyz&oe=uvw';
const photoListing={...listings[0],imageUrl:IMG};
// Add as Listed: finished photo = listing photo, marked marketplace-import.
const photoImport={watches:[],listingMatches:{items:[photoListing]}};
const importedPhoto=LM.addListingAsWatch(photoImport,photoListing,'2026-12-25',()=>'w-photo');
ok(importedPhoto.photos.finished===IMG,'Add as Listed uses listing photo as finished watch photo');
ok(importedPhoto.photoSources.finished==='marketplace-import'&&importedPhoto.fieldOrigins.finishedPhoto==='marketplace-import','imported photo marked source marketplace-import');
ok(importedPhoto.listings[0].imageUrl===IMG,'imported listing entry keeps imageUrl for refresh/backfill');
ok(LM.watchPhoto(importedPhoto)===IMG,'inventory thumbnail resolves to listing photo');
// No imageUrl: still imports, photo empty (placeholder), no fake source mark.
const noPhotoImport={watches:[],listingMatches:{items:[listings[0]]}};
const importedNoPhoto=LM.addListingAsWatch(noPhotoImport,listings[0],'2026-12-25',()=>'w-nophoto');
ok(importedNoPhoto.photos.finished===''&&!importedNoPhoto.photoSources.finished,'import without imageUrl leaves photo empty, unmarked');
// Confirm match: photoless watch gains listing photo; own photo never displaced.
const matchPhoto={watches:[{id:'w1',displayName:'1972 Timex Marlin',family:'Marlin',stage:'Testing',photos:{found:'',movement:'',finished:''}}],listingMatches:{items:[photoListing]}};
const matchedPhoto=LM.applyMatch(matchPhoto,photoListing,'w1','2026-12-25');
ok(matchedPhoto.photos.finished===IMG&&matchedPhoto.photoSources.finished==='marketplace-import','Confirm match carries listing photo into photoless watch');
ok(matchedPhoto.listings[0].imageUrl===IMG,'matched listing entry keeps imageUrl');
const ownPhoto={watches:[{id:'w2',displayName:'1972 Timex Marlin',family:'Marlin',stage:'Testing',photos:{found:'data:image/jpeg;base64,OWN',movement:'',finished:''}}],listingMatches:{items:[photoListing]}};
const matchedOwn=LM.applyMatch(ownPhoto,photoListing,'w2','2026-12-25');
ok(matchedOwn.photos.finished===''&&matchedOwn.photos.found.startsWith('data:')&&!matchedOwn.photoSources,'Confirm match never displaces Cameron own photo');
const ownFinished={watches:[{id:'w3',displayName:'Marlin',stage:'Testing',photos:{finished:'data:image/jpeg;base64,MINE'}}],listingMatches:{items:[photoListing]}};
ok(LM.applyMatch(ownFinished,photoListing,'w3','2026-12-25').photos.finished.startsWith('data:'),'own finished photo kept over listing photo');
// Bulk add carries photos too.
const bulkPhoto={watches:[],listingMatches:{items:[photoListing,{...listings[5],imageUrl:IMG2}]}};
ok(LM.addAllUnmatched(bulkPhoto,'2026-12-25',idGen).every(w=>w.photos.finished.startsWith('https://scontent-')),'bulk Add all carries listing photos');
// Backfill: already matched/imported photoless watches gain photo from
// listingMatches on next render; idempotent; own photos untouched.
const backfillState={watches:[
 {id:'b1',displayName:'Imported Marlin',stage:'Listed',photos:{found:'',movement:'',finished:''},listings:[{platform:'Facebook Marketplace',listingId:photoListing.listingId,status:'Listed',matchSource:'marketplace-import'}]},
 {id:'b2',displayName:'Matched Mercury',stage:'Listed',photos:{found:'data:image/jpeg;base64,OWN',movement:'',finished:''},listings:[{platform:'Facebook Marketplace',listingId:listings[5].listingId,status:'Listed',matchSource:'agent-review'}]},
 {id:'b3',displayName:'Unlisted',stage:'Testing',photos:{found:'',movement:'',finished:''},listings:[]},
],listingMatches:{items:[photoListing,{...listings[5],imageUrl:IMG2}]}};
ok(LM.backfillListingPhotos(backfillState)>=1,'backfill reports changes');
ok(backfillState.watches[0].photos.finished===IMG&&backfillState.watches[0].photoSources.finished==='marketplace-import','backfill gives imported photoless watch the listing photo');
ok(backfillState.watches[0].listings[0].imageUrl===IMG,'backfill stamps imageUrl on listing entry');
ok(backfillState.watches[1].photos.finished===''&&backfillState.watches[1].photos.found.startsWith('data:'),'backfill leaves watch with own photo alone');
ok(backfillState.watches[2].photos.finished==='','backfill ignores watches with no live listing');
ok(LM.backfillListingPhotos(backfillState)===0,'backfill idempotent on re-render');
// Signed URL rotation: marketplace-import photo refreshes from fresh push;
// Cameron own finished photo does not.
backfillState.listingMatches.items=[{...photoListing,imageUrl:IMG2}];
LM.backfillListingPhotos(backfillState);
ok(backfillState.watches[0].photos.finished===IMG2,'expired/rotated signed URL refreshed from listingMatches');
const ownRefresh={watches:[{id:'o1',stage:'Listed',photos:{finished:'data:image/jpeg;base64,MINE'},listings:[{platform:'Facebook Marketplace',listingId:photoListing.listingId,status:'Listed',imageUrl:IMG}]}],listingMatches:{items:[{...photoListing,imageUrl:IMG2}]}};
LM.backfillListingPhotos(ownRefresh);
ok(ownRefresh.watches[0].photos.finished.startsWith('data:'),'refresh never overwrites own finished photo');
// Backfill from listing entry alone when listingMatches no longer carries it.
const entryOnly={watches:[{id:'e1',stage:'Listed',photos:{},listings:[{platform:'Facebook Marketplace',listingId:'9',status:'Listed',imageUrl:IMG}]}],listingMatches:{items:[]}};
LM.backfillListingPhotos(entryOnly);
ok(entryOnly.watches[0].photos.finished===IMG,'backfill works from stored listing entry imageUrl');
ok(beta.includes('backfillListingPhotos?.(state)')&&beta.indexOf('backfillListingPhotos')<beta.indexOf('originalRenderAll();showOverview()'),'backfill runs on render before inventory/overview paint');
// Ingest merge: hourly push without imageUrl preserves stored photo;
// fresh imageUrl wins; dropped listings stay dropped.
const mergedNoImg=ingest.mergeListingMatches([{listingId:'1',title:'a',imageUrl:IMG},{listingId:'2',title:'b',imageUrl:IMG2}],[{listingId:'1',title:'a2',imageUrl:''}]);
ok(mergedNoImg.length===1&&mergedNoImg[0].imageUrl===IMG&&mergedNoImg[0].title==='a2','ingest merge preserves imageUrl when push omits it, drops absent listings');
ok(ingest.mergeListingMatches([{listingId:'1',imageUrl:IMG}],[{listingId:'1',imageUrl:IMG2}])[0].imageUrl===IMG2,'ingest merge fresh imageUrl wins over stored');
ok(ingest.mergeListingMatches(undefined,[{listingId:'1',imageUrl:''}])[0].imageUrl==='','ingest merge with no previous stays empty');
ok(ingest.mergeListingMatches([{listingId:'1',imageUrl:IMG}],[{listingId:'3',imageUrl:''}])[0].imageUrl==='','ingest merge does not leak photo to a different listing');
ok(api.includes('mergeListingMatches(current.payload?.listingMatches?.items, listingMatches)'),'writeIngest merges against stored listingMatches');


// --- Durable Storage photo (Cameron: not a URL photo, store in Supabase) ---
const PHOTO_PATH='owner-uuid/listing-'+photoListing.listingId+'.jpg';
const PHOTO_REF='storage://second-era-watch-photos/'+PHOTO_PATH;
const storedListing={...photoListing,photoPath:PHOTO_PATH};
ok(LM.listingPhotoRef(storedListing)===PHOTO_REF,'listingPhotoRef prefers Storage copy over CDN URL');
ok(LM.listingPhotoRef(photoListing)===IMG,'listingPhotoRef falls back to imageUrl before copy exists');
ok(LM.listingPhotoPath({photoPath:'../etc/passwd'})===''&&LM.listingPhotoPath({photoPath:'owner/listing-1.gif'})==='','malformed photoPath rejected');
// Add as Listed / Confirm use the storage ref as the watch photo.
const storedImport={watches:[],listingMatches:{items:[storedListing]}};
const importedStored=LM.addListingAsWatch(storedImport,storedListing,'2026-12-25',()=>'w-stored');
ok(importedStored.photos.finished===PHOTO_REF,'Add as Listed watch photo is the Storage ref, not the URL');
ok(importedStored.listings[0].photoPath===PHOTO_PATH&&importedStored.listings[0].imageUrl===IMG,'imported entry keeps photoPath + imageUrl fallback');
const storedMatch={watches:[{id:'w9',displayName:'1972 Timex Marlin',family:'Marlin',stage:'Testing',photos:{found:'',movement:'',finished:''}}],listingMatches:{items:[storedListing]}};
ok(LM.applyMatch(storedMatch,storedListing,'w9','2026-12-25').photos.finished===PHOTO_REF,'Confirm match watch photo is the Storage ref');
// Backfill upgrades an expiring URL photo to the Storage ref once copied.
const upgrade={watches:[{id:'u1',stage:'Listed',photos:{finished:IMG},photoSources:{finished:'marketplace-import'},listings:[{platform:'Facebook Marketplace',listingId:photoListing.listingId,status:'Listed',imageUrl:IMG}]}],listingMatches:{items:[storedListing]}};
LM.backfillListingPhotos(upgrade);
ok(upgrade.watches[0].photos.finished===PHOTO_REF&&upgrade.watches[0].listings[0].photoPath===PHOTO_PATH,'backfill upgrades URL photo to Storage ref after re-ingest copy');
ok(LM.backfillListingPhotos(upgrade)===0,'storage backfill idempotent');
// Ingest merge preserves photoPath; fresh cover with failed copy wins via URL.
ok(ingest.mergeListingMatches([{listingId:'1',imageUrl:IMG,photoPath:'o/listing-1.jpg'}],[{listingId:'1',imageUrl:'',photoPath:''}])[0].photoPath==='o/listing-1.jpg','merge preserves photoPath when push omits photo');
ok(ingest.mergeListingMatches([{listingId:'1',imageUrl:IMG,photoPath:'o/listing-1.jpg'}],[{listingId:'1',imageUrl:IMG,photoPath:''}])[0].photoPath==='o/listing-1.jpg','merge preserves photoPath on same-URL re-push');
ok(ingest.mergeListingMatches([{listingId:'1',imageUrl:IMG,photoPath:'o/listing-1.jpg'}],[{listingId:'1',imageUrl:IMG2,photoPath:''}])[0].photoPath==='','merge drops stale photoPath when cover changed but copy failed');
ok(ingest.validateListingMatches([{listingId:'1',title:'x',photoPath:'evil/listing-1.jpg'}])[0].photoPath==='','client-supplied photoPath stripped, server-generated only');
// Server copy: download fbcdn -> upload service-role upsert -> photoPath.
process.env.SUPABASE_URL='https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY='test-service-key';
const jpeg=new Uint8Array([0xff,0xd8,0xff,0xe0,1,2,3]);
const fakeResponse=(over={})=>({ok:true,status:200,url:IMG,headers:{get:k=>({'content-type':'image/jpeg','content-length':String(jpeg.length)})[k.toLowerCase()]||null},arrayBuffer:async()=>jpeg.buffer,...over});
(async()=>{
  const calls=[];
  const fetchOk=async(url,opts)=>{calls.push({url,opts});return url.includes('/storage/v1/object/')?fakeResponse({url}):fakeResponse();};
  const items=[{listingId:'42',title:'x',imageUrl:IMG,photoPath:''}];
  const stored=await ingest.storeListingPhotos(items,'owner-uuid',[],fetchOk);
  ok(stored===1&&items[0].photoPath==='owner-uuid/listing-42.jpg','ingest copies listing photo to Storage, records photoPath');
  const upload=calls.find(c=>c.url.includes('/storage/v1/object/second-era-watch-photos/owner-uuid/listing-42.jpg'));
  ok(!!upload&&upload.opts.method==='POST'&&upload.opts.headers['x-upsert']==='true'&&upload.opts.headers.Authorization==='Bearer test-service-key','upload is service-role upsert to owner path');
  // Same URL already copied: no re-download.
  let downloads=0;
  const fetchCount=async(url,opts)=>{if(!url.includes('/storage/'))downloads++;return fakeResponse({url});};
  const again=[{listingId:'42',title:'x',imageUrl:IMG,photoPath:''}];
  await ingest.storeListingPhotos(again,'owner-uuid',[{listingId:'42',imageUrl:IMG,photoPath:'owner-uuid/listing-42.jpg'}],fetchCount);
  ok(downloads===0&&again[0].photoPath==='owner-uuid/listing-42.jpg','already-copied photo not re-downloaded hourly');
  // Failures non-fatal: bad type, oversized, upload error, foreign host.
  for(const [label,fetchBad] of [
    ['non-image content type',async()=>fakeResponse({headers:{get:()=>'text/html'}})],
    ['oversized photo',async()=>fakeResponse({headers:{get:k=>k==='content-type'?'image/jpeg':String(6*1024*1024)}})],
    ['storage upload failure',async(url)=>url.includes('/storage/')?fakeResponse({ok:false,status:404,url}):fakeResponse()],
    ['download failure',async()=>{throw new Error('network')}],
  ]){
    const it=[{listingId:'7',title:'x',imageUrl:IMG,photoPath:''}];
    const nStored=await ingest.storeListingPhotos(it,'owner-uuid',[],fetchBad);
    ok(nStored===0&&it[0].photoPath===''&&it[0].imageUrl===IMG,'photo copy failure non-fatal, URL fallback kept: '+label);
  }
  const foreign=[{listingId:'8',title:'x',imageUrl:'https://evil.example/a.jpg',photoPath:''}];
  ok(await ingest.storeListingPhotos(foreign,'owner-uuid',[],fetchOk)===0&&foreign[0].photoPath==='','foreign image host never downloaded');
  // Client resolver: refs -> signed URL (cached), data/https pass through.
  const Photo=require('../public/photo-storage.js');
  ok(Photo.isStorageRef(PHOTO_REF)&&Photo.storagePath(PHOTO_REF)===PHOTO_PATH,'resolver parses storage ref');
  ok(Photo.resolve('data:image/jpeg;base64,OWN').startsWith('data:')&&Photo.resolve(IMG)===IMG&&Photo.resolve('')==='','resolver passes data/https/empty through unchanged');
  ok(Photo.listingPhotoValue(storedListing)===PHOTO_REF&&Photo.listingPhotoValue(photoListing)===IMG,'resolver listing value prefers Storage copy');
  let signCalls=0,resolved=0;
  Photo._setClient(()=>({storage:{from:bucket=>({createSignedUrl:async(path,ttl)=>{signCalls++;assert(bucket==='second-era-watch-photos'&&path===PHOTO_PATH&&ttl===3600);return{data:{signedUrl:'https://example.supabase.co/storage/v1/object/sign/x?token=t'},error:null};}})}}));
  Photo._setOnResolved(()=>resolved++);
  ok(Photo.resolve(PHOTO_REF)==='','unresolved ref renders placeholder while signing');
  ok(await Photo.resolveAsync(PHOTO_REF)==='https://example.supabase.co/storage/v1/object/sign/x?token=t','resolveAsync returns signed URL');
  ok(Photo.resolve(PHOTO_REF).includes('token=t')&&signCalls===1&&resolved>=1,'signed URL cached, one sign call, re-render notified');
  Photo._clearCache();
  Photo._setClient(()=>({storage:{from:()=>({createSignedUrl:async()=>({data:null,error:new Error('nope')})})}}));
  ok(await Photo.resolveAsync(PHOTO_REF)===''&&Photo.resolve(PHOTO_REF)==='','sign failure degrades to placeholder');
  const sql=fs.readFileSync('supabase/watch_photos_bucket.sql','utf8');
  ok(sql.includes("'second-era-watch-photos','second-era-watch-photos',false")&&['select','insert','update','delete'].every(op=>sql.includes('for '+op+' to authenticated'))&&sql.includes("(storage.foldername(name))[1]=auth.uid()::text"),'SQL: private bucket + owner RLS select/insert/update/delete');
  ok(html.includes('photo-storage.js?v=')&&html.indexOf('<script src="photo-storage.js')<html.indexOf('<script src="beta2.js'),'photo resolver loaded before beta2');
  console.log(`ALL PASS (${n})`);
})().catch(e=>{console.error(e);process.exit(1)});

