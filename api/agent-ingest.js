/* Agent ingest: scoped write of Marketplace seller metrics into the workspace.
 *
 * Lets an authorized agent (Muse) push seller performance so the Overview can
 * show real listing clicks/saves/inquiries without manual entry. This endpoint
 * can ONLY replace state.sellerMetrics and append a compact totals snapshot to
 * state.sellerMetricsHistory — it cannot touch watches, orders, money, or
 * settings. History keeps the newest 336 snapshots (14 days hourly).
 *
 * Required Vercel env:
 *   AGENT_INGEST_TOKEN        long random bearer token (agent holds a copy;
 *                             never commit it, never put it in the sheet)
 *   SUPABASE_URL              existing
 *   SUPABASE_SERVICE_ROLE_KEY existing, server-only
 *   SECOND_ERA_OWNER_EMAIL    existing (used to find the owner workspace)
 * Optional:
 *   AGENT_INGEST_OWNER_ID     owner auth user id; skips the admin lookup
 *
 * Request: POST /api/agent-ingest
 *   Authorization: Bearer <AGENT_INGEST_TOKEN>
 *   { "agent": "Muse",
 *     "sellerMetrics": {
 *       "source": "facebook-marketplace",
 *       "fetchedAt": "2026-12-25T21:00:00Z",
 *       "windowDays": 7,
 *       "totals": {"activeListings":11,"clicks":5936,"saves":177,"inquiries":7},
 *       "listings": [{"id":"123","title":"1972 Timex Marlin","price":110,
 *                     "clicks":591,"saves":19,"inquiries":4}]
 *     } }
 * Response: {ok:true, revision, fetchedAt}
 */
const crypto = require('node:crypto');
const env = process.env;
const fail = (status, message) => Object.assign(new Error(message), { status });

const MAX_LISTINGS = 100;
const MAX_HISTORY = 336; // 14 days of hourly snapshots
const intField = (v, max) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > max) throw fail(400, 'Invalid metric value.');
  return n;
};
const textField = (v, max) => {
  if (v === null || v === undefined) return '';
  if (typeof v !== 'string') throw fail(400, 'Invalid text field.');
  return v.trim().slice(0, max);
};

function validateSellerMetrics(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw fail(400, 'sellerMetrics object required.');
  const fetchedAt = typeof input.fetchedAt === 'string' ? input.fetchedAt : '';
  if (!fetchedAt || !Number.isFinite(Date.parse(fetchedAt))) throw fail(400, 'sellerMetrics.fetchedAt must be an ISO timestamp.');
  if (Date.parse(fetchedAt) > Date.now() + 3600000) throw fail(400, 'sellerMetrics.fetchedAt is in the future.');
  const windowDays = intField(input.windowDays ?? 7, 90);
  if (!windowDays || windowDays < 1) throw fail(400, 'sellerMetrics.windowDays must be 1-90.');
  const t = input.totals;
  if (!t || typeof t !== 'object' || Array.isArray(t)) throw fail(400, 'sellerMetrics.totals object required.');
  const totals = {
    activeListings: intField(t.activeListings, 10000),
    clicks: intField(t.clicks, 100000000),
    saves: intField(t.saves, 100000000),
    inquiries: intField(t.inquiries, 1000000),
  };
  if (Object.values(totals).every(v => v === null)) throw fail(400, 'sellerMetrics.totals needs at least one metric.');
  const rawListings = input.listings === undefined ? [] : input.listings;
  if (!Array.isArray(rawListings) || rawListings.length > MAX_LISTINGS) throw fail(400, 'sellerMetrics.listings must be an array of at most ' + MAX_LISTINGS + '.');
  const listings = rawListings.map(l => {
    if (!l || typeof l !== 'object' || Array.isArray(l)) throw fail(400, 'Invalid listing entry.');
    const title = textField(l.title, 200);
    if (!title) throw fail(400, 'Each listing needs a title.');
    const price = l.price === null || l.price === undefined ? null : Number(l.price);
    if (price !== null && (!Number.isFinite(price) || price < 0 || price > 1000000)) throw fail(400, 'Invalid listing price.');
    return {
      id: textField(l.id, 64),
      title,
      price,
      clicks: intField(l.clicks, 100000000),
      saves: intField(l.saves, 100000000),
      inquiries: intField(l.inquiries, 1000000),
    };
  });
  return {
    source: textField(input.source, 64) || 'facebook-marketplace',
    fetchedAt: new Date(fetchedAt).toISOString(),
    windowDays,
    totals,
    listings,
  };
}

// Compact totals-only snapshot: storing full listings hourly would bloat the
// workspace payload (and egress) for no Overview benefit.
function historySnapshot(metrics) {
  if (!metrics || typeof metrics !== 'object') return null;
  const t = Date.parse(metrics.fetchedAt || '');
  const totals = metrics.totals;
  if (!Number.isFinite(t) || !totals || typeof totals !== 'object') return null;
  const clean = {};
  for (const k of ['activeListings', 'clicks', 'saves', 'inquiries']) {
    const v = totals[k];
    clean[k] = Number.isInteger(v) && v >= 0 ? v : null;
  }
  if (Object.values(clean).every(v => v === null)) return null;
  const windowDays = Number.isInteger(metrics.windowDays) && metrics.windowDays >= 1 && metrics.windowDays <= 90 ? metrics.windowDays : 7;
  return { fetchedAt: new Date(t).toISOString(), windowDays, totals: clean };
}

// Append (seeding the previous latest snapshot if history is empty so trends
// have a baseline), dedupe by fetchedAt (newest write wins), sort, cap.
function appendSellerMetricsHistory(history, previousLatest, metrics) {
  const byTime = new Map();
  const add = snap => { if (snap) byTime.set(snap.fetchedAt, snap); };
  if (Array.isArray(history)) for (const entry of history) add(historySnapshot(entry));
  add(historySnapshot(previousLatest));
  add(historySnapshot(metrics));
  return [...byTime.values()]
    .sort((a, b) => Date.parse(a.fetchedAt) - Date.parse(b.fetchedAt))
    .slice(-MAX_HISTORY);
}

function authorized(req) {
  const expected = env.AGENT_INGEST_TOKEN;
  if (!expected) throw fail(503, 'Agent ingest is not configured. Set AGENT_INGEST_TOKEN in Vercel.');
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) return false;
  const given = crypto.createHash('sha256').update(header.slice(7)).digest();
  const want = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(given, want);
}

function dbHeaders() {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw fail(503, 'Set SUPABASE_URL and the server-only SUPABASE_SERVICE_ROLE_KEY in Vercel.');
  return { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json' };
}
const supabaseUrl = () => env.SUPABASE_URL.replace(/\/$/, '');

async function db(path, options) {
  let r;
  try { r = await fetch(supabaseUrl() + path, { ...options, headers: { ...dbHeaders(), ...(options?.headers || {}) } }); }
  catch { throw fail(502, 'Workspace storage unreachable.'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw fail(502, 'Workspace storage request failed (HTTP ' + r.status + ').');
  return j;
}

async function ownerId() {
  if (env.AGENT_INGEST_OWNER_ID) return env.AGENT_INGEST_OWNER_ID;
  const email = String(env.SECOND_ERA_OWNER_EMAIL || '').toLowerCase();
  if (!email) throw fail(503, 'Set SECOND_ERA_OWNER_EMAIL or AGENT_INGEST_OWNER_ID in Vercel.');
  // Service-role admin lookup; paginate until the owner is found.
  for (let page = 1; page <= 10; page++) {
    const j = await db('/auth/v1/admin/users?page=' + page + '&per_page=100');
    const users = Array.isArray(j.users) ? j.users : [];
    const found = users.find(u => String(u.email || '').toLowerCase() === email);
    if (found) return found.id;
    if (users.length < 100) break;
  }
  throw fail(409, 'Owner account not found in this Supabase project.');
}

async function writeSellerMetrics(metrics, agent) {
  const id = await ownerId();
  const path = '/rest/v1/second_era_workspaces?owner_id=eq.' + encodeURIComponent(id);
  for (let attempt = 0; attempt < 5; attempt++) {
    const rows = await db(path + '&select=revision,payload');
    if (!Array.isArray(rows) || rows.length !== 1) throw fail(409, 'Owner workspace not found.');
    const current = rows[0];
    const sellerMetricsHistory = appendSellerMetricsHistory(current.payload?.sellerMetricsHistory, current.payload?.sellerMetrics, metrics);
    const payload = { ...current.payload, sellerMetrics: { ...metrics, provenance: { via: 'agent-ingest', agent, source: metrics.source, ingestedAt: new Date().toISOString() } }, sellerMetricsHistory };
    const rev = Number(current.revision);
    const written = await db(path + '&revision=eq.' + rev + '&select=revision', {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ revision: rev + 1, payload }),
    });
    if (Array.isArray(written) && written.length === 1) return rev + 1;
    // Revision moved under us (owner saved meanwhile); re-read and retry.
  }
  throw fail(409, 'Workspace busy. Retry the ingest.');
}

module.exports = async function (req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    if (req.method !== 'POST') throw fail(405, 'POST required.');
    if (!authorized(req)) throw fail(401, 'Invalid agent credential.');
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const metrics = validateSellerMetrics(body.sellerMetrics || body);
    const agent = textField(body.agent, 64) || 'agent';
    const revision = await writeSellerMetrics(metrics, agent);
    return res.status(200).json({ ok: true, revision, fetchedAt: metrics.fetchedAt });
  } catch (e) {
    return res.status(e.status || 500).json({ error: e.status ? e.message : 'Agent ingest unavailable. Check server configuration.' });
  }
};
module.exports.validateSellerMetrics = validateSellerMetrics;
module.exports.authorized = authorized;
module.exports.appendSellerMetricsHistory = appendSellerMetricsHistory;
module.exports.MAX_HISTORY = MAX_HISTORY;
