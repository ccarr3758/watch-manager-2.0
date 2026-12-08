/* Entirely mocked server, provider and workspace: never connects to Found or production. */
const assert=require('node:assert/strict'),crypto=require('node:crypto'),{Readable}=require('node:stream');
const bank=require('../public/bank.js');
let id=0;const uuid=()=>String(++id);
const order=(id,net,platform='Facebook Marketplace')=>({id,model:id,net,gross:net,profit:net,saleDate:'2026-12-01',platform,paidOut:false});
const tx=(id,amount=-96.35,extra={})=>({id,accountId:'primary',name:'META PLATFORMS',date:'2026-12-08',amount,pending:false,...extra});
const accounts=[{id:'primary',name:'Primary',available:100,current:100},{id:'savings',name:'business Expenses',available:20,current:20},{id:'tax',name:'Taxes',available:3,current:3}];
const base=(orders,transactions=[])=>({goal:1700,bankBalance:0,orders,ledger:[],watches:[],parts:[],bankFeed:{accounts,transactions,mapping:{}}});
const snapshot=transactions=>({accounts,transactions,cutoff:'2026-06-01',updated:'2026-12-08T16:15:00.000Z',background:true});
{
 let s=base([order('one',41.20),order('two',55.15),order('other',9,'eBay')]);
 bank.merge(s,snapshot([tx('deposit')]),uuid);
 assert(s.orders[0].paidOut&&s.orders[1].paidOut&&!s.orders[2].paidOut);
 assert.equal(s.ledger.length,2);assert.equal(Math.round(s.ledger.reduce((a,l)=>a+l.amount,0)*100),9635);
 assert.deepEqual(s.bankFeed.transactions[0].matchedOrderId.split(',').sort(),['one','two']);
 bank.merge(s,snapshot([tx('deposit')]),uuid);assert.equal(s.ledger.length,2);
 bank.merge(s,snapshot([]),uuid);assert(s.bankFeed.transactions[0].reviewReason);assert.equal(s.ledger.length,2);
 assert.equal(bank.role(s.bankFeed,accounts[1]),'expenses');assert.equal(bank.role(s.bankFeed,accounts[2]),'taxes');
 s.bankFeed.mapping.savings='other';assert.equal(bank.role(s.bankFeed,accounts[1]),'other');
 s=base([order('one',41.20),order('two',55.15),order('ambiguous',96.35)]);
 bank.merge(s,snapshot([tx('deposit')]),uuid);assert(!s.orders.some(o=>o.paidOut));
 s=base([order('one',41.20),order('two',55.15)]);
 bank.merge(s,snapshot([tx('deposit'),tx('second',-41.20)]),uuid);assert(!s.orders.some(o=>o.paidOut));
 s=base([order('one',41.20),order('two',55.15)]);
 bank.merge(s,snapshot([tx('pending',-96.35,{pending:true})]),uuid);assert(!s.orders.some(o=>o.paidOut));
 bank.merge(s,snapshot([tx('posted',-96.35,{pendingId:'pending'})]),uuid);assert(s.orders.every(o=>o.paidOut));
 s=base([order('one',41.20),order('two',55.15)]);
 bank.merge(s,snapshot([tx('refund',-96.35,{name:'Facebook refund'})]),uuid);assert(!s.orders.some(o=>o.paidOut));
 s=base([],[]);bank.merge(s,snapshot([tx('x',20,{name:'Primary to business expenses'}),tx('y',-20,{name:'Primary to business expenses',accountId:'savings'})]),uuid);assert(s.bankFeed.transactions.every(t=>t.classification==='transfer'));
 console.log('PASS: unique combined $96.35, idempotence, ambiguity, competing deposits, pending/posted, refunds, transfer and pocket recognition, missing matched deposit review');
}
Object.assign(process.env,{SUPABASE_URL:'https://db.invalid',SUPABASE_PUBLISHABLE_KEY:'anon',SECOND_ERA_OWNER_EMAIL:'owner@example.invalid',SUPABASE_SERVICE_ROLE_KEY:'service',SECOND_ERA_TOKEN_ENCRYPTION_KEY:Buffer.alloc(32,7).toString('base64'),PLAID_CLIENT_ID:'client',PLAID_SECRET:'secret',PLAID_ENV:'production',PLAID_WEBHOOK_URL:'https://example.invalid/api/found-webhook'});
const integration=require('../api/integrations.js'),webhook=require('../api/found-webhook.js');
const kp=crypto.generateKeyPairSync('ec',{namedCurve:'prime256v1'}),jwk={...kp.publicKey.export({format:'jwk'}),kid:'test-key',alg:'ES256',expired_at:null};
let stored=null,workspace={revision:1,payload:base([order('one',41.20),order('two',55.15)])},paths=[],forceConflict=true,auth=true,payoutAmount=-96.35;
const ok=x=>({ok:true,json:async()=>structuredClone(x)});
global.fetch=async(url,options={})=>{
 paths.push(url);const u=new URL(url),method=options.method||'GET',b=options.body?JSON.parse(options.body):null;
 if(u.pathname==='/auth/v1/user')return ok({id:'owner-uuid',email:auth?'owner@example.invalid':'not-owner@example.invalid'});
 if(u.pathname==='/item/public_token/exchange')return ok({access_token:'access-secret'});
 if(u.pathname==='/item/get')return ok({item:{institution_id:'ins',item_id:'item-1'}});
 if(u.pathname==='/institutions/get_by_id')return ok({institution:{name:'Found'}});
 if(u.pathname==='/webhook_verification_key/get'){assert.equal(b.key_id,'test-key');return ok({key:jwk})}
 if(u.pathname==='/item/webhook/update'){assert.equal(b.webhook,process.env.PLAID_WEBHOOK_URL);return ok({item:{item_id:'item-1'}})}
 if(u.pathname==='/rest/v1/second_era_bank_tokens'){
  if(method==='POST'){stored=structuredClone(b);return ok({})}
  if(method==='PATCH'){assert.equal(u.searchParams.get('owner_id'),'eq.owner-uuid');assert.equal(u.searchParams.get('encrypted_token'),'eq.'+stored.encrypted_token);Object.assign(stored,b);return ok([stored])}
  const match=u.searchParams.get('item_id');return ok(stored&&(!match||match==='eq.'+stored.item_id)?[stored]:[]);
 }
 if(u.pathname==='/transactions/get'){assert.equal(b.access_token,'access-secret');return ok({transactions:[{transaction_id:'deposit',account_id:'primary',name:'META PLATFORMS',amount:payoutAmount,date:'2026-12-08',pending:false}],total_transactions:1})}
 if(u.pathname==='/accounts/get')return ok({accounts:[{account_id:'primary',name:'Primary',balances:{available:96.35,current:96.35,iso_currency_code:'USD'}}]});
 if(u.pathname==='/rest/v1/second_era_workspaces'){
  assert.equal(u.searchParams.get('owner_id'),'eq.owner-uuid');
  if(method==='PATCH'){
   if(forceConflict){forceConflict=false;workspace.revision++;workspace.payload.watches.push({id:'concurrent',model:'Concurrently saved watch'});return ok([])}
   assert.equal(u.searchParams.get('revision'),'eq.'+workspace.revision);workspace={revision:b.revision,payload:b.payload};return ok([workspace]);
  }
  return ok([workspace]);
 }
 throw Error('Unexpected API '+u.pathname);
};
function sign(raw,iat=Math.floor(Date.now()/1000)){
 const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url'),input=enc({alg:'ES256',kid:'test-key'})+'.'+enc({iat,request_body_sha256:crypto.createHash('sha256').update(raw).digest('hex')});
 return input+'.'+crypto.sign('sha256',Buffer.from(input),{key:kp.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
}
async function invoke(handler,req){let code,payload;await handler(req,{setHeader(){},status(v){code=v;return this},json(v){payload=v;return this}});return {code,payload}}
function call(action,extra={}){return invoke(integration,{method:'POST',headers:{authorization:'Bearer mock-session'},body:{action,...extra}})}
function hook(raw,token){const req=Readable.from([raw]);req.method='POST';req.headers={'plaid-verification':token};return invoke(webhook,req)}
(async()=>{
 assert.equal((await call('plaid-exchange',{public_token:'public-test'})).code,200);assert(!stored.encrypted_token.includes('access-secret'));
 auth=false;assert.equal((await call('plaid-cloud-sync')).code,403);auth=true;
 const first=await call('plaid-cloud-sync');assert.equal(first.code,200);assert.equal(first.payload.background,true);
 assert.equal(stored.item_id,'item-1');assert.equal(stored.webhook_url,process.env.PLAID_WEBHOOK_URL);
 assert.equal(workspace.payload.watches[0].id,'concurrent');assert.equal(workspace.payload.ledger.length,2);assert(workspace.payload.orders.every(o=>o.paidOut));
 const before=paths.filter(p=>p.endsWith('/transactions/get')).length;const cached=await call('plaid-cloud-sync',{auto:true});assert.equal(cached.payload.checked,false);assert.equal(paths.filter(p=>p.endsWith('/transactions/get')).length,before);
 const raw=Buffer.from(JSON.stringify({webhook_type:'TRANSACTIONS',webhook_code:'DEFAULT_UPDATE',item_id:'item-1',environment:'production'}));
 const signed=sign(raw);assert.equal((await hook(Buffer.concat([raw,Buffer.from(' ')]),signed)).code,401);
 assert.equal((await hook(raw,sign(raw,Math.floor(Date.now()/1000)-301))).code,401);
 assert.equal((await hook(raw,'invalid')).code,401);
 assert.equal((await hook(raw,signed)).code,200);assert.equal(workspace.payload.ledger.length,2);
 assert.equal((await hook(raw,signed)).code,200);assert.equal(workspace.payload.ledger.length,2);
 const wrong=Buffer.from(JSON.stringify({webhook_type:'TRANSACTIONS',webhook_code:'DEFAULT_UPDATE',item_id:'not-linked'}));
 assert.equal((await hook(wrong,sign(wrong))).code,200);assert.equal(workspace.payload.ledger.length,2);
 assert(!paths.some(p=>/\/accounts\/balance\/get|\/transactions\/refresh|\/transfer\//.test(p)));
 console.log('PASS: authenticated initial sync, signed webhook, tamper/expiry rejection, unrelated item ignored, concurrent workspace edit retained, duplicate notification safe, no paid refresh/write endpoints');
})().catch(e=>{console.error(e);process.exitCode=1});
