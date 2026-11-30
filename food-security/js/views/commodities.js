/*
 * Commodities (#commodities, #commodity/:id): every staple at a glance, then one staple in depth.
 * Where it's grown, where it's short or in surplus, the national balance and months of cover, price trends,
 * trade, the season outlook in producing states, and a seasonal calendar.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore;
  const PRICE_OF = { maize: 'maize', rice: 'rice', sorghum: 'sorghum', millet: 'millet', cowpea: 'cowpea', yam: 'yam', cassava: 'gari' };
  const MONTHS = ['2025-01', '2025-02', '2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'];

  // Average price across states for each month; optionally only WFP (sourced) states.
  function priceSeries(D, crop, sourcedOnly) {
    const p = PRICE_OF[crop];
    if (!p) return null;
    return MONTHS.map((m) => {
      const v = D.states.states.map((s) => root.GranaryRisk.price(D, s.code, p, m)).filter((x) => x && x.note !== 'National anchor' && (!sourcedOnly || x.status === 'sourced'));
      return { x: m, y: v.length ? C.sum(v.map((x) => x.value)) / v.length : null };
    });
  }

  function cropLine(D, d, id) {
    const n = d.balance[id].national, r = d.ratings.find((x) => x.commodity === id), name = C.cropById[id].name;
    if (!n.stateData) return name + ' is mostly imported: Nigeria grew ' + A.pct(n.selfSufficiency, 1) + ' of what it used in 2024. Rated ' + r.rating + ' for export.';
    return 'Nigeria grew ' + A.fmt(n.production) + ' tonnes of ' + name.toLowerCase() + ' in 2024, ' + A.pct(n.selfSufficiency) + ' of what it uses. About ' + A.fmt(n.monthsOfCover, { dp: 1 }) + ' months of cover remain in mid-June. ' + d.balance[id].deficitStates.length + ' states rely on others. Rated ' + r.rating + ' for export.';
  }

  /* ---------- index ---------- */
  function list(el) {
    const D = A.D, d = A.compute();
    const q = A.parse().query, F = A.filters;
    const rating = ['Hold', 'Watch', 'Open'].indexOf(q.get('rating')) >= 0 ? q.get('rating') : '';
    const sort = ['cover', 'ssr', 'price'].indexOf(q.get('sort')) >= 0 ? q.get('sort') : '';
    const cfg = { items: [
      { key: 'rating', label: 'Export rating', icon: 'level', options: [['', 'All export ratings'], ['Hold', 'Hold'], ['Watch', 'Watch'], ['Open', 'Open']], value: rating },
      { key: 'sort', label: 'Sort by', icon: 'filter', options: [['', 'Sort: national list order'], ['cover', 'Sort: fewest months of cover'], ['ssr', 'Sort: lowest self-sufficiency'], ['price', 'Sort: fastest price rise']], value: sort }],
      note: 'National figures. Open a staple for its states.' };
    const val = (c) => { const n = d.balance[c.id].national, r = d.ratings.find((x) => x.commodity === c.id); return sort === 'cover' ? n.monthsOfCover : sort === 'ssr' ? n.selfSufficiency : sort === 'price' ? -(r.priceYoY === null ? -1e9 : r.priceYoY) : 0; };
    const crops = C.CROPS.filter((c) => !rating || d.ratings.find((x) => x.commodity === c.id).rating === rating).slice().sort((a, b) => val(a) - val(b));
    const holds = d.ratings.filter((r) => r.rating === 'Hold').length;
    el.innerHTML = '<header class="page-top"><div class="page-head"><h1>Commodities</h1><p class="so-what">Ten staples: how much Nigeria grows, how long stocks last into the lean season, what prices are doing and whether each is safe to export.</p></div>' +
        '<div class="page-actions"><a class="btn btn-primary" href="#trade">' + (holds ? 'See why ' + holds + (holds === 1 ? ' staple is' : ' staples are') + ' on Hold' : 'Check the export rules') + '</a><a class="btn" href="#prices">Compare prices</a></div></header>' +
      F.bar(cfg) +
      (crops.length ? '' : '<p class="glass panel muted">No staple is rated ' + A.esc(rating) + ' this week.</p>') +
      '<div class="crop-grid">' + crops.map((c) => {
        const n = d.balance[c.id].national, r = d.ratings.find((x) => x.commodity === c.id), ps = priceSeries(D, c.id);
        const yoy = r.priceYoY;
        const top = n.stateData ? Object.entries(d.balance[c.id].states).sort((a, b) => b[1].production - a[1].production).slice(0, 3).map(([code]) => D.byCode[code].name).join(', ') : 'Mostly imported';
        return '<a class="crop-card glass" href="#commodity/' + c.id + '"><div class="cc-head"><h2>' + c.name + '</h2>' + A.rating(r.rating) + '</div>' +
          '<dl class="kv"><dt>Months of cover</dt><dd>' + A.fmt(n.monthsOfCover, { dp: 1 }) + '</dd><dt>Self-sufficiency</dt><dd>' + A.pct(n.selfSufficiency, n.selfSufficiency < 10 ? 1 : 0) + '</dd><dt>Price, year on year</dt><dd>' + (yoy === null ? '–' : A.signed(yoy, '%')) + '</dd></dl>' +
          (ps ? '<div class="spark">' + A.spark(ps.map((x) => x.y), 120, 26) + '<span class="small muted">Average price, Jan 2025 to Jun 2026</span></div>' : '<p class="small muted">No market price series.</p>') +
          '<p class="small muted">Top producers: ' + A.esc(top) + '</p></a>';
      }).join('') + '</div>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data. Production from the NAERLS 2024 survey; demand and trade from the FAO food balance 2024; prices from WFP where monitored and sample elsewhere.</p>';
    F.bind(el, cfg);
  }

  /* ---------- seasonal calendar ---------- */
  function calendar(D, id) {
    const c = C.cropById[id], P = root.GranaryPlanting.CROP_PARAMS[id];
    const groups = [
      ['North', (s) => s.zone === 'North West' || s.zone === 'North East'],
      ['Middle belt', (s) => s.zone === 'North Central'],
      ['South', (s) => s.zone.indexOf('South') === 0],
    ];
    const prod = D.production.crops[id];
    const monthOf = (doy) => C.doyToDate(((Math.round(doy) - 1 + 365) % 365) + 1).month;
    const rows = groups.map(([label, test]) => {
      const states = D.states.states.filter(test).filter((s) => !prod || prod.states[s.code]);
      if (!states.length || !P) return null;
      const on = C.sum(states.map((s) => D.season.states[s.code].normalOnset)) / states.length;
      const end = C.sum(states.map((s) => D.season.states[s.code].normalCessation)) / states.length;
      const w = root.GranaryPlanting.windowFor({ onset: on, cessation: end, falseStartRisk: 'low' }, id);
      if (!w.viable) return { label, n: states.length, none: true };
      const harvestFrom = w.earliest + P.rain[0] + (id === 'yam' ? 60 : id === 'cassava' ? 180 : 0);
      const harvestTo = w.latest + P.rain[1] + (id === 'yam' ? 90 : id === 'cassava' ? 240 : 0);
      return { label, n: states.length, plant: [monthOf(w.earliest), monthOf(w.latest)], harvest: [monthOf(harvestFrom), monthOf(harvestTo)] };
    }).filter(Boolean);
    const inRange = (m, [a, b]) => (a <= b ? m >= a && m <= b : m >= a || m <= b);
    return '<div class="cal" role="table" aria-label="Seasonal calendar for ' + c.name + '"><div class="cal-row cal-head" role="row"><span role="columnheader">Region</span>' + root.GranaryCharts.MONTHS.map((m) => '<span role="columnheader">' + m.charAt(0) + '<span class="sr-only">' + m.slice(1) + '</span></span>').join('') + '</div>' +
      rows.map((r) => '<div class="cal-row" role="row"><span role="rowheader">' + A.esc(r.label) + ' <span class="muted small">' + r.n + '</span></span>' +
        root.GranaryCharts.MONTHS.map((m, i) => { const mo = i + 1; const k = r.none ? '' : inRange(mo, r.harvest) ? 'harvest' : inRange(mo, r.plant) ? 'plant' : (r.plant && inRange(mo, [r.plant[0], r.harvest[0]]) ? 'grow' : ''); return '<span role="cell" class="cal-cell ' + k + '" title="' + m + (k ? ': ' + k : '') + '"></span>'; }).join('') + '</div>').join('') +
      '<div class="cal-row cal-lean" role="row"><span role="rowheader">Lean season</span>' + root.GranaryCharts.MONTHS.map((m, i) => '<span role="cell" class="cal-cell' + (i >= 5 && i <= 7 ? ' lean' : '') + '"></span>').join('') + '</div></div>' +
      '<div class="cal-key small muted"><span><i class="plant"></i>Planting</span><span><i class="grow"></i>Growing</span><span><i class="harvest"></i>Harvest</span><span><i class="lean"></i>Lean season</span></div>' +
      (rows.some((r) => r.none) ? '<p class="small muted">Not usually grown rain-fed in ' + rows.filter((r) => r.none).map((r) => r.label.toLowerCase()).join(' or ') + '.</p>' : '');
  }

  /* ---------- detail ---------- */
  function detail(el, ctx, id) {
    const D = A.D, d = A.compute();
    const c = C.cropById[id], b = d.balance[id], n = b.national, r = d.ratings.find((x) => x.commodity === id);
    document.getElementById('crumb').innerHTML = '<b>Granary</b> / <a href="#commodities">Commodities</a> / ' + A.esc(c.name);
    document.title = c.name + ' · Granary';
    const layer = ctx.route.query.get('layer') === 'supply' ? 'supply' : 'production';
    const ps = priceSeries(D, id), pw = priceSeries(D, id, true);
    const out = root.GranaryTrade.outlook(D, id);
    const producers = n.stateData ? Object.entries(b.states).filter(([, x]) => x.production > 0).sort((a, b2) => b2[1].production - a[1].production) : [];
    const surplus = Object.entries(b.states).filter(([, x]) => x.balance > 0).sort((a, b2) => b2[1].balance - a[1].balance).slice(0, 5);
    const gaps = Object.entries(b.states).filter(([, x]) => x.balance < 0).sort((a, b2) => a[1].balance - b2[1].balance).slice(0, 5);
    const supply = n.production + n.imports - n.exports;

    el.innerHTML =
      '<header class="page-head"><a class="back-link" href="#commodities"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg>All commodities</a><h1>' + A.esc(c.name) + '</h1><p class="so-what">' + A.esc(cropLine(D, d, id)) + '</p></header>' +
      '<div class="stat-row">' +
        stat('Production 2024', A.fmt(n.production) + ' t', n.stateData ? 'NAERLS' : 'FAO', 'sourced') +
        stat('Domestic use', A.fmt(n.demand) + ' t', 'FAO food balance', 'sourced') +
        stat('Imports', A.fmt(n.imports) + ' t', 'FAO 2024', 'sourced') +
        stat('Exports', A.fmt(n.exports) + ' t', 'FAO 2024', 'sourced') +
        stat('Self-sufficiency', A.pct(n.selfSufficiency, n.selfSufficiency < 10 ? 1 : 0), 'Derived', 'derived') +
        stat('Months of cover', A.fmt(n.monthsOfCover, { dp: 1 }), 'Mid-June estimate', 'derived') +
        '<div class="stat glass"><span class="muted small">Export rating</span><b>' + A.rating(r.rating) + '</b><a class="small" href="#trade?commodity=' + id + '">See the rules</a></div>' +
      '</div>' +
      '<div class="crop-layout">' +
        '<section class="glass map-panel" aria-labelledby="cm-h"><div class="panel-head" style="margin:0"><div><h2 id="cm-h">' + (layer === 'production' ? 'Where ' + c.name.toLowerCase() + ' is grown' : 'Where it is short and where it is in surplus') + '</h2><p>' + (n.stateData ? '2024 wet season' : 'No state production data for this crop') + '</p></div>' +
          '<div class="segmented" role="group" aria-label="Map shows">' + [['production', 'Production'], ['supply', 'Gap or surplus']].map(([v, t]) => '<button type="button" data-l="' + v + '" aria-pressed="' + (v === layer) + '">' + t + '</button>').join('') + '</div></div>' +
          '<div id="crop-map"></div></section>' +
        '<div class="ov-side">' +
          '<section class="glass panel" aria-labelledby="tp-h"><div class="panel-head"><div><h2 id="tp-h">Top producing states</h2><p>Share of national output</p></div>' + A.label('sourced') + '</div>' +
            (producers.length ? root.GranaryCharts.bars(producers.slice(0, 8).map(([code, x]) => ({ label: D.byCode[code].name, value: x.production, display: ((x.production / n.production) * 100).toFixed(1) + '%', href: '#state/' + code.slice(3) }))) : '<p class="muted small">No state figures: wheat is not in the national survey.</p>') + '</section>' +
          '<section class="glass panel" aria-labelledby="sg-h"><div class="panel-head"><div><h2 id="sg-h">Largest surpluses and gaps</h2><p>Production against each state\'s demand</p></div>' + A.label('derived') + '</div>' +
            (n.stateData ? '<div class="two-col"><div><h3 class="sub-h">Surplus</h3><ul class="plain">' + surplus.map(([code, x]) => '<li><a href="#state/' + code.slice(3) + '">' + A.esc(D.byCode[code].name) + '</a> ' + A.status(A.signed(x.balance / 1000, 'k t', 0), 'good', 'up') + '</li>').join('') + '</ul></div>' +
              '<div><h3 class="sub-h">Relies on others</h3><ul class="plain">' + gaps.map(([code, x]) => '<li><a href="#state/' + code.slice(3) + '">' + A.esc(D.byCode[code].name) + '</a> ' + A.status(A.signed(x.balance / 1000, 'k t', 0), 'warn', 'down') + '</li>').join('') + '</ul></div></div>' : '<p class="muted small">No state figures.</p>') + '</section>' +
        '</div>' +
      '</div>' +
      '<div class="bento">' +
        '<section class="glass panel span-2" aria-labelledby="bal-h"><div class="panel-head"><div><h2 id="bal-h">National supply against use</h2><p>Tonnes per year</p></div>' + A.label('derived') + '</div>' +
          root.GranaryCharts.bars([
            { label: 'Production', value: n.production, display: A.fmt(n.production) + ' t' },
            { label: 'Plus imports', value: n.imports, display: A.fmt(n.imports) + ' t' },
            { label: 'Less exports', value: n.exports, display: A.fmt(n.exports) + ' t' },
            { label: 'Available', value: supply, display: A.fmt(supply) + ' t', highlight: true },
            { label: 'Domestic use', value: n.demand, display: A.fmt(n.demand) + ' t' },
          ]) +
          '<p class="small" style="margin-top:10px">' + A.status((supply >= n.demand ? 'Surplus of ' : 'Gap of ') + A.fmt(Math.abs(supply - n.demand)) + ' t a year', supply >= n.demand ? 'good' : 'warn', supply >= n.demand ? 'up' : 'down') + (c.reserve ? ' <span class="muted">Strategic reserve: ' + A.fmt(n.reserve) + ' t (sample).</span>' : '') + '</p>' +
          '<div style="margin-top:6px">' + A.updated('NAERLS 2024, FAO food balance 2024') + '</div></section>' +
        '<section class="glass panel span-2" aria-labelledby="pt-h"><div class="panel-head"><div><h2 id="pt-h">' + (ps ? 'Prices are ' + (r.priceYoY > 0 ? 'up ' : 'down ') + A.fmt(Math.abs(r.priceYoY || 0), { dp: 0 }) + '% on a year ago' : 'Prices') + '</h2><p>' + (ps ? 'Average retail price per kg' + (id === 'cassava' ? ' of gari' : '') + (pw && pw.some((v) => v.y !== null) ? ', all states and WFP-monitored states only' : ', all states. WFP does not monitor this staple, so every price is sample data') : 'No market price series for this crop') + '</p></div>' + A.label(ps ? 'mixed' : 'no data', 'WFP prices for Borno and Yobe (and Adamawa until November 2025); sample elsewhere') + '</div>' +
          (ps ? root.GranaryCharts.line({ x: MONTHS, series: [{ name: 'All states', values: ps, color: 'var(--gold-bright)' }, { name: 'WFP states', values: pw, color: 'var(--info)', dash: true }].filter((s) => s.values.some((v) => v.y !== null)), bands: [{ from: '2025-06', to: '2025-08', label: 'Lean season' }, { from: '2025-10', to: '2025-12', label: 'Harvest' }], yFormat: (v) => 'N' + A.fmt(v), label: c.name + ' price trend, January 2025 to June 2026' }) : '') +
          '<div style="margin-top:6px">' + A.updated('Monthly to June 2026') + '</div></section>' +
        '<section class="glass panel span-2" aria-labelledby="cal-h"><div class="panel-head"><div><h2 id="cal-h">Seasonal calendar</h2><p>Typical planting and harvest by region, from normal season dates</p></div>' + A.label('sample', 'Built from illustrative season dates') + '</div>' + calendar(D, id) + '</section>' +
        '<section class="glass panel" aria-labelledby="tr-h"><div class="panel-head"><div><h2 id="tr-h">Trade</h2><p>National, 2024</p></div>' + A.label('sourced') + '</div>' +
          '<dl class="kv"><dt>Imports</dt><dd>' + A.fmt(n.imports) + ' t</dd><dt>Exports</dt><dd>' + A.fmt(n.exports) + ' t</dd><dt>Imports as share of use</dt><dd>' + A.pct((n.imports / n.demand) * 100, 1) + '</dd></dl>' +
          '<p style="margin-top:10px">' + A.rating(r.rating) + ' <span class="small muted">' + A.esc(r.why.join('; ') || 'No rule tripped') + '</span></p><a class="small" href="#trade?commodity=' + id + '">Open the export watch</a></section>' +
        '<section class="glass panel" aria-labelledby="so-h"><div class="panel-head"><div><h2 id="so-h">Season outlook</h2><p>States making 80% of output</p></div>' + A.label('sample') + '</div>' +
          (out ? '<p class="figure-row"><span class="mid-figure">' + out.share + '%</span><span class="small muted">have a poor outlook (onset 10+ days late or a season 15+ days short)</span></p>' +
            (out.poor.length ? '<ul class="plain" style="margin-top:8px">' + out.poor.map((code) => '<li><a href="#planting?state=' + code.slice(3) + '">' + A.esc(D.byCode[code].name) + '</a></li>').join('') + '</ul>' : '<p class="small muted" style="margin-top:8px">None of the main producing states has a poor outlook.</p>')
            : '<p class="muted small">Not a rain-fed crop in the survey.</p>') + '</section>' +
      '</div>';

    const map = root.GranaryMap.create(el.querySelector('#crop-map'), { layer, crop: id, onOpen: (code) => A.go('#state/' + code.slice(3)) });
    A.onLeave(() => map.destroy());
    el.querySelectorAll('[data-l]').forEach((bt) => bt.addEventListener('click', () => {
      el.querySelectorAll('[data-l]').forEach((x) => x.setAttribute('aria-pressed', String(x === bt)));
      A.setQuery({ layer: bt.dataset.l === 'production' ? null : bt.dataset.l });
      map.setLayer(bt.dataset.l);
      el.querySelector('#cm-h').textContent = bt.dataset.l === 'production' ? 'Where ' + c.name.toLowerCase() + ' is grown' : 'Where it is short and where it is in surplus';
    }));
  }
  const stat = (label, value, src, st) => '<div class="stat glass"><span class="muted small">' + A.esc(label) + '</span><b class="num">' + value + '</b><span class="small">' + A.label(st, src) + '</span></div>';

  function render(el, ctx) {
    const id = ctx.route.args[0];
    if (ctx.route.name === 'commodity' && C.cropById[id]) return detail(el, ctx, id);
    if (ctx.route.name === 'commodity') { el.innerHTML = '<section class="glass empty"><h1>Commodity not found</h1><a class="btn btn-primary" href="#commodities">See all commodities</a></section>'; return; }
    list(el);
  }

  A.register('commodities', { render });
  A.register('commodity', { render });
})(window);
