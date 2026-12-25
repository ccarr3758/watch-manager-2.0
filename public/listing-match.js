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
  const norm = v => String(v || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const tokens = v => norm(v).split(' ').filter(t => t && !STOP.has(t));
  const yearOf = v => { const m = String(v || '').match(/\b(19\d{2}|20\d{2})\b/); return m ? m[1] : ''; };
  const watchName = w => String(w.displayName || w.model || 'Watch');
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
    let score = 0;
    const title = norm(listing.title), hint = norm(typeof listing.watchHint === 'string' ? listing.watchHint : JSON.stringify(listing.watchHint || ''));
    const text = norm(watchText(w));
    const titleTokens = new Set(tokens(listing.title)), watchTokens = new Set(tokens(watchText(w)));
    let overlap = 0;
    for (const t of titleTokens) if (watchTokens.has(t)) overlap++;
    if (overlap) { score += overlap * 6; reasons.push(overlap + ' title word' + (overlap === 1 ? '' : 's')); }
    for (const k of KEYWORDS) {
      if (title.includes(k) && text.includes(k)) { score += 18; reasons.push(k); }
      else if (hint.includes(k) && text.includes(k)) { score += 10; reasons.push('hint: ' + k); }
    }
    const listingYear = yearOf(listing.title) || yearOf(hint), watchYear = String(w.year || yearOf(watchName(w)) || '');
    if (listingYear && watchYear) {
      if (listingYear === watchYear) { score += 30; reasons.push(listingYear); }
      else { score -= 25; reasons.push('year differs (' + watchYear + ')'); }
    }
    const caliber = norm(w.caliber).replace(' ', '');
    if (caliber && title.replace(/ /g, '').includes(caliber)) { score += 25; reasons.push(String(w.caliber).toUpperCase()); }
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
    return { watch: w, score, reasons };
  }
  // Ranked suggestions for one listing. claimedWatchIds = watches already
  // suggested/confirmed for other listings in this review batch, so two
  // listings don't both claim the same watch.
  function suggest(listing, watches, claimedWatchIds) {
    const ranked = (watches || []).map(w => scoreWatch(listing, w, claimedWatchIds)).filter(Boolean)
      .sort((a, b) => b.score - a.score || watchName(a.watch).localeCompare(watchName(b.watch)));
    const top = ranked[0], second = ranked[1];
    const confidence = !top || top.score < 18 ? 'low'
      : top.score >= 55 && (!second || top.score - second.score >= 15) ? 'high' : 'medium';
    return { ranked, suggested: confidence === 'low' ? null : top, confidence };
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
      matchedAt: today, matchSource: 'agent-review',
    };
    w.listings = (Array.isArray(w.listings) ? w.listings : []).filter(l => l.platform !== platform);
    w.listings.push(entry);
    w.stage = 'Listed';
    w.platform = platform;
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
  // Inventory with no live listing that looks sellable now. displayStage is
  // beta2's stageDisplay (QC-aware); fall back to raw stage.
  function readyToList(state, displayStage) {
    const show = typeof displayStage === 'function' ? displayStage : w => w.stage;
    return (state?.watches || []).filter(w => eligible(w)
      && !(w.listings || []).some(l => l.status === 'Listed')
      && (show(w) === 'Ready to list' || (w.stage === 'Testing' && (w.timingApproved || w.functionalApproved))));
  }
  return { pendingListings, matchedListingIds, suggest, scoreWatch, applyMatch, dismiss, readyToList, eligible, watchName };
});
