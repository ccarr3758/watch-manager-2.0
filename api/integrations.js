/* Server-only integration endpoint. No bank payment/transfer endpoints. */
const crypto = require('node:crypto');
const env=process.env;
const fail=(status,message)=>Object.assign(new Error(message),{status});
const config=()=>{
 const url=env.SUPABASE_URL,anon=env.SUPABASE_PUBLISHABLE_KEY,owner=env.SECOND_ERA_OWNER_EMAIL;
 if(!url||!anon||!owner)throw fail(503,'Integration server is not configured. Set Supabase URL, publishable key and owner email in Vercel.');
 return {url:url.replace(/\/$/,''),anon,owner:owner.toLowerCase()};
};
async function request(url,options){
 const r=await fetch(url,options);let j;try{j=await r.json()}catch{j={}}
 if(!r.ok)throw fail(502,'Provider request failed'+(j.error_code?' ('+String(j.error_code).replace(/[^A-Z0-9_]/g,'')+')':'')+'. Check configuration and provider permissions.');
 return j;
}
async function authenticated(req,c){
 const token=String(req.headers.authorization||'');
 if(!token.startsWith('Bearer '))throw fail(401,'Sign in first.');
 const r=await fetch(c.url+'/auth/v1/user',{headers:{apikey:c.anon,Authorization:token}});
 const user=await r.json().catch(()=>({}));
 if(!r.ok||!user.id||String(user.email||'').toLowerCase()!==c.owner)throw fail(403,'Not authorized to use this private integration.');
 return user;
}
function plaidConfig(){
 if(!env.PLAID_CLIENT_ID||!env.PLAID_SECRET)throw fail(503,'Found connection needs approved Plaid production credentials in Vercel.');
 if(env.PLAID_ENV&&env.PLAID_ENV!=='production')throw fail(503,'Live banking requires the production Plaid environment. Sandbox data is not imported.');
}
async function plaid(path,body){
 plaidConfig();
 return request('https://production.plaid.com'+path,{method:'POST',headers:{'Content-Type':'application/json','PLAID-CLIENT-ID':env.PLAID_CLIENT_ID,'PLAID-SECRET':env.PLAID_SECRET,'Plaid-Version':'2020-09-14'},body:JSON.stringify(body)});
}
function key(){const k=Buffer.from(env.SECOND_ERA_TOKEN_ENCRYPTION_KEY||'','base64');if(k.length!==32)throw fail(503,'Configure a 32-byte base64 token encryption key on Vercel.');return k}
function seal(value){const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',key(),iv),data=Buffer.concat([c.update(value,'utf8'),c.final()]);return [iv,c.getAuthTag(),data].map(x=>x.toString('base64')).join('.')}
function unseal(value){const [iv,tag,data]=String(value).split('.').map(x=>Buffer.from(x,'base64'));const d=crypto.createDecipheriv('aes-256-gcm',key(),iv);d.setAuthTag(tag);return Buffer.concat([d.update(data),d.final()]).toString('utf8')}
function dbHeaders(){if(!env.SUPABASE_SERVICE_ROLE_KEY)throw fail(503,'Set the server-only Supabase service role key and apply beta2_integrations.sql.');return {apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'}}
async function readToken(c,user){const rows=await request(c.url+'/rest/v1/second_era_bank_tokens?owner_id=eq.'+encodeURIComponent(user.id)+'&select=encrypted_token',{headers:dbHeaders()});if(!rows.length)throw fail(409,'Connect Found first.');return unseal(rows[0].encrypted_token)}
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 try{
  if(req.method!=='POST')throw fail(405,'POST required.');
  const c=config(),user=await authenticated(req,c),body=typeof req.body==='string'?JSON.parse(req.body):req.body||{};
  if(body.action==='gemini'){
   if(!env.GEMINI_API_KEY)throw fail(503,'Set GEMINI_API_KEY in Vercel, then redeploy.');
   if(typeof body.prompt!=='string'||!body.prompt.trim()||body.prompt.length>16000)throw fail(400,'Invalid prompt.');
   const parts=[{text:body.prompt}];
   if(body.image){const m=String(body.image).match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);if(!m||m[2].length>2800000)throw fail(400,'Use a supported image below 2 MB.');parts.push({inline_data:{mime_type:m[1],data:m[2]}})}
   const model=env.GEMINI_MODEL||'gemini-3.5-flash-lite';if(!/^[a-zA-Z0-9.-]+$/.test(model))throw fail(503,'Invalid server model.');
   const result=await request('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY},body:JSON.stringify({contents:[{role:'user',parts}],generationConfig:{maxOutputTokens:1200}})});
   const text=result.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('')||'';if(!text.trim())throw fail(502,'Gemini returned no text.');return res.status(200).json({text});
  }
  if(body.action==='plaid-link'){
   plaidConfig();dbHeaders();key();
   const j=await plaid('/link/token/create',{user:{client_user_id:user.id},client_name:'Second Era Watch Co.',products:['transactions'],country_codes:['US'],language:'en',transactions:{days_requested:180},...(env.PLAID_REDIRECT_URI?{redirect_uri:env.PLAID_REDIRECT_URI}:{})});
   return res.status(200).json({link_token:j.link_token});
  }
  if(body.action==='plaid-exchange'){
   if(typeof body.public_token!=='string'||!body.public_token.startsWith('public-')||body.public_token.length>500)throw fail(400,'Invalid Link token.');
   const j=await plaid('/item/public_token/exchange',{public_token:body.public_token});
   const item=await plaid('/item/get',{access_token:j.access_token});
   const institution=await plaid('/institutions/get_by_id',{institution_id:item.item.institution_id,country_codes:['US']});
   if(!/\bfound\b/i.test(institution.institution?.name||''))throw fail(400,'Select Found as the institution. No other account was saved.');
   const r=await fetch(c.url+'/rest/v1/second_era_bank_tokens?on_conflict=owner_id',{method:'POST',headers:{...dbHeaders(),Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({owner_id:user.id,encrypted_token:seal(j.access_token),updated_at:new Date().toISOString()})});
   if(!r.ok)throw fail(502,'Could not store encrypted bank connection. Apply the integration SQL.');
   return res.status(200).json({connected:true});
  }
  if(body.action==='plaid-sync'){
   const access_token=await readToken(c,user),end=new Date(),start=new Date(end);start.setDate(start.getDate()-180);
   const date=d=>d.toISOString().slice(0,10),tx=[];let data,offset=0,total=0;
   do{data=await plaid('/transactions/get',{access_token,start_date:date(start),end_date:date(end),options:{count:500,offset}});tx.push(...data.transactions);offset+=data.transactions.length;total=data.total_transactions;if(offset<total&&!data.transactions.length)throw fail(502,'Provider returned incomplete transaction history.');if(offset>10000)throw fail(502,'Transaction history exceeds import limit; narrow the history.');}while(offset<total);
   const balances=await plaid('/accounts/get',{access_token});
   const accounts=balances.accounts.map(a=>({id:a.account_id,name:a.name,mask:a.mask,available:a.balances.available,current:a.balances.current,currency:a.balances.iso_currency_code}));
   const transactions=tx.map(t=>({id:t.transaction_id,accountId:t.account_id,name:t.merchant_name||t.name,date:t.date,amount:t.amount,pending:t.pending,pendingId:t.pending_transaction_id||null,category:t.personal_finance_category?.primary||null}));
   return res.status(200).json({accounts,transactions,updated:new Date().toISOString()});
  }
  throw fail(400,'Unknown integration action.');
 }catch(e){return res.status(e.status||500).json({error:e.status?e.message:'Integration unavailable. Check server configuration.'})}
};
