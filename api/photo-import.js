/* Owner-authenticated, bounded eBay image proxy. Never follows redirects. */
const LIMIT=3*1024*1024;
const fail=(status,message)=>Object.assign(Error(message),{status});
function imageURL(raw){
 let u;try{u=new URL(raw)}catch{throw fail(400,'Paste a direct eBay image URL.')}
 if(u.protocol!=='https:'||u.hostname!=='i.ebayimg.com'||u.port||u.username||u.password||u.hash||u.search||!/^\/images\/[a-zA-Z0-9_~./-]+\.(?:jpg|jpeg|png|webp)$/i.test(u.pathname)||u.pathname.includes('..'))throw fail(400,'Use a direct HTTPS i.ebayimg.com photograph URL (not an item page).');
 return u.href;
}
function validImage(type,b){
 return type==='image/jpeg'&&b.length>3&&b[0]===255&&b[1]===216&&b[2]===255 ||
 type==='image/png'&&b.length>8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ||
 type==='image/webp'&&b.length>12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';
}
async function download(url){
 const r=await fetch(imageURL(url),{redirect:'error',signal:AbortSignal.timeout(12000),headers:{Accept:'image/jpeg,image/png,image/webp'}});
 if(!r.ok)throw fail(502,'eBay could not provide this image. Copy a fresh image URL or upload a file.');
 const type=(r.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
 if(!['image/jpeg','image/png','image/webp'].includes(type))throw fail(415,'The URL did not return a supported photograph.');
 if(Number(r.headers.get('content-length'))>LIMIT)throw fail(413,'Image exceeds 3 MB. Use a smaller eBay photo or file upload.');
 const reader=r.body?.getReader();if(!reader)throw fail(502,'Empty image response.');
 let size=0,parts=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMIT){await reader.cancel();throw fail(413,'Image exceeds 3 MB. Use a smaller eBay photo or file upload.')}parts.push(Buffer.from(value));}}finally{reader.releaseLock()}
 const bytes=Buffer.concat(parts);if(!validImage(type,bytes))throw fail(415,'Invalid image data.');
 return {type,bytes};
}
async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 try{
  if(req.method!=='POST')throw fail(405,'Use POST.');
  const {SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:key,SECOND_ERA_OWNER_EMAIL:owner}=process.env;
  if(!url||!key||!owner)throw fail(503,'Configure existing private Supabase settings.');
  const token=String(req.headers.authorization||'');if(!token.startsWith('Bearer '))throw fail(401,'Sign in first.');
  const auth=await fetch(url.replace(/\/$/,'')+'/auth/v1/user',{headers:{apikey:key,Authorization:token},redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!auth.ok)throw fail(401,'Sign in again.');
  const user=await auth.json();if(!user.id||String(user.email||'').toLowerCase()!==owner.toLowerCase())throw fail(403,'Not authorized.');
  let body=req.body;if(typeof body==='string'){if(body.length>4096)throw fail(400,'URL too long.');try{body=JSON.parse(body)}catch{throw fail(400,'Invalid request.')}}
  if(typeof body?.url!=='string'||body.url.length>2048)throw fail(400,'Paste a direct eBay image URL.');
  const {type,bytes}=await download(body.url);res.setHeader('Content-Type',type);res.status(200).send(bytes);
 }catch(e){res.status(e.status||502).json({error:e.status?e.message:'Image import failed. Check the URL or retry.'})}
}
module.exports=handler;module.exports.imageURL=imageURL;module.exports.download=download;
