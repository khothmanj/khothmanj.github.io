/*
 * Standing alerts (GranaryAlerts). The simulated feed raises alerts as reports arrive (delayed onset, dry
 * spells, pests, weekly price spikes, late data). Some risks are known at the start of the week from the
 * season's data instead: high flood risk, conflict that disrupts farming and markets, and food prices far
 * above a year ago. This module raises those, against the same editable thresholds, and merges both lists
 * into one ranked list. Inputs for floods and conflict are sample data; prices are WFP where monitored.
 *
 * Rank: severity (high, medium, low), then people at risk, then newest first.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const C = node ? require('./core.js') : root.GranaryCore;
  const R = node ? require('./risk.js') : root.GranaryRisk;

  const TYPES = {
    delayed_onset: 'Delayed onset', dry_spell: 'Dry spell', flood: 'Flood risk', pest: 'Pest outbreak',
    price_spike: 'Price spike', price_year: 'Prices far above last year', conflict: 'Conflict affecting markets', late_data: 'Late data',
  };
  const SEV_RANK = { high: 3, medium: 2, low: 1 };
  const STATUSES = ['new', 'acknowledged', 'in progress', 'resolved'];

  function standing(D, thresholds) {
    const T = Object.assign({}, D.simRules.thresholds, thresholds || {});
    const ch = D.ch.periods.projected_jun_aug_2026.states;
    const atRisk = (code) => (ch[code] ? ch[code].phase35 : 0);
    const sev = (code) => (atRisk(code) >= 500000 ? 'high' : 'medium');
    const raised = new Date(Date.parse(D.simRules.scenarioWeek.start)).toISOString();
    const name = (code) => D.states.states.find((s) => s.code === code).name;
    const out = [];
    const add = (a) => out.push(Object.assign({ id: 'S-' + a.type + '-' + a.states[0].slice(3), raised, status: 'new', simulated: false, standing: true }, a));
    C.codes(D).forEach((code) => {
      const f = D.flood.states[code];
      if (f.risk === 'high' && f.lgasHighRisk >= T.flood_lgas_high) add({ type: 'flood', severity: sev(code), states: [code], dataStatus: 'sample',
        title: 'High flood risk in ' + name(code) + ': ' + f.lgasHighRisk + ' LGAs exposed', trigger: { value: f.lgasHighRisk, threshold: T.flood_lgas_high, rule: 'High flood risk with ' + T.flood_lgas_high + ' or more LGAs at high risk' },
        action: 'Pre-position food and seed stocks and agree evacuation routes for farming communities.', institution: 'Hydrological services', peopleAtRisk: atRisk(code) });
      const k = D.conflict.states[code];
      if (k >= T.conflict_index) add({ type: 'conflict', severity: sev(code), states: [code], dataStatus: 'sample',
        title: 'Insecurity disrupting farming and markets in ' + name(code), trigger: { value: k, threshold: T.conflict_index, rule: 'Conflict index of ' + T.conflict_index + ' or more' },
        action: 'Plan assistance through accessible markets and coordinate safe access with humanitarian partners.', institution: 'Humanitarian affairs', peopleAtRisk: atRisk(code) });
      const y = R.priceChange(D, code);
      if (y !== null && y > T.price_spike_year_pct) add({ type: 'price_year', severity: sev(code), states: [code], dataStatus: D.pricesWfp.states[code] ? 'sourced' : 'sample',
        title: 'Staple prices up ' + C.round(y) + '% on a year ago in ' + name(code), trigger: { value: C.round(y, 1), threshold: T.price_spike_year_pct, rule: 'Staple prices more than ' + T.price_spike_year_pct + '% above a year ago' },
        action: 'Consider a targeted reserve release or cash transfers in the worst-hit markets.', institution: 'Strategic reserve agency', peopleAtRisk: atRisk(code) });
    });
    return out;
  }

  // One list: standing alerts plus the feed's, each with its saved status, ranked.
  function merge(standingAlerts, feedAlerts, statuses) {
    statuses = statuses || {};
    return standingAlerts.concat(feedAlerts.map((a) => Object.assign({ dataStatus: 'simulated' }, a)))
      .map((a) => Object.assign({}, a, { status: (statuses[a.id] && statuses[a.id].status) || a.status }))
      .sort((a, b) => (a.status === 'resolved') - (b.status === 'resolved') || SEV_RANK[b.severity] - SEV_RANK[a.severity] || b.peopleAtRisk - a.peopleAtRisk || (a.raised < b.raised ? 1 : -1));
  }

  const api = { TYPES, STATUSES, SEV_RANK, standing, merge };
  if (node) module.exports = api;
  else root.GranaryAlerts = api;
})(typeof self !== 'undefined' ? self : this);
