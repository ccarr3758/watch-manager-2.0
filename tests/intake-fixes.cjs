// Intake wizard fixes (Issue #23 / Hub 65): target suggestion vs cleared,
// caliber->movement pricing, duplicate guard, empty-name fallback.
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const beta2 = fs.readFileSync(path.join(__dirname, '..', 'public', 'beta2.js'), 'utf8');
const grab = (start, end) => {
  const a = html.indexOf(start), b = html.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error('extract failed: ' + start);
  return html.slice(a, b);
};
const code = grab('function decodeCode(raw)', 'function dialDecodeChoices')
  + grab('// === AI auto-fill start ===', '// === AI auto-fill end ===');
const M = new Function(code + ';return {parseAiIdentification,applyAiIdentification,applyPricingRoute,noteManualTarget,inferCaliber,movementClass,suggestedBasePrice,duplicateMatches,ensureNameFields,refreshDisplayName,setManualDisplayName,routeSuggestion};')();
const { applyAiIdentification, parseAiIdentification, applyPricingRoute, noteManualTarget, inferCaliber, suggestedBasePrice, duplicateMatches, ensureNameFields, refreshDisplayName, setManualDisplayName } = M;

let fails = 0, total = 0;
const eq = (name, got, want) => {
  total++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ` got=${JSON.stringify(got)} want=${JSON.stringify(want)}`));
  if (!ok) fails++;
};
const base = () => ({ model: '', displayName: '', nameOrigin: 'system', brand: '', factualModel: '', fieldOrigins: {}, nameSupport: {}, nameRevision: 0, aiRequestVersion: 0, family: '', dialText: '', calendar: '', code: '', modelRef: '', caliber: '', year: '', movementType: 'Unconfirmed', category: 'Unclassified', target: '', targetOrigin: '', suggestedTarget: '', condition: 'Unassessed', running: 'Unknown', crystal: 'Unassessed', dialCondition: 'Unassessed', caseCondition: 'Unassessed', photos: { found: '' } });
const ai = o => parseAiIdentification(JSON.stringify({ brand: '', family: '', factualModel: '', descriptiveLabel: '', dialText: '', calendar: '', movementType: '', dialCode: '', caliber: '', year: '', reference: '', confidence: 0.8, fieldConfidence: {}, fieldEvidence: {}, evidence: '', ...o }));

// 18. inferCaliber automatics price as automatic.
eq('M31 automatic', inferCaliber('M31'), 'Automatic · pin-lever');
eq('M32 automatic', inferCaliber('32'), 'Automatic · pin-lever');
eq('M27 mechanical', inferCaliber('M27'), 'Mechanical · pin-lever');
eq('M105 mechanical', inferCaliber('M105'), 'Mechanical · pin-lever');
eq('M69 electric', inferCaliber('M69'), 'Electric');
eq('unknown caliber unconfirmed', inferCaliber('M999'), 'Unconfirmed');
let d = base(); d.caliber = 'M32'; d.calendar = 'date';
eq('M32 date prices automatic $85', suggestedBasePrice(d), 85);
d = base(); applyAiIdentification(d, ai({ dialText: 'TIMEX', calendar: 'day-date', caliber: 'M31', year: '1970' }));
eq('AI M31 movement inferred automatic', d.movementType, 'Automatic · pin-lever');
eq('AI M31 day-date target $95', d.target, '95');

// 4. Target: suggestion distinct, cleared stays cleared, manual kept, live update.
d = base(); d.movementType = 'Mechanical · pin-lever'; d.calendar = 'date';
applyPricingRoute(d);
eq('suggestion fills target', [d.target, d.suggestedTarget, d.targetOrigin], ['75', 75, 'suggested']);
d.calendar = 'day-date'; applyPricingRoute(d);
eq('suggestion tracks triage/identity change', [d.target, d.suggestedTarget], ['85', 85]);
noteManualTarget(d, '');
applyPricingRoute(d);
eq('cleared target stays cleared', [d.target, d.suggestedTarget, d.targetOrigin], ['', 85, 'cleared']);
noteManualTarget(d, '120'); d.calendar = 'none'; applyPricingRoute(d);
eq('manual target kept, suggestion separate', [d.target, d.suggestedTarget], ['120', 65]);

// 7. Triage route live.
d = base(); d.running = 'Running'; d.condition = 'Good'; d.crystal = 'Clear';
applyPricingRoute(d); eq('running+good routes ready', d.routeSuggestion, 'ready');
d.running = 'Not running'; applyPricingRoute(d);
eq('not running routes queue', d.routeSuggestion, 'queue');

// 5. Empty name regenerates / falls back to Watch.
d = base(); setManualDisplayName(d, 'My watch'); setManualDisplayName(d, '');
eq('cleared name falls back', [d.displayName, d.model], ['Watch', 'Watch']);
d = base(); d.year = '1972'; d.brand = 'Timex'; d.movementType = 'Mechanical · pin-lever'; d.calendar = 'day-date';
setManualDisplayName(d, 'X'); setManualDisplayName(d, '  ');
eq('cleared name regenerates from fields', d.displayName, '1972 Timex Mechanical Day-Date');
d = { model: '', displayName: '', nameOrigin: 'manual' }; ensureNameFields(d); refreshDisplayName(d);
eq('empty manual record -> Watch', d.displayName, 'Watch');

// 6. Duplicate guard.
const existing = [{ id: 'w1', watchNumber: 'SE-000001', model: '1972 Timex Mechanical Day-Date', displayName: '1972 Timex Mechanical Day-Date', code: '26950 2772', year: 1972, photos: { found: 'data:image/jpeg;base64,AAA' } }];
d = base(); d.photos.found = 'data:image/jpeg;base64,AAA';
eq('same photo strong duplicate', duplicateMatches(d, existing).map(m => [m.strong, m.reasons]), [[true, ['same photo']]]);
d = base(); d.code = '26950 2772'; d.year = '1972'; d.displayName = 'Other name';
eq('same code+year warns', duplicateMatches(d, existing).map(m => m.strong), [false]);
d = base(); d.code = '26950 2772';
eq('same code alone not duplicate', duplicateMatches(d, existing), []);
d = base(); d.pendingWatchId = 'w1'; d.photos.found = 'data:image/jpeg;base64,AAA';
eq('self not duplicate', duplicateMatches(d, existing), []);

// Source-level wiring checks (browser-only paths).
const has = (name, text, re) => eq(name, re.test(text), true);
has('cost carry source only', html, /Object\.assign\(d,freshIntake\(\),\{source:last\.source\|\|'',buy:'',shipping:'',tax:''/);
has('same-as-last explicit button', html, /same-as-last/);
has('AI saved-watch fallback by pending id', html, /pendingWatchId\)savedWatch=state\.watches\.find/);
has('AI draft fallback', html, /draftTarget=cloud\.draft\.d/);
has('AI photo-key guard discards old', html, /aiPhotoKey\(target\.photos\?\.found\|\|''\)!==key/);
has('AI failure clears dedupe for retry', html, /aiFailedPhotoKey=key/);
has('capture environment camera input', html, /capture="environment" data-photo=/);
has('library input multiple no capture', html, /multiple data-photo="'\+key\+'" data-photo-source="library"/);
has('photo append not replace', beta2, /Append, never replace/);
has('draft coalesce skip unchanged', html, /same\(next,draftLastSent\)/);
has('lot finish allocation confirm', html, /lotAllocationText/);
has('draft resumed banner', html, /Draft resumed/);
has('discard draft any step', html, /Discard draft \/ start over/);
has('add another after save', html, /Add another watch/);
has('timegrapher only if running', html, /running\?\{action:'next-workflow',label:'Test on timegrapher'/);
has('non-destructive AI render', html, /updateAiFieldsInPlace/);

console.log(fails ? `${fails}/${total} FAILURES` : `ALL PASS (${total})`);
process.exit(fails ? 1 : 0);
