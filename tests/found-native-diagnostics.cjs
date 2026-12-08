const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const handler=require('../api/integrations');
Object.assign(process.env,{SUPABASE_URL:'https://db.invalid',SUPABASE_PUBLISHABLE_KEY:'anon',SECOND_ERA_OWNER_EMAIL:'owner@example.invalid',SUPABASE_SERVICE_ROLE_KEY:'service-secret',SECOND_ERA_TOKEN_ENCRYPTION_KEY:crypto.randomBytes(32).toString('base64'),FOUND_NATIVE_REDIRECT_URI:'https://example.invalid/api/found-native-callback'});
let failure='PGRST205',registrationCalls=0,logs=[];
const previous=console.warn;console.warn=(...x)=>logs.push(x.join(' '));
const response=(status,data)=>({ok:status<400,status,json:async()=>data});
global.fetch=async(url,opt)=>{
 const u=new URL(url);
 if(u.pathname==='/auth/v1/user')return response(200,{id:'owner',email:'owner@example.invalid'});
 if(u.pathname==='/rest/v1/second_era_found_native'){
  if(failure)return response(failure==='42501'?403:404,{code:failure,message:'DO NOT LEAK service-secret user-id raw-body'});
  return response(200,[]);
 }
 if(u.pathname==='/api/oauth/register'){
  registrationCalls++;return response(400,{error:'invalid_client_metadata',error_description:'DO NOT LEAK token secret'});
 }
 throw Error('unexpected request');
};
async function call(){
 let status,body;const res={setHeader(){},status(x){status=x;return this},json(x){body=x;return this}};
 await handler({method:'POST',headers:{authorization:'Bearer user-secret'},body:{action:'found-native-start'}},res);
 return {status,body};
}
(async()=>{
 let r=await call();assert.equal(r.status,502);assert.match(r.body.error,/PGRST205.*repair.sql/);assert.equal(registrationCalls,0);
 failure='42501';r=await call();assert.match(r.body.error,/42501.*SUPABASE_SERVICE_ROLE_KEY/);
 failure='PGRST204';r=await call();assert.match(r.body.error,/PGRST204.*repair.sql/);
 failure='unexpected-secret';r=await call();assert.match(r.body.error,/UNKNOWN/);
 failure='';r=await call();assert.equal(registrationCalls,1);assert.match(r.body.error,/HTTP 400 · invalid_client_metadata/);
 const combined=JSON.stringify({r,logs});for(const x of ['service-secret','user-secret','DO NOT LEAK','unexpected-secret','token secret'])assert(!combined.includes(x));
 console.log('PASS: actual integration POST handler reproduces HTTP 502 before OAuth; missing schema, permission, unknown code and registration rejection distinguished; sanitized logs contain no credentials or raw provider data');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{console.warn=previous});
