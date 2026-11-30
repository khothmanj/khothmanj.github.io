/*
 * Granary shared engine helpers: the seeded random generator, the data file list, crop and calendar
 * constants, and small maths helpers. Pure functions, no DOM. Works in the browser (window.GranaryCore)
 * and in Node (module.exports).
 */
(function (root) {
  'use strict';

  // mulberry32: tiny seeded generator. Same seed, same sequence, everywhere.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Every data file the app and the tests load, by key. Paths are relative to food-security/data/.
  const FILES = {
    states: 'states.json', indicators: 'indicators.json', sources: 'sources.json', simRules: 'sim-rules.json',
    population: 'snapshot/population.json', ch: 'snapshot/cadre-harmonise.json', nutrition: 'snapshot/nutrition.json',
    production: 'snapshot/production.json', fbs: 'snapshot/food-balance.json', pricesWfp: 'snapshot/prices-wfp.json',
    season: 'sample/season.json', prices: 'sample/prices.json', inflation: 'sample/food-inflation.json', displacement: 'sample/displacement.json',
    flood: 'sample/flood.json', conflict: 'sample/conflict.json', ndvi: 'sample/ndvi.json', pests: 'sample/pests.json',
    reserves: 'sample/reserves.json', interventions: 'sample/interventions.json', institutions: 'sample/institutions.json', markets: 'sample/markets.json', reportingHistory: 'sample/reporting-history.json', trajectory: 'snapshot/trajectory.json',
  };

  // Staples Granary tracks. harvestMonth is the main harvest (1 to 12); null means harvested through the year.
  const CROPS = [
    { id: 'maize', name: 'Maize', group: 'cereal', harvestMonth: 9, maturity: 100, reserve: true },
    { id: 'rice', name: 'Rice', group: 'cereal', harvestMonth: 11, maturity: 120, reserve: true },
    { id: 'sorghum', name: 'Sorghum', group: 'cereal', harvestMonth: 11, maturity: 115, reserve: true },
    { id: 'millet', name: 'Millet', group: 'cereal', harvestMonth: 9, maturity: 85, reserve: true },
    { id: 'cowpea', name: 'Cowpea', group: 'legume', harvestMonth: 10, maturity: 80 },
    { id: 'groundnut', name: 'Groundnut', group: 'legume', harvestMonth: 10, maturity: 105 },
    { id: 'soybean', name: 'Soybean', group: 'legume', harvestMonth: 10, maturity: 110 },
    { id: 'yam', name: 'Yam', group: 'root', harvestMonth: 8, maturity: 240 },
    { id: 'cassava', name: 'Cassava', group: 'root', harvestMonth: null, maturity: 300 },
    { id: 'wheat', name: 'Wheat', group: 'cereal', harvestMonth: 3, maturity: 100, irrigated: true },
  ];
  const cropById = Object.fromEntries(CROPS.map((c) => [c.id, c]));

  // The scenario week every view is set in.
  const SCENARIO = { date: '2026-06-15', month: 6, dayOfYear: 166, label: 'Scenario week: 15 June 2026', priceMonth: '2026-06', priceYearAgo: '2025-06' };

  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const round = (x, d) => { const p = Math.pow(10, d || 0); return Math.round(x * p) / p + 0; }; // + 0 turns -0 into 0
  // Linear scale: value at `good` gives 0, at `bad` gives 100, clamped. Works whether bad is above or below good.
  const scale = (v, good, bad) => clamp(((v - good) / (bad - good)) * 100, 0, 100);
  const sum = (arr) => arr.reduce((a, b) => a + b, 0);
  const codes = (D) => D.states.states.map((s) => s.code);
  const stateBy = (D) => Object.fromEntries(D.states.states.map((s) => [s.code, s]));
  // Day of year (2026, not a leap year) to a short date, for labels and tests.
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  function doyToDate(doy) {
    let d = Math.round(doy), m = 0;
    while (m < 11 && d > DAYS[m]) { d -= DAYS[m]; m++; }
    return { day: d, month: m + 1, label: d + ' ' + MONTHS[m] };
  }
  const deepCopy = (o) => JSON.parse(JSON.stringify(o));

  const api = { rng, FILES, CROPS, cropById, SCENARIO, clamp, round, scale, sum, codes, stateBy, doyToDate, deepCopy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GranaryCore = api;
})(typeof self !== 'undefined' ? self : this);
