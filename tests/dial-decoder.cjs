const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const {runInNewContext}=require('node:vm');
const {join}=require('node:path');
const html=readFileSync(join(__dirname,'../public/index.html'),'utf8');
const code=html.slice(html.indexOf('    function decodeCode(raw)'),html.indexOf('    function renderAll()'));
const decode=runInNewContext(code+'\ndecodeCode');
const plain=v=>JSON.parse(JSON.stringify(v));
for(const [raw,ref,caliber,year] of [
 ['4114 3269','4114','M32',1969],['41143269','4114','M32',1969],
 ['80150 6972','80150','M69',1972],['801506972','80150','M69',1972],
 ['4114 10481','4114','M104',1981],['411410481','4114','M104',1981],
 ['2526110481','25261','M104',1981],['25261 104 81','25261','M104',1981],
 ['26550 02572','26550','M25',1972],['0012 3269','0012','M32',1969]]) {
 assert.deepEqual(plain(decode(raw)[0]),{modelRef:ref,caliber,year},raw);
}
assert.equal(decode('801506972').length,2);
assert.equal(decode('411410481').length,2);
assert.equal(decode('80150 6972').length,1);
for(const raw of ['','1234567','12345678901','4114x3269','41140069'])assert.equal(decode(raw).length,0,raw);
assert.match(html,/decode-choice-/);
assert.match(html,/Continue without decoding/);
for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
 if(!/\bsrc=|type=["'](?:module|application\/json)/i.test(m[1]))new (require('node:vm').Script)(m[2]);
}
console.log('Dial decoder fixtures and inline script syntax passed.');
