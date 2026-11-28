/*
 * Prices, affordability and the food security risk index (GranaryRisk).
 *
 * Prices: real WFP prices where a state has them (Adamawa, Borno, Yobe), otherwise labelled sample prices.
 * A commodity WFP does not monitor in a WFP state falls back to the national sample anchor (labelled).
 *
 * Food basket: a reference basket for a family of five for one month (Granary's own, stated on the Method
 * page). Affordability = basket cost ÷ the national minimum wage (N70,000 a month).
 *
 * Risk index (0 to 100, higher is worse) = weighted average of five component scores. Each component maps
 * a real or sample input onto 0 to 100 with stated anchors. A component with no data for a state is left
 * out and the remaining weights are rescaled, and the result is marked partial. Weights are editable.
 *
 * Severity floor (shown on the Method page): any people in Cadre Harmonisé phase 5 lifts a state's score to
 * at least 70 (Severe); any LGA in phase 4 lifts it to at least 50 (High). A composite score must never hide
 * an emergency the official analysis has already classified.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const C = node ? require('./core.js') : root.GranaryCore;
  const B = node ? require('./balance.js') : root.GranaryBalance;

  const MIN_WAGE = 70000;
  const BASKET = { rice: 10, maize: 15, sorghum: 10, cowpea: 6, gari: 10, yam: 15 }; // kg per month, family of five
  const DEFAULT_WEIGHTS = { need: 35, availability: 15, access: 20, utilisation: 10, stability: 20 };
  const FLOORS = [{ when: 'phase5', min: 70, label: 'People in phase 5 (Catastrophe)' }, { when: 'phase4', min: 50, label: 'An LGA in phase 4 (Emergency)' }];
  const BANDS = [
    { min: 65, id: 'severe', label: 'Severe' },
    { min: 45, id: 'high', label: 'High' },
    { min: 25, id: 'moderate', label: 'Moderate' },
    { min: 0, id: 'low', label: 'Low' },
  ];
  // Anchors: the input value that scores 0 (good) and 100 (bad) for each measure.
  const ANCHORS = {
    share35: [0, 30],            // percent of people in CH phase 3 to 5
    selfSufficiency: [110, 50],  // staple self-sufficiency (all rain-fed staples), percent
    affordability: [0.5, 1.5],   // basket cost ÷ minimum wage
    priceYoY: [0, 40],           // year-on-year staple price change, percent
    wasting: [3, 15], stunting: [15, 50],
    conflict: [0, 80], rainShortfall: [0, 40], ndviShortfall: [0, 25],
  };
  const FLOOD_SCORE = { low: 10, moderate: 45, high: 80 };

  // Price of a commodity in a state for a month, with where it came from.
  function price(D, code, commodity, month) {
    const w = D.pricesWfp.states[code];
    if (w && w[commodity] && w[commodity][month] !== undefined) return { value: w[commodity][month], status: 'sourced', source: 'wfp-prices-hdx' };
    const s = D.prices.states[code];
    if (s && s[commodity] && s[commodity][month] !== undefined) return { value: s[commodity][month], status: 'sample', source: 'granary-method' };
    if (D.prices.anchor[commodity]) return { value: D.prices.anchor[commodity], status: 'sample', source: 'granary-method', note: 'National anchor' };
    return null;
  }

  function basket(D, code, month) {
    month = month || C.SCENARIO.priceMonth;
    const items = Object.entries(BASKET).map(([c, kg]) => { const p = price(D, code, c, month); return { commodity: c, kg, price: p && p.value, status: p && p.status, cost: p ? kg * p.value : 0 }; });
    const cost = C.round(C.sum(items.map((i) => i.cost)));
    const statuses = new Set(items.map((i) => i.status));
    return { cost, affordability: C.round(cost / MIN_WAGE, 2), minWage: MIN_WAGE, items, status: statuses.size === 1 ? [...statuses][0] : 'mixed' };
  }

  // Average year-on-year change across the basket's staples.
  function priceChange(D, code) {
    const changes = Object.keys(BASKET).map((c) => {
      const now = price(D, code, c, C.SCENARIO.priceMonth), then = price(D, code, c, C.SCENARIO.priceYearAgo);
      return now && then && then.value && now.note !== 'National anchor' ? (now.value / then.value - 1) * 100 : null;
    }).filter((x) => x !== null);
    return changes.length ? C.round(C.sum(changes) / changes.length, 1) : null;
  }

  const bandFor = (score) => BANDS.find((b) => score >= b.min);

  // Risk for every state. opts.weights overrides the defaults; opts.balance passes in precomputed results;
  // opts.live passes simulated values ({ rainVsNormal: {code: pct} }) when the feed is running.
  function index(D, opts) {
    opts = opts || {};
    const weights = Object.assign({}, DEFAULT_WEIGHTS, opts.weights || {});
    const bal = opts.balance || B.all(D);
    const period = D.ch.periods.projected_jun_aug_2026.states;
    const live = opts.live || {};
    const out = {};
    C.codes(D).forEach((code) => {
      const comp = {};
      // Need: share of the analysed population in phase 3 to 5 (sourced; not covered in 9 states).
      const ch = period[code];
      comp.need = ch ? { value: C.round((ch.phase35 / ch.population) * 100, 1), unit: '% in phase 3+', score: C.scale((ch.phase35 / ch.population) * 100, ...ANCHORS.share35), status: 'sourced' }
        : { value: null, score: null, status: 'not covered', note: 'Not covered by the March 2026 Cadre Harmonisé analysis' };
      // Availability: staple self-sufficiency (derived from sourced figures).
      const ssr = B.stapleSelfSufficiency(bal, code);
      comp.availability = { value: ssr, unit: '% staple self-sufficiency', score: C.scale(ssr, ...ANCHORS.selfSufficiency), status: 'derived' };
      // Access: affordability (60%) and year-on-year price change (40%).
      const bk = basket(D, code), yoy = priceChange(D, code);
      const accessScore = 0.6 * C.scale(bk.affordability, ...ANCHORS.affordability) + 0.4 * (yoy === null ? C.scale(bk.affordability, ...ANCHORS.affordability) : C.scale(yoy, ...ANCHORS.priceYoY));
      comp.access = { value: bk.affordability, unit: 'basket ÷ minimum wage', priceYoY: yoy, score: accessScore, status: bk.status === 'sourced' ? 'derived' : 'sample' };
      // Utilisation: wasting (60%) and stunting (40%), NDHS 2023-24.
      const n = D.nutrition.states[code];
      comp.utilisation = n ? { value: n.wasting, unit: '% wasting', stunting: n.stunting, score: 0.6 * C.scale(n.wasting, ...ANCHORS.wasting) + 0.4 * C.scale(n.stunting, ...ANCHORS.stunting), status: 'sourced' }
        : { value: null, score: null, status: 'no data' };
      // Stability: conflict, flood, rainfall and vegetation, equally weighted (sample and simulated).
      const rain = live.rainVsNormal && live.rainVsNormal[code] !== undefined ? live.rainVsNormal[code] : 100;
      const parts = [
        C.scale(D.conflict.states[code], ...ANCHORS.conflict),
        FLOOD_SCORE[D.flood.states[code].risk],
        C.scale(Math.max(0, 100 - rain), ...ANCHORS.rainShortfall),
        C.scale(Math.max(0, 100 - D.ndvi.states[code]), ...ANCHORS.ndviShortfall),
      ];
      comp.stability = { value: D.conflict.states[code], unit: 'insecurity index', flood: D.flood.states[code].risk, rainVsNormal: rain, ndvi: D.ndvi.states[code], score: C.sum(parts) / parts.length, status: 'sample' };

      const used = Object.entries(comp).filter(([k, c]) => c.score !== null && weights[k] > 0);
      const wsum = C.sum(used.map(([k]) => weights[k]));
      let score = wsum ? C.sum(used.map(([k, c]) => c.score * weights[k])) / wsum : null;
      let floor = null;
      if (score !== null && ch) {
        const f = ch.phase5 > 0 ? FLOORS[0] : ch.worstLgaPhase >= 4 ? FLOORS[1] : null;
        if (f && score < f.min) { floor = { from: C.round(score, 1), to: f.min, reason: f.label }; score = f.min; }
      }
      Object.values(comp).forEach((c) => { if (c.score !== null) c.score = C.round(c.score, 1); });
      out[code] = {
        score: score === null ? null : C.round(score, 1), band: score === null ? null : bandFor(score),
        components: comp, missing: Object.entries(comp).filter(([, c]) => c.score === null).map(([k]) => k), floor,
        partial: Object.values(comp).some((c) => c.score === null),
      };
    });
    return { weights, states: out };
  }

  const api = { MIN_WAGE, BASKET, DEFAULT_WEIGHTS, FLOORS, BANDS, ANCHORS, FLOOD_SCORE, price, basket, priceChange, index, bandFor };
  if (node) module.exports = api;
  else root.GranaryRisk = api;
})(typeof self !== 'undefined' ? self : this);
