/* Shared, deterministic Found reconciliation. No provider calls or money movement. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.SecondEraBank=api})(globalThis,function(){
 'use strict';
 const cents=n=>Math.round(Number(n)*100);
 const channel=n=>/facebook|meta platforms/i.test(n)?'Facebook Marketplace':/ebay/i.test(n)?'eBay':/vinted/i.test(n)?'Vinted':/whatnot/i.test(n)?'Whatnot':'';
 const names={'primary':'primary','business expenses':'expenses','expenses':'expenses','expense pocket':'expenses','restoration cost':'expenses','taxes':'taxes','profit':'profit','rewards':'rewards'};
 const roles={primary:'Incoming payouts',expenses:'Operating funds',taxes:'Tax reserves',profit:'Retained earnings',rewards:'Bank rewards',other:'Other'};
 function role(feed,a){
  if(!a)return null;
  if(Object.hasOwn(feed.mapping||{},a.id))return feed.mapping[a.id];
  const r=names[String(a.name||'').trim().toLowerCase().replace(/\s+/g,' ')];
  if(!r)return null;
  return (feed.accounts||[]).filter(x=>names[String(x.name||'').trim().toLowerCase().replace(/\s+/g,' ')]===r).length===1?r:null;
 }
 const open=t=>!t.pending&&!t.manualClassification&&(!t.classification||t.classification==='unreviewed')&&!t.matchedOrderId&&!t.matchedLedgerId&&!t.matchedWatchId&&!t.matchedPartId&&!t.reviewReason;
 const near=(a,b)=>a&&b&&Math.abs(Date.parse(a)-Date.parse(b))<=7*86400000;
 // Search all subsets; if search exceeds a fixed budget, fail closed, never guess.
 function candidates(orders,target){
  if(orders.length>40)return null;
  const sorted=orders.slice().sort((a,b)=>cents(b.net)-cents(a.net)),suffix=Array(sorted.length+1).fill(0),result=[];let steps=0,limited=false;
  for(let i=sorted.length-1;i>=0;i--)suffix[i]=suffix[i+1]+cents(sorted[i].net);
  function walk(i,left,chosen){
   if(result.length>1||limited)return;
   if(++steps>50000){limited=true;return}
   if(left===0){result.push(chosen.slice());return}
   if(i===sorted.length||left<0||suffix[i]<left)return;
   const o=sorted[i],v=cents(o.net);
   if(v<=left){chosen.push(o);walk(i+1,left-v,chosen);chosen.pop()}
   walk(i+1,left,chosen);
  }
  walk(0,target,[]);return limited?null:result;
 }
 function autoFile(s,uid){
  const feed=s.bankFeed,tx=feed?.transactions||[],orders=s.orders.filter(o=>!o.reversed&&!o.paidOut&&!o.bankTransactionId&&cents(o.net)>0&&!s.ledger.some(l=>!l.reversed&&l.kind==='payout'&&l.orderId===o.id));
  // Identify known pocket transfer descriptions first; avoid classifying as revenue.
  const pockets='primary|restoration cost|profit|taxes|business expenses|expense pocket|expenses|rewards';
  const exactTransfer=new RegExp('^(?:'+pockets+')\\s+to\\s+(?:'+pockets+')$','i');
  for(const t of tx){
   if(!open(t))continue;
   const n=t.name||'',amount=cents(t.amount),peers=tx.filter(u=>u.id!==t.id&&!u.pending&&u.accountId!==t.accountId&&cents(u.amount)===-amount&&u.date===t.date&&u.name===t.name);
   if(exactTransfer.test(n.trim())||(/\b(?:primary|restoration cost|pocket)\b.*\bto\b/i.test(n)&&peers.length===1))t.classification='transfer';
  }
  const attempts=[];
  for(const t of tx){
   const platform=channel(t.name||''),amount=cents(t.amount);
   if(!open(t)||amount>=0||!platform||/refund|reversal|chargeback|transfer/i.test(t.name||''))continue;
   const eligible=orders.filter(o=>String(o.platform||'').toLowerCase()===platform.toLowerCase()&&o.saleDate&&t.date&&o.saleDate<=t.date&&cents(o.net)<=-amount);
   const matches=candidates(eligible,-amount);
   attempts.push({t,eligible,matches});
  }
  // Even an ambiguous/limited competing deposit may claim a candidate order.
  for(const a of attempts){
   if(a.matches?.length!==1)continue;
   const chosen=a.matches[0],ids=new Set(chosen.map(o=>o.id));
   if(attempts.some(b=>b!==a&&(b.matches===null||b.matches.length>1?b.eligible:b.matches.flat()).some(o=>ids.has(o.id))))continue;
   for(const o of chosen){
    o.paidOut=true;o.inTransit=false;o.receivedDate=a.t.date;o.bankTransactionId=a.t.id;
    s.ledger.unshift({id:uid(),kind:'payout',label:'Found payout: '+o.model,orderId:o.id,amount:o.net,date:a.t.date,matchedBankId:a.t.id});
   }
   a.t.matchedOrderId=chosen.map(o=>o.id).join(',');a.t.classification='payout';
  }
  for(const t of tx){
   if(!open(t))continue;
   const n=t.name||'',amount=cents(t.amount),platform=channel(n);
   if(amount<=0||/transfer|payment|refund|cash|deposit/i.test(n))continue;
   const ls=s.ledger.filter(l=>!l.reversed&&(l.kind==='expense'||(!l.kind&&l.amount<0&&!String(l.label||'').startsWith('Sale:')))&&!l.matchedBankId&&cents(l.amount)===-amount&&near(l.date,t.date));
   const ws=s.watches.filter(w=>!w.bankPurchaseId&&cents(w.buyCost)===amount&&near(w.purchaseDate,t.date));
   const ps=(s.parts||[]).filter(p=>!p.bankPurchaseId&&!p.voided&&!p.lotId&&!p.donorId&&cents(p.originalCost??p.unitCost*(p.originalQuantity||p.quantity))===amount&&near(p.purchaseDate||p.date,t.date));
   if(ls.length+ws.length+ps.length||platform)continue;
   if(role(feed,feed.accounts?.find(a=>a.id===t.accountId)||{id:t.accountId})==='expenses'&&/^(GENERAL_MERCHANDISE|GENERAL_SERVICES|TRANSPORTATION|RENT_AND_UTILITIES|HOME_IMPROVEMENT|ENTERTAINMENT)/.test(t.category||'')&&!/amazon|walmart|etsy|mercari|watch|jewel/i.test(n))t.classification='overhead';
  }
 }
 const raw=t=>[t.id,t.accountId,t.name,t.date,t.amount,t.pending,t.pendingId??null,t.category??null];
 const signature=(accounts,transactions)=>JSON.stringify([accounts.map(a=>[a.id,a.name,a.mask,a.available,a.current,a.currency]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))),transactions.map(raw).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))]);
 function merge(s,x,uid){
  const feed=s.bankFeed||{},old=new Map((feed.transactions||[]).map(t=>[t.id,t])),seen=new Set();
  const tx=x.transactions.map(t=>{
   const prev=old.get(t.id)||old.get(t.pendingId);seen.add(t.id);if(t.pendingId)seen.add(t.pendingId);
   const review=prev?.matchedOrderId&&(prev.amount!==t.amount||t.pending)?'Matched deposit changed at bank; review required':prev?.reviewReason;
   const merged={...t,classification:prev?.classification||'unreviewed'};
   for(const k of ['manualClassification','matchedOrderId','matchedLedgerId','matchedWatchId','matchedPartId'])if(prev?.[k]!==undefined)merged[k]=prev[k];
   if(review)merged.reviewReason=review;
   return merged;
  });
  // Retain historical entries and already-filed entries missing from provider history.
  // A removed, previously reconciled entry stays visible for review, never silently reverses a sale.
  for(const t of old.values()){
   if(seen.has(t.id)||t.pending)continue;
   if(t.date<x.cutoff)tx.push(t);
   else if(t.matchedOrderId||t.matchedLedgerId||t.matchedWatchId||t.matchedPartId||t.manualClassification)tx.push({...t,reviewReason:'No longer returned by bank; review required'});
  }
  const changed=signature(feed.accounts||[],feed.transactions||[])!==signature(x.accounts,tx);
  s.bankFeed={...feed,accounts:x.accounts,transactions:tx,mapping:feed.mapping||{},updated:x.updated,lastChanged:changed?x.updated:feed.lastChanged||null,background:x.background??feed.background??false};
  if(x.webhookUrl!==undefined)s.bankFeed.webhookUrl=x.webhookUrl;
  autoFile(s,uid);return s;
 }
 return {role,roles,candidates,autoFile,merge};
});
