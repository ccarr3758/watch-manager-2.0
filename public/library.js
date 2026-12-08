(()=>{
'use strict';
let promptEvent, selectedUrl, generation=0;
const $=id=>document.getElementById(id);
const client=()=>typeof cloud!=='undefined'&&cloud.ready&&cloud.user?cloud.client:null;
const bucket=()=>client().storage.from('technical-manuals');
const prefix=()=>cloud.user.id;
const install=$('seInstall');
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;install.hidden=false;});
window.addEventListener('appinstalled',()=>{promptEvent=null;install.hidden=true;});
install.onclick=async()=>{if(promptEvent){await promptEvent.prompt();promptEvent=null;install.hidden=true;}};
if('serviceWorker' in navigator) navigator.serviceWorker.register('/se-sw.js').catch(console.warn);
const dialog=$('seLibrary'), status=$('seLibraryStatus'), list=$('seManualList'), frame=$('sePdfFrame');
let files=[];
function clearReader(){generation++;selectedUrl=null;frame.src='about:blank';$('sePdfLink').hidden=true;}
function close(){clearReader();files=[];list.replaceChildren();if(dialog.open)dialog.close();}
dialog.addEventListener('close',clearReader);
async function refresh(){const c=client();if(!c){close();return;}const owner=prefix();const {data,error}=await bucket().list(owner,{limit:1000,sortBy:{column:'name',order:'asc'}});if(!client()||prefix()!==owner||!dialog.open)return;if(error){status.textContent=error.message;return;}files=data.filter(f=>/\.pdf$/i.test(f.name));status.textContent=`${files.length} manuals`;render();}
function render(){const q=$('seManualSearch').value.toLowerCase().trim().replace(/^m(?=\d)/,'');list.replaceChildren();for(const f of files.filter(f=>f.name.toLowerCase().includes(q))){const b=document.createElement('button');b.type='button';b.textContent=f.name.replace(/\.pdf$/i,'');b.onclick=()=>openPdf(f.name);list.append(b);}}
async function openPdf(name){if(!client())return;clearReader();const token=generation,owner=prefix();const {data,error}=await bucket().createSignedUrl(`${owner}/${name}`,3600);if(token!==generation||!client()||prefix()!==owner||!dialog.open)return;if(error){status.textContent=error.message;return;}selectedUrl=data.signedUrl;frame.src=selectedUrl;$('sePdfLink').href=selectedUrl;$('sePdfLink').hidden=false;status.textContent=name;}
$('seLibraryOpen').onclick=()=>{if(!client())return;dialog.showModal();refresh();};$('seLibraryClose').onclick=close;$('seManualSearch').oninput=render;
$('seManualUpload').onchange=async e=>{if(!client())return;const owner=prefix(), c=client(), input=e.target;input.disabled=true;let errors=[];try{for(const f of input.files){if(!client()||prefix()!==owner)break;if(!/\.pdf$/i.test(f.name)||f.size>25*1024*1024){errors.push(f.name+': invalid PDF or over 25 MB');continue;}status.textContent='Uploading '+f.name;const {error}=await c.storage.from('technical-manuals').upload(`${owner}/${f.name.replace(/[\\/]/g,'_')}`,f,{contentType:'application/pdf',upsert:false});if(error)errors.push(f.name+': '+error.message);}await refresh();if(errors.length)status.textContent=errors.join('; ');}finally{input.disabled=false;input.value='';}};
setInterval(()=>{if(dialog.open&&!client())close();},500);
})();
