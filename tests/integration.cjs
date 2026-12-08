/* Provider calls are mocked. No real tokens, bank or AI calls. */
const assert=require('node:assert/strict');
process.env.SUPABASE_URL='https://example.supabase.co';
process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_test';
process.env.SECOND_ERA_OWNER_EMAIL='owner@example.test';
process.env.GEMINI_API_KEY='dummy-gemini';process.env.SERPAPI_API_KEY='dummy-lens';let quota=100;let lensPrice=45;let planPrice=0;
process.env.PLAID_CLIENT_ID='demo-client';process.env.PLAID_SECRET='demo-secret';
process.env.SUPABASE_SERVICE_ROLE_KEY='dummy-service';
process.env.SECOND_ERA_TOKEN_ENCRYPTION_KEY=Buffer.alloc(32,42).toString('base64');
const handler=require('../api/integrations.js');let stored='',paths=[],marketResponse=null,marketFailure=null,emptyModels=false,stageFailure=null,marketCalls=[];
const model='gemini-2.5-flash-lite',newModel='gemini-3-flash-preview',alias='gemini-flash-latest';
const ok=x=>({ok:true,json:async()=>x});
global.fetch=async(url,o={})=>{
 paths.push(url);
 if(url.includes('serpapi.com/account.json'))return ok({plan_monthly_price:planPrice,plan_searches_left:quota,searches_per_month:250});
 if(url==='https://serpapi.com/image'){assert(o.body instanceof FormData);assert(o.body.get('image').size>0);return ok({image_id:'fixture-image'})}
 if(url.includes('serpapi.com/search.json')){assert(url.includes('image_id=fixture-image'));return ok({visual_matches:[{title:'Test Mercury',link:'https://example.test/listing',thumbnail:'https://example.test/photo.jpg',source:'Example',price:{currency:'$',extracted_value:lensPrice}}]})}

 if(url.endsWith('/auth/v1/user'))return ok({id:'owner-uuid',email:'owner@example.test'});
 if(url.includes('/v1beta/models?')){assert.equal(o.headers['x-goog-api-key'],'dummy-gemini');if(emptyModels)return ok({models:[{name:'models/'+newModel,supportedGenerationMethods:['generateContent']},{name:'models/'+alias,supportedGenerationMethods:['generateContent']}]});return ok(url.includes('pageToken=')?{models:[{name:'models/'+newModel,supportedGenerationMethods:['generateContent']},{name:'models/'+alias,supportedGenerationMethods:['generateContent']}]}:{models:[{name:'models/'+model,supportedGenerationMethods:['generateContent']},{name:'models/gemini-2.5-flash',supportedGenerationMethods:['generateContent']}],nextPageToken:'next'})}
 if([model,newModel,alias,'gemini-2.5-flash'].some(id=>url.endsWith('/models/'+id+':generateContent'))){
  assert.equal(o.headers['x-goog-api-key'],'dummy-gemini');assert(!url.includes('dummy-gemini'));
  const req=JSON.parse(o.body),parts=req.contents[0].parts,search=!!req.tools;
  if(parts[0].text.startsWith('Compare the attached')){assert.equal(req.tools,undefined);return ok(marketResponse)}
  const stage=search?(parts[0].text.startsWith('Use Google Search to find')?'search':'research'):(parts[1]?'image':'text');
  marketCalls.push({url,stage});
  if(stageFailure?.stage===stage)return {ok:false,status:stageFailure.status,json:async()=>({error:stageFailure.error})};
  if(search){assert.deepEqual(req.tools,[{google_search:{}}]);assert(parts[1].inline_data);if(marketFailure)return {ok:false,status:marketFailure.status,json:async()=>({error:marketFailure.error})};return ok(marketResponse)}
  assert.equal(req.tools,undefined);
  if(stage==='image')assert.equal(parts[1].inline_data.mime_type,'image/png');
  return ok({candidates:[{content:{parts:[{text:stage==='image'?'RED':'OK'}]}}]});
 }
 if(url.includes('generativelanguage')){assert.equal(o.headers['x-goog-api-key'],'dummy-gemini');assert(!url.includes('dummy-gemini'));return ok({candidates:[{content:{parts:[{text:'OK'}]}}]})}
 if(url.endsWith('/link/token/create')){assert.deepEqual(JSON.parse(o.body).products,['transactions']);return ok({link_token:'link-test'})}
 if(url.endsWith('/item/public_token/exchange'))return ok({access_token:'access-test-secret'});
 if(url.endsWith('/item/get'))return ok({item:{institution_id:'ins_test'}});
 if(url.endsWith('/institutions/get_by_id'))return ok({institution:{name:'Found'}});
 if(url.includes('second_era_bank_tokens')&&o.method==='POST'){stored=JSON.parse(o.body).encrypted_token;assert(!stored.includes('access-test-secret'));return ok({})}
 if(url.includes('second_era_bank_tokens'))return ok([{encrypted_token:stored}]);
 if(url.endsWith('/transactions/get')){assert.equal(JSON.parse(o.body).access_token,'access-test-secret');return ok({transactions:[{transaction_id:'tx',account_id:'acct',amount:20,date:'2026-12-07',name:'Parts',pending:false}],total_transactions:1})}
 if(url.endsWith('/accounts/get'))return ok({accounts:[{account_id:'acct',name:'Expenses',mask:'1234',balances:{available:100,current:100,iso_currency_code:'USD'}}]});
 throw Error('Unexpected endpoint: '+url);
};
async function invoke(action,extra={},token='Bearer test'){let code,payload;const req={method:'POST',headers:{authorization:token},body:{action,...extra}},res={setHeader(){},status(n){code=n;return this},json(x){payload=x;return this}};await handler(req,res);return {code,payload}}
(async()=>{
 assert.equal((await invoke('gemini',{prompt:'OK'},'')).code,401);
 assert.equal((await invoke('gemini',{prompt:'OK'})).payload.text,'OK');
 const rec={model,record:{model:'Test watch'},image:'data:image/jpeg;base64,QQ=='};
 const originalGeminiKey=process.env.GEMINI_API_KEY;delete process.env.GEMINI_API_KEY;assert.equal((await invoke('market-research',rec)).code,503);
 process.env.GEMINI_API_KEY=originalGeminiKey;delete process.env.GEMINI_MARKET_FREE_ONLY;delete process.env.GEMINI_MARKET_API_KEY;
 const tiers=[{low:5,high:15,ask:12,quick:8},{low:15,high:30,ask:25,quick:18},{low:25,high:45,ask:40,quick:30},{low:45,high:70,ask:60,quick:48},{low:60,high:95,ask:80,quick:65}];
 marketResponse={candidates:[{content:{parts:[{text:JSON.stringify({comparables:[{id:1,price:999,condition:'Serviced',why:'Same model'}],tiers,summary:'Fixture'})}]}}]};
 assert.equal((await invoke('market-research',rec)).code,409);
 assert.equal((await invoke('market-models')).payload.models.length,4);
 assert.equal((await invoke('market-test',{model:'gemini-not-discovered'})).code,404);
 const verified=await invoke('market-test',{model});assert.equal(verified.code,200);assert.equal(verified.payload.verificationVersion,3);assert.equal(verified.payload.lens,true);
 rec.verification=verified.payload.verification;
 const market=await invoke('market-research',rec);assert.equal(market.code,200);assert.equal(market.payload.comparables[0].price,45);assert.equal(market.payload.comparables[0].sources[0].url,'https://example.test/listing');assert.equal(market.payload.comparables[0].thumbnail,'https://example.test/photo.jpg');assert.equal(market.payload.tiers[3].ask,60);
 assert.equal((await invoke('market-research',{...rec,model:newModel})).code,409);
 const count=()=>paths.filter(x=>x==='https://serpapi.com/image').length;
 const before=count();quota=0;assert.equal((await invoke('market-research',rec)).code,409);assert.equal(count(),before);
 quota=100;planPrice=25;assert.equal((await invoke('market-research',rec)).code,409);assert.equal(count(),before);planPrice=0;
 lensPrice=0;assert.equal((await invoke('market-research',rec)).code,422);lensPrice=45;
 marketResponse={candidates:[{content:{parts:[{text:JSON.stringify({comparables:[{id:999}],tiers})}]}}]};assert.equal((await invoke('market-research',rec)).code,422);
 assert(!marketCalls.some(x=>x.stage==='search'||x.stage==='research'));
 console.log('PASS: Lens photo upload, source price preserved, no grounding, quota and paid plan blocked, invalid match rejection');
 assert.equal((await invoke('plaid-link')).payload.link_token,'link-test');
 assert.deepEqual((await invoke('plaid-exchange',{public_token:'public-test'})).payload,{connected:true});
 const sync=await invoke('plaid-sync');assert.equal(sync.code,200);assert.equal(sync.payload.accounts[0].available,100);assert.equal(sync.payload.transactions[0].amount,20);assert(!JSON.stringify(sync.payload).includes('access-test-secret'));
 assert.equal((await invoke('transfer')).code,400);assert(!paths.some(x=>x.includes('/transfer/')));
 console.log('PASS: authenticated Gemini server proxy, transactions-only Plaid, encrypted access token, read-only bank fetch, denied transfer action');
})().catch(e=>{console.error(e);process.exitCode=1})
