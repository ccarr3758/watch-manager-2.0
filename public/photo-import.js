/* Import into the existing cloud-backed photo fields; no separate local database. */
(()=>{
 const markup=()=>'<details class="more-ways"><summary>More ways to add</summary><div class="more-ways-actions"><button type="button" class="flow-btn secondary" data-ebay-photo>Import eBay photo URL</button><button type="button" class="flow-btn secondary" data-paste-photo>Paste image from clipboard</button></div></details>';
 const oldField=photoField;photoField=function(key,label){return oldField(key,label)+(key==='found'?markup():'')};
 const oldRender=renderWmPhotos;renderWmPhotos=function(){oldRender();$('wmPhotos').insertAdjacentHTML('beforeend',markup())};
 let active=null;
 function close(){if(!active)return;active.abort.abort();active.dialog.remove();active=null}
 function scopeValid(c){return currentEpoch(c.epoch)&&!cloud.saving&&(c.mode==='flow'?flow?.serial===c.serial&&flow?.step===c.step&&flow?.lotIndex===c.lotIndex:$('wmId').value===c.id&&!$('watchModal').classList.contains('hidden')&&!$('wmPhotos').hidden)}
 function addPhoto(target,image){if(!target.found)target.found=image;else{const extras=target.extra_found||[];if(extras.length>=5)throw Error('Already six as-found photographs. Remove one before importing another.');target.extra_found=[...extras,image]}}
 function cropRect(img,values){const [l,t,r,b]=values.map(Number);if(![l,t,r,b].every(Number.isFinite)||r<=l||b<=t)throw Error('Crop must have a positive width and height.');const x=Math.floor(img.naturalWidth*l/100),y=Math.floor(img.naturalHeight*t/100),w=Math.max(1,Math.round(img.naturalWidth*(r-l)/100)),h=Math.max(1,Math.round(img.naturalHeight*(b-t)/100));return [x,y,Math.min(w,img.naturalWidth-x),Math.min(h,img.naturalHeight-y)]}
 function open(mode,pasteMode=false){
  if(active||!cloud.ready||cloud.saving)return;
  const c={mode,epoch:cloud.epoch,serial:flow?.serial,step:flow?.step,lotIndex:flow?.lotIndex,id:$('wmId').value,abort:new AbortController()};
  const d=document.createElement('dialog');c.dialog=d;active=c;d.className='se-photo-import se-card';d.innerHTML='<div class="b2-row"><strong>Attach as-found photograph</strong><button type="button" data-close>Close</button></div><p class="se-muted">Copy image address from the original eBay listing. Import a full image or select one watch using the crop controls.</p><label>Direct image URL<input class="se-input" type="url" data-url placeholder="https://i.ebayimg.com/images/…/s-l1600.jpg"></label><button type="button" class="flow-btn primary" data-load>Load photograph</button><div data-paste-area contenteditable="true" role="textbox" aria-label="Paste image here" tabindex="0" class="se-input">Click here and press Ctrl+V (or Cmd+V)</div><button type="button" class="flow-btn secondary" data-read-clipboard>Read clipboard image</button><p role="status" data-status></p><section data-preview hidden><div class="se-crop-image"><img alt="Seller photograph"><div data-box></div></div><p class="se-muted">Adjust the four crop edges to isolate the watch.</p><div class="se-crop-sliders">'+[['Left',0],['Top',0],['Right',100],['Bottom',100]].map(([name,v])=>'<label>'+name+' <input type="range" min="0" max="100" value="'+v+'" aria-label="'+name+' crop edge"></label>').join('')+'</div><button type="button" data-reset>Full photograph</button><button type="button" class="flow-btn primary" data-use>Attach as found</button></section>';
  document.body.append(d);d.showModal();const q=s=>d.querySelector(s),status=q('[data-status]'),img=q('img'),ranges=Array.from(d.querySelectorAll('input[type=range]'));let objectURL='',loading=false;
  const revoke=()=>{if(objectURL)URL.revokeObjectURL(objectURL);objectURL=''};
  const finish=()=>{revoke();close()};
  d.addEventListener('cancel',e=>{e.preventDefault();finish()});
  d.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();if(e.target===q('[data-url]'))q('[data-load]').click()}});
  async function loadBlob(blob){
   if(!blob||!blob.type.startsWith('image/'))throw Error('Copy an image, not an image link or text.');
   if(blob.size>20*1024*1024)throw Error('Image exceeds 20 MB.');
   if(active!==c||!scopeValid(c))return;revoke();objectURL=URL.createObjectURL(blob);img.src=objectURL;await img.decode();
   if(active!==c||!scopeValid(c))return;if(img.naturalWidth*img.naturalHeight>30000000)throw Error('Image dimensions are too large.');
   q('[data-preview]').hidden=false;ranges.forEach((r,i)=>r.value=i<2?0:100);status.textContent='Photo loaded. Adjust crop or attach the full image.';
  }
  async function pasteBlob(getBlob){
   if(loading)return;loading=true;q('[data-preview]').hidden=true;status.textContent='Reading clipboard image…';
   try{await loadBlob(await getBlob())}catch(e){if(active===c)status.textContent=e.message||'Unable to read clipboard. Try Ctrl+V in the paste area.'}
   finally{loading=false;if(active===c)preview()}
  }
  d.addEventListener('paste',e=>{const file=Array.from(e.clipboardData?.items||[]).find(x=>x.kind==='file'&&x.type.startsWith('image/'))?.getAsFile();if(!file&&e.target!==q('[data-paste-area]'))return;e.preventDefault();e.stopPropagation();if(!file){status.textContent='Clipboard does not contain an image.';return;}void pasteBlob(async()=>file)});
  q('[data-paste-area]').addEventListener('beforeinput',e=>e.preventDefault());
  q('[data-read-clipboard]').onclick=()=>pasteBlob(async()=>{if(!navigator.clipboard?.read)throw Error('Use Ctrl+V in the paste area instead.');const items=await navigator.clipboard.read();for(const item of items){const type=item.types.find(x=>x.startsWith('image/'));if(type)return item.getType(type)}throw Error('Clipboard does not contain an image.')});
  if(pasteMode)q('[data-paste-area]').focus();
  function preview(){const [l,t,r,b]=ranges.map(x=>Number(x.value));Object.assign(q('[data-box]').style,{left:l+'%',top:t+'%',width:Math.max(0,r-l)+'%',height:Math.max(0,b-t)+'%'});q('[data-use]').disabled=loading||r<=l||b<=t}
  d.addEventListener('input',e=>{if(ranges.includes(e.target))preview()});
  q('[data-close]').onclick=finish;q('[data-reset]').onclick=()=>{ranges.forEach((r,i)=>r.value=i<2?0:100);preview()};
  q('[data-load]').onclick=async()=>{
   if(loading)return;loading=true;q('[data-load]').disabled=true;q('[data-preview]').hidden=true;status.textContent='Loading seller photograph…';revoke();
   try{if(testMode)throw Error('Photo URL import is disabled in isolated test mode.');
    const session=(await cloud.client.auth.getSession()).data.session;if(!session||!scopeValid(c))throw Error('Sign in and reopen the watch.');
    const res=await fetch('/api/photo-import',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.access_token},body:JSON.stringify({url:q('[data-url]').value.trim()}),signal:c.abort.signal});
    if(!res.ok){const err=await res.json().catch(()=>null);throw Error(err?.error||'Photo import failed (HTTP '+res.status+').')}
    const blob=await res.blob();if(active!==c||!scopeValid(c))return;objectURL=URL.createObjectURL(blob);img.src=objectURL;await img.decode();if(active!==c||!scopeValid(c))return;
    if(img.naturalWidth*img.naturalHeight>30000000)throw Error('Image dimensions are too large.');
    q('[data-preview]').hidden=false;ranges.forEach((r,i)=>r.value=i<2?0:100);status.textContent='Photo loaded. Adjust crop or attach the full image.';
   }catch(e){if(active===c)status.textContent=e.message||'Unable to load photograph.'}
   finally{loading=false;if(active===c){q('[data-load]').disabled=false;preview()}}
  };
  q('[data-use]').onclick=async()=>{
   if(!scopeValid(c)||loading||q('[data-preview]').hidden){status.textContent='Watch changed. Close and reopen importer.';return}
   try{const [x,y,w,h]=cropRect(img,ranges.map(r=>r.value)),s=Math.min(1,850/Math.max(w,h)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*s));canvas.height=Math.max(1,Math.round(h*s));canvas.getContext('2d').drawImage(img,x,y,w,h,0,0,canvas.width,canvas.height);const image=canvas.toDataURL('image/jpeg',.82);
    if(mode==='flow'){addPhoto(flow.d.photos,image);flow.dirty=true;persistDraft();renderFlow()}else{const stored=typeof SecondEraPhoto!=='undefined'?await SecondEraPhoto.storePhoto(image,'watch-'+c.id+'-found-import'):image;if(!scopeValid(c))return;addPhoto(wmPhotos,stored);renderWmPhotos()}
    finish();toast(mode==='flow'?'Photo attached to intake. Save the watch or lot.':'Photo attached. Click Save Changes to sync.');
   }catch(e){status.textContent=e.message}
  };
 }
 document.addEventListener('click',e=>{const b=e.target.closest('[data-ebay-photo],[data-paste-photo]');if(!b)return;e.preventDefault();e.stopPropagation();open(b.closest('#flowBody')?'flow':'detail',b.hasAttribute('data-paste-photo'))});
})();
