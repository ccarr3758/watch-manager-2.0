const assert=require('node:assert/strict'),crypto=require('node:crypto');
const native=require('../lib/found-native.js');
process.env.FOUND_NATIVE_REDIRECT_URI='https://second-era.example/api/found-native-callback';
let db=null,workspace={revision:1,payload:{orders:[{id:'old',paidOut:true}],ledger:[{amount:96.35}],bankFeed:{accounts:[],transactions:[]}}},calls=[],wrongAuth=false,failTx=false,emptyFiltered=false,alwaysEmpty=false,conflict=true;
const response=(data,status=200,headers={})=>({ok:status>=200&&status<300,status,headers:new Headers({'content-type':'application/json',...headers}),json:async()=>structuredClone(data),text:async()=>JSON.stringify(data)});
const schema=(name,properties,required=[])=>({name,inputSchema:{type:'object',properties,required}});
const tools=[schema('list_businesses',{}),schema('list_accounts',{businessIdentifier:{type:'string'}},['businessIdentifier']),schema('list_transactions',{business_id:{type:'string'},start_date:{type:'string'},end_date:{type:'string'}},['business_id']),schema('send_feedback',{})];
global.fetch=async(url,opt)=>{
 const u=new URL(url);calls.push(u.pathname);assert.equal(u.origin,'https://my.found.com');assert.equal(opt.redirect,'error');
 if(u.pathname==='/api/oauth/register'){const b=JSON.parse(opt.body);assert.equal(b.token_endpoint_auth_method,'none');assert.equal(b.redirect_uris[0],process.env.FOUND_NATIVE_REDIRECT_URI);return response({client_id:'public-client',token_endpoint_auth_method:'none'});}
 if(u.pathname==='/api/oauth/token'){const b=new URLSearchParams(opt.body);assert.equal(b.get('code'),'provider-code');assert.equal(b.get('grant_type'),'authorization_code');assert.equal(b.get('code_verifier').length,43);return response({access_token:'native-secret',token_type:'Bearer',expires_in:3600});}
 assert.equal(u.pathname,'/api/mcp');assert.equal(opt.headers.Authorization,'Bearer native-secret');
 if(wrongAuth)return response({},401);
 const b=JSON.parse(opt.body);let result;
 if(b.method==='initialize')result={protocolVersion:'2025-03-26'};
 if(b.method==='notifications/initialized')return response({},202);
 if(b.method==='tools/list')result={tools};
 if(b.method==='tools/call'){
  if(b.params.name==='list_businesses')result={structuredContent:{businesses:[{id:'business-1',name:'Second Era',role:'creator'}]}};
  else if(b.params.name==='list_accounts'){assert.equal(b.params.arguments.businessIdentifier,'business-1');result={structuredContent:{accounts:[{name:'Primary',available_balance_cents:10650,account_number:'1234567891234',routing_number:'123456789'}]}};}
  else if(b.params.name==='list_transactions'){assert.equal(b.params.arguments.business_id,'business-1');if(b.params.arguments.start_date)assert.match(b.params.arguments.start_date,/^\d{4}-\d{2}-\d{2}$/);result=alwaysEmpty||emptyFiltered&&b.params.arguments.start_date?{structuredContent:{transactions:[]}}:failTx?{isError:true}:{structuredContent:{transactions:[{amount_dollars:96.35,date:'2026-12-08',merchant_name:'Meta Platforms',status:'posted',memo:'private'}]}};}
  else throw Error('unexpected tool');
 }
 return response({jsonrpc:'2.0',id:b.id,result});
};
const dep={dbHeaders:()=>({}),seal:s=>Buffer.from(s).toString('base64url'),unseal:s=>Buffer.from(s,'base64url').toString(),request:async (url,opt)=>{
 const u=new URL(url),m=opt.method||'GET',b=opt.body&&JSON.parse(opt.body);
 if(u.pathname.endsWith('second_era_found_native')){
  if(m==='POST'){db={...db,...b};return {};}
  if(m==='PATCH'){for(const [k,v] of u.searchParams){if(v==='is.null'&&db[k]!=null||v.startsWith('eq.')&&db[k]!==v.slice(3))return [];}Object.assign(db,b);return [structuredClone(db)];}
  if(!db)return [];
  for(const [k,v] of u.searchParams){if(v.startsWith('eq.')&&db[k]!==v.slice(3))return [];}return [structuredClone(db)];
 }
 if(u.pathname.endsWith('second_era_workspaces')){
  if(m==='PATCH'){
   if(conflict){conflict=false;workspace.revision++;workspace.payload.watches=[{id:'concurrent'}];return [];}
   assert.equal(u.searchParams.get('revision'),'eq.'+workspace.revision);workspace=structuredClone(b);return [workspace];
  }return [structuredClone(workspace)];
 }
 throw Error('unexpected db '+u.pathname);
}};
(async()=>{
 const c={url:'https://db.invalid'},user={id:'owner'},api=native.bankActions(dep);
 const doAction=(action,extra={})=>api.action(c,user,{action:'found-native-'+action,...extra});
 assert.equal((await doAction('status')).connected,false);
 const start=await doAction('start'),u=new URL(start.url);
 assert.equal(u.origin,'https://my.found.com');assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert(!JSON.stringify(db).includes(u.searchParams.get('state')));
 await assert.rejects(api.callback(c,new URLSearchParams({state:'x'.repeat(43),code:'provider-code'})));
 await api.callback(c,new URLSearchParams({state:u.searchParams.get('state'),code:'provider-code'}));
 await assert.rejects(api.callback(c,new URLSearchParams({state:u.searchParams.get('state'),code:'provider-code'})));
 assert.equal((await doAction('status')).connected,true);
 assert.equal((await doAction('businesses')).businesses[0].name,'Second Era');
 await assert.rejects(doAction('select',{businessId:'other-business'}));
 await doAction('select',{businessId:'business-1'});
 await doAction('sync');
 assert.equal(workspace.payload.nativeFound.accounts[0].available_balance_cents,10650);
 assert.equal(workspace.payload.nativeFound.transactions[0].amount_dollars,96.35);
 assert(!JSON.stringify(workspace).includes('123456789'));assert(!JSON.stringify(workspace).includes('native-secret'));assert(!JSON.stringify(workspace).includes('private'));
 assert.equal(workspace.payload.orders[0].paidOut,true);assert.equal(workspace.payload.ledger.length,1);assert.equal(workspace.payload.watches[0].id,'concurrent');
 assert.equal((await doAction('sync',{auto:true})).skipped,true);
 await doAction('auto',{enabled:true});assert.equal((await doAction('sync',{auto:true})).skipped,true);
 const originalConnection=db.connection;
 await doAction('auto',{enabled:false});workspace.payload.nativeFound.checked=new Date(Date.now()-120000).toISOString();assert((await doAction('sync',{auto:true})).skipped);
 await doAction('auto',{enabled:true});emptyFiltered=true;await doAction('sync',{auto:true});
 assert.equal(workspace.payload.nativeFound.period,'Found default transaction range');assert.equal(workspace.payload.nativeFound.transactions.length,1);assert.equal(db.connection,originalConnection);
 alwaysEmpty=true;assert.match((await doAction('sync')).warning,/no transactions/);assert.equal(workspace.payload.nativeFound.transactions.length,0);
 alwaysEmpty=false;emptyFiltered=false;await doAction('sync');
 failTx=true;assert.match((await doAction('sync')).warning,/transactions unavailable/i);assert.equal(workspace.payload.nativeFound.transactions.length,1);
 wrongAuth=true;await assert.rejects(doAction('sync'),/authorization expired/);
 assert.throws(()=>native.readRows({accounts:[{routing_number:'123'}]},['accounts'],100));
 assert.equal(native.parseRpc('event: message\ndata: {"jsonrpc":"2.0","id":5,"result":{}}\n\n','text/event-stream',5).id,5);
 for(const key of ['business_id','businessId','business_uuid','businessIdentifier','business','id','uuid']){
  assert.deepEqual(native.argsFor(schema('list_accounts',{[key]:{type:'string'}},[key]),'business-1'),{[key]:'business-1'});
 }
 assert.deepEqual(native.argsFor(schema('list_accounts',{reference:{type:'string',description:'ID of the business'}},['reference']),'business-1'),{reference:'business-1'});
 assert.deepEqual(native.argsFor(schema('list_accounts',{business_id:{type:'integer'}},['business_id']),'123'),{business_id:123});
 assert.deepEqual(native.argsFor(schema('list_accounts',{input:{type:'object',properties:{business:{type:'object',properties:{id:{type:'string'}},required:['id']}},required:['business']}},['input']),'business-1'),{input:{business:{id:'business-1'}}});
 assert.deepEqual(native.argsFor({name:'list_accounts',inputSchema:{type:'object',properties:{business_id:{$ref:'#/$defs/Business'}},required:['business_id'],$defs:{Business:{anyOf:[{type:'string'},{type:'null'}]}}}},'business-1'),{business_id:'business-1'});
 assert.deepEqual(native.argsFor(schema('list_transactions',{business_id:{type:'string'},start_date:{type:'string',format:'date-time'},end_date:{type:'string',format:'date-time'}},['business_id','start_date','end_date']),'business-1','2026-11-08','2026-12-08'),{business_id:'business-1',start_date:'2026-11-08T00:00:00Z',end_date:'2026-12-08T23:59:59Z'});
 const oldWarn=console.warn,logs=[];console.warn=(...x)=>logs.push(x.join(' '));
 try{assert.throws(()=>native.argsFor(schema('list_accounts',{private_field:{type:'string',description:'SECRET-description',enum:['SECRET-value']}},['private_field']),'SECRET-business'),/private_field:string/);}finally{console.warn=oldWarn;}
 assert(!logs.join('').includes('SECRET'));
 assert.throws(()=>native.argsFor(schema('list_accounts',{pocket_id:{type:'string'}},['pocket_id']),'business-1'),/pocket_id/);
 assert.throws(()=>native.argsFor(schema('list_accounts',{business_id:{type:'number'}},['business_id']),'business-1'),/business_id/);
 console.log('PASS: direct OAuth PKCE, one-time state, business selection, approved read-only MCP tools, redaction, no duplicate accounting, CAS retry, minute polling/pause and default transaction range retry, expired authorization and partial transaction failure');
})().catch(e=>{console.error(e);process.exitCode=1});
