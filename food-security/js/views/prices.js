/*
 * Prices and markets (#prices?commodity=rice&area=BO&months=12). Staple prices by state and market, monthly trends,
 * this week's simulated market submissions with week-on-week and year-on-year change and spike flags, the
 * food basket against the minimum wage, and a price map.
 * Prices are WFP (sourced) for Adamawa, Borno and Yobe and labelled sample elsewhere; weekly prices are simulated.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore, R = root.GranaryRisk;
  const ITEMS = [['basket', 'Food basket'], ['rice', 'Rice'], ['maize', 'Maize'], ['sorghum', 'Sorghum'], ['millet', 'Millet'], ['cowpea', 'Cowpea'], ['yam', 'Yam'], ['gari', 'Gari']];
  const NAME = Object.fromEntries(ITEMS);
  const MONTHS = ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];
  const BANDS = [{ from: '2025-06', to: '2025-08', label: 'Lean season' }, { from: '2025-10', to: '2025-12', label: 'Harvest' }];
  let map = null, unsub = null;

  const monthName = (m) => ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+m.slice(5) - 1] + ' ' + m.slice(0, 4);
  const kgLabel = (c) => (c === 'basket' ? 'per month' : 'per kg');
  const monthly = (D, code, c, m) => {
    if (c === 'basket') { const b = R.basket(D, code, m); return { value: b.cost, status: b.status }; }
    const p = R.price(D, code, c, m);
    return p && p.note !== 'National anchor' ? p : null;
  };
  const yoy = (D, code, c) => {
    const a = monthly(D, code, c, C.SCENARIO.priceMonth), b = monthly(D, code, c, C.SCENARIO.priceYearAgo);
    return a && b && b.value ? (a.value / b.value - 1) * 100 : null;
  };
  const nationalSeries = (D, c) => MONTHS.map((m) => { const v = D.states.states.map((s) => monthly(D, s.code, c, m)).filter(Boolean); return { x: m, y: v.length ? C.sum(v.map((x) => x.value)) / v.length : null }; });

  /* ---------- map layers ---------- */
  function layer(D, c) {
    const PAL = root.GranaryMap.PAL;
    const bin = (v, e) => e.filter((x) => v >= x).length;
    if (c === 'basket') {
      return {
        name: 'Food basket against the minimum wage', unit: 'monthly basket cost as % of the N70,000 minimum wage', source: 'WFP prices (Adamawa, Borno, Yobe), sample elsewhere; Minimum Wage Act 2024', updated: 'June 2026',
        value: (code) => { const b = R.basket(D, code); return { v: b.affordability * 100, text: A.naira(b.cost) + ' a month, ' + Math.round(b.affordability * 100) + '% of the minimum wage', status: b.status === 'sourced' ? 'sourced' : b.status === 'sample' ? 'sample' : 'mixed' }; },
        color: (v) => PAL.people[bin(v, [80, 100, 120, 140])], legend: { type: 'ramp', colors: PAL.people, from: 'under 80%', to: 'over 140%' },
      };
    }
    const rev = PAL.diverge.slice().reverse();
    return {
      name: NAME[c] + ' price change on a year ago', unit: '% change, June 2026 on June 2025', source: 'WFP prices (Adamawa, Borno, Yobe); sample elsewhere', updated: 'June 2026',
      value: (code) => { const v = yoy(D, code, c); if (v === null) return null; const p = monthly(D, code, c, C.SCENARIO.priceMonth); return { v, text: A.naira(Math.round(p.value)) + ' per kg, ' + A.signed(v, '%') + ' on a year ago', status: p.status }; },
      color: (v) => rev[bin(v, [-10, -2, 2, 10, 20, 30])], legend: { type: 'ramp', colors: rev, from: 'falling', to: 'up 30% or more', nodata: 'No current price' },
    };
  }

  /* ---------- this week's markets (simulated) ---------- */
  function weekRows(D, c, codes) {
    const S = A.feed.sim.state, T = A.feed.sim.thresholds || D.simRules.thresholds;
    const spikeW = T.price_spike_week_pct, spikeY = T.price_spike_year_pct;
    const items = c === 'basket' ? Object.keys(R.BASKET) : [c];
    return D.states.states.filter((s) => !codes || codes.indexOf(s.code) >= 0).map((s) => {
      let now = 0, last = 0, ya = 0, ok = true;
      items.forEach((k) => {
        const kg = c === 'basket' ? R.BASKET[k] : 1;
        const n = S.prices[s.code][k], l = S.lastWeek[s.code][k], y = S.yearAgo[s.code][k];
        if (n === undefined) { ok = false; return; }
        now += kg * n; last += kg * l; if (y === null || y === undefined) ya = null; else if (ya !== null) ya += kg * y;
      });
      if (!ok) return null;
      const week = (now / last - 1) * 100, year = ya ? (now / ya - 1) * 100 : null;
      return { code: s.code, now, week, year, spike: week > spikeW ? 'week' : year !== null && year > spikeY ? 'year' : null };
    }).filter(Boolean).sort((a, b) => b.week - a.week || (b.year || 0) - (a.year || 0));
  }

  function weekTable(D, c, codes) {
    const rows = weekRows(D, c, codes), T = A.feed.sim.thresholds || D.simRules.thresholds;
    const spikes = rows.filter((r) => r.spike);
    return '<p class="small">' + (spikes.length ? A.status(spikes.length + (spikes.length === 1 ? ' state is' : ' states are') + ' flagged for an unusual rise', 'bad', 'alert') : A.status('No unusual rises this week', 'good', 'check')) + ' <span class="muted">More than ' + T.price_spike_week_pct + '% in a week or ' + T.price_spike_year_pct + '% on a year ago.</span></p>' +
      '<div class="table-wrap pr-week"><table class="table"><thead><tr><th scope="col">State</th><th scope="col" class="r">This week</th><th scope="col" class="r">On last week</th><th scope="col" class="r">On a year ago</th></tr></thead><tbody>' +
      rows.slice(0, 12).map((r) => '<tr><th scope="row"><a href="#prices?commodity=' + c + '&area=' + r.code.slice(3) + '&keep=1">' + A.esc(D.byCode[r.code].name) + '</a></th><td class="r num">' + A.naira(Math.round(r.now)) + '</td>' +
        '<td class="r">' + (r.spike === 'week' ? A.status(A.signed(r.week, '%'), 'bad', 'alert') : '<span class="num">' + A.signed(r.week, '%') + '</span>') + '</td>' +
        '<td class="r">' + (r.year === null ? '<span class="muted">–</span>' : r.spike === 'year' || r.year > T.price_spike_year_pct ? A.status(A.signed(r.year, '%'), 'warn', 'up') : '<span class="num">' + A.signed(r.year, '%') + '</span>') + '</td></tr>').join('') +
      '</tbody></table></div><p class="small muted" style="margin-top:6px">Showing the 12 largest weekly rises of ' + rows.length + ' states.</p>';
  }

  /* ---------- state detail ---------- */
  function stateDetail(D, code, c, months) {
    const MS = months || MONTHS;
    const st = D.byCode[code], wfp = D.pricesWfp.states[code], markets = D.markets.states[code] || [];
    const own = MS.map((m) => { const p = monthly(D, code, c, m); return { x: m, y: p ? p.value : null }; });
    const nat = nationalSeries(D, c).filter((p) => MS.indexOf(p.x) >= 0);
    const status = monthly(D, code, c, C.SCENARIO.priceMonth);
    const y = yoy(D, code, c);
    // WFP stopped reporting some markets (Adamawa after November 2025): say so instead of showing "no data".
    const wfpSeries = wfp && c !== 'basket' ? wfp[c] : null;
    const lastWfp = wfpSeries ? Object.keys(wfpSeries).sort().pop() : null;
    const lastLabel = lastWfp ? root.GranaryCharts.MONTHS[+lastWfp.slice(5) - 1] + ' ' + lastWfp.slice(0, 4) : '';
    const subs = A.feed.log.filter((e) => e.type === 'price' && e.state === code && (c === 'basket' || e.commodity === c)).slice(0, 6);
    const chart = own.some((v) => v.y !== null)
      ? root.GranaryCharts.line({ x: MS, series: [{ name: st.name, values: own, color: 'var(--gold-bright)' }, { name: 'All states', values: nat, color: 'var(--muted)', dash: true }], bands: BANDS, yFormat: (v) => 'N' + A.fmt(v), label: NAME[c] + ' price in ' + st.name + ' against the average of all states, ' + monthName(MS[0]) + ' to June 2026' })
      : '<p class="muted small">No ' + NAME[c].toLowerCase() + ' price is monitored in ' + A.esc(st.name) + '.</p>';
    return '<section class="glass panel span-2" aria-labelledby="sd-h"><div class="panel-head"><div><h2 id="sd-h">' + A.esc(NAME[c]) + ' in ' + A.esc(st.name) + '</h2><p>' + (y === null && lastWfp && lastWfp < C.SCENARIO.priceMonth ? 'WFP last reported this price here in ' + lastLabel + ', so there is no current figure. National totals use a sample anchor instead.' : y === null ? 'Monthly retail price ' + kgLabel(c) : (y >= 0 ? 'Up ' : 'Down ') + A.fmt(Math.abs(y), { dp: 0 }) + '% on a year ago, ' + A.naira(Math.round(status.value)) + ' ' + kgLabel(c) + ' in June') + '</p></div>' + (status ? A.label(status.status, wfp ? 'WFP market monitoring' : 'Sample prices anchored to WFP levels') : lastWfp ? A.label('sourced', 'WFP, to ' + lastLabel) : A.label('no data')) + '</div>' +
      chart + '<div style="margin-top:6px">' + A.updated('Monthly, ' + monthName(MS[0]) + ' to June 2026') + '</div></section>' +
      '<section class="glass panel" aria-labelledby="mk-h"><div class="panel-head"><div><h2 id="mk-h">Markets</h2><p>' + markets.length + ' reporting in ' + A.esc(st.name) + '</p></div>' + A.label(wfp ? 'sourced' : 'sample', wfp ? 'Real WFP market names' : 'Generic market names') + '</div>' +
        '<ul class="plain">' + markets.map((m) => '<li>' + A.esc(m) + '</li>').join('') + '</ul>' +
        (wfp && D.pricesWfp.markets[code] && D.pricesWfp.markets[code].length > markets.length ? '<p class="small muted" style="margin-top:8px">WFP monitors ' + D.pricesWfp.markets[code].length + ' markets here; the monthly price is their average.</p>' : '') + '</section>' +
      '<section class="glass panel" aria-labelledby="sb-h"><div class="panel-head"><div><h2 id="sb-h">Latest submissions</h2><p>Weekly prices from markets in ' + A.esc(st.name) + '</p></div>' + A.label('simulated') + '</div>' +
        (subs.length ? '<ol class="stream">' + subs.map((e) => '<li><time datetime="' + e.time + '">' + A.watTime(e.time) + '</time><span>' + A.esc(e.text) + '</span></li>').join('') + '</ol>' : '<p class="small muted">No submissions from ' + A.esc(st.name) + ' yet this morning. They arrive every few seconds across the country.</p>') + '</section>';
  }

  /* ---------- basket against minimum wage ---------- */
  function basketPanel(D, code, codes, ar) {
    const rows = D.states.states.filter((s) => !codes || codes.indexOf(s.code) >= 0).map((s) => ({ s, b: R.basket(D, s.code) })).sort((a, b) => b.b.affordability - a.b.affordability);
    const over = rows.filter((r) => r.b.affordability > 1).length;
    const max = Math.max(...rows.map((r) => r.b.affordability), 1.2);
    const mine = R.basket(D, code);
    return '<section class="glass panel span-2" aria-labelledby="bk-h"><div class="panel-head"><div><h2 id="bk-h">' + over + ' states: a basic food basket costs more than the minimum wage</h2><p>Monthly cost for a family of five, as a share of N' + A.fmt(R.MIN_WAGE, { compact: false }) + '</p></div>' + A.label('mixed', 'WFP prices for three states, sample elsewhere; minimum wage from the Minimum Wage Act 2024') + '</div>' +
      '<ol class="pr-bk">' + rows.map((r) => '<li' + (r.s.code === code ? ' class="me"' : '') + '><a href="#prices?commodity=basket&area=' + r.s.short + '&keep=1">' + A.esc(r.s.name) + '</a><span class="pr-bar"><span style="width:' + ((r.b.affordability / max) * 100).toFixed(1) + '%" class="' + (r.b.affordability > 1 ? 'over' : '') + '"></span><i style="left:' + ((1 / max) * 100).toFixed(1) + '%" aria-hidden="true"></i></span><span class="num">' + Math.round(r.b.affordability * 100) + '%</span></li>').join('') + '</ol>' +
      '<p class="small muted" style="margin-top:8px">The line marks the whole minimum wage. A household earning only the minimum wage could not buy this basket where the bar crosses it.</p></section>' +
      '<section class="glass panel span-2" aria-labelledby="bc-h"><div class="panel-head"><div><h2 id="bc-h">The basket in ' + A.esc(D.byCode[code].name) + '</h2><p>Granary\'s illustrative basket for a family of five</p></div>' + A.label(mine.status) + '</div>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">Staple</th><th scope="col" class="r">kg a month</th><th scope="col" class="r">Per kg</th><th scope="col" class="r">Cost</th></tr></thead><tbody>' +
        mine.items.map((i) => '<tr><th scope="row">' + A.esc(NAME[i.commodity]) + '</th><td class="r num">' + i.kg + '</td><td class="r num">' + (i.price ? A.naira(Math.round(i.price)) : '–') + '</td><td class="r num">' + A.naira(Math.round(i.cost)) + '</td></tr>').join('') +
        '<tr class="pr-total"><th scope="row">Total</th><td></td><td></td><td class="r num"><b>' + A.naira(mine.cost) + '</b></td></tr></tbody></table></div>' +
        '<p class="small" style="margin-top:8px">' + (mine.affordability > 1 ? A.status(Math.round(mine.affordability * 100) + '% of the minimum wage', 'bad', 'alert') : A.status(Math.round(mine.affordability * 100) + '% of the minimum wage', mine.affordability > 0.8 ? 'warn' : 'good', mine.affordability > 0.8 ? 'up' : 'check')) + '</p></section>';
  }

  /* ---------- page ---------- */
  function render(el, ctx) {
    if (map) { map.destroy(); map = null; }
    if (unsub) { unsub(); unsub = null; }
    const D = A.D, F = A.filters;
    A.compute();
    const q = ctx.route.query;
    const c = NAME[q.get('commodity')] ? q.get('commodity') : 'basket';
    const ar = F.area(), codes = ar.kind === 'all' ? null : ar.codes;
    const range = ['6', '12'].indexOf(q.get('months')) >= 0 ? q.get('months') : '';
    const months = range ? MONTHS.slice(-+range) : MONTHS;
    // The state shown in detail: the chosen state, else your own state if it is in the area, else the first in the area.
    const code = ar.kind === 'state' ? ar.code : !codes || codes.indexOf(ctx.roleState) >= 0 ? ctx.roleState : codes.slice().sort((x, y) => D.byCode[x].name.localeCompare(D.byCode[y].name))[0];
    const inStates = D.states.states.filter((s) => !codes || codes.indexOf(s.code) >= 0);
    const changes = inStates.map((s) => yoy(D, s.code, c)).filter((v) => v !== null);
    const avg = changes.length ? C.sum(changes) / changes.length : null;
    const bks = inStates.map((s) => R.basket(D, s.code).affordability).sort((a, b) => a - b);
    const median = bks[Math.floor(bks.length / 2)];
    const cfg = { items: [F.areaItem(),
      { key: 'commodity', label: 'Staple', icon: 'crop', options: ITEMS, value: c },
      { key: 'months', label: 'Months shown', icon: 'calendar', options: [['', 'Jan 2025 to Jun 2026'], ['12', 'Last 12 months'], ['6', 'Last 6 months']], value: range }],
      note: 'WFP prices for Borno and Yobe (and Adamawa to November 2025), sample elsewhere. Weekly prices are simulated.' };
    const where = codes ? F.areaPhrase(ar) : 'on average';
    const lede = (avg === null ? 'No ' + NAME[c].toLowerCase() + ' price is monitored ' + F.areaPhrase(ar) + '.'
      : (c === 'basket' ? 'Staple prices are ' : NAME[c] + ' prices are ') + (avg >= 0 ? 'up ' : 'down ') + A.fmt(Math.abs(avg), { dp: 0 }) + '% on a year ago ' + where + '.') +
      (c !== 'basket' ? '' : (codes && codes.length === 1 ? ' In ' + ar.label : ' In the median state' + (codes ? ' here' : '')) + ' a basic food basket costs ' + Math.round(median * 100) + '% of the minimum wage.');

    el.innerHTML =
      '<header class="page-top"><div class="page-head"><h1>Prices and markets</h1><p class="so-what">' + A.esc(lede) + '</p></div>' +
        '<div class="page-actions"><a class="btn btn-primary" href="#alerts?type=price_spike">See price alerts</a><a class="btn" href="#trade' + (c !== 'basket' ? '?commodity=' + c : '') + '">Check export rules</a></div></header>' +
      F.bar(cfg) +
      '<div class="pr-top">' +
        '<section class="glass map-panel" aria-labelledby="pm-h"><div class="panel-head" style="margin:0"><div><h2 id="pm-h">' + (c === 'basket' ? 'Where food costs most against wages' : 'Where ' + NAME[c].toLowerCase() + ' prices are rising') + '</h2><p>Select a state to see its prices</p></div></div><div id="pr-map"></div></section>' +
        '<section class="glass panel" aria-labelledby="wk-h"><div class="panel-head"><div><h2 id="wk-h">This week\'s market prices</h2><p>' + (c === 'basket' ? 'Basket cost a month' : NAME[c] + ' per kg') + ', updated as markets report</p></div>' + A.label('simulated') + '</div><div id="pr-week">' + weekTable(D, c, codes) + '</div></section>' +
      '</div>' +
      '<div class="bento">' + stateDetail(D, code, c, months) + basketPanel(D, code, codes, ar) + '</div>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data. Sources: WFP market prices on HDX (CC BY-IGO), the National Minimum Wage Act 2024, and Granary sample prices. <a href="#sources">All sources</a></p>';

    map = root.GranaryMap.create(el.querySelector('#pr-map'), { layer: 'pr', extraLayers: { pr: layer(D, c) }, fit: codes, dim: codes ? (x) => codes.indexOf(x) >= 0 : null,
      onOpen: (cd) => { const v = ar.code === cd ? null : cd.slice(3); A.setQuery({ area: v }); A.pref('area', v); A.refresh(); } });
    F.bind(el, cfg);
    // Refresh the weekly table as simulated prices arrive.
    unsub = A.onFeed((ev) => { if (ev.type === 'price') { const w = el.querySelector('#pr-week'); if (w) w.innerHTML = weekTable(D, c, codes); } });
    A.onLeave(() => { if (map) { map.destroy(); map = null; } if (unsub) { unsub(); unsub = null; } });
  }

  A.register('prices', { render });
})(window);
