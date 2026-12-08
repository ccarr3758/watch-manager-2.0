/* Provider calls are mocked. No real tokens, bank or AI calls. */
const assert=require('node:assert/strict');
process.env.SUPABASE_URL='https://example.supabase.co';
process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_test';
process.env.SECOND_ERA_OWNER_EMAIL='owner@example.test';
process.env.GEMINI_API_KEY='dummy-gemini';
process.env.PLAID_CLIENT_ID='demo-client';process.env.PLAID_SECRET='demo-secret';
process.env.SUPABASE_SERVICE_ROLE_KEY='dummy-service';
process.env.SECOND_ERA_TOKEN_ENCRYPTION_KEY=Buffer.alloc(32,42).toString('base64');
const handler=require('../api/integrations.js');let stored='',paths=[],marketResponse=null;
const ok=x=>({ok:true,json:async()=>x});
global.fetch=async(url,o={})=>{
 paths.push(url);
 if(url.endsWith('/auth/v1/user'))return ok({id:'owner-uuid',email:'owner@example.test'});
 if(url.includes('gemini-2.5-flash-lite:generateContent')&&JSON.parse(o.body).tools?.some(t=>t.google_search)){const req=JSON.parse(o.body);assert.deepEqual(req.tools,[{google_search:{}}]);assert(req.contents[0].parts[1].inline_data);return ok(marketResponse)}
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
 const rec={record:{model:'Test watch'},image:'data:image/jpeg;base64,QQ=='};
 const originalGeminiKey=process.env.GEMINI_API_KEY;delete process.env.GEMINI_API_KEY;assert.equal((await invoke('market-research',rec)).code,503);
 process.env.GEMINI_API_KEY=originalGeminiKey;delete process.env.GEMINI_MARKET_FREE_ONLY;delete process.env.GEMINI_MARKET_API_KEY;
 const tiers=[{low:5,high:15,ask:12,quick:8},{low:15,high:30,ask:25,quick:18},{low:25,high:45,ask:40,quick:30},{low:45,high:70,ask:60,quick:48},{low:60,high:95,ask:80,quick:65}];
 const data={comparables:[{title:'Test Mercury',price:45,status:'sold',condition:'Serviced',marketplace:'Example',why:'Same model'}],tiers,summary:'Illustrative fixture'};
 marketResponse={candidates:[{content:{parts:[{text:JSON.stringify(data)}]}}]};assert.equal((await invoke('market-research',rec)).code,422);
 marketResponse.candidates[0].groundingMetadata={webSearchQueries:['test watch sold'],groundingChunks:[{web:{title:'Test Mercury',uri:'https://example.test/listing'}}],groundingSupports:[{segment:{text:'Test Mercury sold for $45'},groundingChunkIndices:[0]}]};
 const market=await invoke('market-research',rec);assert.equal(market.code,200);assert.equal(market.payload.tiers[3].ask,60);assert.equal(market.payload.comparables[0].verified,false);assert.equal(market.payload.comparables[0].sources[0].url,'https://example.test/listing');
 marketResponse.candidates[0].groundingMetadata.groundingSupports[0].segment.text='Test Mercury for $999';assert.equal((await invoke('market-research',rec)).code,422);
 console.log('PASS: shared Gemini key, fixed free-tier model, original photo, search grounding, rejection of unsupported comparable price');
 assert.equal((await invoke('plaid-link')).payload.link_token,'link-test');
 assert.deepEqual((await invoke('plaid-exchange',{public_token:'public-test'})).payload,{connected:true});
 const sync=await invoke('plaid-sync');assert.equal(sync.code,200);assert.equal(sync.payload.accounts[0].available,100);assert.equal(sync.payload.transactions[0].amount,20);assert(!JSON.stringify(sync.payload).includes('access-test-secret'));
 assert.equal((await invoke('transfer')).code,400);assert(!paths.some(x=>x.includes('/transfer/')));
 console.log('PASS: authenticated Gemini server proxy, transactions-only Plaid, encrypted access token, read-only bank fetch, denied transfer action');
})().catch(e=>{console.error(e);process.exitCode=1})
