/* Shared, deterministic Marketplace email handling. No network or browser storage. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.SecondEraMail=api})(globalThis,function(){
 const PLATFORM='Facebook Marketplace';
 const clean=s=>String(s||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const cents=n=>Math.round(Number(n)*100);
 const money=n=>cents(n)/100;
 const idMatch=(a,b)=>!!a&&!!b&&String(a).trim().toLowerCase()===String(b).trim().toLowerCase();
 const listed=w=>w.stage==='Listed'&&!w.disassembled&&(w.platform===PLATFORM||(w.listings||[]).some(l=>l.platform===PLATFORM&&l.status==='Listed'));
 function candidates(state,e){if(!e.title)return [];return state.watches.filter(w=>listed(w)&&[w.listingTitle,w.model,...(w.listings||[]).filter(l=>l.platform===PLATFORM&&l.status==='Listed').map(l=>l.title)].some(t=>clean(t)===clean(e.title)))}
 function orderMatches(state,e){return (state.orders||[]).filter(o=>o.platform===PLATFORM&&idMatch(o.orderRef,e.orderRef))}
 function mailbox(state){return state.marketplaceMail||(state.marketplaceMail={events:[],lastChecked:null,autoSales:false})}
 function sale(state,e,w,values,uid){
  if(e.type!=='sale'||e.status==='recorded'||e.status==='linked')throw Error('This email is not an unrecorded confirmed sale.');
  const ref=String(values.orderRef||'').trim();
  if(!ref||orderMatches(state,{orderRef:ref}).length)throw Error('Order number is required and must not already exist. Link an existing order instead.');
  if(!w||w.stage==='Sold'||w.disassembled||state.orders.some(o=>o.watchId===w.id&&!o.reversed))throw Error('Watch is no longer available.');
  const gross=Number(values.gross),net=Number(values.net),date=String(values.date||'');
  if(values.gross===''||values.net===''||!Number.isFinite(gross)||!Number.isFinite(net)||gross<=0||net<0||net>gross||!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date))||date>new Date().toISOString().slice(0,10))throw Error('Enter actual gross, expected net and a valid sale date.');
  const g=money(gross),n=money(net),profit=money(n-Number(w.buyCost||0)-Number(w.partsCost||0)),id=uid();
  const o={id,watchId:w.id,model:w.model,platform:PLATFORM,orderRef:ref,saleDate:date,gross:g,net:n,profit,fees:0,shipping:0,other:money(g-n),paidOut:false,preSaleStage:w.stage,preSaleListings:JSON.parse(JSON.stringify(w.listings||[])),marketplaceEmailId:e.id,fulfillment:'Awaiting shipment'};
  w.stage='Sold';if(w.listings)w.listings=w.listings.map(l=>({...l,status:l.platform===PLATFORM?'Sold':'Closed after sale'}));
  state.orders.unshift(o);state.ledger.unshift({id:uid(),kind:'sale',orderId:id,label:'Sale: '+w.model,amount:profit,date});
  e.status='recorded';e.orderId=id;return o;
 }
 function link(state,e,o){
  if(!o||o.reversed||o.platform!==PLATFORM)throw Error('Choose an active Marketplace order.');
  if(e.orderRef&&o.orderRef&&!idMatch(e.orderRef,o.orderRef))throw Error('Order numbers do not match.');
  if(e.orderRef&&!o.orderRef){if(orderMatches(state,e).length)throw Error('Order number already belongs to another sale.');o.orderRef=e.orderRef}
  if(e.type==='shipped'&&o.fulfillment!=='Delivered')o.fulfillment='Shipped';
  if(e.type==='delivered')o.fulfillment='Delivered';
  if(e.type==='payout'){o.marketplacePayoutNotice=e.date;o.marketplacePayoutAmount=e.net;/* never mark paid until bank reconciliation */}
  if(['refund','cancel'].includes(e.type))throw Error('Use the existing reverse sale workflow to review the financial correction.');
  e.status='linked';e.orderId=o.id;
 }
 function merge(state,events,checked,uid){
  const box=mailbox(state),ids=new Set(box.events.map(e=>e.id));let added=0,recorded=0;
  for(const input of [...events].sort((a,b)=>String(a.date).localeCompare(String(b.date)))){
   if(ids.has(input.id))continue;ids.add(input.id);const e={...input,status:'review'};box.events.unshift(e);added++;
   const matches=orderMatches(state,e),w=candidates(state,e);
   if(matches.length===1&&!matches[0].reversed&&e.verified&&['sale','shipped','delivered','payout'].includes(e.type)){link(state,e,matches[0]);continue}
   // Financial automation is opt-in and requires authenticated mail, unique listed title,
   // unique explicit order ID, and explicit seller gross + expected net (never buyer total).
   const priorUnreferenced=state.orders.some(o=>o.platform===PLATFORM&&!o.reversed&&!o.orderRef&&(clean(o.model)===clean(e.title)||(e.gross!=null&&cents(o.gross)===cents(e.gross))));
   if(box.autoSales&&e.verified&&e.explicitDate&&e.type==='sale'&&e.orderRef&&e.gross!=null&&e.net!=null&&w.length===1&&matches.length===0&&!priorUnreferenced){
    try{sale(state,e,w[0],e,uid);recorded++}catch{}
   }
  }
  box.lastChecked=checked;return {added,recorded};
 }
 return {PLATFORM,mailbox,candidates,orderMatches,sale,link,merge};
});
