/*
 * Planting advisory (GranaryPlanting). Guidance to support, not replace, agronomic advice.
 *
 * Inputs: the state's season (onset, onset range, end, false start risk, dry spell risk; sample data in this
 * prototype), its agro-ecological zone, and the national supply position of each crop.
 *
 * For each rain-fed crop:
 *   earliest planting  = onset + 7 days (+ 7 more where false starts are common), so rains are established
 *   latest planting    = season end − rain days the crop needs + 10 days (crops finish on stored soil
 *                        moisture after the last rains). The need uses early-maturing varieties; the
 *                        advice says when only early varieties fit.
 *   window             = latest − earliest; the crop is viable only if the window is at least 7 days
 *   suitability (0-100)= season fit 50% + zone fit 30% + dry spell tolerance 20%
 * Crops are then sorted into: plant (viable, suitability 55+), promote (the three best-suited crops in national
 * shortfall: self-sufficiency below 100% or under 4 months of cover, and with opts.asOf, a window still open), consider (viable, 40 to 54), and avoid or delay (not viable, low suitability, or long-season crops in a short season).
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const C = node ? require('./core.js') : root.GranaryCore;

  // Agronomic parameters (Granary's simplified reference values, shown on the Method page).
  // zones: agro-ecological zones where the crop is commonly grown well; drought: tolerance 0 (low) to 1 (high).
  // rain: days of rain needed with [early, standard] varieties. Yam and cassava are harvested long after
  // the rains end, so their need is the rain required to establish, not the full growing period.
  const CROP_PARAMS = {
    maize:     { rain: [85, 110], drought: 0.3, zones: ['Northern Guinea savanna', 'Southern Guinea savanna', 'Derived savanna', 'Sudan savanna', 'Mid-altitude (Jos Plateau)', 'Humid forest'] },
    rice:      { rain: [100, 125], drought: 0.1, zones: ['Northern Guinea savanna', 'Southern Guinea savanna', 'Sudan savanna', 'Derived savanna', 'Mangrove and swamp forest'] },
    sorghum:   { rain: [95, 120], drought: 0.8, zones: ['Sudan savanna', 'Northern Guinea savanna', 'Sahel and Sudan savanna', 'Sudan and Sahel savanna', 'Southern Guinea savanna'] },
    millet:    { rain: [75, 90], drought: 0.9, zones: ['Sahel and Sudan savanna', 'Sudan and Sahel savanna', 'Sudan savanna', 'Northern Guinea savanna'] },
    cowpea:    { rain: [65, 80], drought: 0.8, zones: ['Sudan savanna', 'Sahel and Sudan savanna', 'Sudan and Sahel savanna', 'Northern Guinea savanna', 'Southern Guinea savanna'] },
    groundnut: { rain: [90, 110], drought: 0.6, zones: ['Sudan savanna', 'Northern Guinea savanna', 'Sudan and Sahel savanna', 'Sahel and Sudan savanna'] },
    soybean:   { rain: [95, 115], drought: 0.4, zones: ['Southern Guinea savanna', 'Northern Guinea savanna', 'Derived savanna', 'Mid-altitude (Jos Plateau)'] },
    yam:       { rain: [150, 180], drought: 0.3, zones: ['Southern Guinea savanna', 'Derived savanna', 'Humid forest'], early: true },
    cassava:   { rain: [120, 150], drought: 0.7, zones: ['Humid forest', 'Derived savanna', 'Southern Guinea savanna', 'Mangrove and swamp forest'] },
  };
  const DRY_SPELL = { low: 0, moderate: 0.5, high: 1 };

  function windowFor(season, cropId) {
    const p = CROP_PARAMS[cropId];
    // Yam setts go in at or just before onset; everything else waits for established rains.
    const earliest = p.early ? season.onset - 7 : season.onset + 7 + (season.falseStartRisk === 'high' ? 7 : 0);
    const latest = season.cessation - p.rain[0] + 10;
    const latestStandard = season.cessation - p.rain[1] + 10;
    return {
      earliest, latest, days: latest - earliest, viable: latest - earliest >= 7,
      standardFits: latestStandard - earliest >= 7, earlyOnly: latest - earliest >= 7 && latestStandard - earliest < 7,
      from: C.doyToDate(earliest).label, to: C.doyToDate(latest).label,
    };
  }

  function advise(D, code, opts) {
    opts = opts || {};
    const st = D.states.states.find((s) => s.code === code);
    const season = (opts.season || D.season.states)[code];
    const balance = opts.balance || null;
    const prod = D.production.crops;
    const rows = Object.keys(CROP_PARAMS).map((cropId) => {
      const p = CROP_PARAMS[cropId];
      const w = windowFor(season, cropId);
      const need = p.rain[0];
      const fit = C.clamp((season.length - need) / need, 0, 1);           // spare season beyond the crop's need
      const seasonFit = w.viable ? 0.4 + 0.6 * fit : 0;
      const zoneFit = p.zones.indexOf(st.aez) >= 0 ? 1 : 0.35;
      const drySpellFit = 1 - DRY_SPELL[season.dryspellRisk] * (1 - p.drought);
      const suitability = C.round(100 * (0.5 * seasonFit + 0.3 * zoneFit + 0.2 * drySpellFit));
      const grownHere = !!(prod[cropId] && prod[cropId].states[code]);
      const nat = balance && balance[cropId] ? balance[cropId].national : null;
      const shortfall = nat ? (nat.selfSufficiency !== null && nat.selfSufficiency < 100) || (nat.monthsOfCover !== null && nat.monthsOfCover < 4) : false;
      const reasons = [];
      if (!w.viable) reasons.push(need >= season.length
        ? 'The season is too short: even early varieties need about ' + need + ' days of rain, and the forecast season is ' + season.length + ' days.'
        : 'Too little season left once the rains are established: even early varieties need about ' + need + ' days of rain, leaving less than a week to plant before the forecast end on ' + C.doyToDate(season.cessation).label + '.');
      else reasons.push('Plant between ' + w.from + ' and ' + w.to + (p.early ? ', at or just before the rains start.' : ', after the rains are established and in time to finish on the remaining soil moisture.'));
      if (w.earlyOnly) reasons.push('Only early-maturing varieties fit this season.');
      if (season.falseStartRisk === 'high') reasons.push('False starts are common here, so wait an extra week after the first rains.');
      if (zoneFit < 1) reasons.push('Not a usual crop for the ' + st.aez.toLowerCase() + ' zone.');
      if (season.dryspellRisk !== 'low' && p.drought < 0.5) reasons.push('Sensitive to the ' + season.dryspellRisk + ' dry spell risk forecast.');
      if (shortfall && grownHere) reasons.push('National supply is tight, so extra output helps.');
      // With an as-of date, a crop whose window has already closed can't be promoted for this season.
      const closed = !!(opts.asOf && w.viable && opts.asOf > w.latest);
      if (closed) reasons.push('The planting window closed on ' + w.to + '.');
      let advice;
      if (!w.viable || suitability < 40) advice = 'avoid';
      else if (suitability >= 55 && shortfall && grownHere && !closed) advice = 'promote';
      else if (suitability >= 55) advice = 'plant';
      else advice = 'consider';
      return { crop: cropId, window: w, suitability, advice, reasons, grownHere, shortfall, closed };
    }).sort((a, b) => b.suitability - a.suitability);
    // Promote at most three crops (the best-suited ones in national shortfall); the rest are plant.
    rows.filter((r) => r.advice === 'promote').slice(3).forEach((r) => { r.advice = 'plant'; });
    const delayed = season.onset - season.normalOnset;
    const notes = [];
    if (delayed > 10) notes.push('Onset is forecast ' + delayed + ' days later than normal. Favour shorter-season varieties.');
    if (delayed < -10) notes.push('Onset is forecast ' + -delayed + ' days earlier than normal. Do not plant on the first rains; wait until they are established.');
    if (season.length < season.normalLength - 15) notes.push('The season is forecast ' + (season.normalLength - season.length) + ' days shorter than normal. Avoid long-season crops and varieties.');
    return {
      state: code, season: Object.assign({}, season, { onsetLabel: C.doyToDate(season.onset).label, cessationLabel: C.doyToDate(season.cessation).label, onsetRangeLabel: season.onsetRange.map((d) => C.doyToDate(d).label) }),
      crops: rows, plant: rows.filter((r) => r.advice === 'plant'), promote: rows.filter((r) => r.advice === 'promote'),
      avoid: rows.filter((r) => r.advice === 'avoid'), consider: rows.filter((r) => r.advice === 'consider'), notes,
      disclaimer: 'Guidance to support, not replace, agronomic advice from extension officers. Season dates are illustrative sample data.',
    };
  }

  const api = { CROP_PARAMS, windowFor, advise };
  if (node) module.exports = api;
  else root.GranaryPlanting = api;
})(typeof self !== 'undefined' ? self : this);
