const crypto=require('node:crypto');
const model=require('../public/marketplace-mail-model.js');
const hash=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
const decode=s=>Buffer.from(s||'','base64url').toString('utf8');
const text=s=>String(s||'').replace(/<\/?(?:br|p|div|tr|li|h[1-6]|table)\b[^>]*>/gi,'\n').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/\r/g,'').split('\n').map(x=>x.trim().replace(/\s+/g,' ')).filter(Boolean).join('\n');
const field=(s,labels)=>{const m=s.match(new RegExp('(?:^|\\n)(?:'+labels+')\\s*[:#]\\s*([^\\n]+)','i'));return m?.[1]?.trim().slice(0,180)||''};
const amount=(s,labels)=>{const v=field(s,labels);return /^\$\s*\d[\d,]*\.\d{2}(?:\s*USD)?$/i.test(v)?Number(v.replace(/[^\d.]/g,'')):null};
function parse({id,subject,from,body,date,verified=false}){
 const domain=String(from).match(/@([a-z0-9.-]+)(?:>|\s|$)/i)?.[1]?.toLowerCase();
 if(!['facebookmail.com','facebook.com','meta.com'].includes(domain))return null;
 const s=text(body).slice(0,24000),sub=String(subject||'').slice(0,300);
 if(!/marketplace/i.test(sub+' '+s.slice(0,3000)))return null;
 // Only subject signals classify financial events; body may contain unrelated boilerplate.
 const type=/refund/i.test(sub)?'refund':/cancel/i.test(sub)?'cancel':/delivered/i.test(sub)?'delivered':/shipped|shipment confirmation/i.test(sub)?'shipped':/payout|payment sent/i.test(sub)?'payout':/new offer|made an offer|offer received/i.test(sub)?'offer':/you sold|item sold|order confirmed|new order|you have a sale/i.test(sub)?'sale':'unknown';
 const ref=field(s,'order(?:\\s+(?:id|number|#))?|receipt(?:\\s+(?:id|number))?');
 const orderRef=/^[a-z0-9][a-z0-9_-]{3,79}$/i.test(ref)?ref:'';
 const title=field(s,'item(?: name| title)?|listing(?: title)?|product(?: name)?');
 const gross=amount(s,'item price|sale price|seller gross|gross proceeds');
 const net=amount(s,'expected payout|net proceeds|seller payout|you receive|payout amount');
 const soldDate=field(s,'sale date|order date|sold on');const explicitDate=/^\d{4}-\d{2}-\d{2}$/.test(soldDate)&&!Number.isNaN(Date.parse(soldDate));
 return {id:hash(id),subject:sub,type,orderRef,title,gross,net,date:explicitDate?soldDate:date,explicitDate:!!explicitDate,verified:!!verified};
}
function gmailBody(p){if(!p)return '';const parts=p.parts||[];const plain=parts.find(x=>x.mimeType==='text/plain');if(plain?.body?.data)return decode(plain.body.data);if(p.body?.data&&/^text\/(plain|html)$/.test(p.mimeType))return decode(p.body.data);return parts.map(gmailBody).filter(Boolean).join('\n')}
function gmailEvent(m){const headers=m.payload?.headers||[],h=k=>headers.find(x=>x.name.toLowerCase()===k)?.value||'';const date=new Date(Number(m.internalDate));if(!Number.isFinite(+date))return null;
 // Gmail's trusted receiver authentication header must indicate aligned DMARC before auto financial actions.
 const auth=h('authentication-results');const verified=/^mx\.google\.com;/i.test(auth)&&/dmarc=pass\b[^;\n]*header\.from=(?:facebookmail\.com|facebook\.com|meta\.com)(?:\s|;|$)/i.test(auth);
 return parse({id:'gmail:'+m.id,subject:h('subject'),from:h('from'),body:gmailBody(m.payload),date:date.toISOString().slice(0,10),verified});
}
function outlookEvent(m){const date=new Date(m.receivedDateTime);if(!Number.isFinite(+date))return null;return parse({id:'outlook:'+(m.internetMessageId||m.id),subject:m.subject,from:m.from?.emailAddress?.address,body:m.body?.content||m.bodyPreview,date:date.toISOString().slice(0,10),verified:false})}
module.exports={parse,gmailEvent,outlookEvent,hash,model};
