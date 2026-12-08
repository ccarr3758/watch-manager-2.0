const {config,nativeFound}=require('./integrations.js').bankInternals;
const {callbackUrl}=require('../lib/found-native.js');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
 if(req.method!=='GET')return res.status(405).end();
 let target;try{target=new URL('/',callbackUrl())}catch{return res.status(503).end('Direct Found setup incomplete.')}
 try{
  const query=new URL(req.url,'https://localhost').searchParams;
  await nativeFound.callback(config(),query);target.searchParams.set('found_native','connected');
 }catch(e){console.warn('[found-direct]',JSON.stringify({stage:'OAuth callback',status:Number.isInteger(e.status)?e.status:500}));target.searchParams.set('found_native','failed')}
 res.setHeader('Location',target.href);return res.status(303).end();
};
