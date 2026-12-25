// Audit: EVERY photo-add place must offer Library (no capture attr),
// not camera-only. iOS Safari forces camera when an input carries
// capture, so each capture input needs a separate library sibling.
const fs = require('fs');
const path = require('path');
const pub = f => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8');
let fails = 0, total = 0;
const eq = (name, got, want) => { total++; const ok = JSON.stringify(got) === JSON.stringify(want); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ` got=${JSON.stringify(got)} want=${JSON.stringify(want)}`)); if (!ok) fails++; };
const has = (name, text, re) => eq(name, re.test(text), true);
const hasNot = (name, text, re) => eq(name, re.test(text), false);

// Scan every file input in public/ and classify.
const files = fs.readdirSync(path.join(__dirname, '..', 'public')).filter(f => /\.(html|js)$/.test(f));
const inputs = [];
for (const f of files) {
  const text = pub(f);
  for (const m of text.matchAll(/<input[^>]*type=["']file["'][^>]*>/g)) inputs.push({ f, tag: m[0] });
}
eq('file inputs found across public/', inputs.length >= 8, true);
for (const { f, tag } of inputs) {
  hasNot(`${f}: no capture+multiple combo`, tag, /capture[^>]*multiple|multiple[^>]*capture/);
  if (/capture=/.test(tag)) {
    // Camera inputs must be image-only and paired with a library input
    // (multiple, no capture) in the same file.
    has(`${f}: camera input is image-only`, tag, /accept="image\/\*"/);
    const siblings = inputs.filter(x => x.f === f && /accept="image\/\*"/.test(x.tag) && !/capture=/.test(x.tag));
    eq(`${f}: camera input has library sibling`, siblings.length > 0, true);
  }
}
// Non-photo uploads stay capture-free (library/files chooser).
hasNot('backup JSON import has no capture', pub('index.html').match(/<input[^>]*importJsonInput[^>]*>/)[0], /capture=/);
hasNot('manual PDF upload has no capture', pub('index.html').match(/<input[^>]*seManualUpload[^>]*>/)[0], /capture=/);
hasNot('bench-record scan upload has no capture', pub('watch-trace.js').match(/<input[^>]*traceFiles[^>]*>/)[0], /capture=/);

// Parts: explicit Take + Library, storage-backed, refs resolved.
const parts = pub('parts.js');
has('parts Take photo button', parts, /data-part-pick="camera">Take photo<\/button>/);
has('parts Library button', parts, /data-part-pick="library">Library<\/button>/);
has('parts camera input capture, no multiple', parts, /capture="environment" aria-label="Take reference photo" data-part-photo data-photo-source="camera"/);
has('parts library input multiple, no capture', parts, /accept="image\/\*" multiple aria-label="Choose reference photos from library" data-part-photo data-photo-source="library"/);
hasNot('parts no label-wrapped native picker', parts, /<label class="b2-drop part-drop"/);
has('parts upload to Supabase Storage', parts, /SecondEraPhoto\.storePhoto\(img,'part'\)/);
has('parts pick clicks matching input synchronously', parts, /data-part-pick[\s\S]{0,200}input\.value='';input\.click\(\)/);
has('parts change resets input value', parts, /const files=\[\.\.\.\(e\.target\.files\|\|\[\]\)\];e\.target\.value='';load\(files\)/);
has('parts thumbs resolve storage refs', parts, /SecondEraPhoto\.resolve\(p\)/);
has('parts list resolves storage refs', parts, /SecondEraPhoto\.resolve\(p\.photos\?\.\[0\]/);

// Photo import (eBay URL / paste): detail attach stores in Storage.
const imp = pub('photo-import.js');
has('photo-import detail attach stores in Storage', imp, /storePhoto\(image,'watch-'\+c\.id\+'-found-import'\)/);
has('photo-import rechecks scope after upload', imp, /storePhoto[\s\S]{0,120}if\(!scopeValid\(c\)\)return/);

// storePhoto unit: upload -> ref, failure -> data URL, passthrough.
(async () => {
  const Photo = require('../public/photo-storage.js');
  const dataUrl = 'data:image/jpeg;base64,' + Buffer.from('fakejpegbytes').toString('base64');
  const uploads = [];
  Photo._setUser(() => 'user-1');
  Photo._setClient(() => ({ storage: { from: bucket => ({ upload: async (p, blob, opts) => { uploads.push({ bucket, p, type: blob.type, opts }); return { error: null }; } }) } }));
  const ref = await Photo.storePhoto(dataUrl, 'part');
  has('storePhoto returns storage ref', ref, /^storage:\/\/second-era-watch-photos\/user-1\/part-[0-9a-f]+\.jpg$/);
  eq('storePhoto uploads to watch-photos bucket', uploads[0].bucket, 'second-era-watch-photos');
  eq('storePhoto upload is jpeg blob', uploads[0].type, 'image/jpeg');
  eq('storePhoto dedupes identical photo to same path', await Photo.storePhoto(dataUrl, 'part'), ref);
  Photo._setClient(() => ({ storage: { from: () => ({ upload: async () => ({ error: new Error('nope') }) }) } }));
  eq('storePhoto falls back to data URL on upload error', await Photo.storePhoto(dataUrl, 'part'), dataUrl);
  Photo._setClient(() => null);
  eq('storePhoto falls back with no client', await Photo.storePhoto(dataUrl, 'part'), dataUrl);
  eq('storePhoto passes refs through', await Photo.storePhoto(ref, 'part'), ref);
  eq('storePhoto passes https through', await Photo.storePhoto('https://x/y.jpg', 'part'), 'https://x/y.jpg');
  eq('storePhoto passes empty through', await Photo.storePhoto('', 'part'), '');
  Photo._setClient(null); Photo._setUser(null);

  console.log(fails ? `${fails} FAILURES (${total})` : `ALL PASS (${total})`);
  process.exit(fails ? 1 : 0);
})();
