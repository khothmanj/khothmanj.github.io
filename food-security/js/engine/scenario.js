/*
 * Scenarios (GranaryScenario): adjust a few levers, see the effect state by state. Every coefficient is a
 * named constant shown on the Method page. These are planning approximations, not forecasts.
 *
 * Levers:
 *   onsetDelayWeeks   0, 2, 4 or 6. Yield loss per week of delay, by zone (YIELD_LOSS_PER_WEEK).
 *   floodStates       list of state codes. Production loss by crop (FLOOD_LOSS) and FLOOD_AFFECTED_SHARE
 *                     of the population added to people at risk.
 *   pest              { crop, pct, states (optional, default all producing states) }: yield reduction.
 *   exportTonnes      { crop, tonnes }: extra exports this season.
 *   reserveRelease    { crop, tonnes, states (optional, default deficit states) }: grain moved from the
 *                     national reserve to states, split by the size of each state's gap.
 *
 * Horizon: weather, flood and pest levers change the coming harvest, so results describe the next lean
 * season (June 2027), assuming the same demand. Months of cover is measured at that point. Exports and
 * reserve releases are applied to the same season so all levers can be combined.
 *
 * Effects:
 *   production and balance   through GranaryBalance with the adjusted production
 *   price change             PRICE_ELASTICITY × the percentage change in national supply of each crop,
 *                            and at state level the average of the national basket change and the change
 *                            in staple supply in the state (harvest plus reserve grain sent there), capped at ±PRICE_CAP
 *   people at risk           Cadre Harmonisé phase 3+ × (1 + RISK_PER_PRICE × price rise), plus flood
 *                            affected people. States not covered by the analysis show flood effects only.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const C = node ? require('./core.js') : root.GranaryCore;
  const B = node ? require('./balance.js') : root.GranaryBalance;

  const YIELD_LOSS_PER_WEEK = { 'North West': 5, 'North East': 5, 'North Central': 3, 'South West': 1.5, 'South East': 1.5, 'South South': 1.5 }; // percent, cereals and legumes
  const ROOT_FACTOR = 0.3;              // roots lose 30% as much as cereals to a delayed onset
  const FLOOD_LOSS = { rice: 25, maize: 15, sorghum: 12, millet: 10, cowpea: 15, groundnut: 12, soybean: 12, yam: 10, cassava: 10 };
  const FLOOD_AFFECTED_SHARE = 3;       // percent of a flooded state's population added to people at risk
  const PRICE_ELASTICITY = -1.5;        // percent price change per percent change in supply
  const PRICE_CAP = 60;
  const RISK_PER_PRICE = 0.8;           // each 1% staple price rise adds 0.8% to people in phase 3+
  const COEFFICIENTS = { YIELD_LOSS_PER_WEEK, ROOT_FACTOR, FLOOD_LOSS, FLOOD_AFFECTED_SHARE, PRICE_ELASTICITY, PRICE_CAP, RISK_PER_PRICE };

  const RAINFED = C.CROPS.filter((c) => !c.irrigated).map((c) => c.id);

  // Production factor per crop per state for the chosen levers.
  function factors(D, lv) {
    const zone = Object.fromEntries(D.states.states.map((s) => [s.code, s.zone]));
    const f = {};
    RAINFED.forEach((crop) => {
      f[crop] = {};
      const isRoot = C.cropById[crop].group === 'root';
      C.codes(D).forEach((code) => {
        let x = 1;
        if (lv.onsetDelayWeeks) x *= 1 - (lv.onsetDelayWeeks * YIELD_LOSS_PER_WEEK[zone[code]] * (isRoot ? ROOT_FACTOR : 1)) / 100;
        if (lv.floodStates && lv.floodStates.indexOf(code) >= 0) x *= 1 - (FLOOD_LOSS[crop] || 10) / 100;
        if (lv.pest && lv.pest.crop === crop && (!lv.pest.states || lv.pest.states.indexOf(code) >= 0)) x *= 1 - lv.pest.pct / 100;
        f[crop][code] = C.clamp(x, 0, 1);
      });
    });
    return f;
  }

  function run(D, levers) {
    const lv = Object.assign({ onsetDelayWeeks: 0, floodStates: [], pest: null, exportTonnes: null, reserveRelease: null }, levers || {});
    const f = factors(D, lv);
    const before = B.all(D);
    const after = {};
    C.CROPS.forEach((c) => {
      const opts = { production: f[c.id] || {} };
      if (lv.exportTonnes && lv.exportTonnes.crop === c.id) opts.exportsExtra = lv.exportTonnes.tonnes;
      if (lv.reserveRelease && lv.reserveRelease.crop === c.id && lv.reserveRelease.tonnes > 0) {
        const pre = B.crop(D, c.id, opts);
        const targets = lv.reserveRelease.states || pre.deficitStates;
        const gaps = targets.map((code) => Math.max(1, -pre.states[code].balance));
        const total = C.sum(gaps);
        opts.extraSupply = Object.fromEntries(targets.map((code, i) => [code, (lv.reserveRelease.tonnes * gaps[i]) / total]));
        opts.reserveReleased = lv.reserveRelease.tonnes;
      }
      after[c.id] = B.crop(D, c.id, opts);
    });

    // National price change per crop from the change in supply (production + imports − exports).
    const supply = (r) => r.national.production + r.national.imports - r.national.exports;
    const priceChange = {};
    C.CROPS.forEach((c) => {
      const s0 = supply(before[c.id]), s1 = supply(after[c.id]);
      priceChange[c.id] = s0 > 0 ? C.round(C.clamp(PRICE_ELASTICITY * ((s1 - s0) / s0) * 100, -PRICE_CAP, PRICE_CAP), 1) : 0;
    });
    const basketChange = C.round(C.sum(RAINFED.map((c) => priceChange[c])) / RAINFED.length, 1);

    const period = D.ch.periods.projected_jun_aug_2026.states;
    const pop = D.population.states;
    const states = {};
    C.codes(D).forEach((code) => {
      const ssr0 = B.stapleSelfSufficiency(before, code), ssr1 = B.stapleSelfSufficiency(after, code);
      const p0 = C.sum(RAINFED.map((c) => before[c].states[code].production)), p1 = C.sum(RAINFED.map((c) => after[c].states[code].production));
      // Local prices respond to food available in the state: its own harvest plus any reserve grain sent to it.
      const s0 = C.sum(RAINFED.map((c) => before[c].states[code].supply)), s1 = C.sum(RAINFED.map((c) => after[c].states[code].supply));
      const supplyChange = s0 ? ((s1 - s0) / s0) * 100 : 0;
      const localChange = p0 ? ((p1 - p0) / p0) * 100 : 0;
      const price = C.round(C.clamp(0.5 * basketChange + 0.5 * PRICE_ELASTICITY * supplyChange, -PRICE_CAP, PRICE_CAP), 1);
      const flooded = lv.floodStates.indexOf(code) >= 0;
      const floodAffected = flooded ? Math.round((pop[code].population * FLOOD_AFFECTED_SHARE) / 100) : 0;
      const ch = period[code];
      const risk0 = ch ? ch.phase35 : null;
      const risk1 = ch ? Math.round(ch.phase35 * (1 + (RISK_PER_PRICE * Math.max(0, price)) / 100) + floodAffected) : null;
      states[code] = {
        selfSufficiency: { before: ssr0, after: ssr1 },
        production: { before: C.round(p0), after: C.round(p1), changePct: C.round(localChange, 1) },
        priceChange: price, floodAffected,
        peopleAtRisk: { before: risk0, after: risk1, change: risk0 === null ? null : risk1 - risk0, covered: !!ch },
      };
    });
    const national = Object.fromEntries(C.CROPS.map((c) => [c.id, {
      monthsOfCover: { before: before[c.id].national.monthsOfCover, after: after[c.id].national.monthsOfCover },
      production: { before: before[c.id].national.production, after: after[c.id].national.production },
      priceChange: priceChange[c.id],
    }]));
    const covered = Object.values(states).filter((s) => s.peopleAtRisk.covered);
    return {
      levers: lv, states, national, basketChange,
      peopleAtRisk: { before: C.sum(covered.map((s) => s.peopleAtRisk.before)), after: C.sum(covered.map((s) => s.peopleAtRisk.after)), floodAffectedNotCovered: C.sum(Object.values(states).filter((s) => !s.peopleAtRisk.covered).map((s) => s.floodAffected)) },
      coefficients: COEFFICIENTS, horizon: 'Next lean season (June 2027), assuming the same demand',
    };
  }

  const api = { COEFFICIENTS, run, factors };
  if (node) module.exports = api;
  else root.GranaryScenario = api;
})(typeof self !== 'undefined' ? self : this);
