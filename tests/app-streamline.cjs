// App-wide streamline (Hub 68, GPT GO WITH CHANGES): 5-tab nav, Settings,
// Parts inside Inventory, compact grouped workflows, intake confirm card.
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const beta2 = fs.readFileSync(path.join(__dirname, '..', 'public', 'beta2.js'), 'utf8');
const parts = fs.readFileSync(path.join(__dirname, '..', 'public', 'parts.js'), 'utf8');
let fails = 0, total = 0;
const eq = (name, got, want) => { total++; const ok = JSON.stringify(got) === JSON.stringify(want); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ` got=${JSON.stringify(got)} want=${JSON.stringify(want)}`)); if (!ok) fails++; };
const has = (name, text, re) => eq(name, re.test(text), true);
const hasNot = (name, text, re) => eq(name, re.test(text), false);
const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));

// Nav: exactly 5, Settings label, no Parts tab.
eq('nav tabs', [...html.matchAll(/data-tab="([^"]+)"/g)].map(m => m[1]), ['overview', 'inventory', 'orders', 'finances', 'accounts']);
has('nav 5 cols', html, /grid grid-cols-5/);
has('Settings nav label', html, /data-tab="accounts"[\s\S]{0,200}>Settings</);
hasNot('no Accounts nav label', html.slice(html.indexOf('<nav'), html.indexOf('</nav>')), />Accounts</);
hasNot('no Parts nav tab', html, /data-tab="parts"/);

// Header: branding + sync badge + one Workflows action; no Wizard/theme/breadcrumb/Library.
has('header branding', header, />Second Era</);
has('header sync badge', header, /id="cloudBadge"/);
has('header Workflows action', header, /<span>Workflows<\/span>/);
hasNot('header no Wizard label', header, />Wizard</);
hasNot('header no theme toggle', header, /themeToggleBtn/);
hasNot('header no breadcrumb', header, /headerBreadcrumb/);
hasNot('header no Library button', header, /seLibraryOpen/);
eq('one header action besides install', (header.match(/<button/g) || []).length, 2);

// Settings: internal id kept, sections, theme + library moved in, persisted.
has('tab-accounts id preserved', html, /<section id="tab-accounts"/);
has('Settings heading', html, /<h2>Settings<\/h2>/);
for (const sec of ['Accounts', 'Integrations', 'Appearance']) has('settings section ' + sec, html, new RegExp('settings-section">' + sec + '<'));
const settings = html.slice(html.indexOf('id="tab-accounts"'), html.indexOf('</main>'));
has('theme toggle in Settings', settings, /id="themeToggleBtn"/);
has('library in Settings', settings, /id="seLibraryOpen"/);
has('theme persisted', html, /localStorage\.setItem\('se_theme'/);
has('theme restored', html, /localStorage\.getItem\('se_theme'\) === 'light'/);
hasNot('no Accounts user copy in beta2', beta2, /in Accounts/);

// Parts inside Inventory: segmented, panes, shim, function intact.
has('segmented control', html, /class="inv-segment" role="tablist"/);
has('segment Watches', html, /data-inv-view="watches" aria-selected="true">Watches</);
has('segment Parts', html, /data-inv-view="parts" aria-selected="false">Parts</);
const inv = html.slice(html.indexOf('id="tab-inventory"'), html.indexOf('id="tab-orders"'));
has('parts pane inside inventory', inv, /id="tab-parts"/);
has('watches pane', inv, /id="invWatchesPane"/);
has('parts search intact', inv, /id="partsSearch"/);
has('parts actions intact', inv, /id="partsNew"[\s\S]*id="partsBulk"[\s\S]*id="partsHarvest"[\s\S]*id="partsBuild"/);
has('switchTab parts shim', html, /if \(tab === 'parts'\) \{ switchTab\('inventory'\); setInventoryView\('parts'\); return; \}/);
has('switchTab settings alias', html, /if \(tab === 'settings'\) tab = 'accounts';/);
has('segment binding renders parts', html, /data-inv-view[\s\S]{0,220}renderParts\(\)/);
has('parts render on switch kept', parts, /if\(tab==='parts'\)renderParts\(\)/);
hasNot('no partsOpen button', html, /id="partsOpen"/);

// Workflows hub: grouped, 2-col, 11 direct, no descriptions/scroll list.
has('hub groups', html, /\['Receive',[\s\S]*\['Service',[\s\S]*\['Sell & record',/);
has('hub 2-col grid', html, /\.hub-grid\{display:grid;grid-template-columns:1fr 1fr/);
const hub = html.slice(html.indexOf('const hubGroups='), html.indexOf("}else if(kind==='done')"));
eq('hub 11 workflows', (hub.match(/\['(intake|watch-lot|add-part|add-lot|restoration|timing|harvest-donor|build-parts|listing|sale|expense)',/g) || []).length, 11);
hasNot('hub no descriptions', hub, /<small>/);
hasNot('hub no question paragraph', html, /What would you like to do\?/);
has('hub title Workflows', html, /hub:\['Workflows',\[\]\]/);

// Intake confirm card + quiet actions + no triage/purchase descriptions.
has('confirm card fn', html, /function idConfirmCard\(d\)/);
has('confirm only when AI filled', html, /aiFilled\(d\)&&!d\.idEdit\?idConfirmCard\(d\):titleField\(\)\+idGrid\(\)/);
has('edit tap opens grid', html, /a==='edit-id'\)\{flow\.d\.idEdit=true/);
has('AI return swaps in card in place', html, /idConfirmWrap[\s\S]{0,160}wrap\.innerHTML=idConfirmCard\(d\)/);
has('card shows target/route', html, /Target \$[\s\S]{0,120}Ready after QC':'Service queue'/);
hasNot('no triage description', html, /Running \+ condition route it/);
hasNot('no purchase description', html, /Source carried from last time/);
has('quiet decode/parts', html, /\.intake-quiet-actions \.flow-btn\{min-height:34px/);
has('short parts label', html, /button\('intake-parts','From parts bin'\)/);

console.log(fails ? `${fails}/${total} FAILURES` : `ALL PASS (${total})`);
process.exit(fails ? 1 : 0);
