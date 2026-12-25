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

  console.log(fails ? `${fails}/${total} FAILURES` : `ALL PASS (${total})`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
