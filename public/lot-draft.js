/* 6.5.20: private, resumable lot checkpoints. No business data in browser storage. */
const LOT_DRAFT_TABLE='second_era_lot_drafts';
const lotDraft={meta:null,entries:[],pending:new Map(),timer:null,writing:null,loading:false,closing:false,error:'',loaded:false,disabled:false,registryPresent:null,epoch:0};
// Feature detection: before supabase/watch_traceability_and_lot_drafts.sql is run,
// second_era_lot_drafts does not exist. That disables draft autosave only; lot
// intake falls back to the pre-6.5.20 in-memory flow + saveState, unchanged.
function lotDraftTableMissing(error){
  if(!error)return false;
  const code=String(error.code||''),msg=String(error.message||error.details||'');
  return code==='42P01'||code==='PGRST205'||/second_era_lot_drafts/.test(msg)&&/(does not exist|not find|schema cache|relation)/i.test(msg);
}
const isLotFlow=()=>!!flow&&(flow.kind==='watch-lot'||(flow.kind==='intake'&&!!flow.lot));
function resetLotDraftMemory(){
  clearTimeout(lotDraft.timer);
  Object.assign(lotDraft,{meta:null,entries:[],pending:new Map(),timer:null,writing:null,loading:false,closing:false,error:'',loaded:false,disabled:false,registryPresent:null,epoch:lotDraft.epoch+1});
}
function lotDraftStatus(){
  const active=isLotFlow()&&!lotDraft.disabled,bar=$('lotDraftTools'),status=$('lotDraftStatus');if(!bar||!status)return;
  bar.hidden=!active;
  if(!active)return;
  $('lotDraftClose').hidden=testMode;$('lotDraftDiscard').hidden=testMode;
  if(testMode){status.textContent='Test mode · unfinished lots are not saved to Supabase.';return;}
  status.textContent=!lotDraft.loaded?'Draft unavailable · retry opening the lot':lotDraft.error?'Draft NOT synced · '+lotDraft.error:lotDraft.writing||lotDraft.pending.size||lotDraft.timer?'Saving draft to Supabase…':lotDraft.meta?'Draft saved to Supabase':'Preparing cloud draft…';
  $('lotDraftClose').disabled=cloud.saving||lotDraft.closing||!!flow.loadingPhoto;
  $('lotDraftDiscard').disabled=cloud.saving||lotDraft.closing||!!flow.loadingPhoto;
}
function lotDraftLabel(){return !testMode&&!lotDraft.disabled&&lotDraft.meta?'Resume saved watch lot · saved '+(typeof draftAgeText==='function'?draftAgeText(lotDraft.meta.savedAt):'age unknown'):'Add a lot of watches';}
function lotDraftKey(){return {owner_id:cloud.user.id,device_id:deviceId()};}
function lotDraftCount(meta){return Number(meta?.setup?.count);}
function lotPresent(lot){
  const count=Number(lot.count),records=state.watches.filter(w=>w.lotId===lot.lotId);
  return count>=2&&records.length===count&&Array.from({length:count},(_,i)=>records.some(w=>w.id===lot.lotId+'_'+i)).every(Boolean);
}
async function loadLotDraft(){
  const epoch=lotDraft.epoch;
  try{
    try{
      const probe=await cloud.client.from('second_era_watch_id_registry').select('serial').limit(1);
      if(epoch===lotDraft.epoch)lotDraft.registryPresent=!probe.error||String(probe.error.code||'')==='42501';
    }catch(e){if(epoch===lotDraft.epoch)lotDraft.registryPresent=null;}
    const {owner_id,device_id}=lotDraftKey();
    const {data,error}=await cloud.client.from(LOT_DRAFT_TABLE).select('lot_id,payload').eq('owner_id',owner_id).eq('device_id',device_id).eq('slot',-1).maybeSingle();
    if(epoch!==lotDraft.epoch)return false;
    if(error)throw error;
    if(data&&(!data.payload||data.payload.setup?.lotId!==data.lot_id||data.payload.version!==1))throw Error('Saved draft format needs review');
    lotDraft.meta=data?.payload||null;lotDraft.loaded=true;lotDraft.disabled=false;lotDraft.error='';
    return true;
  }catch(e){
    if(epoch===lotDraft.epoch){
      lotDraft.loaded=false;
      if(lotDraftTableMissing(e)){lotDraft.disabled=true;lotDraft.meta=null;lotDraft.error='';}
      else lotDraft.error='Unable to load saved draft; retry before starting a lot.';
    }
    return false;
  }
}
function queueLotRow(slot,payload,lotId){
  const previous=lotDraft.pending.get(slot);
  if(previous&&same(previous.payload,payload)&&previous.lot_id===lotId)return;
  lotDraft.pending.set(slot,{...lotDraftKey(),lot_id:lotId,slot,payload:clone(payload)});
}
function persistLotDraft(immediate=false){
  if(testMode||lotDraft.disabled||!isLotFlow()||!cloud.ready||!cloud.user||!lotDraft.loaded)return;
  const lot=flow.lot||flow.d,{entries,...setup}=lot;
  const mode=flow.lotReview?'review':flow.kind==='intake'?'watch':'setup';
  if(mode==='watch'){
    const i=flow.lotIndex;
    const entry=clone(flow.d);
    if(!same(lotDraft.entries[i],entry)){lotDraft.entries[i]=entry;queueLotRow(i,{entry},lot.lotId);}
  }
  const meta={version:1,setup:clone(setup),mode,step:flow.step,index:mode==='watch'?flow.lotIndex:0};
  const prevMeta=lotDraft.meta?{...lotDraft.meta}:null;if(prevMeta)delete prevMeta.savedAt;
  if(!same(prevMeta,meta)||!lotDraft.meta){meta.savedAt=Date.now();lotDraft.meta=meta;queueLotRow(-1,meta,lot.lotId);}
  if(lotDraft.pending.size){
    clearTimeout(lotDraft.timer);
    if(immediate){lotDraft.timer=null;void flushLotDraft();}
    else lotDraft.timer=setTimeout(()=>{lotDraft.timer=null;void flushLotDraft();},500);
  }
  lotDraftStatus();
}
async function flushLotDraft(){
  if(testMode||lotDraft.disabled)return true;
  clearTimeout(lotDraft.timer);lotDraft.timer=null;
  if(lotDraft.writing)return lotDraft.writing;
  if(!lotDraft.pending.size)return !lotDraft.error;
  if(!cloud.ready||!cloud.user)return false;
  const epoch=lotDraft.epoch,client=cloud.client;
  const operation=(async()=>{
    while(epoch===lotDraft.epoch&&lotDraft.pending.size){
      // Each photo-heavy watch is a separate request; publish the resume cursor last.
      const rows=[...lotDraft.pending.values()],member=rows.find(r=>r.slot!==-1),meta=lotDraft.pending.get(-1);
      const batch=member?[member,...(rows.filter(r=>r.slot!==-1).length===1&&meta?[meta]:[])]:[meta];
      try{
        const {error}=await client.from(LOT_DRAFT_TABLE).upsert(batch,{onConflict:'owner_id,device_id,slot'});
        if(epoch!==lotDraft.epoch)return false;
        if(error)throw error;
        for(const r of batch)if(lotDraft.pending.get(r.slot)===r)lotDraft.pending.delete(r.slot);
        lotDraft.error='';
      }catch(e){if(epoch===lotDraft.epoch)lotDraft.error='Check your connection or apply the 6.5.20 migration. Keep this page open and retry.';return false;}
    }
    return epoch===lotDraft.epoch;
  })();
  lotDraft.writing=operation;lotDraftStatus();
  try{return await operation;}finally{if(epoch===lotDraft.epoch){lotDraft.writing=null;lotDraftStatus();}}
}
async function clearLotDraft(lotId){
  if(lotDraft.disabled)return true;
  if(testMode||!cloud.ready||!cloud.user)return false;
  clearTimeout(lotDraft.timer);lotDraft.timer=null;
  if(lotDraft.writing)await lotDraft.writing;
  const epoch=lotDraft.epoch,{owner_id,device_id}=lotDraftKey();
  try{
    const {error}=await cloud.client.from(LOT_DRAFT_TABLE).delete().eq('owner_id',owner_id).eq('device_id',device_id).eq('lot_id',lotId);
    if(epoch!==lotDraft.epoch)return false;if(error)throw error;
    lotDraft.meta=null;lotDraft.entries=[];lotDraft.pending.clear();lotDraft.error='';lotDraft.loaded=true;return true;
  }catch(e){if(epoch===lotDraft.epoch){lotDraft.error='Draft could not be cleared. Retry when connected.';lotDraftStatus();}return false;}
}
async function resumeLotDraft(){
  if(lotDraft.loading||!cloud.ready)return;
  if(testMode||lotDraft.disabled){openFlow('watch-lot',null,true);return;}
  const epoch=lotDraft.epoch,openingSerial=flowSerial;lotDraft.loading=true;
  try{
    if(!lotDraft.loaded&&!await loadLotDraft()){if(lotDraft.disabled){openFlow('watch-lot',null,true);return;}toast(lotDraft.error);return;}
    if(openingSerial!==flowSerial)return;
    if(!lotDraft.meta){openFlow('watch-lot',null,true);return;}
    if(lotPresent(lotDraft.meta.setup)){
      if(await clearLotDraft(lotDraft.meta.setup.lotId)){toast('The saved lot is already in inventory.');}
      else toast(lotDraft.error);
      return;
    }
    // Resume the memory copy after a failed draft save instead of reverting to older cloud data.
    const meta=clone(lotDraft.meta),lot={...meta.setup,entries:[],resumedDraft:true,draftSavedAt:meta.savedAt||null},count=lotDraftCount(meta);
    if(lotDraft.pending.size){lot.entries=clone(lotDraft.entries);}
    else if(meta.mode!=='setup'||Number.isInteger(count)&&count>=1&&count<=100){
      const {owner_id,device_id}=lotDraftKey();
      for(let start=0;start<Math.min(count||0,100);start+=5){
        const {data,error}=await cloud.client.from(LOT_DRAFT_TABLE).select('slot,payload').eq('owner_id',owner_id).eq('device_id',device_id).eq('lot_id',lot.lotId).gte('slot',start).lt('slot',Math.min(start+5,count));
        if(epoch!==lotDraft.epoch)return;if(error)throw error;
        for(const r of data||[])lot.entries[r.slot]=r.payload.entry;
      }
    }
    if(meta.mode!=='setup'&&(!Number.isInteger(count)||count<1||count>100))throw Error('Invalid draft count');
    if(meta.mode==='review'&&(lot.entries.length!==count||Array.from({length:count},(_,i)=>lot.entries[i]).some(x=>!x?.model?.trim())))throw Error('Draft member missing; reopen after checking connection');
    if(openingSerial!==flowSerial)return;
    lotDraft.entries=clone(lot.entries);$('flowModal').hidden=false;document.body.style.overflow='hidden';
    if(meta.mode==='watch'){if(!Number.isInteger(meta.index)||meta.index<0||meta.index>=count)throw Error('Invalid draft cursor');openLotWatch(lot,meta.index,false,meta.step);}
    else if(meta.mode==='review')openLotReview(lot);
    else{flow={kind:'watch-lot',step:Math.min(2,Math.max(0,Number(meta.step)||0)),d:lot,dirty:true,serial:++flowSerial,resumedDraft:true,draftSavedAt:meta.savedAt||null};renderFlow();}
    lotDraftStatus();
  }catch(e){if(epoch===lotDraft.epoch){toast('Unable to reopen the saved lot. No draft was deleted.');}}
  finally{if(epoch===lotDraft.epoch)lotDraft.loading=false;}
}
async function saveAndCloseLotDraft(){
  if(lotDraft.disabled){closeFlow();return;}
  if(testMode||!isLotFlow()||cloud.saving||lotDraft.closing||flow.loadingPhoto)return;
  lotDraft.closing=true;cloud.saving=true;lotDraftStatus();
  try{
    persistLotDraft();if(!await flushLotDraft()){flowError('Draft not saved. Leave this page open and retry Save draft & close.');return;}
    cloud.saving=false;closeFlow(true);toast('Watch lot draft saved. Resume from Add a lot of watches.');
  }finally{cloud.saving=false;lotDraft.closing=false;lotDraftStatus();}
}
async function discardLotDraft(){
  if(lotDraft.disabled)return;
  if(testMode||!isLotFlow()||cloud.saving||lotDraft.closing||flow.loadingPhoto)return;
  if(!confirm('Permanently discard this entire unfinished watch lot and its draft photos? This does not remove inventory.'))return;
  lotDraft.closing=true;cloud.saving=true;lotDraftStatus();
  try{if(await clearLotDraft((flow.lot||flow.d).lotId)){cloud.saving=false;closeFlow(true);toast('Watch lot draft discarded.');}else flowError(lotDraft.error);}
  finally{cloud.saving=false;lotDraft.closing=false;lotDraftStatus();}
}
async function commitLotDraft(lot,records){
  if(testMode||lotDraft.disabled){
    // Pre-migration fallback: identical to the old lot save.
    state.watches.unshift(...records);
    if(await saveState())return true;
    flowError('Cloud save not confirmed. Your wizard is still open. Check the sync status before retrying.');renderAll();return false;
  }
  if(!lotDraft.loaded){flowError('Saved lot draft could not be loaded. Reopen the lot when connected; nothing was saved.');return false;}
  // No complete workspace or draft photographs are sent in this request. Supabase joins the
  // previously saved photo rows and appends the lot to the current revision transactionally.
  const epoch=cloud.epoch;
  cloud.saving=true;syncStatus('Saving lot to cloud…');flowError('Saving all watches securely to Supabase…');
  try{
    // Prod early-finish can default models / shrink the count after the last
    // per-watch checkpoint; re-queue every entry so draft rows match records.
    // Re-queue only entries that actually changed; unchanged photo rows are
    // not re-uploaded.
    (lot.entries||[]).forEach((entry,i)=>{if(!same(lotDraft.entries[i],entry)){lotDraft.entries[i]=clone(entry);queueLotRow(i,{entry:clone(entry)},lot.lotId);}});
    persistLotDraft();if(!await flushLotDraft()){flowError('Lot draft not synced. Retry after the connection is restored.');syncStatus('Lot draft not synced');return false;}
    if(!currentEpoch(epoch))return false;
    if(records.length<2){
      state.watches.unshift(...records);
      cloud.saving=false;
      if(await saveState()){await clearLotDraft(lot.lotId);return true;}
      flowError('Cloud save not confirmed. Your draft remains saved. Retry Save entire lot.');return false;
    }
    const {error}=await cloud.client.rpc('second_era_commit_watch_lot',{p_device_id:deviceId(),p_lot_id:lot.lotId,p_records:records.map(({photos,...record})=>record)});
    if(!currentEpoch(epoch))return false;
    if(error)throw error;
    const row=await readWorkspace();
    if(!currentEpoch(epoch))return false;
    if(!row||!lotPresentIn(row.payload,lot))throw Error('Lot save not confirmed');
    applyRow(row,{render:false});await clearLotDraft(lot.lotId);return true;
  }catch(e){
    if(currentEpoch(epoch)){
      // A response can be lost after the transaction committed. Stable lot IDs make a retry safe.
      try{const row=await readWorkspace();if(currentEpoch(epoch)&&row&&lotPresentIn(row.payload,lot)){applyRow(row,{render:false});await clearLotDraft(lot.lotId);return true;}}catch(_){}
      syncStatus('Lot save not confirmed · draft retained');flowError('Lot save not confirmed. Your draft remains saved. Retry Save entire lot; duplicate records are prevented.');
    }
    return false;
  }finally{if(currentEpoch(epoch)){cloud.saving=false;lotDraftStatus();}}
}
function lotPresentIn(payload,lot){
  const count=Number(lot.count),records=payload.watches.filter(w=>w.lotId===lot.lotId);
  return count>=2&&records.length===count&&Array.from({length:count},(_,i)=>records.some(w=>w.id===lot.lotId+'_'+i)).every(Boolean);
}
document.addEventListener('DOMContentLoaded',()=>{
  $('lotDraftClose').addEventListener('click',saveAndCloseLotDraft);
  $('lotDraftDiscard').addEventListener('click',discardLotDraft);
  window.addEventListener('online',()=>{if(lotDraft.pending.size)void flushLotDraft();});
  window.addEventListener('focus',()=>{if(lotDraft.pending.size)void flushLotDraft();});
});
