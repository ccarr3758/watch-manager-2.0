/* Durable watch-photo references.
 *
 * A watch photo value is normally a data: URL (Cameron's own shots, stored
 * in the workspace) or an https URL (legacy signed Facebook CDN link).
 * Listing photos copied into Supabase Storage by agent-ingest are stored
 * as a reference instead:
 *   storage://second-era-watch-photos/<ownerId>/listing-<listingId>.jpg
 * Photos Cameron picks on the watch-detail slots are uploaded the same
 * way by uploadWatchPhoto() below:
 *   storage://second-era-watch-photos/<uid>/watch-<id>-<slot>-<sha256>.jpg
 * The caller keeps the data: URL when the upload fails, so a photo is
 * never lost to a Storage/network error.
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
  let userOverride = null;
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

  // Upload a compressed data: URL photo to the private bucket and return
  // its storage ref, or '' on any failure (caller keeps the data URL).
  // Path is <ownerId>/<hint>-<contentHash>.jpg: owner-folder RLS applies,
  // identical photos dedupe to one object, upsert makes retries safe.
  function ownerId() {
    if (userOverride) return userOverride();
    try { return (typeof cloud !== 'undefined' && cloud.user && cloud.user.id) || ''; } catch { return ''; }
  }
  async function contentHash(text) {
    try {
      const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return [...new Uint8Array(digest)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
    } catch {
      let h = 5381; for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
      return h.toString(16).padStart(8, '0');
    }
  }
  function dataUrlBlob(dataUrl) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!m) return null;
    const bin = globalThis.atob(m[2]), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { blob: new Blob([bytes], { type: m[1] }), ext: m[1] === 'image/png' ? 'png' : m[1] === 'image/webp' ? 'webp' : 'jpg' };
  }
  async function upload(dataUrl, hint) {
    const c = client(), uid = ownerId(), parsed = dataUrlBlob(dataUrl);
    if (!c || !uid || !parsed) return '';
    const safeHint = String(hint || 'photo').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'photo';
    const path = uid + '/' + safeHint + '-' + (await contentHash(String(dataUrl))) + '.' + parsed.ext;
    try {
      const { error } = await c.storage.from(BUCKET).upload(path, parsed.blob, { upsert: true, contentType: parsed.blob.type });
      return error ? '' : storageRef(path);
    } catch { return ''; }
  }
  // data: URL -> storage ref when the upload lands, else the data URL
  // itself; refs/https/empty pass through unchanged.
  async function storePhoto(value, hint) {
    const v = String(value || '');
    if (!v.startsWith('data:image/')) return v;
    return (await upload(v, hint)) || v;
  }

  // --- Upload a chosen watch-detail photo ---
  const SLOTS = ['found', 'movement', 'finished'];
  const safeSegment = value => String(value || '').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  function dataUrlToBlob(dataUrl) {
    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
    if (!match) throw new Error('Photo is not a JPEG/PNG/WebP data URL');
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: match[1] });
  }
  async function sha256Hex(blob) {
    const subtle = globalThis.crypto?.subtle;
    if (subtle?.digest) {
      const digest = await subtle.digest('SHA-256', await blob.arrayBuffer());
      return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Non-secure-context fallback: deterministic content hash for the name
    // only (dedupe), never used as an integrity claim.
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (const b of bytes) { h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0; h2 = Math.imul(h2 ^ b, 0x85ebca6b) >>> 0; }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }
  // Uploads the compressed data URL and returns its storage ref.
  // Throws on any failure; the caller falls back to the data URL.
  async function uploadWatchPhoto({ userId, watchId, slot, dataUrl } = {}) {
    const uid = safeSegment(userId), id = safeSegment(watchId);
    if (!uid || !id) throw new Error('Sign in before uploading a photo');
    if (!SLOTS.includes(slot)) throw new Error('Unknown photo slot: ' + slot);
    const c = client();
    if (!c) throw new Error('Storage client unavailable');
    const blob = dataUrlToBlob(dataUrl);
    const path = uid + '/watch-' + id + '-' + slot + '-' + (await sha256Hex(blob)) + '.jpg';
    const { error } = await c.storage.from(BUCKET).upload(path, blob, {
      contentType: blob.type, upsert: true, cacheControl: '3600',
    });
    if (error) throw error;
    // Prime the render cache with the local copy so the slot paints
    // instantly without a signed-URL round trip.
    cache.set(path, { url: String(dataUrl), expiresAt: Date.now() + CACHE_MS });
    failedAt.delete(path);
    return storageRef(path);
  }

  return {
    BUCKET, isStorageRef, storagePath, storageRef, listingPhotoValue,
    resolve, resolveAsync, resolveListing, upload, storePhoto, uploadWatchPhoto,
    // Test hooks.
    _setClient: fn => { clientOverride = fn; },
    _setUser: fn => { userOverride = fn; },
    _setOnResolved: fn => { onResolvedOverride = fn; },
    _clearCache: () => { cache.clear(); pending.clear(); failedAt.clear(); },
  };
});
