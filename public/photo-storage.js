/* Durable watch-photo references.
 *
 * A watch photo value is normally a data: URL (Cameron's own shots, stored
 * in the workspace) or an https URL (legacy signed Facebook CDN link).
 * Listing photos copied into Supabase Storage by agent-ingest are stored
 * as a reference instead:
 *   storage://second-era-watch-photos/<ownerId>/listing-<listingId>.jpg
 * The bucket is private, so rendering needs a signed URL. resolve() is
 * synchronous for template rendering: it returns data/https values as-is,
 * a cached signed URL for storage refs, or '' (placeholder) while the
 * first signature is in flight — then triggers one re-render so the photo
 * appears. Signed URLs are cached ~50 minutes (signed for 60).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SecondEraPhoto = api;
  // Template helper used across index.html/beta2.js.
  root.photoSrc = src => api.resolve(src);
})(typeof self !== 'undefined' ? self : this, function (root) {
  const BUCKET = 'second-era-watch-photos';
  const REF_PREFIX = 'storage://' + BUCKET + '/';
  const SIGN_TTL_SECONDS = 3600;
  const CACHE_MS = 50 * 60 * 1000;
  const FAIL_RETRY_MS = 60 * 1000;
  const cache = new Map();   // path -> {url, expiresAt}
  const pending = new Map(); // path -> Promise<string>
  const failedAt = new Map(); // path -> timestamp
  let clientOverride = null;
  let onResolvedOverride = null;
  let rerenderTimer = null;

  const isStorageRef = src => typeof src === 'string' && src.startsWith(REF_PREFIX) && src.length > REF_PREFIX.length;
  const storagePath = src => (isStorageRef(src) ? src.slice(REF_PREFIX.length) : '');
  const storageRef = path => {
    const p = String(path || '').replace(/^\/+/, '');
    return p ? REF_PREFIX + p : '';
  };
  // Listing entry / listingMatches item -> best photo value: the durable
  // Storage copy when ingest stored one, else the (expiring) CDN URL.
  const listingPhotoValue = listing => {
    const path = String(listing?.photoPath || '').trim();
    if (/^[A-Za-z0-9_-]+\/listing-[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(path)) return storageRef(path);
    const url = String(listing?.imageUrl || listing?.image_url || '').trim();
    return /^https:\/\//i.test(url) ? url : '';
  };

  function client() {
    if (clientOverride) return clientOverride();
    try {
      // `cloud` is the app's global session object (index.html).
      if (typeof cloud !== 'undefined' && cloud.ready && cloud.user && cloud.client) return cloud.client;
    } catch { /* not signed in yet */ }
    return null;
  }
  function scheduleRerender() {
    if (onResolvedOverride) { onResolvedOverride(); return; }
    if (rerenderTimer || typeof root.setTimeout !== 'function') return;
    rerenderTimer = root.setTimeout(() => {
      rerenderTimer = null;
      try { if (typeof renderAll === 'function') renderAll(); } catch { /* view not ready */ }
    }, 50);
  }
  function sign(path) {
    if (pending.has(path)) return pending.get(path);
    const c = client();
    if (!c) return Promise.resolve('');
    const job = (async () => {
      try {
        const { data, error } = await c.storage.from(BUCKET).createSignedUrl(path, SIGN_TTL_SECONDS);
        if (error || !data?.signedUrl) throw error || new Error('No signed URL');
        cache.set(path, { url: data.signedUrl, expiresAt: Date.now() + CACHE_MS });
        failedAt.delete(path);
        scheduleRerender();
        return data.signedUrl;
      } catch {
        failedAt.set(path, Date.now());
        return '';
      } finally {
        pending.delete(path);
      }
    })();
    pending.set(path, job);
    return job;
  }
  // Synchronous render resolution. '' means "show the placeholder".
  function resolve(src) {
    const value = String(src || '');
    if (!value) return '';
    if (!isStorageRef(value)) return value; // data: URL or https URL, as before
    const path = storagePath(value);
    const hit = cache.get(path);
    if (hit && hit.expiresAt > Date.now()) return hit.url;
    if (!failedAt.has(path) || Date.now() - failedAt.get(path) > FAIL_RETRY_MS) sign(path);
    return hit ? hit.url : '';
  }
  // For non-render callers (AI description, Lens research) that can wait.
  async function resolveAsync(src) {
    const value = String(src || '');
    if (!isStorageRef(value)) return value;
    const hit = cache.get(storagePath(value));
    if (hit && hit.expiresAt > Date.now()) return hit.url;
    return sign(storagePath(value));
  }
  const resolveListing = listing => resolve(listingPhotoValue(listing));

  return {
    BUCKET, isStorageRef, storagePath, storageRef, listingPhotoValue,
    resolve, resolveAsync, resolveListing,
    // Test hooks.
    _setClient: fn => { clientOverride = fn; },
    _setOnResolved: fn => { onResolvedOverride = fn; },
    _clearCache: () => { cache.clear(); pending.clear(); failedAt.clear(); },
  };
});
