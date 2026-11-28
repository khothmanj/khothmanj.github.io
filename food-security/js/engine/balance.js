/*
 * Supply and demand balance (GranaryBalance).
 *
 *   production(state, crop)   NAERLS 2024 wet season estimate; states not in a crop's table produce 0.
 *   demand(state, crop)       national domestic use (FAO food balance 2024: food, feed, seed, processing,
 *                             losses) × the state's share of national population (UNFPA 2022) × alignment.
 *   alignment                 NAERLS production ÷ FAO production for the crop. FAO and NAERLS estimate
 *                             production differently (yam: 54.6 against 65.3 million tonnes), so demand is
 *                             put on the survey's basis to compare like with like. Wheat is not in the
 *                             survey, so it uses FAO production nationally and has no state figures.
 *   balance                   production − demand. Negative means the state relies on others or imports.
 *   selfSufficiency           production ÷ demand.
 *   monthsOfCover             stock left at the scenario week ÷ monthly demand, where
 *                             stock = annual supply − demand used since the main harvest (+ reserve stocks
 *                             nationally). Annual supply is production, plus net imports at national level.
 *                             Crops harvested through the year (cassava) use self-sufficiency × 12, capped at 12.
 *
 * Assumption, stated on the Method page: the latest survey (2024) stands in for the harvest feeding this
 * season, and internal trade between states is not modelled, so state balances show reliance, not shortage.
 */
(function (root) {
  'use strict';
  const C = typeof module !== 'undefined' && module.exports ? require('./core.js') : root.GranaryCore;

  function monthsSinceHarvest(crop, month) {
    const h = C.cropById[crop].harvestMonth;
    if (h === null) return null;
    let m = month - h - 0.5; // harvest assumed mid-month; scenario week is mid-month too
    if (m < 0) m += 12;
    return m;
  }

  function reserveStock(D, crop) {
    return C.sum(D.reserves.stores.map((s) => (s.stock && s.stock[crop]) || 0));
  }

  // Everything for one crop: per-state rows and the national totals.
  function crop(D, cropId, opts) {
    opts = opts || {};
    const month = opts.month || C.SCENARIO.month;
    const adj = opts.production || {};            // { stateCode: factor } from scenarios
    const extraSupply = opts.extraSupply || {};    // { stateCode: tonnes } e.g. reserve releases
    const exportsExtra = opts.exportsExtra || 0;   // extra tonnes exported this season (scenarios)
    const fbs = D.fbs.crops[cropId] || {};
    const prod = D.production.crops[cropId];
    const pop = D.population.states;
    const popTotal = C.sum(Object.values(pop).map((p) => p.population));
    const surveyNational = prod && prod.national ? prod.national.production_t : null;
    const alignment = surveyNational && fbs.production ? surveyNational / fbs.production : 1;
    const domesticUse = (fbs.domesticSupply || 0) * alignment;
    const stateData = !!prod;
    const since = monthsSinceHarvest(cropId, month);
    const rows = {};
    C.codes(D).forEach((code) => {
      const base = prod && prod.states[code] ? prod.states[code].production_t : 0;
      const production = base * (adj[code] === undefined ? 1 : adj[code]);
      const share = pop[code].population / popTotal;
      const demand = domesticUse * share;
      const monthly = demand / 12;
      const supply = production + (extraSupply[code] || 0);
      let cover = null;
      if (monthly > 0) {
        cover = since === null ? Math.min(12, (supply / demand) * 12) : Math.max(0, supply - monthly * since) / monthly;
      }
      rows[code] = {
        production: C.round(production), supply: C.round(supply), demand: C.round(demand), balance: C.round(supply - demand),
        selfSufficiency: demand > 0 ? C.round((supply / demand) * 100, 1) : null,
        monthsOfCover: cover === null ? null : C.round(cover, 1),
        listed: !!(prod && prod.states[code]), stateData,
      };
    });
    // National: all production plus net imports, less any extra exports, plus reserve stocks.
    const production = (stateData ? C.sum(Object.values(rows).map((r) => r.production)) : (fbs.production || 0)) + C.sum(Object.values(extraSupply));
    const imports = fbs.imports || 0, exports = (fbs.exports || 0) + exportsExtra;
    const supply = production + imports - exports;
    const reserve = C.cropById[cropId].reserve ? reserveStock(D, cropId) - (opts.reserveReleased || 0) : 0;
    const monthly = domesticUse / 12;
    let cover = null;
    if (monthly > 0) cover = since === null ? Math.min(12, (supply / domesticUse) * 12) : (Math.max(0, supply - monthly * since) + reserve) / monthly;
    const national = {
      production: C.round(production), imports, exports, demand: C.round(domesticUse), balance: C.round(supply - domesticUse),
      selfSufficiency: domesticUse ? C.round((production / domesticUse) * 100, 1) : null,
      monthsOfCover: cover === null ? null : C.round(cover, 1), reserve: C.round(reserve),
      kgPerPerson: fbs.domesticSupplyKgPerPerson || null, irrigated: !!C.cropById[cropId].irrigated,
      alignment: C.round(alignment, 3), stateData, productionSource: stateData ? 'naerls-aps-2024' : 'faostat-fbs',
    };
    const deficitStates = stateData ? Object.entries(rows).filter(([, r]) => r.balance < 0).map(([c]) => c) : [];
    return { crop: cropId, national, states: rows, deficitStates, monthsSinceHarvest: since };
  }

  // All crops at once, keyed by crop id.
  function all(D, opts) {
    return Object.fromEntries(C.CROPS.map((c) => [c.id, crop(D, c.id, opts)]));
  }

  // A state's staple position: self-sufficiency across all rain-fed staples (cereals, legumes, roots),
  // weighted by demand, used by the risk index. Wheat is left out because it is irrigated and imported.
  function stapleSelfSufficiency(results, code) {
    const rows = C.CROPS.filter((c) => !c.irrigated).map((c) => results[c.id].states[code]);
    const demand = C.sum(rows.map((r) => r.demand));
    return demand ? C.round((C.sum(rows.map((r) => r.supply)) / demand) * 100, 1) : null; // supply includes any released grain
  }

  const api = { crop, all, stapleSelfSufficiency, monthsSinceHarvest, reserveStock };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GranaryBalance = api;
})(typeof self !== 'undefined' ? self : this);
