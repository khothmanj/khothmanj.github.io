/*
 * Export readiness ratings and the export scenario (GranaryTrade). Decision support, not policy.
 *
 * For each commodity, five checks are run against editable thresholds:
 *   months of cover (national), year-on-year price change, reserve level (grains held in the reserve),
 *   the share of producing states with a poor season outlook, and national self-sufficiency.
 * Rating: Hold if any Hold rule trips; otherwise Watch if any Watch rule trips; otherwise Open.
 * Every rating returns each rule, its value, its threshold and whether it tripped, so it can be challenged.
 *
 * Export scenario: exporting X tonnes is drawn from surplus states in proportion to their surplus. It lowers
 * national months of cover by X ÷ monthly demand, and shows the effect on deficit states (which lose access
 * to that surplus) as the share of their gap that the export would otherwise have covered.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const C = node ? require('./core.js') : root.GranaryCore;
  const B = node ? require('./balance.js') : root.GranaryBalance;
  const R = node ? require('./risk.js') : root.GranaryRisk;

  const DEFAULT_THRESHOLDS = {
    holdCover: 3, watchCover: 5,             // months
    holdPrice: 30, watchPrice: 20,           // percent, year on year
    holdReserve: 30, watchReserve: 50,       // percent of the reserve target
    watchOutlook: 50,                        // percent of producing states with a poor outlook
    watchSelfSufficiency: 95,                // percent
  };
  const RESERVE_TARGET = 50000;              // tonnes per grain, Granary's illustrative target (sample)
  const PRICE_COMMODITY = { maize: 'maize', rice: 'rice', sorghum: 'sorghum', millet: 'millet', cowpea: 'cowpea', yam: 'yam', cassava: 'gari' };

  // National year-on-year price change for a commodity: average across states that have both months.
  function nationalPriceChange(D, commodity) {
    const p = PRICE_COMMODITY[commodity];
    if (!p) return null;
    const ch = C.codes(D).map((c) => {
      const a = R.price(D, c, p, C.SCENARIO.priceMonth), b = R.price(D, c, p, C.SCENARIO.priceYearAgo);
      return a && b && a.note !== 'National anchor' ? (a.value / b.value - 1) * 100 : null;
    }).filter((x) => x !== null);
    return ch.length ? C.round(C.sum(ch) / ch.length, 1) : null;
  }

  // Share of producing states (top states making 80% of output) with a poor season outlook in the sample season.
  function outlook(D, commodity) {
    const prod = D.production.crops[commodity];
    if (!prod) return null;
    const ranked = Object.entries(prod.states).sort((a, b) => b[1].production_t - a[1].production_t);
    const total = C.sum(ranked.map(([, v]) => v.production_t));
    let acc = 0; const top = [];
    for (const [code, v] of ranked) { top.push(code); acc += v.production_t; if (acc >= total * 0.8) break; }
    // Poor outlook: onset more than 10 days late, or a season at least 15 days shorter than normal.
    const poor = top.filter((c) => { const s = D.season.states[c]; return s.onset - s.normalOnset > 10 || s.length <= s.normalLength - 15; });
    return { share: C.round((poor.length / top.length) * 100), poor, producing: top };
  }

  function rate(D, commodity, opts) {
    opts = opts || {};
    const t = Object.assign({}, DEFAULT_THRESHOLDS, opts.thresholds || {});
    const bal = opts.balance ? opts.balance[commodity] : B.crop(D, commodity);
    const n = bal.national;
    const price = nationalPriceChange(D, commodity);
    const out = outlook(D, commodity);
    const crop = C.cropById[commodity];
    const reservePct = crop.reserve ? C.round((n.reserve / RESERVE_TARGET) * 100) : null;
    const rules = [
      { id: 'cover', label: 'Months of cover', value: n.monthsOfCover, unit: 'months', hold: n.monthsOfCover !== null && n.monthsOfCover < t.holdCover, watch: n.monthsOfCover !== null && n.monthsOfCover < t.watchCover, text: 'Hold below ' + t.holdCover + ' months, watch below ' + t.watchCover },
      { id: 'price', label: 'Price change, year on year', value: price, unit: '%', hold: price !== null && price > t.holdPrice, watch: price !== null && price > t.watchPrice, text: 'Hold above ' + t.holdPrice + '%, watch above ' + t.watchPrice + '%' },
      { id: 'reserve', label: 'Reserve stock against target', value: reservePct, unit: '%', hold: reservePct !== null && reservePct < t.holdReserve, watch: reservePct !== null && reservePct < t.watchReserve, text: crop.reserve ? 'Hold below ' + t.holdReserve + '%, watch below ' + t.watchReserve + '%' : 'Not held in the reserve' },
      { id: 'outlook', label: 'Producing states with a poor season outlook', value: out ? out.share : null, unit: '%', hold: false, watch: out !== null && out.share > t.watchOutlook, text: 'Watch above ' + t.watchOutlook + '%' },
      { id: 'ssr', label: 'National self-sufficiency', value: n.selfSufficiency, unit: '%', hold: false, watch: n.selfSufficiency !== null && n.selfSufficiency < t.watchSelfSufficiency, text: 'Watch below ' + t.watchSelfSufficiency + '%' },
    ].map((r) => Object.assign(r, { result: r.hold ? 'hold' : r.watch ? 'watch' : r.value === null ? 'n/a' : 'ok' }));
    const rating = rules.some((r) => r.hold) ? 'Hold' : rules.some((r) => r.watch) ? 'Watch' : 'Open';
    const why = rules.filter((r) => r.result === rating.toLowerCase()).map((r) => r.label + ': ' + r.value + (r.unit === '%' ? '%' : ' ' + r.unit));
    return { commodity, rating, rules, why, thresholds: t, national: n, priceYoY: price, outlook: out, irrigated: !!crop.irrigated };
  }

  function rateAll(D, opts) {
    opts = opts || {};
    const balance = opts.balance || B.all(D);
    return C.CROPS.map((c) => rate(D, c.id, Object.assign({}, opts, { balance })));
  }

  // "If we export X tonnes of this commodity, what happens?"
  function exportImpact(D, commodity, tonnes, opts) {
    const before = B.crop(D, commodity, opts);
    const after = B.crop(D, commodity, Object.assign({}, opts, { exportsExtra: tonnes }));
    const surplus = Object.entries(before.states).filter(([, r]) => r.balance > 0);
    const totalSurplus = C.sum(surplus.map(([, r]) => r.balance));
    const drawn = Object.fromEntries(surplus.map(([c, r]) => [c, C.round(totalSurplus ? (tonnes * r.balance) / totalSurplus : 0)]));
    const gap = C.sum(before.deficitStates.map((c) => -before.states[c].balance));
    const affordable = totalSurplus - tonnes;                    // surplus left to move to deficit states
    const deficitCoveredBefore = gap ? Math.min(100, (totalSurplus / gap) * 100) : 100;
    const deficitCoveredAfter = gap ? Math.max(0, Math.min(100, (affordable / gap) * 100)) : 100;
    return {
      commodity, tonnes,
      before: { monthsOfCover: before.national.monthsOfCover, balance: before.national.balance },
      after: { monthsOfCover: after.national.monthsOfCover, balance: after.national.balance },
      coverLost: C.round((before.national.monthsOfCover || 0) - (after.national.monthsOfCover || 0), 1),
      drawnFrom: drawn, deficitStates: before.deficitStates, deficitGap: C.round(gap),
      surplus: C.round(totalSurplus),
      deficitCoveredBefore: C.round(deficitCoveredBefore), deficitCoveredAfter: C.round(deficitCoveredAfter),
      exceedsSurplus: tonnes > totalSurplus,
    };
  }

  const api = { DEFAULT_THRESHOLDS, RESERVE_TARGET, rate, rateAll, exportImpact, nationalPriceChange, outlook };
  if (node) module.exports = api;
  else root.GranaryTrade = api;
})(typeof self !== 'undefined' ? self : this);
