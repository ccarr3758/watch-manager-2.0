const vm=require('node:vm'),fs=require('fs'),assert=require('node:assert/strict');
const ctx=vm.createContext({photoField:()=>'<original>',renderWmPhotos:()=>{},document:{addEventListener(){}},$:()=>({insertAdjacentHTML(){}}),Error});
const src=fs.readFileSync('public/photo-import.js','utf8').replace(/\}\)\(\);\s*$/,'globalThis.helpers={cropRect,addPhoto};})();');
vm.runInContext(src,ctx);const {cropRect,addPhoto}=ctx.helpers;
assert(ctx.photoField('found','As found').includes('Import eBay photo URL'));assert.equal(ctx.photoField('finished','Finished'),'<original>');
assert.deepEqual(Array.from(cropRect({naturalWidth:600,naturalHeight:300},[0,0,50,100])),[0,0,300,300]);
assert.deepEqual(Array.from(cropRect({naturalWidth:600,naturalHeight:300},[50,0,100,100])),[300,0,300,300]);
assert.throws(()=>cropRect({naturalWidth:600,naturalHeight:300},[50,0,40,100]));
const target={finished:'original'};addPhoto(target,'first');addPhoto(target,'second');assert.equal(target.found,'first');assert.equal(target.finished,'original');assert.equal(target.extra_found[0],'second');for(let i=0;i<4;i++)addPhoto(target,'extra');assert.throws(()=>addPhoto(target,'overflow'));console.log('PASS client crop geometry, existing photo preservation, intake control and max count');
