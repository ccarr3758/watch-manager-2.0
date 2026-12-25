/* Private, read-only mailbox integration. No send, delete, mark-read or bank operations. */
const crypto=require('node:crypto');
const {gmailEvent,outlookEvent,model,hash}=require('../lib/marketplace-mail.js');
const env=process.env,TABLE='/rest/v1/second_era_marketplace_mail',WORK='/rest/v1/second_era_workspaces';
const fail=(status,message,code='MAIL_REQUEST_FAILED')=>Object.assign(Error(message),{status,code});
const rnd=()=>crypto.randomBytes(32).toString('base64url');
function cfg(){
 const {SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,SECOND_ERA_OWNER_EMAIL:owner,MARKETPLACE_MAIL_REDIRECT_URI:redirect}=env;
 if(!url||!anon||!service||!owner)throw fail(503,'Configure existing private Supabase integration settings.');
 const key=Buffer.from(env.SECOND_ERA_TOKEN_ENCRYPTION_KEY||'','base64');
 if(key.length!==32)throw fail(503,'Configure the existing server-only token encryption key.');
 let callback;try{callback=new URL(redirect);if(callback.protocol!=='https:'||callback.pathname!=='/api/marketplace-mail'||callback.search||callback.hash||callback.username||callback.password)throw Error()}catch{throw fail(503,'Set MARKETPLACE_MAIL_REDIRECT_URI to your HTTPS app URL followed by /api/marketplace-mail.')}
 return {url:url.replace(/\/$/,''),anon,service,owner:owner.toLowerCase(),key,redirect:callback.href,home:callback.origin};
}
function provider(p){
 if(p==='gmail')return {client:env.MARKETPLACE_GMAIL_CLIENT_ID,secret:env.MARKETPLACE_GMAIL_CLIENT_SECRET,authorize:'https://accounts.google.com/o/oauth2/v2/auth',token:'https://oauth2.googleapis.com/token',scope:'https://www.googleapis.com/auth/gmail.readonly'};
 if(p==='outlook')return {client:env.MARKETPLACE_OUTLOOK_CLIENT_ID,secret:env.MARKETPLACE_OUTLOOK_CLIENT_SECRET,authorize:'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',token:'https://login.microsoftonline.com/common/oauth2/v2.0/token',scope:'https://graph.microsoft.com/Mail.Read offline_access'};
 throw fail(400,'Choose Gmail or Outlook.');
}
function seal(c,v){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',c.key,iv);return [iv,cipher.update(JSON.stringify(v)),cipher.final(),cipher.getAuthTag()].map(x=>x.toString('base64url')).join('.')}
function open(c,s){const [iv,a,b,tag]=s.split('.').map(x=>Buffer.from(x,'base64url')),d=crypto.createDecipheriv('aes-256-gcm',c.key,iv);d.setAuthTag(tag);return JSON.parse(Buffer.concat([d.update(a),d.update(b),d.final()]).toString())}
async function json(url,opts={},label='Provider'){
 let r;try{r=await fetch(url,{...opts,signal:AbortSignal.timeout(18000),redirect:'error'})}catch{throw fail(502,label+' unavailable. Retry.')}
 let j;try{j=await r.json()}catch{j=null}
 if(!r.ok){
  if(label==='Mailbox authorization'&&j?.error==='invalid_grant')throw fail(409,'Mailbox authorization expired or was revoked. Reconnect Gmail or Outlook. Google testing-mode refresh tokens may expire after seven days.','MAIL_RECONNECT_REQUIRED');
  if(label==='Mailbox authorization'&&['invalid_client','unauthorized_client'].includes(j?.error))throw fail(503,'Mailbox OAuth client rejected. Check the client ID and secret in Vercel.','MAIL_CONFIG');
  if(label==='Mailbox'&&r.status===403)throw fail(403,'Mailbox access denied (HTTP 403). For Gmail, enable Gmail API in the OAuth project and confirm gmail.readonly consent; for Outlook, confirm Mail.Read. Then retry.','MAIL_PERMISSION');
  if(label==='Mailbox'&&r.status===401)throw fail(409,'Mailbox rejected the refreshed access token (HTTP 401). Reconnect your mailbox.','MAIL_RECONNECT_REQUIRED');
  if(r.status===429)throw fail(429,label+' rate limit reached. Wait and retry.','MAIL_RATE_LIMIT');
  if(label==='Private storage')throw fail(502,'Private storage rejected the request (HTTP '+r.status+'). Check Supabase setup SQL and server service-role configuration.','MAIL_STORAGE');
  throw fail(r.status===401||r.status===403?409:502,label+' rejected the request (HTTP '+r.status+'). Retry or check configuration.');
 }
 if(!j||typeof j!=='object')throw fail(502,label+' returned an invalid response. Retry.');

 return j;
}
const db=(c,path,opts={})=>json(c.url+path,{...opts,headers:{apikey:c.service,Authorization:'Bearer '+c.service,'Content-Type':'application/json',...opts.headers}},'Private storage');
const row=(c,id)=>db(c,TABLE+'?owner_id=eq.'+encodeURIComponent(id)).then(r=>{if(!Array.isArray(r))throw fail(502,'Private storage returned an invalid connection response. Retry.','MAIL_STORAGE');return r[0]});
const put=(c,id,fields)=>db(c,TABLE,{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify({owner_id:id,...fields})});
const patch=(c,id,fields,filter='')=>db(c,TABLE+'?owner_id=eq.'+encodeURIComponent(id)+filter,{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(fields)});
const cookie=(req,name)=>String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'';
async function auth(req,c){const token=String(req.headers.authorization||'');if(!token.startsWith('Bearer '))throw fail(401,'Sign in first.');const u=await json(c.url+'/auth/v1/user',{headers:{apikey:c.anon,Authorization:token}},'Sign-in');if(!u.id||String(u.email||'').toLowerCase()!==c.owner)throw fail(403,'Not authorized.');return u}
async function token(p,body){const v=provider(p);if(!v.client||!v.secret)throw fail(503,'Configure '+p+' OAuth client ID and secret in Vercel.');return json(v.token,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:v.client,client_secret:v.secret,...body})},'Mailbox authorization')}
async function start(c,u,p,res){
 const v=provider(p);if(!v.client||!v.secret)throw fail(503,'Configure '+p+' OAuth client ID and secret in Vercel.');
 const nonce=rnd(),verifier=rnd(),csrf=rnd();
 await put(c,u.id,{pending_nonce:hash(nonce),pending_data:seal(c,{p,verifier,csrf:hash(csrf),expires:Date.now()+600000})});
 const q=new URLSearchParams({client_id:v.client,redirect_uri:c.redirect,response_type:'code',scope:v.scope,state:nonce,code_challenge:crypto.createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'});
 if(p==='gmail'){q.set('access_type','offline');q.set('prompt','consent')}else q.set('prompt','select_account');
 res.setHeader('Set-Cookie','se_mail_oauth='+csrf+'; Path=/api/marketplace-mail; Max-Age=600; HttpOnly; Secure; SameSite=Lax');
 return {url:v.authorize+'?'+q};
}
async function callback(c,req,res){
 let result='failed';
 try{
  const q=new URL(req.url,c.home).searchParams,nonce=q.get('state'),code=q.get('code');
  if(!nonce||!code||nonce.length>100||code.length>8192)throw Error();
  const rows=await db(c,TABLE+'?pending_nonce=eq.'+hash(nonce));if(rows.length!==1)throw Error();
  const r=rows[0],pending=open(c,r.pending_data);
  if(pending.expires<Date.now()||hash(cookie(req,'se_mail_oauth'))!==pending.csrf)throw Error();
  const lock='used-'+hash(nonce);const locked=await patch(c,r.owner_id,{pending_nonce:lock,pending_data:null},'&pending_nonce=eq.'+hash(nonce));if(locked.length!==1)throw Error();
  const t=await token(pending.p,{grant_type:'authorization_code',code,redirect_uri:c.redirect,code_verifier:pending.verifier});
  if(!t.access_token||!t.refresh_token)throw Error();
  const saved=await patch(c,r.owner_id,{provider:pending.p,encrypted_token:seal(c,{refresh:t.refresh_token}),connected_at:new Date().toISOString(),pending_nonce:null,pending_data:null},'&pending_nonce=eq.'+lock);if(saved.length!==1)throw Error();result='connected';
 }catch{}
 res.setHeader('Set-Cookie','se_mail_oauth=; Path=/api/marketplace-mail; Max-Age=0; HttpOnly; Secure; SameSite=Lax');
 res.setHeader('Location',c.home+'/?marketplace_mail='+result);return res.status(303).end();
}
async function scan(c,r,days){
 let saved;try{saved=open(c,r.encrypted_token)}catch{throw fail(409,'Stored mailbox credentials cannot be decrypted. Verify the original server encryption key or reconnect the mailbox.','MAIL_RECONNECT_REQUIRED')}
 if(!saved.refresh)throw fail(409,'Stored refresh token is missing. Reconnect your mailbox.','MAIL_RECONNECT_REQUIRED');
 const t=await token(r.provider,{grant_type:'refresh_token',refresh_token:saved.refresh});
 if(!t.access_token)throw fail(409,'Mailbox did not return an access token. Reconnect your mailbox.','MAIL_RECONNECT_REQUIRED');
 if(t.refresh_token&&t.refresh_token!==saved.refresh){
  const updated=await patch(c,r.owner_id,{encrypted_token:seal(c,{refresh:t.refresh_token})},'&encrypted_token=eq.'+encodeURIComponent(r.encrypted_token));
  if(updated.length!==1)throw fail(409,'Mailbox connection changed. Retry.');
  r=updated[0];
 }
 const get=(url,headers={})=>json(url,{headers:{Authorization:'Bearer '+t.access_token,...headers}},'Mailbox');
 const events=[];let truncated=false;
 if(r.provider==='gmail'){
  const base='https://gmail.googleapis.com/gmail/v1/users/me/messages',q='newer_than:'+days+'d {from:facebookmail.com from:facebook.com from:meta.com} {Marketplace order payout shipping sold offer refund canceled cancelled}';
  let page,ids=[];do{const query=new URLSearchParams({q,maxResults:'100',...(page?{pageToken:page}:{})});const a=await get(base+'?'+query);ids.push(...(a.messages||[]).map(m=>m.id));page=a.nextPageToken;if(ids.length>=120){truncated=!!page||ids.length>120;break}}while(page);
  for(let i=0;i<Math.min(ids.length,120);i+=10){const group=await Promise.all(ids.slice(i,Math.min(i+10,120)).map(id=>get(base+'/'+encodeURIComponent(id)+'?format=full')));events.push(...group.map(gmailEvent).filter(Boolean))}
 }else{
  // Graph message search returns a bounded result set ordered by received time.
  const cutoff=new Date(Date.now()-days*86400000).toISOString().slice(0,10);
  const q=new URLSearchParams({'$search':'"(from:facebookmail.com OR from:facebook.com OR from:meta.com) AND received>='+cutoff+'"','$top':'100','$select':'id,internetMessageId,subject,from,receivedDateTime,body'});
  let next='https://graph.microsoft.com/v1.0/me/messages?'+q,seen=0;
  while(next){const u=new URL(next);if(u.origin!=='https://graph.microsoft.com'||u.pathname!=='/v1.0/me/messages')throw fail(502,'Unexpected mailbox page.');const a=await get(next,{Prefer:'outlook.body-content-type="text", IdType="ImmutableId"'});const arr=a.value||[];events.push(...arr.slice(0,120-seen).map(outlookEvent).filter(Boolean));seen+=arr.length;next=a['@odata.nextLink'];if(seen>=120){truncated=!!next||seen>120;break}}
 }
 return {events,truncated,connection:r};
}
async function sync(c,u,r,days,auto){
 if(!r?.encrypted_token)throw fail(409,'Connect a mailbox first.');
 const path=WORK+'?owner_id=eq.'+encodeURIComponent(u.id),read=async()=>{const rows=await db(c,path+'&select=revision,payload');if(rows.length!==1)throw fail(409,'Workspace unavailable.');return rows[0]};
 let current=await read();
 if(auto&&Date.now()-Date.parse(current.payload.marketplaceMail?.lastChecked||'')<5*60000)return {checked:false};
 const {events,truncated,connection}=await scan(c,r,days),checked=new Date().toISOString();
 for(let i=0;i<4;i++){
  current=await read();const fresh=await row(c,u.id);if(!fresh||fresh.encrypted_token!==connection.encrypted_token)throw fail(409,'Mailbox connection changed. Retry.');
  const payload=current.payload,result=model.merge(payload,events,checked,()=>crypto.randomUUID());payload.marketplaceMail.truncated=truncated;
  const rev=Number(current.revision),rows=await db(c,path+'&revision=eq.'+rev+'&select=revision',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify({payload,revision:rev+1})});
  if(rows.length===1)return {checked:true,...result,truncated};
 }
 throw fail(409,'Workspace busy. Retry.');
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
 try{
  const c=cfg();if(req.method==='GET')return callback(c,req,res);
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed.'});
  const u=await auth(req,c),b=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  if(b.action==='start')return res.json(await start(c,u,b.provider,res));
  const r=await row(c,u.id);
  if(b.action==='status')return res.json({connected:!!r?.encrypted_token,provider:r?.encrypted_token?r.provider:null,configured:{gmail:!!(env.MARKETPLACE_GMAIL_CLIENT_ID&&env.MARKETPLACE_GMAIL_CLIENT_SECRET),outlook:!!(env.MARKETPLACE_OUTLOOK_CLIENT_ID&&env.MARKETPLACE_OUTLOOK_CLIENT_SECRET)}});
  if(b.action==='disconnect'){if(r)await patch(c,u.id,{encrypted_token:null,provider:null,pending_nonce:null,pending_data:null});return res.json({connected:false})}
  if(b.action==='sync')return res.json(await sync(c,u,r,[1,7,14,30].includes(b.days)?b.days:7,!!b.auto));
  throw fail(400,'Unknown action.');
 }catch(e){return res.status(e.status||502).json({error:e.status?e.message:'Mailbox integration failed. Check the server configuration and retry.',code:e.code||'MAIL_REQUEST_FAILED'})}
};
