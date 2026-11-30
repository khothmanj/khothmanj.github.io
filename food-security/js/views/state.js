/*
 * State profile (#state/:code): one state in depth. Headline status and the reason for it, people at risk,
 * crop supply, market prices, the season, risks, interventions, a comparison with neighbours and the
 * national average, data health, and an LGA map where the Cadre Harmonisé publishes LGA results.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore;
  const PHASE_COLORS = root.GranaryMap.PAL.phase;
  const PHASE_NAMES = ['Minimal', 'Stressed', 'Crisis', 'Emergency', 'Catastrophe'];
  const COMP_NAMES = { need: 'Need', availability: 'Availability', access: 'Access', utilisation: 'Nutrition', stability: 'Stability' };
  const COMP_HELP = { need: 'Share of people in phase 3 or worse', availability: 'Staple self-sufficiency', access: 'Food basket cost and price change', utilisation: 'Wasting and stunting in children', stability: 'Insecurity, floods, rainfall and vegetation' };

  function headline(D, d, code) {
    const s = D.byCode[code], r = d.risk.states[code], ch = D.ch.periods.projected_jun_aug_2026.states[code];
    const top = Object.entries(r.components).filter(([, c]) => c.score !== null).sort((a, b) => b[1].score - a[1].score)[0][0];
    const bits = [s.name + ' is at ' + r.band.label.toLowerCase() + ' risk, driven most by ' + COMP_HELP[top].toLowerCase() + '.'];
    if (ch) bits.push(A.fmt(ch.phase35) + ' people (' + Math.round((ch.phase35 / ch.population) * 100) + '% of those analysed) are projected in crisis or worse from June to August.');
    else bits.push('The March 2026 Cadre Harmonisé analysis did not cover ' + s.name + ', so its risk score is partial.');
    if (r.floor) bits.push('The score is held at ' + r.floor.to + ' because of ' + r.floor.reason.toLowerCase() + '.');
    return bits.join(' ');
  }

  // Indicators for the neighbour comparison: value function and whether higher is worse.
  function compareRows(D, d) {
    const ch = D.ch.periods.projected_jun_aug_2026.states;
    return [
      { name: 'Risk index', unit: '', worseHigh: true, v: (c) => d.risk.states[c].score },
      { name: 'People in phase 3+', unit: '%', worseHigh: true, v: (c) => (ch[c] ? (ch[c].phase35 / ch[c].population) * 100 : null) },
      { name: 'Staple self-sufficiency', unit: '%', worseHigh: false, v: (c) => d.risk.states[c].components.availability.value },
      { name: 'Food basket ÷ minimum wage', unit: '', dp: 2, worseHigh: true, v: (c) => root.GranaryRisk.basket(D, c).affordability },
      { name: 'Wasting (under 5)', unit: '%', dp: 1, worseHigh: true, v: (c) => D.nutrition.states[c].wasting },
    ];
  }

  function render(el, ctx) {
    const D = A.D, d = A.compute();
    const code = 'NG-' + String(ctx.route.args[0] || ctx.roleState.slice(3)).toUpperCase();
    if (!D.byCode[code]) { el.innerHTML = '<section class="glass empty"><h1>State not found</h1><a class="btn btn-primary" href="#overview">Go to the national overview</a></section>'; return; }
    const s = D.byCode[code], r = d.risk.states[code];
    const ch = D.ch.periods.projected_jun_aug_2026.states[code];
    const chBefore = D.ch.periods.current_sep_dec_2025.states[code];
    const pop = D.population.states[code];
    document.getElementById('crumb').innerHTML = '<b>Granary</b> / <a href="#overview">National overview</a> / ' + A.esc(s.name);
    document.title = s.name + ' · Granary';

    /* ---------- supply ---------- */
    const crops = C.CROPS.filter((c) => !c.irrigated).map((c) => ({ c, row: d.balance[c.id].states[code] }));
    const listed = crops.filter((x) => x.row.listed);

    /* ---------- prices ---------- */
    const bk = root.GranaryRisk.basket(D, code);
    const months = ['2025-01', '2025-03', '2025-05', '2025-07', '2025-09', '2025-11', '2026-01', '2026-03', '2026-05', '2026-06'];
    const priceRows = bk.items.map((i) => {
      const trend = months.map((m) => { const p = root.GranaryRisk.price(D, code, i.commodity, m); return p ? p.value : null; });
      const ya = root.GranaryRisk.price(D, code, i.commodity, C.SCENARIO.priceYearAgo);
      const yoy = ya && i.price && ya.note !== 'National anchor' ? (i.price / ya.value - 1) * 100 : null;
      const live = A.feed.sim.state.prices[code] && A.feed.sim.state.prices[code][i.commodity];
      return Object.assign({}, i, { trend, yoy, live });
    });

    /* ---------- season ---------- */
    const se = D.season.states[code];
    const rain = A.feed.sim.state.rain[code], planted = A.feed.sim.state.planting[code];
    const onsetShift = se.onset - se.normalOnset;

    /* ---------- risks ---------- */
    const pests = D.pests.outbreaks.filter((o) => o.state === code);
    const flood = D.flood.states[code];
    const idp = D.displacement.states[code];
    const conflict = D.conflict.states[code];

    /* ---------- interventions ---------- */
    const ints = D.interventions.interventions.filter((i) => i.state === code);

    /* ---------- comparison ---------- */
    const neighbours = s.neighbours;
    const rows = compareRows(D, d);
    const nationalAvg = (row) => { const v = D.states.states.map((x) => row.v(x.code)).filter((x) => x !== null); return C.sum(v) / v.length; };

    /* ---------- data health ---------- */
    const comp = A.feed.sim.completeness().reporters.find((x) => x.id === 'office-' + code);
    const recent = A.feed.log.filter((e) => e.state === code).slice(0, 5);

    const stateOptions = D.states.states.slice().sort((a, b) => a.name.localeCompare(b.name)).map((x) => '<option value="' + x.short + '"' + (x.code === code ? ' selected' : '') + '>' + A.esc(x.name) + '</option>').join('');

    el.innerHTML =
      '<header class="state-head glass">' +
        '<div class="sh-main"><p class="kicker">' + A.esc(s.zone) + ' · ' + A.esc(s.aez) + ' · capital ' + A.esc(s.capital) + ' · ' + s.lgas + ' LGAs</p>' +
          '<h1>' + A.esc(s.name) + '</h1><p class="so-what">' + A.esc(headline(D, d, code)) + '</p>' +
          '<div class="sh-stats">' +
            '<div><span class="muted small">Risk index</span><b class="num">' + r.score + '</b>' + A.band(r.band) + (r.partial ? '<span class="label derived">Partial</span>' : '') + '</div>' +
            '<div><span class="muted small">Highest LGA phase</span>' + (ch ? '<b class="num phase-chip" style="--pc:' + PHASE_COLORS[ch.worstLgaPhase] + (ch.worstLgaPhase >= 4 ? ';color:#FFFFFF' : '') + '">' + ch.worstLgaPhase + '</b><span class="small">' + PHASE_NAMES[ch.worstLgaPhase - 1] + '</span>' : '<b>–</b><span class="small muted">Not covered</span>') + '</div>' +
            '<div><span class="muted small">People in phase 3+</span><b class="num">' + (ch ? A.fmt(ch.phase35) : '–') + '</b>' + (ch && chBefore ? A.status(A.signed(((ch.phase35 - chBefore.phase35) / chBefore.phase35) * 100, '%', 0) + ' on Sep to Dec 2025', ch.phase35 > chBefore.phase35 ? 'bad' : 'good', ch.phase35 > chBefore.phase35 ? 'up' : 'down') : '') + '</div>' +
            '<div><span class="muted small">Population (2022)</span><b class="num">' + A.fmt(pop.population) + '</b><span class="small muted">' + A.fmt(pop.under5) + ' under 5</span></div>' +
          '</div></div>' +
        '<div class="sh-tools"><label class="sr-only" for="state-pick">Choose a state</label><select class="select" id="state-pick">' + stateOptions + '</select>' +
          '<a class="btn" href="#planting?state=' + s.short + '">Planting advisory</a><a class="btn" href="#overview?compare=' + s.short + '">Compare on the map</a></div>' +
      '</header>' +

      '<div class="state-grid">' +
        '<section class="glass panel lga-panel" aria-labelledby="lga-h"><div class="panel-head"><div><h2 id="lga-h">Local government areas</h2><p>Cadre Harmonisé phase by LGA, June to August 2026</p></div>' + A.label(ch ? 'sourced' : 'not covered') + '</div><div id="lga-map" class="lga-map"><p class="muted small">Loading LGA boundaries…</p></div></section>' +

        '<section class="glass panel" aria-labelledby="risk-h"><div class="panel-head"><div><h2 id="risk-h">What drives the risk score</h2><p>Each component scored 0 to 100, higher is worse</p></div>' + A.label('derived') + '</div>' +
          '<ul class="components">' + Object.entries(r.components).map(([k, c]) => '<li><div class="comp-top"><b>' + COMP_NAMES[k] + '</b><span class="muted small">' + A.esc(COMP_HELP[k]) + '</span><span class="comp-score num">' + (c.score === null ? 'No data' : Math.round(c.score)) + '</span></div>' +
            '<div class="meter"><span style="width:' + (c.score || 0) + '%;background:' + (c.score === null ? 'transparent' : c.score >= 65 ? 'var(--bad)' : c.score >= 45 ? 'var(--warn)' : 'var(--gold-bright)') + '"></span></div>' +
            '<p class="small muted">' + (c.score === null ? A.esc(c.note || 'No data') : A.esc(c.value === null ? '' : (typeof c.value === 'number' ? A.fmt(c.value, { dp: c.unit && c.unit.indexOf('÷') >= 0 ? 2 : 1, compact: false }) : c.value) + ' ' + c.unit)) + ' · weight ' + d.risk.weights[k] + '% · ' + A.label(c.status) + '</p></li>').join('') + '</ul>' +
          (r.floor ? '<p class="small">' + A.status('Held at ' + r.floor.to + ': ' + r.floor.reason, 'bad', 'alert') + ' <span class="muted">(calculated score ' + r.floor.from + ')</span></p>' : '') +
          '<a class="small" href="#method">How the risk index works</a></section>' +

        '<section class="glass panel" aria-labelledby="need-h"><div class="panel-head"><div><h2 id="need-h">People at risk</h2><p>Cadre Harmonisé, June to August 2026 projection</p></div>' + A.label(ch ? 'sourced' : 'not covered') + '</div>' +
          (ch ? '<div class="phase-bar" role="img" aria-label="' + [1, 2, 3, 4, 5].map((p) => 'Phase ' + p + ': ' + A.fmt(ch['phase' + p])).join(', ') + '">' + [1, 2, 3, 4, 5].map((p) => '<span style="flex:' + ch['phase' + p] + ';background:' + PHASE_COLORS[p] + '"></span>').join('') + '</div>' +
            '<dl class="kv">' + [1, 2, 3, 4, 5].map((p) => '<dt>' + p + ' ' + PHASE_NAMES[p - 1] + '</dt><dd>' + A.fmt(ch['phase' + p], { compact: false }) + '</dd>').join('') + '</dl>'
            : '<p class="muted">The March 2026 analysis did not cover ' + A.esc(s.name) + '. Granary does not estimate people at risk where the official analysis is missing.</p>') +
          '<dl class="kv" style="margin-top:12px"><dt>Displaced people ' + A.label('sample', 'Real figures: IOM DTM, not republishable') + '</dt><dd>' + A.fmt(idp, { compact: false }) + '</dd><dt>Children under 5</dt><dd>' + A.fmt(pop.under5, { compact: false }) + '</dd><dt>Women aged 15 to 49</dt><dd>' + A.fmt(pop.women15_49, { compact: false }) + '</dd><dt>Stunting (NDHS 2023-24)</dt><dd>' + A.pct(D.nutrition.states[code].stunting, 1) + '</dd><dt>Wasting (NDHS 2023-24)</dt><dd>' + A.pct(D.nutrition.states[code].wasting, 1) + '</dd></dl>' +
          '<div style="margin-top:10px">' + A.updated('CH March 2026; population 2022; NDHS 2023-24') + '</div></section>' +

        '<section class="glass panel span-2" aria-labelledby="sup-h"><div class="panel-head"><div><h2 id="sup-h">Crop supply and demand</h2><p>2024 harvest against this state\'s share of national demand. States trade with each other, so a gap means reliance, not shortage.</p></div>' + A.label('derived') + '</div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">Crop</th><th scope="col" class="r">Production</th><th scope="col" class="r">Demand</th><th scope="col" class="r">Balance</th><th scope="col" class="r">Self-sufficiency</th><th scope="col" class="r">Months of cover</th><th scope="col">National share</th></tr></thead><tbody>' +
          crops.map(({ c, row }) => { const share = d.balance[c.id].national.production ? (row.production / d.balance[c.id].national.production) * 100 : 0; return '<tr><th scope="row"><a href="#commodity/' + c.id + '">' + c.name + '</a></th><td class="r">' + (row.listed ? A.fmt(row.production, { compact: false }) + ' t' : '<span class="muted">Not grown</span>') + '</td><td class="r">' + A.fmt(row.demand, { compact: false }) + ' t</td><td class="r">' + A.status(A.signed(row.balance / 1000, 'k t', 0), row.balance >= 0 ? 'good' : 'warn', row.balance >= 0 ? 'up' : 'down') + '</td><td class="r">' + A.pct(row.selfSufficiency) + '</td><td class="r">' + A.fmt(row.monthsOfCover, { dp: 1 }) + '</td><td><div class="meter mini" title="' + share.toFixed(1) + '% of national output"><span style="width:' + Math.min(100, share * 4) + '%"></span></div><span class="small muted">' + share.toFixed(1) + '%</span></td></tr>'; }).join('') +
          '</tbody></table></div><div style="margin-top:8px">' + A.updated('NAERLS 2024 survey, FAO food balance 2024') + ' <span class="small muted">' + listed.length + ' of 9 staples grown here.</span></div></section>' +

        '<section class="glass panel" aria-labelledby="pr-h"><div class="panel-head"><div><h2 id="pr-h">Market prices</h2><p>' + A.esc((D.markets.states[code] || []).join(', ')) + '</p></div>' + A.label(bk.status) + '</div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">Staple</th><th scope="col" class="r">Per kg</th><th scope="col" class="r">Year on year</th><th scope="col">Trend</th></tr></thead><tbody>' +
          priceRows.map((p) => '<tr><th scope="row">' + A.esc(p.commodity.charAt(0).toUpperCase() + p.commodity.slice(1)) + ' ' + A.label(p.status) + '</th><td class="r">' + A.naira(p.live || p.price) + '</td><td class="r">' + (p.yoy === null ? '–' : A.status(A.signed(p.yoy, '%', 0), p.yoy > 20 ? 'bad' : p.yoy > 0 ? 'warn' : 'good', p.yoy > 0 ? 'up' : 'down')) + '</td><td>' + A.spark(p.trend, 70, 20) + '</td></tr>').join('') + '</tbody></table></div>' +
          '<dl class="kv" style="margin-top:10px"><dt>Food basket for a family of five</dt><dd>' + A.naira(bk.cost) + ' a month</dd><dt>Against the N70,000 minimum wage</dt><dd>' + bk.affordability + '×</dd></dl>' +
          '<div style="margin-top:8px">' + A.updated('June 2026; latest prices from the simulated feed') + '</div></section>' +

        '<section class="glass panel" aria-labelledby="se-h"><div class="panel-head"><div><h2 id="se-h">The season</h2><p>Rainy season and planting</p></div>' + A.label('sample', 'Illustrative season dates; rainfall and planting are simulated') + '</div>' +
          seasonBar(se) +
          '<dl class="kv" style="margin-top:12px"><dt>Onset</dt><dd>' + C.doyToDate(se.onset).label + ' (' + (onsetShift === 0 ? 'normal' : Math.abs(onsetShift) + ' days ' + (onsetShift > 0 ? 'late' : 'early')) + ')</dd><dt>End</dt><dd>' + C.doyToDate(se.cessation).label + '</dd><dt>Length</dt><dd>' + se.length + ' days (normal ' + se.normalLength + ')</dd>' +
          '<dt>Rainfall this dekad</dt><dd>' + (rain === null ? 'Rains not established' : rain + '% of normal') + '</dd><dt>Planting progress</dt><dd>' + planted + '%</dd><dt>Dry spell risk</dt><dd>' + A.esc(se.dryspellRisk) + '</dd><dt>False start risk</dt><dd>' + A.esc(se.falseStartRisk) + '</dd></dl>' +
          '<div style="margin-top:8px">' + A.updated('Season forecast; live (simulated)') + '</div></section>' +

        '<section class="glass panel" aria-labelledby="rk-h"><div class="panel-head"><div><h2 id="rk-h">Risks</h2><p>Floods, pests, insecurity and displacement</p></div>' + A.label('sample') + '</div>' +
          '<dl class="kv"><dt>Flood risk this season</dt><dd>' + A.status(flood.risk.charAt(0).toUpperCase() + flood.risk.slice(1), flood.risk === 'high' ? 'bad' : flood.risk === 'moderate' ? 'warn' : 'good', flood.risk === 'low' ? 'check' : 'alert') + '</dd><dt>LGAs at high flood risk</dt><dd>' + flood.lgasHighRisk + '</dd>' +
          '<dt>Insecurity affecting farming</dt><dd>' + conflict + ' of 100</dd><dt>Displaced people</dt><dd>' + A.fmt(idp, { compact: false }) + '</dd></dl>' +
          '<h3 class="sub-h">Pest and disease outbreaks</h3>' + (pests.length ? '<ul class="plain">' + pests.map((o) => '<li>' + A.status(o.severity, o.severity === 'severe' ? 'bad' : 'warn', 'alert') + ' ' + A.esc(o.pest) + ' on ' + A.esc(o.crop) + ', ' + A.fmt(o.hectares, { compact: false }) + ' ha, about ' + o.yieldLoss + '% yield loss</li>').join('') + '</ul>' : '<p class="small muted">None reported.</p>') +
          '<div style="margin-top:8px">' + A.updated('Illustrative; real sources named on the Sources page') + '</div></section>' +

        '<section class="glass panel" aria-labelledby="in-h"><div class="panel-head"><div><h2 id="in-h">Interventions</h2><p>Planned against delivered</p></div>' + A.label('sample', 'Fictional programmes') + '</div>' +
          (ints.length ? '<ul class="ints">' + ints.map((i) => { const pctv = Math.round((i.delivered / i.planned) * 100); return '<li><div class="comp-top"><b>' + A.esc(i.programme) + '</b><span class="comp-score num">' + pctv + '%</span></div><div class="meter"><span style="width:' + pctv + '%"></span></div><p class="small muted">' + A.fmt(i.delivered, { compact: false }) + ' of ' + A.fmt(i.planned, { compact: false }) + ' ' + A.esc(i.unit) + ' · ' + A.status(i.status, i.status === 'On track' ? 'good' : i.status === 'Delayed' ? 'warn' : 'bad', i.status === 'On track' ? 'check' : 'alert') + '</p></li>'; }).join('') + '</ul>' : '<p class="muted small">No programmes recorded.</p>') +
          '<div style="margin-top:8px">' + A.updated('Monthly') + '</div></section>' +

        '<section class="glass panel span-2" aria-labelledby="nb-h"><div class="panel-head"><div><h2 id="nb-h">Compared with neighbours and the national average</h2><p>' + neighbours.map((n) => '<a href="#state/' + n.slice(3) + '">' + A.esc(D.byCode[n].name) + '</a>').join(', ') + '</p></div>' + A.label('derived') + '</div>' +
          '<div class="multiples">' + rows.map((row) => {
            const list = [code].concat(neighbours).map((c) => ({ c, v: row.v(c) }));
            const avg = nationalAvg(row);
            const max = Math.max(avg, ...list.map((x) => x.v || 0)) || 1;
            return '<figure class="multiple"><figcaption>' + A.esc(row.name) + '</figcaption>' +
              list.map((x) => '<div class="mrow' + (x.c === code ? ' me' : '') + '"><span class="mname">' + A.esc(D.byCode[x.c].short) + '</span><span class="mbar"><span style="width:' + (x.v === null ? 0 : (x.v / max) * 100) + '%"></span><i style="left:' + (avg / max) * 100 + '%" title="National average"></i></span><span class="mval num">' + (x.v === null ? '–' : A.fmt(x.v, { dp: row.dp || 0, compact: false }) + row.unit) + '</span></div>').join('') +
              '<p class="small muted">National average ' + A.fmt(avg, { dp: row.dp || 0, compact: false }) + row.unit + (row.worseHigh ? ' · higher is worse' : ' · higher is better') + '</p></figure>';
          }).join('') + '</div></section>' +

        '<section class="glass panel" aria-labelledby="dh-h"><div class="panel-head"><div><h2 id="dh-h">Data health</h2><p>' + A.esc(s.name) + ' State Ministry of Agriculture</p></div>' + A.label('simulated') + '</div>' +
          '<dl class="kv"><dt>Submissions received this week</dt><dd>' + comp.pct + '%</dd><dt>On time</dt><dd>' + comp.timeliness + '%</dd><dt>Quality flags</dt><dd>' + comp.flags + '</dd></dl>' +
          '<div class="meter" style="margin:10px 0"><span style="width:' + comp.pct + '%"></span></div>' +
          '<h3 class="sub-h">Latest from ' + A.esc(s.name) + '</h3>' + (recent.length ? '<ul class="plain">' + recent.map((e) => '<li><span class="muted small">' + A.watTime(e.time) + '</span> ' + A.esc(e.text) + '</li>').join('') + '</ul>' : '<p class="small muted">Nothing from this state yet today.</p>') +
          '<div style="margin-top:8px">' + A.updated('Live (simulated)') + '</div></section>' +
      '</div>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data. Each panel shows whether its figures are sourced, derived, sample or simulated.</p>';

    el.querySelector('#state-pick').addEventListener('change', (e) => A.go('#state/' + e.target.value));
    drawLgas(el.querySelector('#lga-map'), code);
  }

  // A simple bar showing normal and forecast season, with the scenario week marked.
  function seasonBar(se) {
    const lo = 60, hi = 340, x = (doy) => ((doy - lo) / (hi - lo)) * 100;
    const ticks = [['Mar', 60], ['May', 121], ['Jul', 182], ['Sep', 244], ['Nov', 305]];
    return '<div class="season-bar" role="img" aria-label="Forecast season ' + C.doyToDate(se.onset).label + ' to ' + C.doyToDate(se.cessation).label + ', normal ' + C.doyToDate(se.normalOnset).label + ' to ' + C.doyToDate(se.normalCessation).label + '">' +
      '<span class="sb-normal" style="left:' + x(se.normalOnset) + '%;width:' + (x(se.normalCessation) - x(se.normalOnset)) + '%"></span>' +
      '<span class="sb-range" style="left:' + x(se.onsetRange[0]) + '%;width:' + (x(se.onsetRange[1]) - x(se.onsetRange[0])) + '%"></span>' +
      '<span class="sb-fore" style="left:' + x(se.onset) + '%;width:' + (x(se.cessation) - x(se.onset)) + '%"></span>' +
      '<span class="sb-now" style="left:' + x(C.SCENARIO.dayOfYear) + '%" title="Scenario week"></span>' +
      ticks.map(([n, d]) => '<span class="sb-tick" style="left:' + x(d) + '%">' + n + '</span>').join('') + '</div>' +
      '<div class="sb-key small muted"><span><i class="k-fore"></i>Forecast season</span><span><i class="k-normal"></i>Normal</span><span><i class="k-range"></i>Onset uncertainty</span><span><i class="k-now"></i>Scenario week</span></div>';
  }

  // LGA map for one state, coloured by the LGA's Cadre Harmonisé phase where published.
  function drawLgas(box, code) {
    const D = A.D;
    A.loadLgas().then((topo) => {
      if (!box.isConnected) return;
      const obj = topo.objects[Object.keys(topo.objects)[0]];
      const fc = root.topojson.feature(topo, obj);
      const feats = fc.features.filter((f) => f.properties.state === code);
      const W = 420, H = 360;
      const proj = root.d3.geoMercator().fitExtent([[8, 8], [W - 8, H - 8]], { type: 'FeatureCollection', features: feats });
      const path = root.d3.geoPath(proj);
      const lga = D.ch.lgaPhaseJunAug2026;
      const rows = feats.map((f) => ({ f, ch: lga[f.id] || null })).sort((a, b) => (b.ch ? b.ch.phase : 0) - (a.ch ? a.ch.phase : 0) || a.f.properties.name.localeCompare(b.f.properties.name));
      const any = rows.some((r) => r.ch);
      box.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Map of ' + feats.length + ' LGAs in ' + A.esc(D.byCode[code].name) + '"><defs><pattern id="l-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--surface-2)"/><rect width="2" height="6" fill="var(--nodata)"/></pattern></defs>' +
        rows.map((r) => '<path class="map-state lga" d="' + path(r.f) + '" fill="' + (r.ch ? PHASE_COLORS[r.ch.phase] : 'url(#l-hatch)') + '"><title>' + A.esc(r.f.properties.name) + (r.ch ? ': phase ' + r.ch.phase + ', ' + A.fmt(r.ch.phase35, { compact: false }) + ' people in phase 3+' : ': no LGA data') + '</title></path>').join('') +
        rows.filter((r) => r.ch).map((r) => { const c = path.centroid(r.f); return path.area(r.f) > 500 ? '<text class="map-label" x="' + c[0].toFixed(1) + '" y="' + (c[1] + 3).toFixed(1) + '">' + r.ch.phase + '</text>' : ''; }).join('') + '</svg>' +
        (any ? '<div class="legend"><div class="legend-cats">' + [1, 2, 3, 4, 5].map((p) => '<span><i style="background:' + PHASE_COLORS[p] + '"></i>' + p + ' ' + PHASE_NAMES[p - 1] + '</span>').join('') + '</div><span class="src">Source: Cadre Harmonisé, March 2026 analysis</span></div>'
          : '<p class="small muted">The Cadre Harmonisé did not publish LGA results for this state, so the LGAs are shown without data rather than estimated.</p>') +
        '<details class="lga-list"><summary>All ' + feats.length + ' LGAs as a list</summary><table class="table"><thead><tr><th scope="col">LGA</th><th scope="col" class="r">Phase</th><th scope="col" class="r">People in phase 3+</th></tr></thead><tbody>' +
        rows.map((r) => '<tr><th scope="row">' + A.esc(r.f.properties.name) + '</th><td class="r">' + (r.ch ? r.ch.phase : '–') + '</td><td class="r">' + (r.ch ? A.fmt(r.ch.phase35, { compact: false }) : 'No data') + '</td></tr>').join('') + '</tbody></table></details>';
    }).catch(() => { if (box.isConnected) box.innerHTML = '<p class="muted small">The LGA boundaries could not load. Check your connection.</p>'; });
  }

  A.register('state', { render });
})(window);
