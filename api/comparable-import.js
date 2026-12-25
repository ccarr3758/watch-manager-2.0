/* Owner-only bounded public listing metadata importer. No paid API or login bypass. */
const LIMIT=2*1024*1024;
const fail=(status,message)=>Object.assign(Error(message),{status});
function listingURL(raw){
 let u;try{u=new URL(raw)}catch{throw fail(400,'Paste a public product listing URL.')}
 if(u.protocol!=='https:'||u.username||u.password||u.port)throw fail(400,'Use a public HTTPS product link.');
 const h=u.hostname,p=u.pathname;
 let marketplace;
 if(['www.ebay.com','ebay.com'].includes(h)&&/^\/itm\/(?:[^/]+\/)?\d{9,15}\/?$/.test(p))marketplace='eBay';
 else if(['www.mercari.com','mercari.com'].includes(h)&&/^\/us\/item\/m\d+\/?$/.test(p))marketplace='Mercari';
 else if(['www.vinted.com','vinted.com'].includes(h)&&/^\/items\/\d+(?:-[^/]+)?\/?$/.test(p))marketplace='Vinted';
 else if(['www.facebook.com','facebook.com','m.facebook.com'].includes(h)&&/^\/marketplace\/item\/\d+\/?$/.test(p))marketplace='Facebook Marketplace';
 else throw fail(400,'Automatic import supports direct US eBay, Mercari, Vinted and Facebook item links. You can still save any public HTTPS comparable manually.');
 u.search='';u.hash='';return {url:u.href,marketplace};
}
function decode(s){return String(s??'').replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi,(m,k)=>{const n=k[0]==='#'?(k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1))):null;return n!==null&&n>0&&n<=0x10ffff?String.fromCodePoint(n):({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '})[k.toLowerCase()]??m})}
const str=(v,max=300)=>typeof v==='string'?decode(v).trim().slice(0,max):'';
function attrs(tag){const out={};for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))out[m[1].toLowerCase()]=m[2]??m[3]??m[4];return out}
function extract(html,source){
 const meta={};for(const match of html.matchAll(/<meta\b[^>]*>/gi)){const a=attrs(match[0]);const k=(a.property||a.name||a.itemprop||'').toLowerCase();if(k&&a.content&&!meta[k])meta[k]=decode(a.content)}
 const products=[];function walk(v,depth=0){if(!v||typeof v!=='object'||depth>16)return;if(Array.isArray(v)){v.forEach(x=>walk(x,depth+1));return}if([v['@type']].flat().some(t=>t==='Product'||t==='https://schema.org/Product'))products.push(v);for(const x of Object.values(v))walk(x,depth+1)}
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){if((attrs(m[1]).type||'').toLowerCase()!=='application/ld+json')continue;try{walk(JSON.parse(m[2]))}catch{}}
 const product=products.length===1?products[0]:null;
 const offers=[product?.offers].flat().filter(x=>x&&typeof x==='object');const offer=offers.length===1?offers[0]:{};
 const rawTitle=str(product?.name||meta['og:title']);const title=/^(?:log in|login|sign in|access denied|just a moment|facebook|mercari|vinted|ebay)$/i.test(rawTitle)?'':rawTitle;
 const currency=str(offer.priceCurrency||meta['product:price:currency']||meta['og:price:currency'],12).toUpperCase();
 const raw=meta['product:sold_price']??offer.price??meta['product:price:amount']??meta['og:price:amount'];
 const p=typeof raw==='number'||typeof raw==='string'&&/^\d+(?:\.\d{1,2})?$/.test(raw.trim())?Number(raw):NaN;
 const availability=str(offer.availability||meta['product:availability']).split('/').pop().toLowerCase();
 // OutOfStock and ended listings are NOT evidence of completed sales.
 const explicitStatus=str(meta['product:status']||meta['listing:status']).toLowerCase();
 const status=explicitStatus==='sold'?'sold':availability==='instock'||availability==='limitedavailability'?'active':'unknown';
 const condition=str(offer.itemCondition||product?.itemCondition||meta['product:condition']).split('/').pop().replace(/Condition$/,'');
 let image=product?.image||meta['og:image'];if(Array.isArray(image))image=image[0];if(image&&typeof image==='object')image=image.url||image.contentUrl;
 let thumbnail='';try{const u=new URL(image);if(u.protocol==='https:'&&!u.username&&!u.password&&!u.port)thumbnail=u.href.slice(0,2048)}catch{}
 // Require product evidence to avoid importing unrelated/login-page metadata.
 const evidence=!!product||!!(meta['product:price:amount']||meta['og:price:amount']);
 const bestOffer=/best offer accepted/i.test(rawTitle+' '+str(meta['og:description'],2000));
 return {...source,title:evidence?title:'',price:evidence&&!bestOffer&&currency==='USD'&&Number.isFinite(p)&&p>0?p:null,currency:currency||'',condition:evidence?condition:'',thumbnail:evidence?thumbnail:'',status:evidence?status:'unknown'};
}
async function download(raw){
 const source=listingURL(raw);
 const r=await fetch(source.url,{redirect:'error',signal:AbortSignal.timeout(10000),headers:{Accept:'text/html,application/xhtml+xml'}});
 if(!r.ok)throw fail(502,'Marketplace did not return a public listing. Enter missing information manually.');
 if(!/^(text\/html|application\/xhtml\+xml)(;|$)/i.test(r.headers.get('content-type')||''))throw fail(415,'This link did not return a product page.');
 if(Number(r.headers.get('content-length'))>LIMIT)throw fail(413,'Listing page is too large for automatic import. Enter details manually.');
 const reader=r.body?.getReader();if(!reader)throw fail(502,'Empty listing response.');
 let size=0,parts=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMIT){await reader.cancel();throw fail(413,'Listing page too large. Enter details manually.')}parts.push(Buffer.from(value))}}finally{reader.releaseLock()}
 return extract(Buffer.concat(parts).toString('utf8'),source);
}
async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 try{
  if(req.method!=='POST')throw fail(405,'Use POST.');
  const {SUPABASE_URL:url,SUPABASE_PUBLISHABLE_KEY:key,SECOND_ERA_OWNER_EMAIL:owner}=process.env;
  if(!url||!key||!owner)throw fail(503,'Existing private Supabase settings are required.');
  const token=String(req.headers.authorization||'');if(!token.startsWith('Bearer '))throw fail(401,'Sign in first.');
  const auth=await fetch(url.replace(/\/$/,'')+'/auth/v1/user',{headers:{apikey:key,Authorization:token},redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!auth.ok)throw fail(401,'Sign in again.');
  const user=await auth.json();if(!user.id||String(user.email||'').toLowerCase()!==owner.toLowerCase())throw fail(403,'Not authorized.');
  let body=req.body;if(typeof body==='string'){if(body.length>4096)throw fail(400,'URL too long.');try{body=JSON.parse(body)}catch{throw fail(400,'Invalid request.')}}
  if(typeof body?.url!=='string'||body.url.length>2048)throw fail(400,'Paste a product URL.');
  res.status(200).json(await download(body.url));
 }catch(e){res.status(e.status||502).json({error:e.status?e.message:'Automatic import unavailable. Keep the link and enter missing information manually.'})}
}
module.exports=handler;module.exports.listingURL=listingURL;module.exports.extract=extract;module.exports.download=download;
