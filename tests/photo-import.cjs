const assert=require('node:assert/strict');
const handler=require('../api/photo-import.js');
const {imageURL}=handler;
const url='https://i.ebayimg.com/images/g/abc_~-/s-l1600.jpg';
assert.equal(imageURL(url),url);
for(const bad of ['http://i.ebayimg.com/images/a.jpg','https://i.ebayimg.com.evil.com/images/a.jpg','https://i.ebayimg.com@127.0.0.1/images/a.jpg','https://i.ebayimg.com/images/a.svg','https://i.ebayimg.com/images/a.jpg?x=1','https://localhost/images/a.jpg','https://i.ebayimg.com:444/images/a.jpg','https://www.ebay.com/itm/1'])assert.throws(()=>imageURL(bad));
Object.assign(process.env,{SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'anon',SECOND_ERA_OWNER_EMAIL:'owner@example.com'});
let mode='ok',requests=[];
global.fetch=async (u,o)=>{requests.push([u,o]);if(u.includes('/auth/v1/user'))return new Response(JSON.stringify({id:'owner',email:mode==='other'?'other@example.com':'owner@example.com'}),{status:200});
 if(mode==='redirect')throw Error('redirect');
 if(mode==='large')return new Response(new Uint8Array(3*1024*1024+1),{headers:{'content-type':'image/jpeg'}});
 return new Response(mode==='invalid'?Buffer.from('html'):Buffer.from([255,216,255,224,0]),{headers:{'content-type':'image/jpeg'}})};
async function call(body,token='Bearer owner',method='POST'){const out={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(x){this.body=x;return this},send(x){this.body=x;return this}};await handler({method,headers:{authorization:token},body},out);return out}
(async()=>{let a=await call({url});assert.equal(a.code,200);assert.equal(a.headers['Cache-Control'],'no-store');assert.equal(a.headers['Content-Type'],'image/jpeg');assert.equal(requests[1][1].redirect,'error');assert(!requests[1][1].headers.Authorization);
 assert.equal((await call({url},'')).code,401);assert.equal((await call({url},'Bearer owner','GET')).code,405);
 mode='other';assert.equal((await call({url})).code,403);mode='ok';assert.equal((await call({url:'https://evil.com/images/a.jpg'})).code,400);
 mode='invalid';assert.equal((await call({url})).code,415);mode='large';assert.equal((await call({url})).code,413);mode='redirect';assert.equal((await call({url})).code,502);
 console.log('Photo import endpoint tests passed')})().catch(e=>{console.error(e);process.exitCode=1});
