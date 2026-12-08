/* Signed Plaid webhook; no browser credentials or bank write capabilities. */
const crypto=require('node:crypto');
const {config,plaid,tokenRow,cloudBankSync,webhookUrl}=require('./integrations.js').bankInternals;
const deny=()=>Object.assign(Error('Invalid webhook'),{status:401});
async function rawBody(req){
 const chunks=[];let n=0;for await(const chunk of req){const b=Buffer.from(chunk);n+=b.length;if(n>65536)throw Object.assign(Error('Too large'),{status:413});chunks.push(b)}
 return Buffer.concat(chunks);
}
async function verify(raw,token){
 if(typeof token!=='string'||token.length>8192)throw deny();
 const parts=token.split('.');if(parts.length!==3||parts.some(p=>!/^[A-Za-z0-9_-]+$/.test(p)))throw deny();
 let h,p;try{h=JSON.parse(Buffer.from(parts[0],'base64url'));p=JSON.parse(Buffer.from(parts[1],'base64url'))}catch{throw deny()}
 const now=Date.now()/1000;if(h.alg!=='ES256'||typeof h.kid!=='string'||h.kid.length>256||!Number.isFinite(p.iat)||now-p.iat>300||p.iat-now>30)throw deny();
 const {key}=await plaid('/webhook_verification_key/get',{key_id:h.kid});
 if(!key||key.kid!==h.kid||key.alg!=='ES256'||key.kty!=='EC'||key.crv!=='P-256'||(key.expired_at!=null&&key.expired_at<=now))throw deny();
 const sig=Buffer.from(parts[2],'base64url');if(sig.length!==64||!crypto.verify('sha256',Buffer.from(parts[0]+'.'+parts[1]),{key:crypto.createPublicKey({key,format:'jwk'}),dsaEncoding:'ieee-p1363'},sig))throw deny();
 if(typeof p.request_body_sha256!=='string'||!/^[a-f0-9]{64}$/.test(p.request_body_sha256)||!crypto.timingSafeEqual(Buffer.from(p.request_body_sha256,'hex'),crypto.createHash('sha256').update(raw).digest()))throw deny();
 return JSON.parse(raw.toString('utf8'));
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 try{
  if(req.method!=='POST')return res.status(405).json({error:'POST required'});
  if(!webhookUrl())return res.status(503).json({error:'Webhook not configured'});
  const event=await verify(await rawBody(req),req.headers['plaid-verification']);
  if(event.webhook_type!=='TRANSACTIONS'||!['INITIAL_UPDATE','HISTORICAL_UPDATE','DEFAULT_UPDATE','TRANSACTIONS_REMOVED','SYNC_UPDATES_AVAILABLE'].includes(event.webhook_code))return res.status(200).json({ok:true});
  if(typeof event.item_id!=='string'||!event.item_id||event.item_id.length>300||event.environment&&event.environment!=='production')throw deny();
  const c=config(),row=await tokenRow(c,'item_id=eq.'+encodeURIComponent(event.item_id));
  if(!row||row.webhook_url!==webhookUrl())return res.status(200).json({ok:true});
  await cloudBankSync(c,row,{background:true});return res.status(200).json({ok:true});
 }catch(e){return res.status(e.status===401?401:e.status===413?413:503).json({error:'Webhook not processed'})}
};
module.exports.config={api:{bodyParser:false}};
module.exports.verify=verify;
