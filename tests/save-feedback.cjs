const fs = require('fs'), assert = require('assert'), vm = require('vm');
const html = fs.readFileSync('public/index.html', 'utf8');
const beta = fs.readFileSync('public/beta2.js', 'utf8');
const sql = fs.readFileSync('supabase/watch_traceability_and_lot_drafts.sql', 'utf8');
const migration = fs.readFileSync('supabase/listing_reconciliation_qc_exemption.sql', 'utf8');
const LM = require('../public/listing-match.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('PASS', m); };

// --- mergeWorkspace: hourly agent ingest must never eat a local change ---
// Extract the real merge functions from index.html and run them.
const start = html.indexOf('function mergeRecordArray');
const end = html.indexOf('function snapshot()');
assert(start > 0 && end > start, 'merge functions found');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(`
  const canonical=v=>Array.isArray(v)?v.map(canonical):(v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v);
  const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
  ${html.slice(start, end)}
  this.mergeWorkspace=mergeWorkspace;
`, ctx);
const merge = ctx.mergeWorkspace;
const base = {
  watches: [{ id: 'w1', model: 'Electric', stage: 'Testing' }],
  orders: [], ledger: [], parts: [], goal: 1700, bankBalance: 0,
  sellerMetrics: { totals: { clicks: 14217 } },
  sellerMetricsHistory: [{ fetchedAt: 'a' }],
  listingMatches: { items: [{ listingId: '1' }] },
  listingMatchDismissed: ['x'],
};
// Cameron adds a watch; hourly ingest lands first with fresh metrics.
const local = JSON.parse(JSON.stringify(base));
local.watches.push({ id: 'w2', model: '1972 Timex Marlin', stage: 'Listed' });
const remote = JSON.parse(JSON.stringify(base));
remote.sellerMetrics = { totals: { clicks: 15206 } };
remote.sellerMetricsHistory.push({ fetchedAt: 'b' });
remote.listingMatches = { items: [{ listingId: '1' }, { listingId: '2' }] };
let merged = merge(base, local, remote);
ok(merged && merged.watches.length === 2, 'local add survives concurrent ingest');
ok(merged.sellerMetrics.totals.clicks === 15206, 'remote seller metrics kept');
ok(merged.sellerMetricsHistory.length === 2 && merged.listingMatches.items.length === 2, 'remote history/matches kept');
// Even if local somehow touched agent-owned keys, remote wins, no conflict.
const local2 = JSON.parse(JSON.stringify(local));
local2.sellerMetrics = { totals: { clicks: 1 } };
merged = merge(base, local2, remote);
ok(merged && merged.sellerMetrics.totals.clicks === 15206, 'agent-owned keys: remote wins instead of conflict');
// Dismissals union.
const local3 = JSON.parse(JSON.stringify(base)); local3.listingMatchDismissed = ['x', 'y'];
const remote3 = JSON.parse(JSON.stringify(base)); remote3.listingMatchDismissed = ['x', 'z'];
merged = merge(base, local3, remote3);
ok(merged && merged.listingMatchDismissed.join() === 'y,z' || merged.listingMatchDismissed.sort().join() === 'x,y,z', 'dismissals union-merged');
// Same record edited both sides still fails closed.
const local4 = JSON.parse(JSON.stringify(base)); local4.watches[0].stage = 'Listed';
const remote4 = JSON.parse(JSON.stringify(base)); remote4.watches[0].stage = 'Bench';
ok(merge(base, local4, remote4) === null, 'same-watch conflict still fails closed');

// --- Save outcome reporting: real reason, not "reopen after sync" ---
ok(html.includes("cloud.lastSaveOutcome='rejected'"), 'definitive DB rejection classified');
ok(html.includes("typeof e.code==='string'"), 'rejection detected from PostgREST error code');
ok(html.includes("cloud.lastSaveOutcome='conflict'"), 'revision conflict classified');
ok(html.includes("cloud.lastSaveOutcome='uncertain'"), 'uncertain save still classified separately');
ok(beta.includes("toast(cloud.lastSaveError?'Not saved: '+cloud.lastSaveError"), 'commit2 toasts the real error');
ok(!beta.includes("toast('Save not confirmed. Reopen after sync.')"), 'vague toast gone from commit2');

// --- Conflict reapply: retry once, only when provably not committed ---
ok(beta.includes("cloud.lastSaveOutcome==='conflict'"), 'reapply gated on conflict outcome');
ok(beta.includes('applyRow(row,{render:false})'), 'retry loads latest workspace first');
ok(beta.includes('state=clone(fresh)'), 'failed reapply restores fresh state, no partial mutation');
// Handlers pass idempotent replay ops capturing ids, not stale objects.
for (const [fn, label] of [['doConfirm', 'Confirming…'], ['doAdd', 'Adding…'], ['doDismiss', 'Skipping…'], ['doAddAll', 'Adding all…']]) {
  ok(beta.includes('commit2(msg,null,' + fn + ')'), fn + ' passed as reapply op');
  ok(beta.includes("'" + label + "'"), 'pending label ' + label);
}
// Replay idempotency against a fresh state that already has the change.
const listing = { listingId: '1197268942636404', title: "1972 Vintage Timex Marlin Men's Mechanical Day Date Watch", price: 110, url: 'https://www.facebook.com/marketplace/item/1197268942636404' };
const st = { watches: [], listingMatches: { items: [listing] }, listingMatchDismissed: [] };
LM.addListingAsWatch(st, listing, '2026-12-25', () => 'w-new');
ok(LM.matchedListingIds(st).has(listing.listingId), 'add-as-listed marks listing matched (replay short-circuits)');
ok(LM.pendingListings(st).length === 0, 'replay sees nothing pending, no duplicate watch');
const st2 = { watches: [{ id: 'w1', model: 'Marlin', stage: 'Testing', listings: [] }], listingMatches: { items: [listing] } };
LM.applyMatch(st2, listing, 'w1', '2026-12-25');
LM.applyMatch(st2, listing, 'w1', '2026-12-25');
ok(st2.watches[0].listings.length === 1 && st2.watches[0].stage === 'Listed', 'confirm replay is idempotent');
LM.dismiss(st2, listing.listingId); LM.dismiss(st2, listing.listingId);
ok(st2.listingMatchDismissed.length === 1, 'skip replay is idempotent');

// --- Immediate pressed / pending feedback ---
ok(html.includes('button:not(:disabled):active{transform:scale(.96)'), 'global button :active feedback');
ok(beta.includes('const matchPending=new Map()'), 'pending state tracked per listing');
ok(beta.includes('setMatchPending(b,id,'), 'tapped match button enters pending synchronously');
ok(beta.includes('clearMatchPending(id);showListingMatches();'), 'failure path re-renders card enabled');
ok(beta.includes("matchPending.get(String(listing.listingId))"), 'pending survives re-renders');
ok(beta.includes('beta2.js') === false && html.includes('beta2.js?v=20261225g'), 'beta2 cache-busted');

// --- QC gate: recording an already-live listing is not publishing ---
for (const [name, text] of [['migration', migration], ['original SQL', sql]]) {
  ok(text.includes("l->>'matchSource' in ('agent-review','marketplace-import')"), name + ': reconciliation exemption present');
  ok(text.includes("nullif(l->>'listingId','') is not null"), name + ': exemption requires external listingId');
  ok(text.includes("raise exception 'New listing requires a passed QC run"), name + ': QC gate still enforced for app-created listings');
}
ok(migration.includes('create or replace function public.second_era_assign_watch_ids()'), 'migration replaces trigger function only');
// The client writes exactly the exempted shape.
ok(fs.readFileSync('public/listing-match.js', 'utf8').includes("matchSource: 'marketplace-import'"), 'import writes marketplace-import matchSource');
ok(fs.readFileSync('public/listing-match.js', 'utf8').includes("matchSource: 'agent-review'"), 'confirm writes agent-review matchSource');

console.log(`\n${n} checks passed`);
