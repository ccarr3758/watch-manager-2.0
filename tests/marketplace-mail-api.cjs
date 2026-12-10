const assert=require('node:assert/strict'),crypto=require('node:crypto');
Object.assign(process.env,{SUPABASE_URL:'https://supabase.test',SUPABASE_PUBLISHABLE_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'service',SECOND_ERA_OWNER_EMAIL:'owner@example.test',SECOND_ERA_TOKEN_ENCRYPTION_KEY:Buffer.alloc(32,1).toString('base64'),MARKETPLACE_MAIL_REDIRECT_URI:'https://app.test/api/marketplace-mail',MARKETPLACE_GMAIL_CLIENT_ID:'id',MARKETPLACE_GMAIL_CLIENT_SECRET:'secret',MARKETPLACE_OUTLOOK_CLIENT_ID:'mid',MARKETPLACE_OUTLOOK_CLIENT_SECRET:'msecret'});
const handler=require('../api/marketplace-mail.js');let row=null,workspace={revision:0,payload:{orders:[],watches:[],ledger:[],bankBalance:0}},calls=[],refresh='refresh-secret',fault=null;
const response=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
global.fetch=async(url,opt={})=>{
 const u=new URL(url),method=opt.method||'GET';calls.push([u.origin,u.pathname,method]);
 if(u.pathname==='/auth/v1/user')return opt.headers.Authorization==='Bearer good'?response({id:'owner',email:'owner@example.test'}):response({},403);
 if(u.pathname.endsWith('second_era_marketplace_mail')){
  if(method==='POST'){row={...row,...JSON.parse(opt.body)};return response([row])}
  const matches=row&&['owner_id','pending_nonce','encrypted_token'].every(k=>!u.searchParams.has(k)||u.searchParams.get(k)==='eq.'+row[k]);
  if(method==='PATCH'){if(!matches)return response([]);row={...row,...JSON.parse(opt.body)};return response([row])}
  return response(matches?[row]:[]);
 }
 if(u.pathname.endsWith('second_era_workspaces')){
  if(method==='PATCH'){if(u.searchParams.get('revision')!=='eq.'+workspace.revision)return response([]);workspace=JSON.parse(opt.body);return response([workspace])}
  return response([workspace])
 }
 if(u.origin==='https://oauth2.googleapis.com'||u.origin==='https://login.microsoftonline.com'){
  assert.equal(method,'POST');if(opt.body.get('grant_type')==='refresh_token'&&fault==='expired')return response({error:'invalid_grant',error_description:'private-secret'},400);return response({access_token:'access-secret',refresh_token:refresh})
 }
 if(u.origin==='https://gmail.googleapis.com'){
  if(fault==='permission')return response({error:{message:'private-secret'}},403);if(fault==='rate')return response({},429);assert.equal(method,'GET');assert.equal(opt.headers.Authorization,'Bearer access-secret');
  if(u.pathname.endsWith('/messages'))return response({messages:[{id:'msg'}]});
  return response({id:'msg',internalDate:String(Date.now()),payload:{mimeType:'text/plain',body:{data:Buffer.from('Marketplace\nItem: Timex\nOrder number: 12345\nItem price: $50.00\nExpected payout: $45.00').toString('base64url')},headers:[{name:'From',value:'notice@facebookmail.com'},{name:'Subject',value:'Marketplace: You sold an item'}]}})
 }
 if(u.origin==='https://graph.microsoft.com'){assert.equal(method,'GET');return response({value:[{id:'outlook-msg',internetMessageId:'<msg@example.test>',from:{emailAddress:{address:'notice@facebookmail.com'}},subject:'Marketplace: New offer',receivedDateTime:new Date().toISOString(),body:{content:'Marketplace\nItem: Timex'}}]})}
 throw Error('Unexpected request '+url)
};
async function call(body,opts={}){
 const req={method:opts.method||'POST',url:opts.url||'/api/marketplace-mail',headers:{authorization:opts.auth||'Bearer good',cookie:opts.cookie||''},body};
 const result={code:200,headers:{},body:null},res={setHeader(k,v){result.headers[k]=v},status(n){result.code=n;return this},json(x){result.body=x;return this},end(){return this}};
 await handler(req,res);return result
}
(async()=>{
 assert.equal((await call({action:'status'},{auth:'Bearer bad'})).code,409);
 for(const provider of ['gmail','outlook']){
  const start=await call({action:'start',provider});assert.equal(start.code,200);
  const url=new URL(start.body.url),nonce=url.searchParams.get('state');assert(url.searchParams.get('code_challenge'));assert(!url.searchParams.get('scope').includes('ReadWrite'));assert(!JSON.stringify(row).includes('refresh-secret'));
  const cb={method:'GET',url:'/api/marketplace-mail?state='+nonce+'&code=sample'};
  assert((await call(null,cb)).headers.Location.endsWith('failed'));const cookie=start.headers['Set-Cookie'].split(';')[0];
  assert((await call(null,{...cb,cookie})).headers.Location.endsWith('connected'));assert(!JSON.stringify(row).includes('refresh-secret'));
  assert((await call(null,{...cb,cookie})).headers.Location.endsWith('failed'));assert((await call({action:'status'})).body.connected);
  if(provider==='gmail'){
   const before=row.encrypted_token;
   for(const [kind,code] of [['expired','MAIL_RECONNECT_REQUIRED'],['permission','MAIL_PERMISSION'],['rate','MAIL_RATE_LIMIT']]){
    fault=kind;const failed=await call({action:'sync',days:7});assert.equal(failed.body.code,code);assert(!JSON.stringify(failed.body).includes('private-secret'));assert.equal(row.encrypted_token,before);assert((await call({action:'status'})).body.connected);
   }
   fault=null;refresh='rotated-secret';
  }
  const sync=await call({action:'sync',days:7});assert.equal(sync.code,200);assert.equal(sync.body.added,1);assert.equal((await call({action:'sync',days:7})).body.added,0);assert.equal(workspace.payload.orders.length,0);
  assert.equal((await call({action:'sync',auto:true})).body.checked,false);assert.equal((await call({action:'disconnect'})).body.connected,false);
 }
 assert.equal(workspace.payload.marketplaceMail.events.length,2);assert.equal(workspace.payload.bankBalance,0);
 console.log('PASS mocked Gmail + Outlook OAuth, CSRF/replay, encrypted refresh token, read-only fetch, workspace revision, dedup, disconnect');
})().catch(e=>{console.error(e);process.exitCode=1});
