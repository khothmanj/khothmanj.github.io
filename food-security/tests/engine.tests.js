/*
 * Granary engine tests, shared by the Node runner (tests/run-node.js) and the browser page
 * (tests/engine.test.html). Each test gets the loaded data D and the engines E, and returns a short detail.
 */
(function (root) {
  'use strict';

  function eq(a, b, msg) { if (a !== b) throw new Error((msg || 'expected equal') + ': got ' + a + ', expected ' + b); }
  function ok(x, msg) { if (!x) throw new Error(msg || 'expected true'); }
  function near(a, b, tol, msg) { if (Math.abs(a - b) > tol) throw new Error((msg || 'expected close') + ': got ' + a + ', expected ' + b + ' ± ' + tol); }

  const T = [];
  const test = (name, fn) => T.push({ name, fn });

  /* ---------- balance ---------- */
  test('State demand adds up to national demand for every crop', (D, E) => {
    E.C.CROPS.forEach((c) => {
      const r = E.B.crop(D, c.id);
      near(E.C.sum(Object.values(r.states).map((s) => s.demand)), r.national.demand, 37, c.id);
    });
    return '10 crops';
  });
  test('State production matches the NAERLS 2024 table', (D, E) => {
    const r = E.B.crop(D, 'maize');
    near(r.states['NG-KN'].production, D.production.crops.maize.states['NG-KN'].production_t, 1, 'Kano maize');
    return 'Kano maize ' + r.states['NG-KN'].production.toLocaleString('en-GB') + ' t';
  });
  test('States not listed for a crop produce nothing, and are not counted as missing data', (D, E) => {
    const r = E.B.crop(D, 'millet');
    const code = D.production.crops.millet.notListed[0];
    eq(r.states[code].production, 0, code);
    eq(r.states[code].listed, false);
    return code + ' millet 0 t';
  });
  test('National production equals the sum of states', (D, E) => {
    const r = E.B.crop(D, 'rice');
    near(r.national.production, E.C.sum(Object.values(r.states).map((s) => s.production)), 1);
    return 'rice';
  });
  test('Self-sufficiency is production ÷ demand', (D, E) => {
    const s = E.B.crop(D, 'sorghum').states['NG-KN'];
    near(s.selfSufficiency, (s.production / s.demand) * 100, 0.1);
    return s.selfSufficiency + '%';
  });
  test('Months of cover in mid-June is between 0 and 12 for every crop', (D, E) => {
    const all = E.B.all(D);
    E.C.CROPS.forEach((c) => { const m = all[c.id].national.monthsOfCover; ok(m >= 0 && m <= 12, c.id + ' ' + m); });
    return 'maize ' + all.maize.national.monthsOfCover + ' months';
  });
  test('Cassava (harvested all year) caps months of cover at 12', (D, E) => {
    const r = E.B.crop(D, 'cassava');
    ok(Object.values(r.states).every((s) => s.monthsOfCover === null || s.monthsOfCover <= 12));
    return 'national ' + r.national.monthsOfCover;
  });
  test('Wheat has no state figures and uses FAO production nationally', (D, E) => {
    const r = E.B.crop(D, 'wheat');
    eq(r.national.stateData, false);
    eq(r.national.production, D.fbs.crops.wheat.production);
    eq(r.deficitStates.length, 0);
    return 'self-sufficiency ' + r.national.selfSufficiency + '%';
  });
  test('Extra supply raises a state\'s balance by exactly that amount', (D, E) => {
    const a = E.B.crop(D, 'maize'), b = E.B.crop(D, 'maize', { extraSupply: { 'NG-KN': 10000 } });
    near(b.states['NG-KN'].balance - a.states['NG-KN'].balance, 10000, 1);
    return '+10,000 t';
  });

  /* ---------- risk ---------- */
  test('Default risk weights add up to 100', (D, E) => { eq(E.C.sum(Object.values(E.R.DEFAULT_WEIGHTS)), 100); return '5 components'; });
  test('Every state gets a risk score between 0 and 100 and a band', (D, E) => {
    const r = E.R.index(D);
    eq(Object.keys(r.states).length, 37);
    Object.entries(r.states).forEach(([c, s]) => { ok(s.score >= 0 && s.score <= 100, c); ok(s.band, c + ' band'); });
    return '37 states';
  });
  test('States not covered by the Cadre Harmonisé are marked partial, never guessed', (D, E) => {
    const r = E.R.index(D);
    const notCovered = E.C.codes(D).filter((c) => !D.ch.periods.projected_jun_aug_2026.states[c]);
    eq(notCovered.length, 9);
    notCovered.forEach((c) => { eq(r.states[c].components.need.score, null, c); ok(r.states[c].partial, c); ok(r.states[c].missing.indexOf('need') >= 0, c); });
    return notCovered.length + ' partial';
  });
  test('Any phase 5 population puts a state at Severe (severity floor)', (D, E) => {
    const r = E.R.index(D);
    const p5 = E.C.codes(D).filter((c) => { const s = D.ch.periods.projected_jun_aug_2026.states[c]; return s && s.phase5 > 0; });
    ok(p5.length > 0, 'a phase 5 state');
    p5.forEach((c) => ok(r.states[c].score >= 70, c + ' ' + r.states[c].score));
    return p5.join(', ');
  });
  test('Editing a weight changes the score, and a zero weight removes that component', (D, E) => {
    const a = E.R.index(D).states['NG-KN'].score;
    const b = E.R.index(D, { weights: { stability: 0 } }).states['NG-KN'].score;
    ok(a !== b);
    return a + ' to ' + b;
  });
  test('Each risk component carries its data label', (D, E) => {
    const s = E.R.index(D).states['NG-BO'].components;
    eq(s.need.status, 'sourced'); eq(s.availability.status, 'derived'); eq(s.utilisation.status, 'sourced'); eq(s.stability.status, 'sample');
    return 'sourced, derived, sample';
  });
  test('Food basket uses real WFP prices where they exist and the N70,000 minimum wage', (D, E) => {
    const b = E.R.basket(D, 'NG-BO');
    eq(b.minWage, 70000);
    eq(b.items.find((i) => i.commodity === 'rice').status, 'sourced');
    near(b.affordability, b.cost / 70000, 0.01);
    return 'N' + b.cost.toLocaleString('en-GB') + ', ratio ' + b.affordability;
  });
  test('Prices outside WFP states are labelled sample', (D, E) => {
    eq(E.R.price(D, 'NG-LA', 'rice', '2026-06').status, 'sample');
    return 'Lagos rice sample';
  });

  /* ---------- trade ---------- */
  test('Export ratings are Open, Watch or Hold, each with its rules', (D, E) => {
    const all = E.T.rateAll(D);
    eq(all.length, 10);
    all.forEach((r) => { ok(['Open', 'Watch', 'Hold'].indexOf(r.rating) >= 0); eq(r.rules.length, 5); });
    return all.map((r) => r.commodity + ' ' + r.rating).slice(0, 3).join(', ') + '…';
  });
  test('Hold when months of cover fall below the hold threshold', (D, E) => {
    const r = E.T.rate(D, 'maize', { thresholds: { holdCover: 99 } });
    eq(r.rating, 'Hold');
    ok(r.why.some((w) => w.indexOf('Months of cover') === 0));
    return r.why[0];
  });
  test('Open when every threshold is relaxed', (D, E) => {
    const r = E.T.rate(D, 'maize', { thresholds: { holdCover: 0, watchCover: 0, holdPrice: 999, watchPrice: 999, holdReserve: 0, watchReserve: 0, watchOutlook: 100, watchSelfSufficiency: 0 } });
    eq(r.rating, 'Open');
    return 'Open';
  });
  test('A Watch rule alone gives Watch, not Hold', (D, E) => {
    const r = E.T.rate(D, 'maize', { thresholds: { holdCover: 0, watchCover: 99, holdPrice: 999, watchPrice: 999, holdReserve: 0, watchReserve: 0, watchOutlook: 100, watchSelfSufficiency: 0 } });
    eq(r.rating, 'Watch');
    return 'Watch';
  });
  test('Exporting 100,000 t of maize lowers national cover by 100,000 ÷ monthly demand', (D, E) => {
    const x = E.T.exportImpact(D, 'maize', 100000);
    const monthly = E.B.crop(D, 'maize').national.demand / 12;
    near(x.before.monthsOfCover - x.after.monthsOfCover, 100000 / monthly, 0.11);
    near(E.C.sum(Object.values(x.drawnFrom)), 100000, 5);
    ok(x.deficitCoveredAfter <= x.deficitCoveredBefore);
    return x.before.monthsOfCover + ' to ' + x.after.monthsOfCover + ' months';
  });
  test('An export larger than the surplus is flagged', (D, E) => {
    const x = E.T.exportImpact(D, 'maize', 1e9);
    eq(x.exceedsSurplus, true);
    return 'flagged';
  });

  /* ---------- planting ---------- */
  test('Planting window: latest date = season end − rain needed (early variety) + 10 days', (D, E) => {
    const s = D.season.states['NG-KN'];
    const w = E.P.windowFor(s, 'maize');
    eq(w.latest, s.cessation - E.P.CROP_PARAMS.maize.rain[0] + 10);
    return w.from + ' to ' + w.to;
  });
  test('Where false starts are common, planting waits an extra week', (D, E) => {
    const s = Object.assign({}, D.season.states['NG-KN']);
    const a = E.P.windowFor(Object.assign({}, s, { falseStartRisk: 'low' }), 'maize').earliest;
    const b = E.P.windowFor(Object.assign({}, s, { falseStartRisk: 'high' }), 'maize').earliest;
    eq(b - a, 7);
    return '+7 days';
  });
  test('Long-season crops are avoided where the season is too short', (D, E) => {
    const short = Object.assign({}, D.season.states['NG-BO'], { onset: 170, cessation: 250, length: 80 });
    const a = E.P.advise(D, 'NG-BO', { season: Object.assign({}, D.season.states, { 'NG-BO': short }) });
    ok(a.avoid.some((r) => r.crop === 'yam'));
    ok(a.avoid.some((r) => r.crop === 'rice'));
    return 'yam and rice avoided';
  });
  test('Kano can plant millet and cowpea this season', (D, E) => {
    const a = E.P.advise(D, 'NG-KN', { balance: E.B.all(D) });
    ['millet', 'cowpea'].forEach((c) => ok(['plant', 'promote'].indexOf(a.crops.find((r) => r.crop === c).advice) >= 0, c));
    return a.crops.slice(0, 3).map((r) => r.crop + ' ' + r.advice).join(', ');
  });
  test('No more than three crops are promoted, and every advisory carries the disclaimer', (D, E) => {
    const bal = E.B.all(D);
    E.C.codes(D).forEach((c) => { const a = E.P.advise(D, c, { balance: bal }); ok(a.promote.length <= 3, c); ok(/not replace/.test(a.disclaimer)); });
    return '37 states';
  });
  test('With an as-of date, a crop whose planting window has closed is never promoted', (D, E) => {
    const bal = E.B.all(D), asOf = E.C.SCENARIO.dayOfYear;
    let closed = 0;
    E.C.codes(D).forEach((c) => {
      const a = E.P.advise(D, c, { balance: bal, asOf });
      a.promote.forEach((r) => ok(r.window.latest >= asOf, c + ' ' + r.crop));
      closed += a.crops.filter((r) => r.closed).length;
    });
    ok(closed > 0, 'some windows have closed by mid-June');
    return closed + ' crop windows closed by 15 June';
  });

  /* ---------- scenarios ---------- */
  test('No levers: before and after are identical', (D, E) => {
    const r = E.S.run(D, {});
    eq(r.basketChange, 0);
    eq(r.peopleAtRisk.after, r.peopleAtRisk.before);
    return r.peopleAtRisk.before.toLocaleString('en-GB') + ' at risk';
  });
  test('A 4-week onset delay hits northern cereals harder than the south', (D, E) => {
    const r = E.S.run(D, { onsetDelayWeeks: 4 });
    ok(r.states['NG-KN'].production.changePct < r.states['NG-LA'].production.changePct);
    ok(r.peopleAtRisk.after > r.peopleAtRisk.before);
    return 'Kano ' + r.states['NG-KN'].production.changePct + '%, Lagos ' + r.states['NG-LA'].production.changePct + '%';
  });
  test('Flooding changes production only in the selected states', (D, E) => {
    const r = E.S.run(D, { floodStates: ['NG-KO'] });
    ok(r.states['NG-KO'].production.changePct < 0);
    eq(r.states['NG-KN'].production.changePct, 0);
    ok(r.states['NG-KO'].floodAffected > 0);
    return 'Kogi ' + r.states['NG-KO'].production.changePct + '%';
  });
  test('A pest outbreak only reduces the chosen crop', (D, E) => {
    const r = E.S.run(D, { pest: { crop: 'maize', pct: 20 } });
    ok(r.national.maize.production.after < r.national.maize.production.before);
    eq(r.national.rice.production.after, r.national.rice.production.before);
    return 'maize −20%';
  });
  test('A reserve release moves grain to target states without changing the national total', (D, E) => {
    const r = E.S.run(D, { reserveRelease: { crop: 'maize', tonnes: 20000, states: ['NG-KN'] } });
    ok(r.states['NG-KN'].selfSufficiency.after > r.states['NG-KN'].selfSufficiency.before);
    near(r.national.maize.monthsOfCover.after, r.national.maize.monthsOfCover.before, 0.05);
    return 'Kano up, national unchanged';
  });
  test('Scenario results cover all 37 states and state their horizon', (D, E) => {
    const r = E.S.run(D, { onsetDelayWeeks: 2 });
    eq(Object.keys(r.states).length, 37);
    ok(/June 2027/.test(r.horizon));
    return r.horizon;
  });

  /* ---------- simulation ---------- */
  test('The same seed always produces the same feed', (D, E) => {
    const a = JSON.stringify(E.Sim.create(D).run(200)), b = JSON.stringify(E.Sim.create(D).run(200));
    eq(a, b);
    return '200 events';
  });
  test('A different seed produces a different feed', (D, E) => {
    ok(JSON.stringify(E.Sim.create(D).run(50)) !== JSON.stringify(E.Sim.create(D, { seed: 7 }).run(50)));
    return 'differs';
  });
  test('Every event is labelled simulated', (D, E) => {
    E.Sim.create(D).run(150).forEach((e) => { eq(e.simulated, true); eq(e.source, 'Simulated live feed'); });
    return '150 events';
  });
  test('Alerts are raised only when a value crosses its threshold', (D, E) => {
    const f = E.Sim.create(D); f.run(400);
    ok(f.state.alerts.length > 0, 'some alerts');
    f.state.alerts.forEach((a) => {
      const t = a.trigger;
      if (a.type === 'dry_spell') ok(t.value < t.threshold, a.title); else ok(t.value > t.threshold, a.title);
      ok(a.action && a.institution && a.status === 'new' && a.simulated);
    });
    return f.state.alerts.length + ' alerts';
  });
  test('Raising a threshold means fewer price alerts', (D, E) => {
    const a = E.Sim.create(D); a.run(400);
    const b = E.Sim.create(D, { thresholds: { price_spike_week_pct: 50 } }); b.run(400);
    ok(b.state.alerts.filter((x) => x.type === 'price_spike').length <= a.state.alerts.filter((x) => x.type === 'price_spike').length);
    eq(b.state.alerts.filter((x) => x.type === 'price_spike').length, 0);
    return 'none above 50%';
  });
  test('Reporting completeness stays between 0 and 100%', (D, E) => {
    const f = E.Sim.create(D); f.run(500);
    const c = f.completeness();
    ok(c.reporters.every((r) => r.pct >= 0 && r.pct <= 100));
    return 'overall ' + c.overall + '%';
  });

  test('A reserve release lowers prices and people at risk in the states that receive it', (D, E) => {
    const base = { onsetDelayWeeks: 4 };
    const a = E.S.run(D, base), b = E.S.run(D, Object.assign({}, base, { reserveRelease: { crop: 'maize', tonnes: 40000 } }));
    ok(b.peopleAtRisk.after < a.peopleAtRisk.after);
    const got = Object.keys(b.states).filter((c) => b.states[c].priceChange < a.states[c].priceChange);
    ok(got.length > 0);
    return (a.peopleAtRisk.after - b.peopleAtRisk.after).toLocaleString('en-GB') + ' fewer people at risk, lower prices in ' + got.length + ' states';
  });

  /* ---------- standing alerts ---------- */
  test('Standing alerts fire only where the data crosses a threshold', (D, E) => {
    const a = E.AL.standing(D);
    a.filter((x) => x.type === 'flood').forEach((x) => { const f = D.flood.states[x.states[0]]; eq(f.risk, 'high'); ok(f.lgasHighRisk >= D.simRules.thresholds.flood_lgas_high); });
    a.filter((x) => x.type === 'conflict').forEach((x) => ok(D.conflict.states[x.states[0]] >= D.simRules.thresholds.conflict_index));
    const none = E.AL.standing(D, { flood_lgas_high: 999, conflict_index: 999, price_spike_year_pct: 999 });
    eq(none.length, 0);
    return a.length + ' standing alerts at the default thresholds, none when raised out of reach';
  });
  test('The alert list ranks open alerts by severity, then people at risk; resolved alerts go last', (D, E) => {
    const st = E.AL.standing(D);
    const first = st.find((x) => x.severity === 'high');
    const list = E.AL.merge(st, [], { [first.id]: { status: 'resolved' } });
    eq(list[list.length - 1].id, first.id);
    const open = list.filter((x) => x.status !== 'resolved');
    for (let i = 1; i < open.length; i++) ok(E.AL.SEV_RANK[open[i - 1].severity] >= E.AL.SEV_RANK[open[i].severity], 'severity order');
    return open.length + ' open, 1 resolved';
  });

  /* ---------- data health ---------- */
  test('Quality checks find the real gaps and jumps in the WFP price series', (D, E) => {
    const q = E.Q.checks(D, { jumpPct: 30 });
    const gaps = q.filter((x) => x.kind === 'missing_value'), jumps = q.filter((x) => x.kind === 'outlier');
    ok(gaps.some((x) => x.state === 'NG-BO' && x.commodity === 'maize_flour' && x.month === '2024-07'), 'Borno maize flour July 2024 gap');
    jumps.forEach((x) => ok(Math.abs(x.value) > 30));
    ok(q.filter((x) => x.kind === 'stale').every((x) => x.state === 'NG-AD' && x.month === '2025-11'), 'only Adamawa stops early');
    eq(E.Q.checks(D, { jumpPct: 1000 }).filter((x) => x.kind === 'outlier').length, 0);
    return gaps.length + ' gaps, ' + jumps.length + ' jumps over 30%';
  });
  test('Each reporter\'s returns split exactly into on time, late and missing', (D, E) => {
    const f = E.Sim.create(D); f.run(200);
    const c = f.completeness();
    c.reporters.forEach((r) => { eq(r.onTime + r.late + r.missing, r.due); ok(r.late >= 0 && r.missing >= 0); });
    eq(f.state.flags.length, f.state.quality);
    return c.reporters.length + ' reporters, ' + f.state.quality + ' flags after 200 events';
  });

  /* ---------- trends over time ---------- */
  test('Sixteen states were analysed in every lean season from 2017 to 2026', (D, E) => {
    const xs = E.TR.sameStates(D.trajectory, 'lean', 2017, 2026);
    eq(xs.length, 16);
    ok(xs.indexOf('NG-BO') >= 0 && xs.indexOf('NG-KN') >= 0, 'Borno and Kano included');
    return xs.length + ' states';
  });
  test('The 2026 lean season in the trend data matches the main Cadre Harmonisé snapshot', (D, E) => {
    const a = E.TR.total(D.trajectory, 'lean', 2026).people, b = D.ch.periods.projected_jun_aug_2026.total35;
    ok(Math.abs(a - b) / b < 0.0001, 'within 0.01%: ' + a + ' against ' + b);
    return a.toLocaleString('en-GB') + ' people';
  });
  test('Coverage, population and share add up exactly to the change', (D, E) => {
    [[2017, 2026, null], [2019, 2024, null], [2017, 2026, ['NG-BO', 'NG-YO', 'NG-AD']]].forEach(([a, b, codes]) => {
      const r = E.TR.decompose(D.trajectory, 'lean', a, b, codes);
      near(r.start + r.coverage + r.population + r.rate, r.end, 1, a + ' to ' + b);
    });
    const r = E.TR.decompose(D.trajectory, 'lean', 2017, 2026);
    ok(r.rate > r.coverage, 'a higher share in crisis explains more of the rise than wider coverage');
    return 'share ' + r.shareStart.toFixed(1) + '% to ' + r.shareEnd.toFixed(1) + '% in the same states';
  });
  test('A state counts as worsening only when its share moves by more than the threshold', (D, E) => {
    const m = E.TR.movers(D.trajectory, 'lean', 2017, 2026);
    m.forEach((x) => eq(x.dir, x.change > E.TR.MOVE_POINTS ? 'worse' : x.change < -E.TR.MOVE_POINTS ? 'better' : 'flat', x.code));
    ok(m[0].change >= m[m.length - 1].change, 'sorted, worst first');
    return m.filter((x) => x.dir === 'worse').length + ' worse, ' + m.filter((x) => x.dir === 'better').length + ' better';
  });
  test('Annual prices average the monthly WFP prices', (D, E) => {
    const s = D.trajectory.prices['NG-BO'].sorghum, ms = Object.keys(s).filter((m) => m.slice(0, 4) === '2024');
    near(E.TR.annualPrice(D.trajectory, ['NG-BO'], ['sorghum'], 2024), ms.reduce((a, m) => a + s[m], 0) / ms.length, 0.01);
    eq(E.TR.annualPrice(D.trajectory, ['NG-BO'], ['sorghum'], 2015), null, 'no prices before 2017');
    return ms.length + ' months in 2024';
  });

  const api = { tests: T, eq, ok, near };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.GranaryTests = api;
})(typeof self !== 'undefined' ? self : this);
