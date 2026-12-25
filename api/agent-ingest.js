/* Agent ingest: scoped write of Marketplace seller metrics into the workspace.
 *
 * Lets an authorized agent (Muse) push seller performance so the Overview can
 * show real listing clicks/saves/inquiries without manual entry. This endpoint
 * can ONLY replace state.sellerMetrics, append a compact totals snapshot to
 * state.sellerMetricsHistory, and replace state.listingMatches (active
 * listings awaiting inventory match review; merged by listingId so a
 * previously captured listing photo survives a payload that omits it) —
 * it cannot read or touch
 * watches, orders, money, or settings. Matching itself happens in the app,
 * in Cameron's session, where state.watches is already loaded; he confirms
 * each match before anything is written to a watch.
 * History keeps the newest 336 snapshots (14 days hourly).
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
 *     },
 *     "listingMatches": [
 *       {"listingId":"1197268942636404","title":"1972 Vintage Timex Marlin...",
 *        "price":110,"url":"https://www.facebook.com/marketplace/item/1197268942636404",
 *        "watchHint":"1972 Marlin day-date champagne blue hands",
        "imageUrl":"https://scontent-xxx.fbcdn.net/..."}] }
 * imageUrl is optional (facebook-cli withholds signed URLs; a browser Seller
 * read may supply one). Only https Facebook CDN hosts are accepted; without
 * it the match card simply shows a placeholder. When present, the photo is
 * downloaded server-side and copied into the private Supabase Storage
 * bucket second-era-watch-photos at <ownerId>/listing-<listingId>.jpg
 * (see supabase/watch_photos_bucket.sql); the item then carries photoPath
 * and the client renders the durable copy via a signed URL instead of the
 * expiring CDN link. Photo copy failure is non-fatal: imageUrl remains as
 * the fallback. Re-ingesting the current imageUrls backfills photoPath.
 * Either sellerMetrics or listingMatches (or both) may be sent.
 * Response: {ok:true, revision, fetchedAt, listingMatches}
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


const MAX_MATCHES = 100;
function isFacebookImageUrl(value) {
  if (typeof value !== 'string' || !value || value.length > 2000) return false;
  let host = '';
  try { const u = new URL(value); if (u.protocol === 'https:') host = u.hostname.toLowerCase(); } catch { return false; }
  return /(^|\.)(fbcdn\.net|facebook\.com|fbsbx\.com)$/.test(host);
}
function validateListingMatches(input) {
  if (!Array.isArray(input) || input.length > MAX_MATCHES) throw fail(400, 'listingMatches must be an array of at most ' + MAX_MATCHES + '.');
  const seen = new Set();
  return input.map(l => {
    if (!l || typeof l !== 'object' || Array.isArray(l)) throw fail(400, 'Invalid listingMatches entry.');
    const listingId = textField(l.listingId ?? l.id, 64);
    if (!listingId || !/^[A-Za-z0-9_-]+$/.test(listingId)) throw fail(400, 'Each listingMatches entry needs a valid listingId.');
    if (seen.has(listingId)) throw fail(400, 'Duplicate listingId in listingMatches: ' + listingId);
    seen.add(listingId);
    const title = textField(l.title, 300);
    if (!title) throw fail(400, 'Each listingMatches entry needs a title.');
    const rawPrice = typeof l.price === 'string' ? l.price.replace(/[^0-9.]/g, '') : l.price;
    const price = rawPrice === null || rawPrice === undefined || rawPrice === '' ? null : Number(rawPrice);
    if (price !== null && (!Number.isFinite(price) || price < 0 || price > 1000000)) throw fail(400, 'Invalid listingMatches price.');
    let url = textField(l.url, 300);
    if (url && !/^https:\/\/(www\.)?facebook\.com\/marketplace\/item\/[A-Za-z0-9_-]+\/?$/.test(url)) throw fail(400, 'listingMatches url must be a Facebook Marketplace item URL.');
    if (!url) url = 'https://www.facebook.com/marketplace/item/' + listingId;
    let watchHint = '';
    if (typeof l.watchHint === 'string') watchHint = textField(l.watchHint, 300);
    else if (l.watchHint && typeof l.watchHint === 'object' && !Array.isArray(l.watchHint)) {
      watchHint = ['year','brand','family','model','caliber','keywords'].map(k => textField(l.watchHint[k], 80)).filter(Boolean).join(' ').slice(0, 300);
    } else if (l.watchHint !== undefined && l.watchHint !== null) throw fail(400, 'Invalid watchHint.');
    // Optional listing thumbnail for visual matching. Signed CDN URLs are
    // long, so cap generously; anything not https on a Facebook CDN host
    // is rejected rather than stored (no arbitrary hotlinking into the app).
    const imageUrl = textField(l.imageUrl ?? l.image_url, 2000);
    if (imageUrl && !isFacebookImageUrl(imageUrl)) throw fail(400, 'listingMatches imageUrl must be an https Facebook CDN URL.');
    return { listingId, title, price, url, platform: textField(l.platform, 64) || 'Facebook Marketplace', watchHint, imageUrl, photoPath: '' };
  });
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

// Merge a fresh listingMatches push over the stored one. The hourly
// metrics run often cannot read thumbnail URLs (facebook-cli withholds
// signed URLs), so a push without imageUrl must not wipe the photo a
// previous Seller read captured — preserve it per listingId. A push WITH
// a fresh imageUrl wins (signed URLs rotate/expire). Listings absent from
// the new push are dropped: it is the current active set.
function mergeListingMatches(previousItems, nextItems) {
  const prevById = new Map((Array.isArray(previousItems) ? previousItems : [])
    .filter(l => l && l.listingId)
    .map(l => [String(l.listingId), l]));
  return (nextItems || []).map(l => {
    const prev = prevById.get(String(l.listingId));
    if (!prev) return l;
    const merged = { ...l };
    if (!merged.imageUrl && prev.imageUrl) merged.imageUrl = prev.imageUrl;
    // Keep the durable Storage copy unless this push brought a different
    // cover photo whose copy failed — then the fresh URL must win over a
    // stale stored photo.
    if (!merged.photoPath && prev.photoPath && (!l.imageUrl || l.imageUrl === prev.imageUrl)) {
      merged.photoPath = prev.photoPath;
    }
    return merged;
  });
}

// --- Listing photo -> Supabase Storage ----------------------------------
// Cameron does not want the watch photo to be an expiring CDN URL. On
// ingest, copy each listing thumbnail into the private bucket and record
// photoPath; the client resolves it to a signed URL at render. Every
// failure is non-fatal (bucket SQL not run yet, expired URL, oversized):
// the item keeps imageUrl as fallback and the next hourly push retries.
const PHOTO_BUCKET = 'second-era-watch-photos';
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const listingPhotoPath = (ownerIdValue, listingId) => ownerIdValue + '/listing-' + listingId + '.jpg';

async function downloadListingPhoto(imageUrl, fetchImpl) {
  if (!isFacebookImageUrl(imageUrl)) throw new Error('Not a Facebook CDN image URL.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  let r;
  try {
    r = await fetchImpl(imageUrl, { signal: controller.signal, redirect: 'follow' });
  } finally { clearTimeout(timer); }
  if (!r.ok) throw new Error('Photo download HTTP ' + r.status + '.');
  // A redirect must not bounce the server fetch to an arbitrary host.
  if (r.url && !isFacebookImageUrl(r.url)) throw new Error('Photo redirect left Facebook CDN.');
  const type = String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!PHOTO_TYPES[type]) throw new Error('Photo is not a jpeg/png/webp image (' + (type || 'unknown type') + ').');
  const declared = Number(r.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_PHOTO_BYTES) throw new Error('Photo over size cap.');
  const bytes = Buffer.from(await r.arrayBuffer());
  if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) throw new Error('Photo empty or over size cap.');
  return { bytes, contentType: type };
}

async function uploadListingPhoto(path, photo, fetchImpl) {
  const r = await fetchImpl(supabaseUrl() + '/storage/v1/object/' + PHOTO_BUCKET + '/' + path, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: 'Bearer ' + env.SUPABASE_SERVICE_ROLE_KEY,
      'Content-Type': photo.contentType,
      'x-upsert': 'true',
      'Cache-Control': '3600',
    },
    body: photo.bytes,
  });
  if (!r.ok) throw new Error('Storage upload HTTP ' + r.status + '.');
}

// Copy photos for items carrying imageUrl. Skips the download when the
// stored item already has this exact URL copied (hourly re-push of the
// same capture); a rotated signed URL re-copies, refreshing the cover.
// Mutates items in place (sets photoPath); returns how many are stored.
async function storeListingPhotos(items, ownerIdValue, previousItems, fetchImpl = fetch) {
  const prevById = new Map((Array.isArray(previousItems) ? previousItems : [])
    .filter(l => l && l.listingId).map(l => [String(l.listingId), l]));
  let stored = 0;
  for (const item of items || []) {
    if (!item.imageUrl) continue;
    const prev = prevById.get(String(item.listingId));
    if (prev && prev.photoPath && prev.imageUrl === item.imageUrl) {
      item.photoPath = prev.photoPath;
      stored++;
      continue;
    }
    try {
      const photo = await downloadListingPhoto(item.imageUrl, fetchImpl);
      const path = listingPhotoPath(ownerIdValue, item.listingId);
      await uploadListingPhoto(path, photo, fetchImpl);
      item.photoPath = path;
      stored++;
    } catch { /* non-fatal: imageUrl fallback stays, next push retries */ }
  }
  return stored;
}

async function writeIngest({ metrics, listingMatches }, agent) {
  const id = await ownerId();
  const path = '/rest/v1/second_era_workspaces?owner_id=eq.' + encodeURIComponent(id);
  let photosStored = 0;
  if (listingMatches && listingMatches.some(l => l.imageUrl)) {
    // Pre-read only to skip re-downloading photos already copied; the
    // revision-guarded write below remains authoritative.
    const rows = await db(path + '&select=payload').catch(() => []);
    const previous = Array.isArray(rows) && rows[0] ? rows[0].payload?.listingMatches?.items : [];
    photosStored = await storeListingPhotos(listingMatches, id, previous).catch(() => 0);
  }
  for (let attempt = 0; attempt < 5; attempt++) {
    const rows = await db(path + '&select=revision,payload');
    if (!Array.isArray(rows) || rows.length !== 1) throw fail(409, 'Owner workspace not found.');
    const current = rows[0];
    const payload = { ...current.payload };
    if (metrics) {
      payload.sellerMetricsHistory = appendSellerMetricsHistory(current.payload?.sellerMetricsHistory, current.payload?.sellerMetrics, metrics);
      payload.sellerMetrics = { ...metrics, provenance: { via: 'agent-ingest', agent, source: metrics.source, ingestedAt: new Date().toISOString() } };
    }
    if (listingMatches) {
      // Replace the pending-review list only. Confirmed matches live on the
      // watches themselves and dismissals in listingMatchDismissed, neither
      // of which this endpoint touches, so a re-push cannot resurrect them.
      payload.listingMatches = { items: mergeListingMatches(current.payload?.listingMatches?.items, listingMatches), provenance: { via: 'agent-ingest', agent, source: 'facebook-marketplace', ingestedAt: new Date().toISOString() } };
    }
    const rev = Number(current.revision);
    const written = await db(path + '&revision=eq.' + rev + '&select=revision', {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ revision: rev + 1, payload }),
    });
    if (Array.isArray(written) && written.length === 1) return { revision: rev + 1, photosStored };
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
    const hasMetrics = body.sellerMetrics !== undefined || body.totals !== undefined;
    const hasMatches = body.listingMatches !== undefined;
    if (!hasMetrics && !hasMatches) throw fail(400, 'Send sellerMetrics and/or listingMatches.');
    const metrics = hasMetrics ? validateSellerMetrics(body.sellerMetrics || body) : null;
    const listingMatches = hasMatches ? validateListingMatches(body.listingMatches) : null;
    const agent = textField(body.agent, 64) || 'agent';
    const { revision, photosStored } = await writeIngest({ metrics, listingMatches }, agent);
    return res.status(200).json({ ok: true, revision, fetchedAt: metrics ? metrics.fetchedAt : null, listingMatches: listingMatches ? listingMatches.length : null, photosStored });
  } catch (e) {
    return res.status(e.status || 500).json({ error: e.status ? e.message : 'Agent ingest unavailable. Check server configuration.' });
  }
};
module.exports.validateSellerMetrics = validateSellerMetrics;
module.exports.validateListingMatches = validateListingMatches;
module.exports.mergeListingMatches = mergeListingMatches;
module.exports.authorized = authorized;
module.exports.appendSellerMetricsHistory = appendSellerMetricsHistory;
module.exports.MAX_HISTORY = MAX_HISTORY;
module.exports.storeListingPhotos = storeListingPhotos;
module.exports.downloadListingPhoto = downloadListingPhoto;
module.exports.listingPhotoPath = listingPhotoPath;
module.exports.PHOTO_BUCKET = PHOTO_BUCKET;
