/*
 * Simulated live feed (GranarySim). Makes the prototype behave like a live national system while staying
 * honest: every event is labelled simulated, the sequence comes from a fixed seed (same seed, same feed on
 * every visit), and alerts are raised only when an incoming value crosses a threshold, never at random.
 * Rules and thresholds come from data/sim-rules.json; thresholds can be overridden (analyst edits).
 *
 *   const feed = GranarySim.create(D, { thresholds })
 *   feed.next()     -> one event (and advances the simulated clock)
 *   feed.run(n)     -> n events
 *   feed.state      -> latest prices, rainfall, planting progress, completeness and alerts
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const C = node ? require('./core.js') : root.GranaryCore;
  const R = node ? require('./risk.js') : root.GranaryRisk;

  const COMMODITIES = ['maize', 'rice', 'sorghum', 'millet', 'cowpea', 'yam', 'gari'];
  const PEST_ACTION = 'Send extension officers to confirm the outbreak and advise on control.';

  function create(D, opts) {
    opts = opts || {};
    const rules = D.simRules;
    const seed = opts.seed === undefined ? rules.seed : opts.seed;
    const r = C.rng(seed);
    const between = (a, b) => a + (b - a) * r();
    const pick = (arr) => arr[Math.floor(r() * arr.length)];
    const weighted = (items, w) => { const total = C.sum(items.map(w)); let x = r() * total; for (const it of items) { x -= w(it); if (x <= 0) return it; } return items[items.length - 1]; };
    const T = Object.assign({}, rules.thresholds, opts.thresholds || {});
    const priceRule = rules.events.find((e) => e.type === 'price');
    const states = D.states.states;
    const byCode = C.stateBy(D);
    const ch = D.ch.periods.projected_jun_aug_2026.states;
    const share35 = (code) => (ch[code] ? (ch[code].phase35 / ch[code].population) * 100 : 0);
    const atRisk = (code) => (ch[code] ? ch[code].phase35 : 0);
    const start = Date.parse(rules.scenarioWeek.start);
    const stepMs = rules.tick.simulatedMinutes * 60000;

    // ---------- starting state (all seeded) ----------
    const state = { tick: 0, prices: {}, lastWeek: {}, yearAgo: {}, rain: {}, planting: {}, completeness: {}, alerts: [], quality: 0, flags: [], events: 0 };
    states.forEach((s) => {
      state.prices[s.code] = {}; state.lastWeek[s.code] = {}; state.yearAgo[s.code] = {};
      COMMODITIES.forEach((c) => {
        const p = R.price(D, s.code, c, C.SCENARIO.priceMonth), y = R.price(D, s.code, c, C.SCENARIO.priceYearAgo);
        if (!p) return;
        state.prices[s.code][c] = p.value; state.lastWeek[s.code][c] = p.value;
        state.yearAgo[s.code][c] = y && y.note !== 'National anchor' ? y.value : null;
      });
      const se = D.season.states[s.code];
      const started = C.SCENARIO.dayOfYear >= se.onset;
      state.rain[s.code] = started ? Math.round(between(80, 115)) : null;
      state.planting[s.code] = started ? Math.round(C.clamp((C.SCENARIO.dayOfYear - se.onset) * between(0.8, 1.4), 0, 95)) : 0;
    });
    const reporters = D.institutions.institutions.map((i) => ({ id: i.id, name: i.name, kind: 'institution', owes: i.owes, every: i.every }))
      .concat(D.institutions.stateOffices.map((o) => ({ id: 'office-' + o.state, name: o.name, kind: 'state', state: o.state, owes: o.owes, every: o.every })));
    reporters.forEach((rep) => {
      const pct = Math.round(between(rules.startingState.completenessPct.min, rules.startingState.completenessPct.max));
      state.completeness[rep.id] = { name: rep.name, kind: rep.kind, state: rep.state || null, owes: rep.owes, every: rep.every, due: 20, received: Math.round((pct / 100) * 20), onTime: 0, late: 0, flags: 0 };
      state.completeness[rep.id].onTime = Math.round(state.completeness[rep.id].received * between(0.75, 0.95));
    });

    const FLAG_KINDS = ['outlier', 'missing_value', 'unit'];
    let seq = 0;
    const time = () => new Date(start + state.tick * stepMs).toISOString();
    function alert(a) {
      const rec = Object.assign({ id: 'A' + (state.alerts.length + 1), raised: time(), status: 'new', simulated: true }, a);
      state.alerts.push(rec);
      return rec;
    }
    const severityFor = (code) => (atRisk(code) >= 500000 ? 'high' : 'medium');

    // ---------- event makers ----------
    function priceEvent() {
      const s = weighted(states, (x) => D.markets.states[x.code].length);
      const market = pick(D.markets.states[s.code]);
      const c = pick(Object.keys(state.prices[s.code]));
      const last = state.prices[s.code][c];
      // Each submission is that market's weekly price, so the weekly drift applies in full.
      let change = priceRule.drift.base / 100 + (share35(s.code) >= priceRule.drift.stressedShare35 ? priceRule.drift.stressed / 100 : 0) + between(-priceRule.noise, priceRule.noise) / 100;
      const shock = r() < priceRule.shock.chance;
      if (shock) change += between(priceRule.shock.min, priceRule.shock.max) / 100;
      const value = C.round(last * (1 + change), 1);
      state.prices[s.code][c] = value;
      const week = C.round((value / state.lastWeek[s.code][c] - 1) * 100, 1);
      const ya = state.yearAgo[s.code][c];
      const year = ya ? C.round((value / ya - 1) * 100, 1) : null;
      const ev = { type: 'price', label: 'Market price submitted', state: s.code, market, commodity: c, value, weekChange: week, yearChange: year,
        text: c.charAt(0).toUpperCase() + c.slice(1) + ' at ' + market + ': N' + Math.round(value).toLocaleString('en-GB') + ' per kg (' + (week >= 0 ? '+' : '') + week + '% on last week)' };
      if (week > T.price_spike_week_pct) ev.alert = alert({ type: 'price_spike', severity: severityFor(s.code), states: [s.code], commodity: c,
        title: c.charAt(0).toUpperCase() + c.slice(1) + ' price up ' + week + '% in a week in ' + byCode[s.code].name,
        trigger: { value: week, threshold: T.price_spike_week_pct, rule: 'Weekly price rise above ' + T.price_spike_week_pct + '%' },
        action: 'Check market supply and consider a targeted reserve release.', institution: 'Statistics office', peopleAtRisk: atRisk(s.code) });
      return ev;
    }

    function fieldEvent() {
      const kinds = rules.events.find((e) => e.type === 'field_report').kinds;
      const kind = weighted(kinds, (k) => k.weight).kind;
      const s = pick(states);
      const se = D.season.states[s.code];
      const started = C.SCENARIO.dayOfYear >= se.onset;
      if (kind === 'rainfall') {
        if (!started) {
          const late = C.SCENARIO.dayOfYear - se.normalOnset;
          const ev = { type: 'field_report', kind, label: 'Field report', state: s.code, value: null, text: 'Rains not yet established in ' + s.name + '.' };
          if (late > T.onset_delay_days && !state.alerts.some((a) => a.type === 'delayed_onset' && a.states[0] === s.code)) ev.alert = alert({ type: 'delayed_onset', severity: severityFor(s.code), states: [s.code],
            title: 'Rainy season onset delayed in ' + s.name, trigger: { value: late, threshold: T.onset_delay_days, rule: 'Rains not established ' + T.onset_delay_days + ' days after the normal onset' },
            action: 'Advise farmers to hold planting and switch to early-maturing varieties.', institution: 'Meteorological agency', peopleAtRisk: atRisk(s.code) });
          return ev;
        }
        const low = se.dryspellRisk === 'high' && r() < 0.3;
        const value = Math.round(low ? between(45, 69) : between(75, 130));
        state.rain[s.code] = value;
        const ev = { type: 'field_report', kind, label: 'Field report', state: s.code, value, text: 'Rainfall in ' + s.name + ' at ' + value + '% of normal this dekad.' };
        if (value < T.rain_below_normal_pct) ev.alert = alert({ type: 'dry_spell', severity: severityFor(s.code), states: [s.code],
          title: 'Rainfall well below normal in ' + s.name, trigger: { value, threshold: T.rain_below_normal_pct, rule: 'Rainfall below ' + T.rain_below_normal_pct + '% of normal' },
          action: 'Issue a dry spell advisory and monitor crop condition.', institution: 'Meteorological agency', peopleAtRisk: atRisk(s.code) });
        return ev;
      }
      if (kind === 'planting_progress') {
        const before = state.planting[s.code];
        const gain = started ? Math.round(between(3, 12) * ((state.rain[s.code] || 100) >= 90 ? 1.2 : 0.7)) : 0;
        state.planting[s.code] = Math.min(100, before + gain);
        return { type: 'field_report', kind, label: 'Field report', state: s.code, value: state.planting[s.code], text: started ? 'Planting ' + state.planting[s.code] + '% complete in ' + s.name + '.' : 'Planting not started in ' + s.name + ': waiting for established rains.' };
      }
      // pest sighting: a known outbreak in this state or a neighbour, with its own hectares
      const near = D.pests.outbreaks.filter((o) => o.state === s.code || s.neighbours.indexOf(o.state) >= 0);
      const o = near.length ? pick(near) : pick(D.pests.outbreaks);
      const ha = Math.round(o.hectares * between(0.6, 1.4) / 50) * 50;
      const ev = { type: 'field_report', kind: 'pest_sighting', label: 'Field report', state: o.state, value: ha, pest: o.pest, crop: o.crop, text: o.pest + ' on ' + o.crop + ' in ' + byCode[o.state].name + ': about ' + ha.toLocaleString('en-GB') + ' ha affected.' };
      if (ha > T.pest_hectares && !state.alerts.some((a) => a.type === 'pest' && a.states[0] === o.state && a.pest === o.pest)) ev.alert = alert({ type: 'pest', severity: severityFor(o.state), states: [o.state], pest: o.pest,
        title: o.pest + ' outbreak on ' + o.crop + ' in ' + byCode[o.state].name, trigger: { value: ha, threshold: T.pest_hectares, rule: 'More than ' + T.pest_hectares.toLocaleString('en-GB') + ' ha affected' },
        action: PEST_ACTION, institution: 'Plant protection', peopleAtRisk: atRisk(o.state) });
      return ev;
    }

    function submissionEvent() {
      const rep = pick(reporters);
      const c = state.completeness[rep.id];
      const onTime = r() < 0.85;
      const flagged = r() < 0.1;
      if (c.received < c.due) c.received += 1;
      if (onTime) c.onTime += 1; else c.late += 1;
      if (flagged) {
        // The kind and item follow from the running count, so recording them draws no extra random numbers.
        const n = state.quality;
        state.flags.unshift({ id: 'Q' + (n + 1), reporter: rep.id, name: rep.name, state: rep.state || null, kind: FLAG_KINDS[n % FLAG_KINDS.length], item: rep.owes[n % rep.owes.length], time: time() });
        c.flags += 1; state.quality += 1;
      }
      const lateDays = onTime ? 0 : Math.round(between(1, 7));
      const pct = Math.round((c.received / c.due) * 100);
      const ev = { type: 'submission', label: 'Data submission', state: rep.state, reporter: rep.id, onTime, lateDays, flagged, completeness: pct,
        text: rep.name + ' submitted' + (onTime ? ' on time' : ' ' + lateDays + (lateDays === 1 ? ' day' : ' days') + ' late') + (flagged ? ', with a data quality flag' : '') + '.' };
      if (!onTime && lateDays > T.late_submission_days) ev.alert = alert({ type: 'late_data', severity: 'low', states: rep.state ? [rep.state] : [],
        title: rep.name + ' submitted ' + lateDays + ' days late', trigger: { value: lateDays, threshold: T.late_submission_days, rule: 'More than ' + T.late_submission_days + ' days late' },
        action: 'Follow up with the reporting officer.', institution: 'Data coordination unit', peopleAtRisk: 0 });
      return ev;
    }

    const MAKERS = { price: priceEvent, field_report: fieldEvent, submission: submissionEvent };
    const types = rules.events.filter((e) => MAKERS[e.type] && e.weight);

    function next() {
      state.tick += 1;
      const type = weighted(types, (e) => e.weight).type;
      const ev = MAKERS[type]();
      seq += 1;
      state.events = seq;
      return Object.assign({ id: 'E' + seq, seq, time: time(), simulated: true, source: 'Simulated live feed' }, ev);
    }
    const run = (n) => Array.from({ length: n }, next);

    // Reporting completeness summary for the data health views.
    function completeness() {
      // Returns this week split three ways: on time, late and still missing.
      const all = Object.entries(state.completeness).map(([id, c]) => {
        const onTime = Math.min(c.onTime, c.received), late = c.received - onTime;
        return { id, name: c.name, kind: c.kind, state: c.state, owes: c.owes, every: c.every, due: c.due, received: c.received, onTime, late, missing: c.due - c.received,
          pct: Math.round((c.received / c.due) * 100), timeliness: c.received ? Math.round((onTime / c.received) * 100) : 0, flags: c.flags };
      });
      return { reporters: all, overall: Math.round(C.sum(all.map((a) => a.pct)) / all.length), low: all.filter((a) => a.pct < T.completeness_low_pct) };
    }

    return { state, next, run, completeness, thresholds: T, seed };
  }

  const api = { create, COMMODITIES };
  if (node) module.exports = api;
  else root.GranarySim = api;
})(typeof self !== 'undefined' ? self : this);
