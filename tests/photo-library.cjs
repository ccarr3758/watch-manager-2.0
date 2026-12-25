// Photo library regression (Issue #23 / Hub 66, GPT GO WITH CHANGES):
// separate camera (capture, no multiple) and library (multiple, no capture)
// hidden inputs behind custom buttons; shared single+lot handler; append,
// cancel no-change, value reset, content dedupe, invalid retains valid;
// AI once per new primary, secondary no AI, replace/remove-primary re-ID.
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const beta2 = fs.readFileSync(path.join(__dirname, '..', 'public', 'beta2.js'), 'utf8');

let fails = 0, total = 0;
const eq = (name, got, want) => {
  total++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ` got=${JSON.stringify(got)} want=${JSON.stringify(want)}`));
  if (!ok) fails++;
};
const has = (name, text, re) => eq(name, re.test(text), true);
const hasNot = (name, text, re) => eq(name, re.test(text), false);

// --- Markup: extract photoField and render it ---
const grab = (text, start, end) => {
  const a = text.indexOf(start), b = text.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error('extract failed: ' + start);
  return text.slice(a, b);
};
const fieldCode = grab(html, 'function photoField(key,label){', 'function costSummary()');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const button = (action, label, primary = false) => '<button type="button" class="flow-btn ' + (primary ? 'primary' : 'secondary') + '" data-action="' + action + '">' + esc(label) + '</button>';
const renderField = photos => new Function('flow', 'esc', 'button', fieldCode + ';return photoField("found","As-found photo");')({ kind: 'intake', d: { photos } }, esc, button);

const empty = renderField({ found: '' });
const inputs = empty.match(/<input[^>]*data-photo="found"[^>]*>/g) || [];
eq('exactly two photo inputs (camera + library)', inputs.length, 2);
const camera = inputs.find(t => t.includes('data-photo-source="camera"')) || '';
const library = inputs.find(t => t.includes('data-photo-source="library"')) || '';
has('camera input capture=environment', camera, /capture="environment"/);
hasNot('camera input has NO multiple', camera, /\bmultiple\b/);
has('library input multiple', library, /\bmultiple\b/);
hasNot('library input has NO capture (iOS library access)', library, /capture=/);
has('camera input accept image', camera, /accept="image\/\*"/);
has('library input accept image', library, /accept="image\/\*"/);
eq('both inputs hidden (no visible native control)', inputs.every(t => /\bhidden\b/.test(t)), true);
has('custom Take photo button', empty, /<button type="button"[^>]*data-photo-pick="camera"[^>]*>Take photo<\/button>/);
has('custom Library button', empty, /<button type="button"[^>]*data-photo-pick="library"[^>]*>Library<\/button>/);
hasNot('no label-wrapped native picker', empty, /<label[^>]*b2-drop/);

const withExtras = renderField({ found: 'data:primary', extra_found: ['data:extra1'] });
has('extra photo offers Make primary', withExtras, /data-action="make-primary-found-1"/);
has('extra photo offers Remove', withExtras, /data-action="remove-one-found-1"/);
has('primary offers Remove', withExtras, /data-action="remove-one-found-0"/);

// beta2 override delegates to the shared field: single and lot use one markup.
has('beta2 delegates to shared photoField', beta2, /photoField=function\(key,label\)\{return originalPhotoField\(key,label\)\}/);
hasNot('no capture+multiple combo anywhere in beta2', beta2, /multiple[^>]*capture|capture[^>]*multiple/);
hasNot('no capture+multiple combo in index photo inputs', inputs.join(' '), /multiple[^>]*capture|capture[^>]*multiple/);
// Single identity and lot-watch both render through photoField('found', ...)
eq('single + lot share photoField found', (html.match(/photoField\('found','As-found photo'\)/g) || []).length >= 2, true);
// Drag-drop targets the library (multiple) input, not the camera input.
has('drop uses library input', beta2, /querySelector\('input\[data-photo-source="library"\]'\)/);

// --- Direct click: synchronous input.click(), no async/await before it ---
const clickSeg = grab(html, "const photoPick=e.target.closest('[data-photo-pick]');", "const pick=e.target.closest('[data-watch]');");
has('pick handler clicks the matching hidden input', clickSeg, /querySelector\('input\[data-photo-source="'\s*\+\s*photoPick\.dataset\.photoPick/);
has('pick handler resets value before click', clickSeg, /input\.value='';input\.click\(\)/);
hasNot('no await before input.click()', clickSeg.slice(0, clickSeg.indexOf('input.click()')), /await|setTimeout|requestAnimationFrame|\.then\(/);

// --- Change/cancel: reset value, cancel is a no-op ---
has('change handler resets input value', html, /const files=\[\.\.\.\(t\.files\|\|\[\]\)\];t\.value='';if\(files\.length\)loadFlowPhotos/);
has('cancel handler resets input value', html, /addEventListener\('cancel',e=>\{if\(e\.target\.dataset\?\.photo\)e\.target\.value='';\}\)/);

// --- Replace/remove primary wiring ---
has('make-primary invalidates AI keys', html, /make-primary-'\)\)\{[\s\S]{0,400}aiPhotoKey='';flow\.d\.aiFailedPhotoKey='';/);
has('make-primary re-identifies new primary', html, /make-primary-'\)\)\{[\s\S]{0,600}autoIdentifyPhoto\(\)/);
has('remove-one promotes + invalidates + re-identifies', html, /remove-one-'\)\)\{[\s\S]{0,500}removePhotoAt[\s\S]{0,300}aiPhotoKey=''[\s\S]{0,300}autoIdentifyPhoto\(\)/);

// --- loadFlowPhotos behavior with stubs ---
const loadCode = grab(beta2, 'async function loadFlowPhotos(key,files){', '\nlet oauthResumed');
function harness(photos, kind = 'intake') {
  const flow = { serial: 1, kind, d: { photos }, dirty: false, loadingPhoto: false };
  const calls = { ai: 0, errors: [], renders: 0, persists: 0 };
  const $ = () => ({ disabled: false });
  // compressImg stub: content = file.content; unreadable images fail.
  const compressImg = (f, cb, fail) => { if (f.unreadable) fail(); else cb(f.content); };
  const fn = new Function('flow', '$', 'compressImg', 'persistDraft', 'renderFlow', 'flowError', 'autoIdentifyPhoto',
    loadCode + ';return loadFlowPhotos;')(
    flow, $, compressImg,
    () => calls.persists++,
    () => calls.renders++,
    m => calls.errors.push(m),
    () => calls.ai++);
  return { flow, calls, load: files => fn('found', files) };
}
const img = (name, content) => ({ name, type: 'image/jpeg', content });

(async () => {
  // Cancel: no files -> no change, no AI, no loading state.
  let h = harness({ found: 'data:A', extra_found: [] });
  await h.load([]);
  eq('cancel no change', [h.flow.d.photos, h.calls.ai, h.flow.loadingPhoto], [{ found: 'data:A', extra_found: [] }, 0, false]);

  // Library multiple into empty: first is primary, rest extras, AI exactly once.
  h = harness({ found: '', extra_found: [] });
  await h.load([img('1.jpg', 'data:1'), img('2.jpg', 'data:2'), img('3.jpg', 'data:3')]);
  eq('library multiple appends primary+extras', h.flow.d.photos, { found: 'data:1', extra_found: ['data:2', 'data:3'] });
  eq('AI once per new primary (library path)', h.calls.ai, 1);

  // Camera single into empty: AI once.
  h = harness({ found: '', extra_found: [] });
  await h.load([img('cam.jpg', 'data:C')]);
  eq('camera photo becomes primary', h.flow.d.photos.found, 'data:C');
  eq('AI once per new primary (camera path)', h.calls.ai, 1);

  // Secondary append: primary kept, no AI.
  h = harness({ found: 'data:A', extra_found: ['data:B'] });
  await h.load([img('x.jpg', 'data:X'), img('y.jpg', 'data:Y')]);
  eq('append keeps primary, adds extras', h.flow.d.photos, { found: 'data:A', extra_found: ['data:B', 'data:X', 'data:Y'] });
  eq('secondary append triggers no AI', h.calls.ai, 0);

  // Dedupe by content: existing + within-batch duplicates dropped, no AI.
  h = harness({ found: 'data:A', extra_found: [] });
  await h.load([img('dup.jpg', 'data:A'), img('new.jpg', 'data:N'), img('new2.jpg', 'data:N')]);
  eq('content dedupe existing + batch', h.flow.d.photos, { found: 'data:A', extra_found: ['data:N'] });
  eq('dedupe append triggers no AI', h.calls.ai, 0);

  // Invalid mixed with valid: valid retained, error reported.
  h = harness({ found: '', extra_found: [] });
  await h.load([{ name: 'notes.txt', type: 'text/plain', content: 'x' }, img('ok.jpg', 'data:OK'), { name: 'bad.heic', type: 'image/heic', unreadable: true }]);
  eq('invalid files do not block valid photo', h.flow.d.photos.found, 'data:OK');
  eq('invalid error reported, valid kept', /Could not attach 2 files \(notes\.txt, bad\.heic\)\. Valid photos were kept\./.test(h.calls.errors.join(' ')), true);
  eq('AI once for valid new primary despite invalids', h.calls.ai, 1);

  // All invalid: existing photos untouched, error reported, no AI.
  h = harness({ found: 'data:A', extra_found: [] });
  await h.load([{ name: 'a.pdf', type: 'application/pdf', content: 'x' }]);
  eq('all-invalid leaves photos unchanged', h.flow.d.photos, { found: 'data:A', extra_found: [] });
  eq('all-invalid error reported', h.calls.errors.length, 1);
  eq('all-invalid no AI', h.calls.ai, 0);

  // Cap of 6 total, overflow reported, valid up to cap retained.
  h = harness({ found: 'data:0', extra_found: ['data:1', 'data:2', 'data:3', 'data:4'] });
  await h.load([img('5.jpg', 'data:5'), img('6.jpg', 'data:6'), img('7.jpg', 'data:7')]);
  eq('cap 6 photos total', [h.flow.d.photos.found, ...h.flow.d.photos.extra_found].length, 6);
  eq('overflow reported', /Photo limit is 6/.test(h.calls.errors.join(' ')), true);
  eq('overflow append no AI (primary unchanged)', h.calls.ai, 0);

  // Non-intake flow: photos attach, AI never runs.
  h = harness({ found: '' }, 'restoration');
  await h.load([img('r.jpg', 'data:R')]);
  eq('non-intake attaches without AI', [h.flow.d.photos.found, h.calls.ai], ['data:R', 0]);

  // --- Watch-detail slots: Take/Library per slot, Storage upload, overlap ---
  const wmRenderCode = grab(html, 'function renderWmPhotos() {', '    // Append chosen detail photos');
  const renderWm = photos => {
    const el = { innerHTML: '' };
    new Function('wmPhotos', 'wmPhotoBusy', 'esc', 'document', 'SecondEraPhoto',
      wmRenderCode + ';renderWmPhotos();')(
      photos, false, esc, { getElementById: () => el }, { resolve: s => s });
    return el.innerHTML;
  };
  const detail = renderWm({ found: '', movement: 'data:M', finished: '' });
  const wmInputs = detail.match(/<input[^>]*class="wm-photo-in"[^>]*>/g) || [];
  eq('detail: two inputs per slot x3', wmInputs.length, 6);
  for (const k of ['found', 'movement', 'finished']) {
    const cam = wmInputs.find(t => t.includes(`data-k="${k}"`) && t.includes('data-wm-source="camera"')) || '';
    const lib = wmInputs.find(t => t.includes(`data-k="${k}"`) && t.includes('data-wm-source="library"')) || '';
    has(`detail ${k} camera capture`, cam, /capture="environment"/);
    hasNot(`detail ${k} camera no multiple`, cam, /\bmultiple\b/);
    has(`detail ${k} library multiple`, lib, /\bmultiple\b/);
    hasNot(`detail ${k} library NO capture`, lib, /capture=/);
    has(`detail ${k} Take photo button`, detail, new RegExp(`data-wm-pick="camera" data-k="${k}"[^>]*>Take photo</button>`));
    has(`detail ${k} Library button`, detail, new RegExp(`data-wm-pick="library" data-k="${k}"[^>]*>Library</button>`));
  }
  hasNot('detail: no label-wrapped camera-only slot', detail, /<label/);
  has('detail: existing photo preview + Sharpen kept', detail, /data-sk="movement"[^>]*>Sharpen</);
  // More-ways / manage groups span the editor grid; buttons cannot blow out.
  has('more-ways spans full editor width', html, /#wmPhotos>\.more-ways,#wmPhotos>\.wm-manage\{grid-column:1\/-1;min-width:0\}/);
  has('more-ways actions minmax(0,1fr)', html, /\.more-ways \.more-ways-actions\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  has('more-ways buttons shrink/wrap', html, /\.more-ways \.more-ways-actions \.flow-btn\{[^}]*min-width:0;white-space:normal;overflow-wrap:anywhere/);
  has('beta2 manage group full-width class', beta2, /class="wm-manage"/);
  has('beta2 manage previews resolve storage refs', beta2, /esc\(photoSrc\(src\)\)/);
  // Pick handler: synchronous click; change/cancel reset the input value.
  const wmPickSeg = grab(html, "const pick = e.target.closest('[data-wm-pick]');", "const action=e.target.closest('[data-photo-remove]");
  has('detail pick clicks matching input', wmPickSeg, /input\.value = ''; input\.click\(\)/);
  hasNot('detail no await before input.click()', wmPickSeg.slice(0, wmPickSeg.indexOf('input.click()')), /await|setTimeout|\.then\(/);
  has('detail change resets + loads all files', html, /const files = \[\.\.\.\(e\.target\.files \|\| \[\]\)\], k = e\.target\.dataset\.k;\s+e\.target\.value = '';\s+if \(files\.length\) loadWmPhotos\(k, files\);/);
  has('detail cancel resets input', html, /addEventListener\('cancel', e => \{\s+if \(e\.target\.classList\?\.contains\('wm-photo-in'\)\) e\.target\.value = '';/);

  // loadWmPhotos behavior: append, Storage ref, data-URL fallback, cap.
  const wmLoadCode = grab(html, 'async function loadWmPhotos(k, files) {', '\n    // Guided workflow engine.');
  function wmHarness(photos, { uploadFails = false } = {}) {
    const toasts = [], uploads = [];
    const $ = id => id === 'wmId' ? { value: 'w1' }
      : id === 'watchModal' ? { classList: { contains: () => false } } : { hidden: false };
    const compressImg = (f, cb, fail) => { if (f.unreadable) fail(); else cb(f.content); };
    const SecondEraPhoto = {
      uploadWatchPhoto: async ({ userId, watchId, slot, dataUrl }) => {
        uploads.push({ userId, watchId, slot, dataUrl });
        if (uploadFails) throw Error('storage down');
        return 'storage://second-era-watch-photos/' + userId + '/watch-' + watchId + '-' + slot + '-' + dataUrl.slice(5) + '.jpg';
      },
    };
    const fn = new Function('wmPhotos', 'wmPhotoBusy', 'cloud', 'currentEpoch', '$', 'compressImg', 'SecondEraPhoto', 'renderWmPhotos', 'toast',
      wmLoadCode + ';return { load: loadWmPhotos, busy: () => wmPhotoBusy };')(
      photos, false, { epoch: 1, user: { id: 'uid-1' } }, () => true, $, compressImg, SecondEraPhoto,
      () => {}, m => toasts.push(m));
    return { photos, toasts, uploads, ...fn };
  }
  let w = wmHarness({ found: '', movement: '', finished: '' });
  await w.load('finished', [img('a.jpg', 'data:A'), img('b.jpg', 'data:B')]);
  eq('detail library appends primary+extra as storage refs', w.photos,
    { found: '', movement: '', finished: 'storage://second-era-watch-photos/uid-1/watch-w1-finished-A.jpg', extra_finished: ['storage://second-era-watch-photos/uid-1/watch-w1-finished-B.jpg'] });
  eq('detail uploads carry uid/watch/slot', w.uploads.map(u => [u.userId, u.watchId, u.slot]), [['uid-1', 'w1', 'finished'], ['uid-1', 'w1', 'finished']]);
  eq('detail busy cleared + save toast', [w.busy(), /stored in Supabase/.test(w.toasts.join(' ')) && /Save Changes/.test(w.toasts.join(' '))], [false, true]);

  w = wmHarness({ found: 'data:KEEP', extra_found: [] });
  await w.load('found', [img('c.jpg', 'data:C')]);
  eq('detail append never destroys existing primary', [w.photos.found, w.photos.extra_found.length], ['data:KEEP', 1]);

  w = wmHarness({ found: '', movement: '', finished: '' }, { uploadFails: true });
  await w.load('movement', [img('m.jpg', 'data:M')]);
  eq('detail upload failure falls back to data URL', w.photos.movement, 'data:M');
  has('detail fallback reported', w.toasts.join(' '), /upload failed, kept on watch/);

  w = wmHarness({ found: '', movement: '', finished: '' });
  await w.load('found', [{ name: 'x.txt', type: 'text/plain', content: 'x' }, img('ok.jpg', 'data:OK')]);
  eq('detail invalid does not block valid', w.photos.found.endsWith('-OK.jpg'), true);
  await w.load('found', []);
  eq('detail cancel no change', w.photos.extra_found || [], []);

  w = wmHarness({ found: 'data:0', extra_found: ['data:1', 'data:2', 'data:3', 'data:4', 'data:5'] });
  await w.load('found', [img('6.jpg', 'data:6')]);
  eq('detail cap 6 per slot', [w.photos.found, ...w.photos.extra_found].length, 6);
  has('detail overflow reported', w.toasts.join(' '), /Photo limit is 6/);

  // uploadWatchPhoto unit: path shape, bucket, blob, error propagation.
  const Photo = require('../public/photo-storage.js');
  const calls = [];
  Photo._setClient(() => ({
    storage: { from: bucket => ({ upload: async (path, blob, opts) => { calls.push({ bucket, path, blob, opts }); return { error: null }; } }) },
  }));
  const ref = await Photo.uploadWatchPhoto({ userId: 'uid-1', watchId: 'w/1', slot: 'found', dataUrl: 'data:image/jpeg;base64,AQID' });
  has('upload ref path <uid>/watch-<id>-<slot>-<sha256>.jpg', ref,
    /^storage:\/\/second-era-watch-photos\/uid-1\/watch-w-1-found-[0-9a-f]{64}\.jpg$/);
  eq('upload bucket + blob + opts', [calls[0].bucket, calls[0].blob.type, calls[0].blob.size, calls[0].opts.contentType, calls[0].opts.upsert],
    ['second-era-watch-photos', 'image/jpeg', 3, 'image/jpeg', true]);
  eq('upload primes render cache (no sign round trip)', Photo.resolve(ref), 'data:image/jpeg;base64,AQID');
  Photo._setClient(() => ({ storage: { from: () => ({ upload: async () => ({ error: Error('denied') }) }) } }));
  eq('upload error rejects for data-URL fallback',
    await Photo.uploadWatchPhoto({ userId: 'uid-1', watchId: 'w1', slot: 'found', dataUrl: 'data:image/jpeg;base64,AQID' }).then(() => 'ok', e => e.message), 'denied');
  eq('upload bad slot rejects',
    await Photo.uploadWatchPhoto({ userId: 'uid-1', watchId: 'w1', slot: 'nope', dataUrl: 'data:image/jpeg;base64,AQID' }).then(() => 'ok', () => 'rejected'), 'rejected');
  eq('upload non-image data rejects',
    await Photo.uploadWatchPhoto({ userId: 'uid-1', watchId: 'w1', slot: 'found', dataUrl: 'https://example.com/x.jpg' }).then(() => 'ok', () => 'rejected'), 'rejected');
  Photo._setClient(() => null);
  eq('upload without client rejects',
    await Photo.uploadWatchPhoto({ userId: 'uid-1', watchId: 'w1', slot: 'found', dataUrl: 'data:image/jpeg;base64,AQID' }).then(() => 'ok', () => 'rejected'), 'rejected');
  Photo._setClient(null); Photo._clearCache();

  console.log(fails ? `${fails}/${total} FAILURES` : `ALL PASS (${total})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
