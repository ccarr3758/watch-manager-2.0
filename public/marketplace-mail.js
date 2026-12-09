/* Marketplace mail UI. All business records live in the existing Supabase workspace. */
(function(){
 const M=SecondEraMail;
 let epoch=-1,connection=null,notice='',busy=false,lastAttempt=0,days=14,showProcessed=false;
 const safe=()=>cloud.ready&&!testMode&&!cloud.saving&&!cloud.conflict&&!cloud.uncertain&&!cloud.checking&&!editorOpen();
 function reset(){if(epoch!==cloud.epoch){epoch=cloud.epoch;connection=null;notice='';busy=false;lastAttempt=0;showProcessed=false}}
 async function req(action,data={}){if(testMode)throw Error('Mail integration is disabled in isolated test mode.');const session=(await cloud.client.auth.getSession()).data.session;if(!session)throw Error('Sign in first.');const res=await fetch('/api/marketplace-mail',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({action,...data})});const j=await res.json().catch(()=>({error:'Mailbox endpoint is not available.'}));if(!res.ok)throw Error(j.error||'Mailbox request failed');return j}
 const action=(label,a,disabled=false)=>'<button type="button" class="se-action" data-mail-action="'+esc(a)+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
 const fmtDate=d=>d?new Date(d).toLocaleString():'Never';
 function render(){
  reset();if(!cloud.ready)return;
  const accounts=$('marketplaceMailSettings'),inbox=$('marketplaceMailInbox');if(!accounts||!inbox)return;
  const box=state.marketplaceMail||{events:[],autoSales:false},events=box.events||[],queue=events.filter(e=>e.status==='review');
  const msg=connection?.connected?'Connected · '+(connection.provider==='gmail'?'Gmail':'Outlook'):connection?'Not connected':'Not checked';
  accounts.innerHTML='<h3>Marketplace emails</h3><p class="se-muted">'+esc(msg)+' · read-only</p><p class="se-muted">Only Facebook-related email records are imported. No sending, deleting or marking messages read.</p><div class="b2-pills">'+(connection?.connected?action('Disconnect','disconnect',busy):action('Connect Gmail','gmail',busy)+action('Connect Outlook','outlook',busy))+action('Check connection','status',busy)+'</div><p class="se-muted">'+esc(notice||'Last mailbox scan: '+fmtDate(box.lastChecked))+'</p><label class="b2-row"><span><b>Automatic confirmed sales</b><small class="se-muted" style="display:block">Off until you verify your actual email formats. Requires authenticated mail, unique listed title, explicit order ID, sale date and exact gross/net.</small></span><input type="checkbox" data-mail-auto '+(box.autoSales?'checked':'')+' '+(!connection?.connected||busy||testMode?'disabled':'')+'></label><p class="se-muted">While the app is open, the mailbox is checked every five minutes. A payout notice does not count as a bank deposit.</p>';
  inbox.innerHTML='<div class="b2-row"><h3 style="margin:0">Marketplace email inbox</h3><b>'+queue.length+' to review</b></div><p class="se-muted">'+esc(msg)+' · Last checked: '+esc(fmtDate(box.lastChecked))+'</p><div class="b2-pills">'+action(busy?'Checking…':'Check now','sync',busy||!connection?.connected)+action('Email settings','settings')+action(showProcessed?'Hide processed':'Show processed','history')+'</div><label class="b2-row"><span>Lookback</span><select class="se-input" data-mail-days>'+[1,7,14,30].map(d=>'<option value="'+d+'" '+(days===d?'selected':'')+'>'+d+' days</option>').join('')+'</select></label>'+(box.truncated?'<p class="flow-warn">Scan limit reached. Select a shorter lookback; older messages may not have been imported.</p>':'')+(notice?'<p class="se-muted">'+esc(notice)+'</p>':'')+
  (showProcessed?events:queue).slice(0,60).map(e=>'<div class="se-subcard rounded-xl p-3" style="margin:8px 0;overflow-wrap:anywhere"><div class="b2-row"><b>'+esc(({sale:'Confirmed sale',offer:'Offer',shipped:'Shipped',delivered:'Delivered',payout:'Payout notice',refund:'Refund',cancel:'Cancellation',unknown:'Unclassified'})[e.type]||e.type)+'</b><small>'+esc(e.date)+'</small></div><p>'+esc(e.title||e.subject)+'</p><small class="se-muted">'+esc([e.orderRef?'Order '+e.orderRef:'',e.gross!=null?'Gross '+money(e.gross):'',e.net!=null?'Net '+money(e.net):'',e.status==='review'?'Needs review':e.status].filter(Boolean).join(' · '))+'</small>'+(e.status==='review'?'<div class="b2-pills">'+action('Review','review:'+e.id)+action('Dismiss','dismiss:'+e.id)+'</div>':'')+'</div>').join('')+(!queue.length&&!showProcessed?'<p class="se-muted">No messages awaiting review.</p>':'')+(queue.length>60?'<p class="se-muted">Showing first 60 review items. Process those to view older records.</p>':'');
  for(const order of state.orders||[]){if(!order.fulfillment&&!order.marketplacePayoutNotice)continue;const btn=[...$('ordersList').querySelectorAll('[data-reverse]')].find(b=>b.dataset.reverse===order.id),card=btn?.closest('.se-card');if(card&&!card.querySelector('[data-mail-order-info]')){const p=document.createElement('p');p.dataset.mailOrderInfo='';p.className='se-muted';p.textContent=[order.fulfillment,order.marketplacePayoutNotice?'Payout email '+order.marketplacePayoutNotice+(order.paidOut?' · reconciled':' · awaiting actual bank reconciliation'):''].filter(Boolean).join(' · ');card.append(p)}}
 }
 async function run(a,auto=false){
  reset();if(!safe()||busy)return;
  const my=epoch;busy=true;notice='';lastAttempt=Date.now();render();
  try{
   if(a==='gmail'||a==='outlook'){const j=await req('start',{provider:a});if(currentEpoch(my))location.assign(j.url);return}
   if(a==='disconnect'){if(!confirm('Disconnect Marketplace email access? Imported business records will remain.'))return;await req('disconnect');connection=await req('status');notice='Mailbox disconnected. Imported records retained.';return}
   if(a==='status'||!connection)connection=await req('status');
   if(a==='sync'&&connection.connected){const j=await req('sync',{days:auto?7:days,auto});if(!currentEpoch(my))return;notice=j.checked?j.added+' new email(s) · '+j.recorded+' automatically recorded'+(j.truncated?' · scan limit reached':''):'Mailbox already checked recently.';await refreshRemote(true)}
  }catch(e){if(currentEpoch(my))notice=e.message}
  finally{if(currentEpoch(my)){busy=false;render()}}
 }
 function review(id){
  const e=state.marketplaceMail?.events.find(x=>x.id===id&&x.status==='review');if(!e)return;
  const orders=state.orders.filter(o=>o.platform===M.PLATFORM&&!o.reversed),matches=M.orderMatches(state,e),wMatches=M.candidates(state,e);
  const choices=state.watches.filter(w=>w.stage!=='Sold'&&!w.disassembled);
  const sel=(name,opts,selected)=>'<select class="se-input" name="'+name+'"><option value="">Choose…</option>'+opts.map(x=>'<option value="'+esc(x.id)+'" '+(x.id===selected?'selected':'')+'>'+esc(x.model)+(x.orderRef?' · '+esc(x.orderRef):'')+'</option>').join('')+'</select>';
  const correction=['refund','cancel'].includes(e.type);
  const saleForm=e.type==='sale'?'<hr><h3>Record new sale</h3><p class="se-muted">First confirm it is not already in your ledger. Verify seller gross and net; do not use the buyer’s tax or shipping total.</p><label>Watch'+sel('watch',choices,wMatches.length===1?wMatches[0].id:'')+'</label><label>Order number<input class="se-input" name="orderRef" value="'+esc(e.orderRef)+'"></label><label>Sale date<input type="date" name="date" class="se-input" value="'+esc(e.date)+'"></label><label>Seller gross ($)<input type="number" step=".01" min=".01" name="gross" class="se-input" value="'+esc(e.gross??'')+'"></label><label>Expected net ($)<input type="number" step=".01" min="0" name="net" class="se-input" value="'+esc(e.net??'')+'"></label>'+action('Confirm new sale','record'):'';
  dialog('Review Marketplace email','<p>'+esc(e.subject)+'</p><p class="se-muted">'+esc([e.title,e.orderRef,e.date].filter(Boolean).join(' · '))+'</p>'+(e.type==='offer'||e.type==='unknown'?'<p>Check the original email; this is not a confirmed sale.</p>':'<label>Existing Marketplace sale'+sel('order',orders,matches.length===1?matches[0].id:'')+'</label>'+action(correction?'Open reversal review':'Link existing order','link'))+saleForm,async(ev,el)=>{
   const a=ev.target.closest('[data-mail-action]')?.dataset.mailAction;if(!['record','link'].includes(a)||cloud.saving)return;
   try{
    const current=state.marketplaceMail.events.find(x=>x.id===id&&x.status==='review');if(!current)throw Error('Already processed.');
    if(a==='record'){if(!confirm('Record this completed sale and mark the selected watch sold?'))return;M.sale(state,current,state.watches.find(w=>w.id===val(el,'watch')),{orderRef:val(el,'orderRef'),date:val(el,'date'),gross:val(el,'gross'),net:val(el,'net')},uid)}
    else{const o=state.orders.find(x=>x.id===val(el,'order'));if(correction){if(!o)throw Error('Choose an order.');if(current.orderRef&&o.orderRef&&current.orderRef!==o.orderRef)throw Error('Order numbers do not match.');el.remove();reverseSale(o.id);return}M.link(state,current,o)}
    await commit2('Marketplace email processed',el);
   }catch(err){toast(err.message)}
  });
 }
 const orig=renderAll;renderAll=function(){orig();render()};
 document.addEventListener('DOMContentLoaded',()=>{
  const settings=document.createElement('div');settings.id='marketplaceMailSettings';settings.className='se-card b2-section';$('tab-accounts').append(settings);
  const inbox=document.createElement('div');inbox.id='marketplaceMailInbox';inbox.className='se-card b2-section';$('ordersList').before(inbox);
  document.addEventListener('click',async ev=>{
   const a=ev.target.closest('[data-mail-action]')?.dataset.mailAction;if(!a||ev.target.closest('.b2-overlay')||!safe())return;
   if(a==='settings'){switchTab('accounts');return}
   if(a==='history'){showProcessed=!showProcessed;render();return}
   if(a.startsWith('review:')){review(a.slice(7));return}
   if(a.startsWith('dismiss:')){const e=state.marketplaceMail?.events.find(x=>x.id===a.slice(8));if(e&&confirm('Dismiss this email without changing any sale?')){e.status='dismissed';await commit2('Email dismissed')}return}
   run(a);
  });
  document.addEventListener('change',async ev=>{
   if(ev.target.matches('[data-mail-days]')){days=Number(ev.target.value);return}
   if(!ev.target.matches('[data-mail-auto]')||!safe())return;
   const checked=ev.target.checked;
   if(checked&&!confirm('Enable automatic recording only for exactly matched, authenticated emails with explicit seller gross and net? Verify your actual email formats first.')){render();return}
   M.mailbox(state).autoSales=checked;await commit2('Email preference saved');
  });
  const tick=()=>{reset();if(!document.hidden&&safe()&&Date.now()-lastAttempt>=5*60000){if(connection?.connected)run('sync',true);else if(!connection)run('status')}};
  setInterval(tick,15000);window.addEventListener('focus',tick);document.addEventListener('visibilitychange',tick);
  const q=new URL(location.href),r=q.searchParams.get('marketplace_mail');if(r){q.searchParams.delete('marketplace_mail');history.replaceState({},'',q.pathname+q.search);setTimeout(()=>{switchTab('accounts');toast(r==='connected'?'Mailbox authorized. Check email connection.':'Mailbox authorization failed or was canceled.');run('status')},1500)}
 });
})();
