/* Marketplace mail UI. All business records live in the existing Supabase workspace. */
(function(){
 const M=SecondEraMail;
 let epoch=-1,connection=null,notice='',busy=false,lastAttempt=0,days=14,showProcessed=false;
 const safe=()=>cloud.ready&&!testMode&&!cloud.saving&&!cloud.conflict&&!cloud.uncertain&&!cloud.checking&&!editorOpen();
 let reconnectRequired=false;
 function reset(){if(epoch!==cloud.epoch){epoch=cloud.epoch;connection=null;notice='';busy=false;lastAttempt=0;showProcessed=false;reconnectRequired=false}}
 async function req(action,data={}){if(testMode)throw Error('Mail integration is disabled in isolated test mode.');const session=(await cloud.client.auth.getSession()).data.session;if(!session)throw Error('Sign in first.');const res=await fetch('/api/marketplace-mail',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({action,...data})});const j=await res.json().catch(()=>null);if(!j||typeof j!=='object')throw Error('Mailbox endpoint returned an invalid response (HTTP '+res.status+'). Check Vercel function logs and retry.');if(!res.ok){if(res.status===403||/not authorized/i.test(j.error||'')){if(typeof markIntegrationUnauthorized==='function')markIntegrationUnauthorized();throw Object.assign(Error(typeof INTEGRATION_AUTH_MESSAGE!=='undefined'?INTEGRATION_AUTH_MESSAGE:'This sign-in is not the owner account, so mailbox connections are disabled here.'),{code:'MAIL_NOT_OWNER'});}throw Object.assign(Error(j.error||'Mailbox request failed (HTTP '+res.status+').'),{code:j.code});}if(action==='status'&&typeof j.connected!=='boolean')throw Error('Mailbox status response was incomplete. Retry Check connection.');if(typeof markIntegrationVerified==='function')markIntegrationVerified();return j}
 const action=(label,a,disabled=false)=>'<button type="button" class="se-action" data-mail-action="'+esc(a)+'" '+(disabled?'disabled':'')+'>'+esc(label)+'</button>';
 const fmtDate=d=>d?new Date(d).toLocaleString():'Never';
 function render(){
  reset();if(!cloud.ready)return;
  const accounts=$('marketplaceMailSettings'),inbox=$('marketplaceMailInbox');if(!accounts||!inbox)return;
  const box=state.marketplaceMail||{events:[],autoSales:false},events=box.events||[],queue=events.filter(e=>e.status==='review');
  const wasOpen=inbox.querySelector('details.mail-inbox')?.open;
  const authState=typeof integrationAuthState==='function'?integrationAuthState():'pending',blocked=authState!=='verified';
  const msg=authState==='blocked'?'Owner account required':authState==='pending'?'Checking owner access…':connection?.connected?(reconnectRequired?'Reconnect required · ':'Connected · ')+(connection.provider==='gmail'?'Gmail':'Outlook'):connection?'Not connected':'Not checked';
  accounts.innerHTML='<h3>Marketplace emails</h3><p class="se-muted">'+esc(msg)+' · read-only</p><p class="se-muted">Only Facebook-related email records are imported. No sending, deleting or marking messages read.</p><div class="b2-pills">'+(connection?.connected?(reconnectRequired?action('Reconnect',connection.provider,busy||blocked):'')+action('Disconnect','disconnect',busy||blocked):action('Connect Gmail','gmail',busy||blocked)+action('Connect Outlook','outlook',busy||blocked))+action('Check connection','status',busy||blocked)+'</div>'+(authState==='blocked'?'<p class="se-muted">'+esc(typeof INTEGRATION_AUTH_MESSAGE!=='undefined'?INTEGRATION_AUTH_MESSAGE:'Mailbox connections are limited to the owner account.')+'</p>':'<p class="se-muted">'+esc(notice||'Last mailbox scan: '+fmtDate(box.lastChecked))+'</p>')+'<label class="b2-row"><span><b>Automatic confirmed sales</b><small class="se-muted" style="display:block">Off until you verify your actual email formats. Requires authenticated mail, unique listed title, explicit order ID, sale date and exact gross/net.</small></span><input type="checkbox" data-mail-auto '+(box.autoSales?'checked':'')+' '+(!connection?.connected||busy||testMode?'disabled':'')+'></label><p class="se-muted">While the app is open, the mailbox is checked every five minutes. A payout notice does not count as a bank deposit.</p>';
  if(!connection?.connected&&authState==='verified'){
   const callback=location.origin+'/api/marketplace-mail';
   accounts.innerHTML+='<details class="mail-setup settings-advanced se-subcard rounded-xl p-3"><summary>Advanced · one-time email setup</summary><p>Use the production app address (not a preview). Add these settings before connecting.</p><ol><li>In <a href="https://vercel.com/dashboard" target="_blank" rel="noopener noreferrer">Vercel</a>, select your project → Settings → Environment Variables. Add <code>MARKETPLACE_MAIL_REDIRECT_URI</code> with the value below.</li><li>Choose your inbox provider. For Gmail, use <a href="https://console.cloud.google.com/" target="_blank" rel="noopener noreferrer">Google Cloud Console</a>, enable Gmail API, create a Web OAuth client and add your address as a test user when needed. For Outlook, use <a href="https://entra.microsoft.com/" target="_blank" rel="noopener noreferrer">Microsoft Entra</a>, register a Web app and grant delegated Mail.Read permission.</li><li>Use the same callback URL in the provider’s Web redirect settings. Add the provider client ID and secret in Vercel: <code>MARKETPLACE_GMAIL_CLIENT_ID</code> / <code>MARKETPLACE_GMAIL_CLIENT_SECRET</code> or <code>MARKETPLACE_OUTLOOK_CLIENT_ID</code> / <code>MARKETPLACE_OUTLOOK_CLIENT_SECRET</code>.</li><li>Run the included Marketplace email SQL in Supabase if it has not been applied. Redeploy once, then return here and connect your provider.</li></ol><p><code>'+esc(callback)+'</code></p>'+action('Copy callback URL','copy-callback')+'<p class="se-muted">Never put the client secret in GitHub or share it in chat.</p></details>';
  }
  inbox.innerHTML='<details class="mail-inbox" '+(wasOpen??queue.length>0?'open':'')+'><summary class="mail-inbox-summary"><h3>Marketplace email inbox</h3><span>'+esc(msg)+' · '+queue.length+' to review</span></summary><p class="se-muted">'+esc(msg)+' · Last checked: '+esc(fmtDate(box.lastChecked))+'</p><div class="b2-pills">'+action(busy?'Checking…':'Check now','sync',busy||blocked||!connection?.connected)+action(connection?.connected?'Email settings':'Set up email','settings',blocked)+action(showProcessed?'Hide processed':'Show processed','history')+'</div><label class="b2-row"><span>Lookback</span><select class="se-input" data-mail-days>'+[1,7,14,30].map(d=>'<option value="'+d+'" '+(days===d?'selected':'')+'>'+d+' days</option>').join('')+'</select></label>'+(box.truncated?'<p class="flow-warn">Scan limit reached. Select a shorter lookback; older messages may not have been imported.</p>':'')+(notice?'<p class="se-muted">'+esc(notice)+'</p>':'')+
  (showProcessed?events:queue).slice(0,60).map(e=>'<div class="se-subcard rounded-xl p-3" style="margin:8px 0;overflow-wrap:anywhere"><div class="b2-row"><b>'+esc(({sale:'Confirmed sale',offer:'Offer',shipped:'Shipped',delivered:'Delivered',payout:'Payout notice',refund:'Refund',cancel:'Cancellation',unknown:'Unclassified'})[e.type]||e.type)+'</b><small>'+esc(e.date)+'</small></div><p>'+esc(e.title||e.subject)+'</p><small class="se-muted">'+esc([e.orderRef?'Order '+e.orderRef:'',e.gross!=null?'Gross '+money(e.gross):'',e.net!=null?'Net '+money(e.net):'',e.status==='review'?'Needs review':e.status].filter(Boolean).join(' · '))+'</small>'+(e.status==='review'?'<div class="b2-pills">'+action('Review','review:'+e.id)+action('Dismiss','dismiss:'+e.id)+'</div>':'')+'</div>').join('')+(!queue.length&&!showProcessed?'<p class="se-muted">No messages awaiting review.</p>':'')+(queue.length>60?'<p class="se-muted">Showing first 60 review items. Process those to view older records.</p>':'')+'</details>';

 }
 async function run(a,auto=false){
  reset();if(!safe()||busy)return;
  const my=epoch;busy=true;notice='';lastAttempt=Date.now();render();
  try{
   if(a==='gmail'||a==='outlook'){const j=await req('start',{provider:a});if(currentEpoch(my))location.assign(j.url);return}
   if(a==='disconnect'){if(!confirm('Disconnect Marketplace email access? Imported business records will remain.'))return;await req('disconnect');connection={connected:false};reconnectRequired=false;notice='Mailbox disconnected. Imported records retained.';return}
   if(a==='status'||!connection){const status=await req('status');if(!currentEpoch(my))return;connection=status;if(!status.connected)reconnectRequired=false;}
   if(a==='sync'&&connection.connected){const j=await req('sync',{days:auto?7:days,auto});if(!currentEpoch(my))return;reconnectRequired=false;notice=j.checked?j.added+' new email(s) · '+j.recorded+' automatically recorded'+(j.truncated?' · scan limit reached':''):'Mailbox already checked recently.';await refreshRemote(!auto)}
  }catch(e){if(currentEpoch(my)){notice=e.message;if(e.code==='MAIL_RECONNECT_REQUIRED')reconnectRequired=true}}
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
 document.addEventListener('se-integration-unauthorized',()=>render());
 document.addEventListener('DOMContentLoaded',()=>{
  const settings=document.createElement('div');settings.id='marketplaceMailSettings';settings.className='se-card b2-section';$('tab-accounts').append(settings);
  const inbox=document.createElement('div');inbox.id='marketplaceMailInbox';inbox.className='se-card b2-section';$('ordersList').before(inbox);
  document.addEventListener('click',async ev=>{
   const a=ev.target.closest('[data-mail-action]')?.dataset.mailAction;if(!a||ev.target.closest('.b2-overlay')||!safe())return;
   if(['settings','gmail','outlook','disconnect','status','sync','copy-callback'].includes(a)&&(typeof integrationAuthState!=='function'||integrationAuthState()!=='verified'))return; // owner-only: never act while pending/blocked, even if a stale render left the button enabled
   if(a==='settings'){switchTab('accounts');$('marketplaceMailSettings')?.scrollIntoView({block:'start',behavior:'smooth'});return}
   if(a==='copy-callback'){try{await navigator.clipboard.writeText(location.origin+'/api/marketplace-mail');toast('Callback URL copied')}catch{toast('Select and copy the callback URL shown above.')}return}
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
  const tick=()=>{reset();if(!document.hidden&&safe()&&Date.now()-lastAttempt>=5*60000){if(connection?.connected&&!reconnectRequired)run('sync',true);else if(!connection)run('status')}};
  setInterval(tick,15000);window.addEventListener('focus',tick);document.addEventListener('visibilitychange',tick);
  const q=new URL(location.href),r=q.searchParams.get('marketplace_mail');if(r){q.searchParams.delete('marketplace_mail');history.replaceState({},'',q.pathname+q.search);setTimeout(()=>{switchTab('accounts');toast(r==='connected'?'Mailbox authorized. Check email connection.':'Mailbox authorization failed or was canceled.');run('status')},1500)}
 });
})();
