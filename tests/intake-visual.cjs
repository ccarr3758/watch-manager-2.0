// Intake visual redesign (Hub 67, GPT GO WITH CHANGES): compact identity
// screen in the old layout/colors — no explanatory paragraph, quiet draft
// status in the header, hero photo card, equal 48px Take/Library pair,
// one-line AI status with Retry only on failure, compact title, ID grid
// above the fold, import/paste behind a disclosure, no layout jumps.
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const imp = fs.readFileSync(path.join(__dirname, '..', 'public', 'photo-import.js'), 'utf8');

let fails = 0, total = 0;
const eq = (name, got, want) => {
  total++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ` got=${JSON.stringify(got)} want=${JSON.stringify(want)}`));
  if (!ok) fails++;
};
const has = (name, text, re) => eq(name, re.test(text), true);
const hasNot = (name, text, re) => eq(name, re.test(text), false);

// No explanatory paragraph / helper copy on identity or lot-watch.
hasNot('no identity explanatory paragraph', html, /Photo first\. A Gemini suggestion/);
hasNot('no lot defaults helper', html, /Defaults: Unclassified/);
hasNot('no permanent Suggest ID button', html, /Suggest ID with Gemini/);
hasNot('no Re-run AI ID permanent button', html, /Re-run AI ID/);
has('identity + lot are compact steps', html, /compact:true/);
eq('two compact intake steps', (html.match(/compact:true/g) || []).length, 2);
has('compact step renders no help paragraph', html, /step\.compact\|\|!step\.help\?'':'<p>'/);

// Draft banner -> quiet header status.
hasNot('no draft callout banner', html, /guide-callout">Draft resumed/);
has('draft status in header sub', html, /Draft restored · saved/);
has('intake header sub blank (no Guided workshop workflow)', html, /kind==='intake'\?'':'Guided workshop workflow'/);

// Photo card: hero 112-144, thumbs 36-44, no dashed border, 48px pair.
has('hero 128px', html, /\.photo-hero\{[^}]*width:128px;height:128px/);
has('thumbs 40px', html, /\.photo-thumb\{[^}]*width:40px;height:40px/);
hasNot('photo card not dashed', html, /\.flow-photo\{[^}]*dashed/);
has('photo actions equal pair', html, /\.photo-actions\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
has('photo actions 48px', html, /\.photo-actions \.flow-btn\{height:48px/);
has('hero placeholder fixed size (no jump)', html, /photo-hero empty/);
has('thumb row fixed height (no jump)', html, /\.photo-thumbs\{[^}]*height:40px/);

// AI status one line, Retry only on failure, fixed-height row.
has('ai status nowrap ellipsis', html, /\.ai-status\{[^}]*white-space:nowrap;overflow:hidden;text-overflow:ellipsis/);
has('ai status row fixed height', html, /\.ai-status-row\{[^}]*min-height:32px/);
has('retry hidden unless failed', html, /id="flowIdRetry"[^>]*data-action="identify"'\+?\(?d\.aiFailedPhotoKey\?'':' hidden'\)/);
has('retry revealed in place on failure', html, /flowIdRetry'\);if\(r\)r\.hidden=false/);
has('short running status', html, /aiNote='Reading dial/);
has('short failure status', html, /aiNote='AI could not read this photo'/);
hasNot('AI return does not auto-open details (no jump)', html, /details\.guide-details'\)\.forEach\(x=>\{x\.open=true/);

// Compact editable title 16-18px.
has('title input 17px', html, /\.intake-title input\{font-size:17px/);
has('title field helper', html, /const titleField=/);
hasNot('no verbose display-name label', html, /Display name \(auto-generated, edit to override\)/);

// ID fields 2-col grid above fold: code caliber movement calendar year brand.
const gridSeg = html.slice(html.indexOf('const idGrid='), html.indexOf('const titleField='));
const order = ['code', 'caliber', 'movementType', 'calendar', 'year', 'brand']
  .map(k => gridSeg.indexOf("'" + k + "'"));
eq('id grid field order', order, [...order].sort((a, b) => a - b));
eq('id grid all fields present', order.every(i => i >= 0), true);
has('identity uses confirm-or-grid section', html, /aiStatus\(d\)\+idSection\(d\)/);
eq('single + lot share confirm-or-grid section', (html.match(/aiStatus\(d\)\+idSection\(d\)/g) || []).length, 2);
has('more identification disclosure', html, /<summary>More identification<\/summary>/);

// Import eBay / Paste behind disclosure, function preserved.
has('more ways disclosure', imp, /<details class="more-ways"><summary>More ways to add<\/summary>/);
has('ebay import preserved', imp, /data-ebay-photo>Import eBay photo URL/);
has('paste preserved', imp, /data-paste-photo>Paste image from clipboard/);
has('more-ways summary tap target', html, /\.more-ways summary\{min-height:40px/);

// Spacing/radius system.
has('compact content 12px gap', html, /\.guide-content\.compact\{display:flex;flex-direction:column;gap:12px\}/);
has('photo card radius 16', html, /\.flow-photo\{[^}]*border-radius:16px/);
has('compact inputs radius 12', html, /\.guide-content\.compact \.field input[^{]*\{[^}]*border-radius:12px/);

console.log(fails ? `${fails}/${total} FAILURES` : `ALL PASS (${total})`);
process.exit(fails ? 1 : 0);
