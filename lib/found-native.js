/* Direct Found MCP OAuth client. No AI, no transfer tools, and no Plaid charges.
 * Live provider data stays separate from the existing reconciliation history
 * until Found's authenticated financial schema and ID mapping are verified. */
const crypto=require('node:crypto');
const ROOT='https://my.found.com',MCP=ROOT+'/api/mcp',SCOPE='mcp_access';
const err=(status,message)=>Object.assign(new Error(message),{status});
const random=()=>crypto.randomBytes(32).toString('base64url');
const digest=s=>crypto.createHash('sha256').update(s).digest('base64url');
const allowedTools=new Set(['list_businesses','list_accounts','list_transactions']);
const safeText=(v,n=160)=>typeof v==='string'?v.slice(0,n):'';
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
function callbackUrl(){
 const source=process.env.FOUND_NATIVE_REDIRECT_URI||process.env.PLAID_WEBHOOK_URL?.replace(/\/api\/found-webhook$/,'/api/found-native-callback');
 let u;try{u=new URL(source)}catch{}
 if(!u||u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/api/found-native-callback')throw err(503,'Set FOUND_NATIVE_REDIRECT_URI to your HTTPS production /api/found-native-callback URL.');
 return u.href;
}
async function providerFetch(url,options={}){
 if(new URL(url).origin!==ROOT)throw err(502,'Unexpected Found endpoint.');
 return fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(20000)});
}
async function oauth(path,body){
 const form=path==='register'?JSON.stringify(body):new URLSearchParams(body).toString();
 const r=await providerFetch(ROOT+'/api/oauth/'+path,{method:'POST',headers:{'Content-Type':path==='register'?'application/json':'application/x-www-form-urlencoded',Accept:'application/json'},body:form});
 const j=await r.json().catch(()=>({}));
 if(!r.ok){
  const known=['invalid_client_metadata','invalid_redirect_uri','invalid_client','invalid_grant','invalid_request','invalid_scope','unauthorized_client','unsupported_grant_type','access_denied','server_error','temporarily_unavailable'];
  const code=known.includes(j.error)?j.error:'unknown_error';
  // Map known provider errors to fixed descriptions, never echo arbitrary text.
  const description=code==='invalid_client_metadata'?'Found rejected client metadata; check the HTTPS callback and registration configuration.':code==='invalid_redirect_uri'?'Found rejected the callback URL.':code==='invalid_grant'?'The authorization code expired or was already used. Reconnect.':code==='invalid_scope'?'Found rejected the requested read-only scope.':code==='unauthorized_client'||code==='invalid_client'?'Found rejected this client or its permissions.':'Retry or check Found service availability.';
  console.warn('[found-direct]',JSON.stringify({stage:path==='register'?'OAuth registration':'OAuth token exchange',status:r.status,code}));
  throw err(502,'Found '+(path==='register'?'client registration':'authorization')+' rejected (HTTP '+r.status+' · '+code+'). '+description);
 }
 return j;
}
function toolsResult(result){
 if(result?.isError)throw err(502,'Found could not complete the read-only request.');
 if(result?.structuredContent!==undefined)return result.structuredContent;
 const chunks=(result?.content||[]).filter(x=>x.type==='text').map(x=>x.text);
 if(chunks.length===1){try{return JSON.parse(chunks[0])}catch{}}
 throw err(502,'Found returned an unrecognized structured response. No financial data was changed.');
}
function parseRpc(text,type,id){
 if(type.includes('text/event-stream')){
  for(const block of text.split(/\r?\n\r?\n/)){
   const data=block.split(/\r?\n/).filter(x=>x.startsWith('data:')).map(x=>x.slice(5).trimStart()).join('\n');
   if(!data)continue;try{const j=JSON.parse(data);if(j.id===id)return j}catch{}
  }
  throw err(502,'Found returned no completed MCP response.');
 }
 try{const x=JSON.parse(text);if(x.id!==id)throw Error();return x}catch{throw err(502,'Found returned an invalid MCP response.')}
}
async function mcp(access){
 let seq=0,session='',version='2025-03-26';
 async function rpc(method,params,notification=false){
  const id=notification?undefined:++seq;
  const headers={Authorization:'Bearer '+access,Accept:'application/json, text/event-stream','Content-Type':'application/json','MCP-Protocol-Version':version};
  if(session)headers['Mcp-Session-Id']=session;
  const r=await providerFetch(MCP,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',method,params,...(notification?{}:{id})})});
  if(r.status===401||r.status===403)throw err(401,'Found authorization expired or was revoked. Reconnect directly.');
  if(!r.ok)throw err(502,'Found MCP request failed ('+r.status+').');
  session=r.headers.get('mcp-session-id')||session;
  if(notification)return;
  const text=await r.text();if(text.length>2000000)throw err(502,'Found response exceeds the safe display limit.');
  const j=parseRpc(text,r.headers.get('content-type')||'',id);
  if(j.error||j.result===undefined)throw err(502,'Found declined the MCP request.');
  return j.result;
 }
 const init=await rpc('initialize',{protocolVersion:version,capabilities:{},clientInfo:{name:'Second Era Business Manager',version:'6.2'}});
 if(!['2024-11-05','2025-03-26','2025-06-18','2025-11-25'].includes(init.protocolVersion))throw err(502,'Found negotiated an unsupported MCP version.');
 version=init.protocolVersion;await rpc('notifications/initialized',{},true);
 const tools=[];let cursor;
 for(let i=0;i<5;i++){const x=await rpc('tools/list',cursor?{cursor}:{});if(!Array.isArray(x.tools))throw err(502,'Found tool discovery failed.');tools.push(...x.tools.filter(t=>allowedTools.has(t.name)));cursor=x.nextCursor;if(!cursor)break;}
 if(cursor)throw err(502,'Found tool discovery exceeded its limit.');
 return {tools,call:async(name,args)=>{if(!allowedTools.has(name)||!tools.some(t=>t.name===name))throw err(502,'Found read-only tool unavailable.');return toolsResult(await rpc('tools/call',{name,arguments:args}));}};
}
function argsFor(tool,business,start,end){
 if(!tool||!allowedTools.has(tool.name))throw err(502,'Found read-only tool unavailable.');
 const root=tool.inputSchema||{},missing=[],shape=[];
 const safeName=k=>typeof k==='string'&&/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(k)?k:'[unrecognized field]';
 const businessTool=['list_accounts','list_transactions'].includes(tool.name);
 function resolve(field,depth=0){
  if(depth>5||!isObj(field))return {};
  if(typeof field.$ref==='string'&&/^#\/(?:\$defs|definitions)\/[a-zA-Z0-9_-]+$/.test(field.$ref)){
   const [,group,key]=field.$ref.split('/');return resolve(root[group]?.[key],depth+1);
  }
  const branches=field.anyOf||field.oneOf;
  if(Array.isArray(branches)){const nonNull=branches.filter(x=>x.type!=='null');if(nonNull.length===1)return {...field,...resolve(nonNull[0],depth+1)};}
  if(Array.isArray(field.type)){const types=field.type.filter(x=>x!=='null');if(types.length===1)return {...field,type:types[0]};}
  return field;
 }
 function build(schema,path='',depth=0){
  if(depth>4)return Object.create(null);
  const args=Object.create(null),props=schema.properties||{},required=Array.isArray(schema.required)?schema.required:[];
  for(const [key,raw] of Object.entries(props)){
   if(['__proto__','constructor','prototype'].includes(key))continue;
   const field=resolve(raw),k=key.replace(/[_-]/g,'').toLowerCase(),desc=typeof field.description==='string'?field.description:'';
   const label=(path?path+'.':'')+safeName(key),type=['string','integer','number','boolean','object','array','null'].includes(field.type)?field.type:'unspecified';
   if(shape.length<40)shape.push(label+':'+type+(required.includes(key)?'*':''));
   const businessField=businessTool&&(['businessid','businessuuid','businessidentifier','businesspublicid','businessguid','businesskey','business','businessslug','businessreference','businessref','businessuid','businessaccountid'].includes(k)||
    (['id','uuid','identifier','publicid','uid'].includes(k)&&(!path||/business$/i.test(path)))||
    (/\b(?:id|uuid|identifier)\b/i.test(desc)&&/\bbusiness\b/i.test(desc)&&!/\b(?:account|pocket|transaction|user) (?:id|uuid|identifier)\b/i.test(desc)));
   let value;
   if(businessField&&business&&(field.type==='string'||!field.type))value=business;
   else if(businessField&&business&&['integer','number'].includes(field.type)&&/^\d+$/.test(business)&&Number.isSafeInteger(Number(business))&&String(Number(business))===business)value=Number(business);
   else if(['startdate','fromdate','datefrom','start','from','startdatetime','starttime'].includes(k)&&start&&tool.name==='list_transactions')value=field.format==='date-time'?start+'T00:00:00Z':start;
   else if(['enddate','todate','dateto','end','to','enddatetime','endtime'].includes(k)&&end&&tool.name==='list_transactions')value=field.format==='date-time'?end+'T23:59:59Z':end;
   else if(field.type==='object'&&isObj(field.properties)&&(required.includes(key)||['business','filter','filters','input','params','request'].includes(k))){
    const nested=build(field,label,depth+1);if(Object.keys(nested).length||required.includes(key))value=nested;
   }else if(required.includes(key)&&['string','boolean','number','integer'].includes(field.type)&&typeof field.default===({integer:'number'}[field.type]||field.type))value=field.default;
   if(value!==undefined&&(!Array.isArray(field.enum)||field.enum.includes(value))&&(field.const===undefined||field.const===value))args[key]=value;
  }
  for(const key of required)if(!Object.hasOwn(args,key))missing.push((path?path+'.':'')+safeName(key));
  return args;
 }
 const args=build(resolve(root));
 if(missing.length){
  const fields=missing.slice(0,12);
  console.warn('[found-direct]',JSON.stringify({stage:'tool parameters',tool:tool.name,missing:fields,schema:shape}));
  throw err(502,'Found requires unsupported parameter(s) for '+tool.name+': '+fields.join(', ')+'. Schema: '+shape.join(', '));
 }
 return JSON.parse(JSON.stringify(args));
}
function rowsOf(value,keys){
 if(Array.isArray(value))return value;
 if(isObj(value)){
  for(const k of keys)if(Array.isArray(value[k]))return value[k];
  if(isObj(value.data))return rowsOf(value.data,keys);
  if(Array.isArray(value.data))return value.data;
 }
 throw err(502,'Found returned an unrecognized list. No financial data was changed.');
}
function businesses(value){
 const rows=rowsOf(value,['businesses','items','results']);
 if(rows.length>100)throw err(502,'Too many Found businesses.');
 const result=rows.map(x=>({id:safeText(x.business_id||x.businessId||x.id||x.uuid,200),name:safeText(x.name||x.business_name||x.businessName||x.display_name)||'Business',role:safeText(x.role,50)}));
 if(result.some(x=>!x.id)||new Set(result.map(x=>x.id)).size!==result.length)throw err(502,'Found business identification was not recognized.');
 return result;
}
// Only known display fields. Never return bank account/routing numbers, OAuth
// credentials, raw provider payloads or transaction notes to the browser/workspace.
const displays=new Set(['name','accountname','pocketname','displayname','type','accounttype','pockettype','currency','currencycode','isocurrencycode','available','current','balance','availablebalance','currentbalance','totalbalance','availablebalancedollars','currentbalancedollars','balancedollars','availablebalancecents','currentbalancecents','balancecents','amount','amountcents','amountdollars','date','createdat','postedat','transactiondate','status','pending','merchant','merchantname','counterparty','counterpartyname','description','direction','method','category','transactiontype','value','unit','units','formatted','display','cashbalance','totalavailablebalance','totalcurrentbalance','totalavailablebalancecents','totalavailablebalancedollars','availablefunds','availablefundscents','availablefundsdollars','availabletospend','balanceavailable','balancecurrent','totalbalancecents','totalbalancedollars','balanceamount','amountincents','amountinusd']);
const norm=k=>k.replace(/[^a-z0-9]/gi,'').toLowerCase();
function sanitize(row,depth=0){
 if(!isObj(row)||depth>2)return {};
 const out={};for(const [key,v] of Object.entries(row)){
  const k=norm(key);if(!displays.has(k)&&k!=='balances')continue;
  if(isObj(v)){const x=sanitize(v,depth+1);if(Object.keys(x).length)out[key]=x;}
  else if(typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean'||v===null)out[key]=v;
  else if(typeof v==='string')out[key]=v.slice(0,180).replace(/\b\d{9,}\b/g,'[redacted]');
 }
 return out;
}
function readRows(value,keys,limit){
 const rows=rowsOf(value,keys);
 if(rows.length>limit)throw err(502,'Found returned more records than can be safely displayed.');
 return rows.map(sanitizeRow);
}
function sanitizeRow(row){const x=sanitize(row);if(!Object.keys(x).length)throw err(502,'Found returned fields not recognized for safe display.');return x}
function bankActions(deps){
 const {request,dbHeaders,seal,unseal}=deps,table='/rest/v1/second_era_found_native';
 const endpoint=(c,query)=>c.url+table+'?'+query;
 const owner=id=>'owner_id=eq.'+encodeURIComponent(id);
 async function get(c,query){const rows=await request(endpoint(c,query),{headers:dbHeaders()});return rows.length===1?rows[0]:null}
 async function put(c,id,body){await request(endpoint(c,'on_conflict=owner_id'),{method:'POST',headers:{...dbHeaders(),Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify({owner_id:id,...body})});}
 async function patch(c,query,body){const rows=await request(endpoint(c,query),{method:'PATCH',headers:{...dbHeaders(),Prefer:'return=representation'},body:JSON.stringify(body)});if(rows.length!==1)throw err(409,'Found connection changed. Reopen Accounts and retry.');return rows[0]}
 const storedAccess=row=>{if(!row?.connection)throw err(409,'Connect directly to Found first.');const x=JSON.parse(unseal(row.connection));if(x.expires&&Date.now()>=x.expires)throw err(401,'Found authorization expired. Reconnect directly.');return x.access};
 async function writeSnapshot(c,id,expected,change){
  const url=c.url+'/rest/v1/second_era_workspaces?'+owner(id);
  for(let i=0;i<5;i++){
   const current=await get(c,owner(id));if(!current||current.connection!==expected.connection||current.business_id!==expected.business_id)throw err(409,'Found connection changed. Retry.');
   const rows=await request(url+'&select=revision,payload',{headers:dbHeaders()});if(rows.length!==1)throw err(409,'Private workspace unavailable.');
   const row=rows[0],previous=row.payload.nativeFound||{};
   if(change.checked&&previous.checked&&Date.parse(previous.checked)>Date.parse(change.checked))return previous;
   const value={...previous,...change};
   const result=await request(url+'&revision=eq.'+row.revision,{method:'PATCH',headers:{...dbHeaders(),Prefer:'return=representation'},body:JSON.stringify({revision:Number(row.revision)+1,payload:{...row.payload,nativeFound:value}})});
   if(result.length===1)return value;
  }throw err(409,'Workspace busy. Retry the Found check.');
 }
 async function action(c,user,body){
  const q=owner(user.id),row=await get(c,q);
  if(body.action==='found-native-start'){
   const redirect=callbackUrl(),state=random(),verifier=random();
   const previous=row?.connection?JSON.parse(unseal(row.connection)):null;
   const client=previous?.client&&previous.redirect===redirect?{client_id:previous.client}:await oauth('register',{client_name:'Second Era Business Manager',redirect_uris:[redirect],grant_types:['authorization_code'],response_types:['code'],token_endpoint_auth_method:'none',scope:SCOPE});
   if(!client.client_id||typeof client.client_id!=='string'||client.client_id.length>600||client.token_endpoint_auth_method&&client.token_endpoint_auth_method!=='none')throw err(502,'Found did not register a compatible public OAuth client.');
   await put(c,user.id,{state_hash:digest(state),pending:seal(JSON.stringify({client:client.client_id,verifier,redirect,expires:Date.now()+600000}))});
   const url=new URL(ROOT+'/api/oauth/authorize');url.search=new URLSearchParams({client_id:client.client_id,redirect_uri:redirect,response_type:'code',scope:SCOPE,state,code_challenge:digest(verifier),code_challenge_method:'S256',resource:MCP}).toString();
   return {url:url.href};
  }
  if(body.action==='found-native-status')return {connected:!!row?.connection,businessId:row?.business_id||null};
  if(body.action==='found-native-businesses'){
   const client=await mcp(storedAccess(row));return {businesses:businesses(await client.call('list_businesses',argsFor(client.tools.find(t=>t.name==='list_businesses'))))};
  }
  if(body.action==='found-native-select'){
   const client=await mcp(storedAccess(row)),list=businesses(await client.call('list_businesses',argsFor(client.tools.find(t=>t.name==='list_businesses')))),chosen=list.find(x=>x.id===body.businessId);
   if(!chosen)throw err(400,'Choose a business returned by Found.');
   const selected=await patch(c,q+'&connection=eq.'+encodeURIComponent(row.connection),{business_id:chosen.id});
   await writeSnapshot(c,user.id,selected,{businessName:chosen.name,accounts:[],transactions:[],summary:null,checked:null,transactionChecked:null,transactionWarning:'',auto:true,autoPaused:false});return {selected:true};
  }
  if(body.action==='found-native-auto'){
   if(!row?.connection||!row.business_id)throw err(409,'Connect and choose a Found business first.');
   await writeSnapshot(c,user.id,row,{auto:body.enabled===true,autoPaused:body.enabled!==true});return {ok:true};
  }
  if(body.action==='found-native-sync'){
   const access=storedAccess(row);if(!row.business_id)throw err(409,'Choose your Found business first.');
   if(body.auto===true){
    const rows=await request(c.url+'/rest/v1/second_era_workspaces?'+q+'&select=payload',{headers:dbHeaders()});
    const cached=rows[0]?.payload?.nativeFound;
    if(cached?.autoPaused===true||Date.now()-Date.parse(cached?.checked||'')<60000)return {skipped:true};
   }
   const checked=new Date().toISOString(),client=await mcp(access),end=checked.slice(0,10),start=new Date(Date.parse(checked)-30*86400000).toISOString().slice(0,10);
   let summary=null;
   try{
    const list=rowsOf(await client.call('list_businesses',argsFor(client.tools.find(t=>t.name==='list_businesses'))),['businesses','items','results']);
    const chosen=list.find(b=>(b.business_id||b.businessId||b.id||b.uuid)===row.business_id);
    if(chosen)summary=sanitize(chosen);
   }catch{} // Pocket balances remain independently usable.
   const acct=await client.call('list_accounts',argsFor(client.tools.find(t=>t.name==='list_accounts'),row.business_id));
   const accounts=readRows(acct,['accounts','pockets','items','results'],100);
   await writeSnapshot(c,user.id,row,{checked,accounts,summary,transactionWarning:'Reading transactions…'});
   try{
    const tool=client.tools.find(t=>t.name==='list_transactions'),args=argsFor(tool,row.business_id,start,end);
    let tx=await client.call('list_transactions',args),transactions=readRows(tx,['transactions','items','results'],1000),period='Last 30 days requested';
    // Found documents a default history interval. If explicit filters return zero,
    // try its default once, only if dates can be omitted entirely.
    if(!transactions.length){
     let defaults;try{defaults=argsFor(tool,row.business_id)}catch{}
     if(defaults&&JSON.stringify(defaults)!==JSON.stringify(args)){
      tx=await client.call('list_transactions',defaults);transactions=readRows(tx,['transactions','items','results'],1000);period='Found default transaction range';
     }
    }
    const warning=transactions.length?'':'Found returned no transactions; payout and expense reconciliation remain on Plaid.';
    console.info('[found-direct]',JSON.stringify({stage:'transaction retrieval',count:transactions.length,range:period}));
    await writeSnapshot(c,user.id,row,{checked,accounts,transactions,transactionChecked:checked,period,transactionWarning:warning});return {checked,...(warning?{warning}: {})};

   }catch(e){
    console.warn('[found-direct]',JSON.stringify({stage:'transaction retrieval failed',status:Number.isInteger(e?.status)?e.status:502}));
    await writeSnapshot(c,user.id,row,{checked,accounts,transactionWarning:'Live balance received. Transactions could not be read; previous transaction view retained.'});
    return {checked,warning:'Live balance received; transactions unavailable.'};
   }
  }
  throw err(400,'Unknown direct Found action.');
 }
 async function callback(c,query){
  const state=query.get('state')||'',code=query.get('code')||'';
  if(!/^[A-Za-z0-9_-]{43}$/.test(state)||!code||code.length>4000)throw err(400,'Found sign-in was not completed.');
  const hash=digest(state),row=await get(c,'state_hash=eq.'+hash);
  if(!row?.pending)throw err(400,'Found sign-in request expired.');
  const pending=JSON.parse(unseal(row.pending));
  if(Date.now()>pending.expires||pending.redirect!==callbackUrl())throw err(400,'Found sign-in request expired.');
  // Consume once before exchanging the authorization code.
  await patch(c,owner(row.owner_id)+'&state_hash=eq.'+hash,{state_hash:null,pending:null});
  const token=await oauth('token',{grant_type:'authorization_code',client_id:pending.client,code,redirect_uri:pending.redirect,code_verifier:pending.verifier,resource:MCP});
  if(typeof token.access_token!=='string'||!token.access_token||token.access_token.length>12000||String(token.token_type||'').toLowerCase()!=='bearer')throw err(502,'Found returned an invalid authorization result.');
  const connection=seal(JSON.stringify({access:token.access_token,client:pending.client,redirect:pending.redirect,expires:Number.isFinite(token.expires_in)&&token.expires_in>0?Date.now()+token.expires_in*1000:null}));
  await patch(c,owner(row.owner_id)+'&state_hash=is.null&pending=is.null&connection='+(row.connection?'eq.'+encodeURIComponent(row.connection):'is.null'),{connection,business_id:null});
 }
 return {action,callback};
}
module.exports={bankActions,argsFor,businesses,readRows,sanitize,parseRpc,toolsResult,callbackUrl,mcp};
