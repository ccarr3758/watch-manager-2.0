/* Inventory <-> Marketplace listing matching.
 *
 * The agent cannot read state.watches (agent-ingest is write-only and scoped),
 * so matching happens here, in Cameron's signed-in session, where the real
 * inventory is already loaded. The agent pushes active listings
 * (state.listingMatches); this module suggests a watch per listing from
 * title/year/model/caliber/price/stage, and Cameron confirms or changes it.
 * Nothing is auto-matched: applyMatch only runs on his Confirm tap.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SecondEraListingMatch = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const STOP = new Set(['the','and','for','with','watch','watches','vintage','timex','mens','men','womens','women','serviced','regulated','running','like','new','dial','case','tone','gold','silver','black','white','champagne','date','day','mechanical','automatic','quartz','electric','self','wind']);
  const KEYWORDS = ['marlin','viscount','mercury','electric','diver','ufo','pulsar','telephone','cushion','crosshair','sunburst','field','dynabeat','sprite','camper','ironman','expedition','m69','m32','m105','m104','m31','m27','m25','m24','m79'];
  // Model/family words that count as identity evidence for a suggestion.
  // Descriptive dial/case traits (sunburst, cushion, crosshair, field) score
  // points but never justify a suggestion on their own — neither do year or
  // price. A 1972 Marlin must not suggest a 1972 Electric on year alone.
  const MODEL_KEYWORDS = new Set(['marlin','viscount','mercury','electric','diver','ufo','pulsar','telephone','dynabeat','sprite','camper','ironman','expedition']);
  const norm = v => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const tokens = v => norm(v).split(' ').filter(t => t && !STOP.has(t));
  const yearOf = v => { const m = String(v || '').match(/\b(19\d{2}|20\d{2})\b/); return m ? m[1] : ''; };
  const watchName = w => String(w.displayName || w.model || 'Watch');
  // Best existing photo for visual comparison; '' when the watch has none
  // (picker shows a placeholder). Finished first: closest to listing shot.
  const watchPhoto = w => String(w?.photos?.finished || w?.photos?.found || w?.photos?.movement || '');
  const listingImageUrl = l => {
    const url = String(l?.imageUrl || l?.image_url || '').trim();
    return /^https:\/\//i.test(url) ? url : '';
  };
  // Durable copy of the listing photo in Supabase Storage, stored by
  // agent-ingest at <ownerId>/listing-<listingId>.jpg. Preferred over the
  // signed CDN URL, which expires: the watch photo value becomes a
  // storage:// reference the client resolves to a signed URL at render.
  const listingPhotoPath = l => {
    const path = String(l?.photoPath || '').trim();
    return /^[A-Za-z0-9_-]+\/listing-[A-Za-z0-9_-]+\.(jpg|png|webp)$/.test(path) ? path : '';
  };
  const listingPhotoRef = l => {
    const path = listingPhotoPath(l);
    return path ? 'storage://second-era-watch-photos/' + path : listingImageUrl(l);
  };
  const hasAnyPhoto = w => {
    const photos = w?.photos || {};
    return ['finished','found','movement'].some(k => String(photos[k] || '').trim()
      || (Array.isArray(photos['extra_' + k]) && photos['extra_' + k].some(src => String(src || '').trim())));
  };
  // Carry the listing's main photo into the watch record as its finished
  // photo, but only when the watch has no photo of its own — Cameron's own
  // shots are never displaced. The value is the durable Storage reference
  // when ingest copied the photo into Supabase, else the signed Facebook
  // CDN URL (which expires; marked marketplace-import so
  // backfillListingPhotos can upgrade/refresh it on the next push, and
  // renderers fall back to a placeholder if it breaks meanwhile).
  function carryListingPhoto(w, listing) {
    const url = listingPhotoRef(listing);
    if (!w || !url || hasAnyPhoto(w)) return false;
    if (!w.photos || typeof w.photos !== 'object') w.photos = { found: '', movement: '', finished: '' };
    w.photos.finished = url;
    w.photoSources = { ...(w.photoSources || {}), finished: 'marketplace-import' };
    w.fieldOrigins = { ...(w.fieldOrigins || {}), finishedPhoto: 'marketplace-import' };
    return true;
  }
  // Backfill/refresh photos for watches already matched or imported before
  // the listing photo was carried over (or whose signed URL has rotated).
  // Runs on render: state mutates in memory, the next save persists it, and
  // re-running is a no-op. Only marketplace-import photos are refreshed;
  // a watch with Cameron's own photo is left alone.
  function backfillListingPhotos(state) {
    const items = Array.isArray(state?.listingMatches?.items) ? state.listingMatches.items : [];
    const freshById = new Map(items.map(l => [listingIdOf(l), l]).filter(([, l]) => listingPhotoRef(l)));
    let changed = 0;
    for (const w of state?.watches || []) {
      for (const entry of w.listings || []) {
        if (entry.status !== 'Listed') continue;
        const freshListing = freshById.get(listingIdOf(entry)) || entry;
        const fresh = listingPhotoRef(freshListing);
        if (!fresh) continue;
        const freshUrl = listingImageUrl(freshListing), freshPath = listingPhotoPath(freshListing);
        if (freshUrl && entry.imageUrl !== freshUrl) { entry.imageUrl = freshUrl; changed++; }
        if (freshPath && entry.photoPath !== freshPath) { entry.photoPath = freshPath; changed++; }
        if (!hasAnyPhoto(w)) {
          if (carryListingPhoto(w, freshListing)) changed++;
        } else if (w.photos?.finished && w.photos.finished !== fresh
          && (w.photoSources?.finished === 'marketplace-import'
            || w.fieldOrigins?.finishedPhoto === 'marketplace-import')) {
          w.photos.finished = fresh;
          w.photoSources = { ...(w.photoSources || {}), finished: 'marketplace-import' };
          changed++;
        }
      }
    }
    return changed;
  }
  const eligible = w => w && w.stage !== 'Sold' && !w.disassembled && w.category !== 'Parts / donor';
  const listingIdOf = l => String(l?.listingId || l?.id || '');

  function matchedListingIds(state) {
    const ids = new Set();
    for (const w of state?.watches || []) for (const l of w.listings || []) {
      const id = listingIdOf(l);
      if (id && l.status === 'Listed') ids.add(id);
    }
    return ids;
  }
  function dismissedIds(state) {
    const d = state?.listingMatchDismissed;
    if (Array.isArray(d)) return new Set(d.map(String));
    if (d && typeof d === 'object') return new Set(Object.keys(d));
    return new Set();
  }
  // Listings the agent pushed that still need Cameron's call: not already
  // matched to a watch, not dismissed as not-in-inventory.
  function pendingListings(state) {
    const items = Array.isArray(state?.listingMatches?.items) ? state.listingMatches.items : [];
    const matched = matchedListingIds(state), dismissed = dismissedIds(state);
    return items.filter(l => l && listingIdOf(l) && l.title && !matched.has(listingIdOf(l)) && !dismissed.has(listingIdOf(l)));
  }
  function watchText(w) {
    return [w.displayName, w.model, w.family, w.factualModel, w.dialText, w.brand, w.caliber, w.code, w.dialCode, w.movementType, w.category].filter(Boolean).join(' ');
  }
  function scoreWatch(listing, w, claimedWatchIds) {
    if (!eligible(w)) return null;
    const reasons = [];
    let score = 0, evidence = false;
    const title = norm(listing.title), hint = norm(typeof listing.watchHint === 'string' ? listing.watchHint : JSON.stringify(listing.watchHint || ''));
    const text = norm(watchText(w));
    const titleTokens = new Set(tokens(listing.title)), watchTokens = new Set(tokens(watchText(w)));
    let overlap = 0;
    for (const t of titleTokens) if (watchTokens.has(t)) overlap++;
    if (overlap) { score += overlap * 6; reasons.push(overlap + ' title word' + (overlap === 1 ? '' : 's')); }
    for (const k of KEYWORDS) {
      if (title.includes(k) && text.includes(k)) { score += 18; reasons.push(k); if (MODEL_KEYWORDS.has(k) || /^m\d+$/.test(k)) evidence = true; }
      else if (hint.includes(k) && text.includes(k)) { score += 10; reasons.push('hint: ' + k); if (MODEL_KEYWORDS.has(k) || /^m\d+$/.test(k)) evidence = true; }
    }
    // The watch's own recorded family/model appearing in the title is
    // identity evidence even when it is not a known keyword.
    for (const field of [w.family, w.factualModel]) {
      for (const t of tokens(field)) {
        if (t.length >= 3 && titleTokens.has(t)) evidence = true;
      }
    }
    const listingYear = yearOf(listing.title) || yearOf(hint), watchYear = String(w.year || yearOf(watchName(w)) || '');
    if (listingYear && watchYear) {
      if (listingYear === watchYear) { score += 30; reasons.push(listingYear); }
      else { score -= 25; reasons.push('year differs (' + watchYear + ')'); }
    }
    const caliber = norm(w.caliber).replace(' ', '');
    if (caliber && title.replace(/ /g, '').includes(caliber)) { score += 25; reasons.push(String(w.caliber).toUpperCase()); evidence = true; }
    const price = Number(listing.price), target = Number(w.targetPrice);
    if (Number.isFinite(price) && price > 0 && Number.isFinite(target) && target > 0) {
      if (price === target) { score += 20; reasons.push('price matches target'); }
      else if (Math.abs(price - target) / target <= 0.1) { score += 10; reasons.push('price near target'); }
      else if (Math.abs(price - target) / target > 0.5) score -= 10;
    }
    if (w.stage === 'Listed') { score += 8; reasons.push('already Listed stage'); }
    else if (w.stage === 'Testing') score += 3;
    else if (w.stage === 'Sourced' || w.stage === 'Bench') score -= 5;
    if (claimedWatchIds && claimedWatchIds.has(w.id)) score -= 40;
    if ((w.listings || []).some(l => l.status === 'Listed' && listingIdOf(l) && listingIdOf(l) !== listingIdOf(listing))) { score -= 25; reasons.push('listed elsewhere'); }
    // Conflicting model/family identity cancels evidence: a Diver listing
    // must not suggest an Electric watch just because both share an M32.
    const titleModels = [...MODEL_KEYWORDS].filter(k => title.includes(k));
    const watchModels = [...MODEL_KEYWORDS].filter(k => text.includes(k));
    if (titleModels.length && watchModels.length && !titleModels.some(k => watchModels.includes(k))) {
      evidence = false; score -= 25; reasons.push('model differs (' + watchModels.join('/') + ')');
    }
    return { watch: w, score, reasons, evidence };
  }
  // Ranked suggestions for one listing. claimedWatchIds = watches already
  // suggested/confirmed for other listings in this review batch, so two
  // listings don't both claim the same watch.
  function suggest(listing, watches, claimedWatchIds) {
    const ranked = (watches || []).map(w => scoreWatch(listing, w, claimedWatchIds)).filter(Boolean)
      .sort((a, b) => b.score - a.score || watchName(a.watch).localeCompare(watchName(b.watch)));
    // A suggestion requires model/family/caliber evidence. Year, price,
    // stage, or descriptive traits alone never suggest — the listing is
    // probably not in inventory yet, and Cameron can add it as Listed.
    const candidates = ranked.filter(r => r.evidence && r.score >= 18 && !(claimedWatchIds && claimedWatchIds.has(r.watch.id)));
    const top = candidates[0], second = candidates[1];
    const confidence = !top ? 'low'
      : top.score >= 55 && (!second || top.score - second.score >= 15) ? 'high' : 'medium';
    return { ranked, suggested: top || null, confidence };
  }
  // Confirm a match: writes the channel entry + Listed stage. One entry per
  // platform (same convention as the listing wizard); other platforms kept.
  function applyMatch(state, listing, watchId, today) {
    const listingId = listingIdOf(listing);
    if (!listingId) throw new Error('Listing has no id.');
    const w = (state.watches || []).find(x => x.id === watchId);
    if (!w) throw new Error('Watch not found.');
    if (!eligible(w)) throw new Error('That watch is sold or a donor.');
    const other = (state.watches || []).find(x => x.id !== watchId && (x.listings || []).some(l => listingIdOf(l) === listingId && l.status === 'Listed'));
    if (other) throw new Error('Already matched to ' + watchName(other) + '.');
    const platform = listing.platform || 'Facebook Marketplace';
    const price = Number.isFinite(Number(listing.price)) ? Number(listing.price) : null;
    const entry = {
      platform, listingId,
      url: listing.url || ('https://www.facebook.com/marketplace/item/' + listingId),
      price, title: listing.title || '', status: 'Listed', updated: today,
      matchedAt: today, matchSource: 'agent-review', imageUrl: listingImageUrl(listing), photoPath: listingPhotoPath(listing),
    };
    w.listings = (Array.isArray(w.listings) ? w.listings : []).filter(l => l.platform !== platform);
    w.listings.push(entry);
    w.stage = 'Listed';
    w.platform = platform;
    carryListingPhoto(w, listing);
    if (!Number(w.targetPrice) && price) w.targetPrice = price;
    if (Array.isArray(state.listingMatchDismissed)) state.listingMatchDismissed = state.listingMatchDismissed.filter(id => String(id) !== listingId);
    return w;
  }
  function dismiss(state, listingId) {
    const id = String(listingId || '');
    if (!id) return;
    const current = Array.isArray(state.listingMatchDismissed) ? state.listingMatchDismissed.map(String) : [];
    if (!current.includes(id)) current.push(id);
    state.listingMatchDismissed = current.slice(-200);
  }
  // --- Import a listing that is not in inventory yet ---------------------
  // Most listed watches were never entered, so matching alone dead-ends.
  // Parse identity from Cameron's own listing title; anything the title
  // does not state stays unknown (cost included — never invented).
  const BRANDS = ['Timex','Pulsar','Lorus','Armitron','Caravelle','Bulova','Seiko','Citizen','Casio','Waltham','Elgin','Hamilton','Gruen','Benrus'];
  const FAMILIES = [['telephone dial','Telephone Dial'],['marlin','Marlin'],['viscount','Viscount'],['mercury','Mercury'],['dynabeat','Dynabeat'],['sprite','Sprite'],['camper','Camper'],['ironman','Ironman'],['expedition','Expedition'],['ufo','UFO'],['diver','Diver'],['electric','Electric']];
  function parseListingTitle(title) {
    const raw = String(title || ''), t = ' ' + norm(raw) + ' ';
    const year = yearOf(raw);
    const brand = BRANDS.find(b => t.includes(' ' + b.toLowerCase() + ' ')) || '';
    const family = (FAMILIES.find(([k]) => t.includes(' ' + k + ' ') || t.includes(' ' + k + 's ')) || [])[1] || '';
    const caliberMatch = raw.match(/\bM(\d{2,3})\b/i);
    const caliber = caliberMatch ? 'M' + caliberMatch[1] : '';
    const calendar = /\bday[ -]?date\b/i.test(raw) ? 'day-date' : /\bdate\b/i.test(raw) ? 'date' : '';
    let movementType = 'Unconfirmed', movementWord = '';
    if (t.includes(' dynabeat ')) { movementType = 'Dynabeat'; movementWord = 'Dynabeat'; }
    else if (t.includes(' electric ')) { movementType = 'Electric'; movementWord = 'Electric'; }
    else if (t.includes(' quartz ')) { movementType = 'Quartz'; movementWord = 'Quartz'; }
    else if (/\b(automatic|self[ -]?wind)\b/i.test(raw)) { movementWord = 'Automatic'; movementType = brand === 'Timex' ? 'Automatic · pin-lever' : 'Unconfirmed'; }
    else if (/\bmechanical\b/i.test(raw)) { movementWord = 'Mechanical'; movementType = brand === 'Timex' ? 'Mechanical · pin-lever' : 'Unconfirmed'; }
    // Caliber refines movement when the title names one (M32/M105/M69...).
    const calNum = caliber.replace('M', '');
    if (['31','32','33','79'].includes(calNum)) { movementType = 'Automatic · pin-lever'; movementWord = movementWord || 'Automatic'; }
    else if (['24','25','27','40','104','105'].includes(calNum)) { movementType = 'Mechanical · pin-lever'; movementWord = movementWord || 'Mechanical'; }
    else if (calNum === '69') { movementType = 'Electric'; movementWord = movementWord || 'Electric'; }
    const trait = ['self wind','crosshair','sunburst','cushion'].find(k => t.includes(' ' + k + ' ')) || '';
    const traitLabel = trait === 'self wind' ? 'Self-Wind' : trait ? trait[0].toUpperCase() + trait.slice(1) : '';
    const womens = /\bwomen'?s\b/i.test(raw) ? "Women's" : '';
    const parts = [year, brand, family, womens, traitLabel, movementWord,
      calendar === 'day-date' ? 'Day-Date' : calendar === 'date' ? 'Date' : ''].filter(Boolean);
    const displayName = [...new Set(parts)].join(' ') || raw.trim() || 'Watch';
    return { year, brand, family, caliber, calendar, movementType, displayName };
  }
  let importSeq = 0;
  const defaultId = () => (globalThis.crypto?.randomUUID?.()) || ('id_' + Date.now() + '_' + (++importSeq) + '_' + Math.random().toString(36).slice(2));
  // Create the watch record for a listing Cameron confirms is his but was
  // never entered: stage Listed, asking = listing price, cost unknown.
  function addListingAsWatch(state, listing, today, idGen) {
    const listingId = listingIdOf(listing);
    if (!listingId) throw new Error('Listing has no id.');
    if (matchedListingIds(state).has(listingId)) throw new Error('That listing is already in inventory.');
    const p = parseListingTitle(listing.title);
    const platform = listing.platform || 'Facebook Marketplace';
    const price = Number.isFinite(Number(listing.price)) ? Number(listing.price) : null;
    const watch = {
      id: (idGen || defaultId)(),
      model: p.displayName, displayName: p.displayName, nameOrigin: 'system',
      brand: p.brand, factualModel: '', family: p.family, dialText: '',
      calendar: p.calendar, code: '', modelRef: '', caliber: p.caliber,
      year: p.year ? Number(p.year) : '', movementType: p.movementType,
      category: /diver|telephone/i.test(p.family) ? 'Home run (diver / telephone dial)'
        : (p.brand || p.family) ? 'Standard vintage' : 'Unclassified',
      condition: 'Unassessed', running: 'Unknown',
      crystalCondition: 'Unassessed', caseCondition: 'Unassessed', dialCondition: 'Unassessed',
      source: 'Marketplace import', purchaseDate: '',
      stage: 'Listed',
      buyCost: null, purchasePrice: null, inboundShipping: null, purchaseTax: null,
      partsCost: null, estimatedPartsCost: null, costUnknown: true,
      targetPrice: price, targetOrigin: 'marketplace-import',
      estimatedFeePct: 15, estimatedOutboundShipping: 0,
      platform, lugWidth: '', crystalSize: '', sizing: '',
      timingApproved: false, avgRate: null, checklist: Array(8).fill(false),
      photos: { found: '', movement: '', finished: listingPhotoRef(listing) },
      photoSources: listingPhotoRef(listing) ? { finished: 'marketplace-import' } : {},
      fieldOrigins: { brand: 'listing-title', family: 'listing-title', caliber: 'listing-title', year: 'listing-title', calendar: 'listing-title', movementType: 'listing-title', ...(listingPhotoRef(listing) ? { finishedPhoto: 'marketplace-import' } : {}) },
      importedFromListingId: listingId, importedAt: today,
      notes: 'Imported from ' + platform + ' listing ' + listingId + ' on ' + today + '; cost unknown.',
      listings: [{
        platform, listingId,
        url: listing.url || ('https://www.facebook.com/marketplace/item/' + listingId),
        price, title: listing.title || '', status: 'Listed', updated: today,
        matchedAt: today, matchSource: 'marketplace-import', imageUrl: listingImageUrl(listing), photoPath: listingPhotoPath(listing),
      }],
    };
    if (!Array.isArray(state.watches)) state.watches = [];
    state.watches.push(watch);
    if (Array.isArray(state.listingMatchDismissed)) state.listingMatchDismissed = state.listingMatchDismissed.filter(id => String(id) !== listingId);
    return watch;
  }
  // Bulk import every still-pending listing. Already-matched listings are
  // skipped by pendingListings, so re-running cannot duplicate watches.
  function addAllUnmatched(state, today, idGen) {
    return pendingListings(state).map(listing => addListingAsWatch(state, listing, today, idGen));
  }
  // Inventory with no live listing that looks sellable now. displayStage is
  // beta2's stageDisplay (QC-aware); fall back to raw stage.
  function readyToList(state, displayStage) {
    const show = typeof displayStage === 'function' ? displayStage : w => w.stage;
    return (state?.watches || []).filter(w => eligible(w)
      && !(w.listings || []).some(l => l.status === 'Listed')
      && (show(w) === 'Ready to list' || (w.stage === 'Testing' && (w.timingApproved || w.functionalApproved))));
  }
  return { pendingListings, matchedListingIds, suggest, scoreWatch, applyMatch, dismiss, readyToList, eligible, watchName, watchPhoto, listingImageUrl, listingPhotoPath, listingPhotoRef, hasAnyPhoto, carryListingPhoto, backfillListingPhotos, parseListingTitle, addListingAsWatch, addAllUnmatched };
});
