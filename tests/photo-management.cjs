const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const beta=fs.readFileSync(path.join(__dirname,'../public/beta2.js'),'utf8');
const c=vm.createContext({assert});
for(const name of ['removePhotoAt','makePrimaryPhoto'])vm.runInContext(html.match(new RegExp('function '+name+'\\([^\\n]+'))[0],c);
vm.runInContext(`
for(const key of ['found','movement','finished']){
const p={[key]:'old',['extra_'+key]:['cropped','third'],['original_'+key]:'backup',other:'keep'};
assert(makePrimaryPhoto(p,key,1));assert.equal(p[key],'cropped');assert.deepEqual(p['extra_'+key],['old','third']);assert.equal(p['original_'+key],undefined);
assert(removePhotoAt(p,key,1));assert.equal(p[key],'cropped');assert.deepEqual(p['extra_'+key],['third']);
assert(removePhotoAt(p,key,0));assert.equal(p[key],'third');assert(removePhotoAt(p,key,0));assert.equal(p[key],'');assert.equal(p.other,'keep');
assert(!removePhotoAt(p,key,0));assert(!removePhotoAt(p,key,-1));assert(!makePrimaryPhoto(p,key,0));
}
assert(!removePhotoAt({},'invalid',0)); assert(!removePhotoAt({found:'x'},'found',NaN));
`,c);
assert(beta.includes('data-photo-remove'));assert(beta.includes('data-photo-primary'));assert(html.includes('Photo changes pending. Click Save Changes to sync.'));
console.log('PASS primary promotion, selective deletion, last image removal, all categories, invalid indices, and staged controls');
