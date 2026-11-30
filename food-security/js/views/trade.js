/*
 * Trade and export watch (#trade?commodity=maize&t=100000). Decision support, not policy.
 * An Open, Watch or Hold rating per staple with every rule shown, thresholds analysts can edit (saved on this
 * device and used everywhere in Granary), and an export scenario with before and after maps.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore, T = root.GranaryTrade;
  const RESULT = { hold: ['bad', 'hold'], watch: ['warn', 'eye'] };
  const FIELDS = [
    ['Months of cover', [['holdCover', 'Hold below', 'months'], ['watchCover', 'Watch below', 'months']], 'below'],
    ['Price rise on a year ago', [['holdPrice', 'Hold above', '%'], ['watchPrice', 'Watch above', '%']], 'above'],
    ['Reserve stock against target', [['holdReserve', 'Hold below', '%'], ['watchReserve', 'Watch below', '%']], 'below'],
    ['Producing states with a poor outlook', [['watchOutlook', 'Watch above', '%']]],
    ['National self-sufficiency', [['watchSelfSufficiency', 'Watch below', '%']]],
  ];
  const PRESETS = [100000, 250000, 500000, 1000000];
  let maps = [];   // the scenario's two maps, destroyed before any re-render

  const fmtRule = (r) => (r.value === null || r.value === undefined ? '–' : r.unit === '%' ? A.fmt(r.value, { dp: Math.abs(r.value) < 10 ? 1 : 0, compact: false }) + '%' : A.fmt(r.value, { dp: 1 }));
  const ruleCell = (r) => (RESULT[r.result] ? A.status(fmtRule(r), RESULT[r.result][0], RESULT[r.result][1]) : '<span class="num">' + fmtRule(r) + '</span>');
  const savedT = () => { try { return JSON.parse(A.pref('thresholds') || 'null'); } catch (e) { return null; } };

  /* ---------- ratings table ---------- */
  function table(ratings, sel) {
    return '<div class="table-wrap"><table class="table tr-table"><caption class="sr-only">Export readiness for each staple, with the value of each rule</caption><thead><tr><th scope="col">Staple</th><th scope="col">Rating</th>' +
      ratings[0].rules.map((r) => '<th scope="col" class="r">' + A.esc(r.label) + '</th>').join('') + '</tr></thead><tbody>' +
      ratings.map((x) => '<tr' + (x.commodity === sel ? ' class="is-sel"' : '') + '><th scope="row"><a href="#trade?commodity=' + x.commodity + '&keep=1" aria-current="' + (x.commodity === sel) + '">' + A.esc(C.cropById[x.commodity].name) + '</a></th><td>' + A.rating(x.rating) + '</td>' +
        x.rules.map((r) => '<td class="r">' + ruleCell(r) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  }

  function why(x) {
    const name = C.cropById[x.commodity].name;
    return '<section class="glass panel" aria-labelledby="why-h"><div class="panel-head"><div><h2 id="why-h">Why ' + A.esc(name.toLowerCase()) + ' is rated ' + x.rating + '</h2><p>Hold if any hold rule trips, otherwise Watch if any watch rule trips, otherwise Open</p></div>' + A.rating(x.rating) + '</div>' +
      '<ul class="tr-rules">' + x.rules.map((r) => '<li><span class="tr-rl">' + A.esc(r.label) + '<span class="small muted">' + A.esc(r.text) + '</span></span><span class="tr-rv">' + ruleCell(r) + '</span><span class="tr-rr small">' +
        (r.result === 'hold' ? A.status('Trips hold', 'bad', 'hold') : r.result === 'watch' ? A.status('Trips watch', 'warn', 'eye') : r.result === 'n/a' ? '<span class="muted">Does not apply</span>' : A.status('Within limits', 'good', 'check')) + '</span></li>').join('') + '</ul>' +
      '<p class="small muted" style="margin-top:10px">Cover and self-sufficiency are derived from NAERLS 2024 and the FAO food balance. Prices are WFP where monitored and sample elsewhere. Reserve stocks and the season outlook are sample data. <a href="#commodity/' + x.commodity + '">Open the ' + A.esc(name.toLowerCase()) + ' page</a></p></section>';
  }

  /* ---------- thresholds ---------- */
  function thresholds(t, canEdit, sel) {
    const custom = !!savedT();
    return '<section class="glass panel" aria-labelledby="th-h"><div class="panel-head"><div><h2 id="th-h">Rules and thresholds</h2><p>' + (custom ? 'Custom thresholds saved on this device' : 'Granary\'s default thresholds') + '</p></div>' + (custom ? A.status('Custom', 'gold', 'dot') : '') + '</div>' +
      (canEdit ? '' : '<p class="small tr-lock">' + A.status('Only analysts can change thresholds.', '', 'info') + ' <a href="#trade?role=analyst&commodity=' + sel + '">View as an analyst</a></p>') +
      '<form id="th-form" class="tr-form" novalidate>' + FIELDS.map(([title, inputs]) => '<fieldset><legend>' + A.esc(title) + '</legend>' + inputs.map(([k, lab, unit]) =>
        '<label>' + A.esc(lab) + '<span class="tr-input"><input type="number" inputmode="decimal" step="any" min="0" name="' + k + '" value="' + t[k] + '"' + (canEdit ? '' : ' disabled') + '><span class="muted small">' + unit + '</span></span></label>').join('') + '</fieldset>').join('') +
      (canEdit ? '<div class="tr-actions"><button class="btn btn-primary" type="submit">Apply and save on this device</button><button class="btn" type="button" id="th-reset"' + (custom ? '' : ' disabled') + '>Reset to defaults</button></div><p class="small" id="th-msg" role="status"></p>' : '') +
      '</form><p class="small muted">Saved in this browser only. The new thresholds apply to every rating in Granary, including the overview and commodity pages.</p></section>';
  }

  function readForm(form) {
    const t = {}; let err = '';
    FIELDS.forEach(([title, inputs, dir]) => {
      inputs.forEach(([k]) => { const v = parseFloat(form.elements[k].value); if (!isFinite(v) || v < 0) err = err || title + ': enter a number of 0 or more.'; t[k] = v; });
      if (inputs.length === 2 && !err) {
        const [h, w] = [t[inputs[0][0]], t[inputs[1][0]]];
        if (dir === 'below' && h > w) err = title + ': the hold level must not be above the watch level.';
        if (dir === 'above' && h < w) err = title + ': the hold level must not be below the watch level.';
      }
    });
    return { t, err };
  }

  /* ---------- export scenario ---------- */
  function scenarioHtml(id, tonnes, crops) {
    return '<section class="glass panel tr-scen" aria-labelledby="sc-h"><div class="panel-head"><div><h2 id="sc-h">Export scenario</h2><p>If Nigeria exports this much, what happens to months of cover and to the states that rely on others?</p></div>' + A.label('derived', 'Derived from the 2024 balance; reserve and season inputs are sample') + '</div>' +
      '<div class="tr-sc-tools"><label>Staple<select class="select" id="sc-crop">' + crops.map((c) => '<option value="' + c.id + '"' + (c.id === id ? ' selected' : '') + '>' + A.esc(c.name) + '</option>').join('') + '</select></label>' +
        '<label>Tonnes to export<span class="tr-input"><input type="number" id="sc-t" min="0" step="10000" inputmode="numeric" value="' + tonnes + '"><span class="muted small">t</span></span></label>' +
        '<div class="segmented" role="group" aria-label="Quick amounts">' + PRESETS.map((p) => '<button type="button" data-t="' + p + '" aria-pressed="' + (p === tonnes) + '">' + (p >= 1e6 ? p / 1e6 + 'm' : p / 1000 + 'k') + '</button>').join('') + '</div></div>' +
      '<div id="sc-out" aria-live="polite"></div>' +
      '<div class="tr-maps"><figure><figcaption><b>Before</b> <span class="small muted">Surplus or gap against demand</span></figcaption><div id="sc-map-a"></div></figure><figure><figcaption><b>After the export</b> <span class="small muted">Surplus left once the export is drawn</span></figcaption><div id="sc-map-b"></div></figure></div>' +
      '<p class="small muted">How it works: the export is drawn from surplus states in proportion to their surplus. Deficit states don\'t lose production, but less surplus is left to move to them. <a href="#method">Method</a></p></section>';
  }

  function scenarioResult(D, id, tonnes) {
    const imp = T.exportImpact(D, id, tonnes);
    const after = root.GranaryBalance.crop(D, id, { exportsExtra: tonnes });
    const rAfter = T.rate(D, id, { balance: { [id]: after }, thresholds: savedT() || undefined });
    const rNow = A.compute().ratings.find((x) => x.commodity === id);
    const name = C.cropById[id].name.toLowerCase();
    const drawn = Object.entries(imp.drawnFrom).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const verdict = tonnes <= 0 ? 'Enter an amount to see the effect.'
      : imp.exceedsSurplus ? 'Exporting ' + A.fmt(tonnes) + ' t of ' + name + ' is more than the ' + A.fmt(imp.surplus) + ' t surplus in producing states, so it would come out of food that deficit states need.'
      : 'Exporting ' + A.fmt(tonnes) + ' t of ' + name + (imp.coverLost < 0.05 ? ' barely changes months of cover' : ' cuts cover by ' + A.fmt(imp.coverLost, { dp: 1 }) + (imp.coverLost === 1 ? ' month' : ' months')) + ' and leaves enough surplus to cover ' + imp.deficitCoveredAfter + '% of the gap in deficit states, down from ' + imp.deficitCoveredBefore + '%.';
    const arrow = (a, b) => '<span class="tr-arrow"><span class="num">' + a + '</span> <span class="muted">to</span> <b class="num">' + b + '</b></span>';
    const L = scenarioLayers(D, id, tonnes), bin = (v) => [-60, -30, -5, 5, 30, 60].filter((e) => v >= e).length;
    const shifted = Object.keys(imp.drawnFrom).filter((c) => { const a = L.before.value(c), b = L.after.value(c); return a && b && bin(a.v) !== bin(b.v); }).length;
    return '<p class="tr-verdict">' + (imp.exceedsSurplus && tonnes > 0 ? A.status('', 'bad', 'alert') : '') + A.esc(verdict) + '</p>' +
      '<div class="tr-kpis">' +
        '<div><span class="small muted">Months of cover</span>' + arrow(A.fmt(imp.before.monthsOfCover, { dp: 1 }), A.fmt(imp.after.monthsOfCover, { dp: 1 })) + '</div>' +
        '<div><span class="small muted">Surplus in producing states</span>' + arrow(A.fmt(imp.surplus) + ' t', A.fmt(Math.max(0, imp.surplus - tonnes)) + ' t') + '</div>' +
        '<div><span class="small muted">Share of deficit states\' gap the surplus covers</span>' + arrow(imp.deficitCoveredBefore + '%', imp.deficitCoveredAfter + '%') + '</div>' +
        '<div><span class="small muted">Export rating</span><span class="tr-arrow">' + A.rating(rNow.rating) + ' <span class="muted">to</span> ' + A.rating(rAfter.rating) + '</span></div>' +
      '</div>' +
      (drawn.length && tonnes > 0 ? '<p class="small"><span class="muted">Drawn mostly from </span>' + drawn.map(([c, v]) => '<a href="#state/' + c.slice(3) + '">' + A.esc(D.byCode[c].name) + '</a> <span class="num muted">' + A.fmt(v) + ' t</span>').join(', ') + '. <span class="muted">' + imp.deficitStates.length + ' states rely on others for ' + name + ', with a combined gap of ' + A.fmt(imp.deficitGap) + ' t.</span></p>' : '') +
      (tonnes > 0 ? '<p class="small muted">' + (shifted ? shifted + (shifted === 1 ? ' state moves' : ' states move') + ' to a lower band on the map after the export.' : 'No state moves to a different band on the map at this amount: the export is small against the surplus.') + '</p>' : '');
  }

  // Before and after layers on the supply palette: state surplus or gap as % of its demand.
  function scenarioLayers(D, id, tonnes) {
    const PAL = root.GranaryMap.PAL.diverge;
    const bin = (v) => { const e = [-60, -30, -5, 5, 30, 60]; let i = 0; while (i < e.length && v >= e[i]) i++; return i; };
    const b = A.compute().balance[id], imp = T.exportImpact(D, id, tonnes);
    const mk = (name, sub) => ({
      name, unit: '% surplus or gap against the state\'s demand', source: 'NAERLS 2024 and FAO food balance 2024 (derived)', updated: 'Scenario', crop: true,
      value: (c) => { const r = b.states[c]; if (!r || !r.demand) return null; const g = ((r.balance - sub(c)) / r.demand) * 100; return { v: g, text: A.signed(g, '%', 0) + (sub(c) ? ' after ' + A.fmt(sub(c)) + ' t is exported' : ''), status: 'derived' }; },
      color: (v) => PAL[bin(v)], legend: { type: 'ramp', colors: PAL, from: 'gap', to: 'surplus' },
    });
    return { before: mk('Surplus or gap before the export', () => 0), after: mk('Surplus or gap after the export', (c) => imp.drawnFrom[c] || 0) };
  }

  /* ---------- page ---------- */
  function render(el, ctx) {
    maps.forEach((m) => m.destroy()); maps = [];
    const D = A.D, d = A.compute();
    const q = ctx.route.query;
    const sel = C.cropById[q.get('commodity')] ? q.get('commodity') : 'maize';
    const crops = C.CROPS.filter((c) => d.balance[c.id].national.stateData);
    const scId = crops.some((c) => c.id === sel) ? sel : 'maize';
    let tonnes = Math.max(0, parseInt(q.get('t'), 10) || 100000);
    const ratings = d.ratings, x = ratings.find((r) => r.commodity === sel);
    const count = (k) => ratings.filter((r) => r.rating === k).length;
    const holds = ratings.filter((r) => r.rating === 'Hold').map((r) => C.cropById[r.commodity].name.toLowerCase());
    const t = Object.assign({}, T.DEFAULT_THRESHOLDS, savedT() || {});
    const canEdit = ctx.role.id === 'analyst';

    el.innerHTML =
      '<header class="page-top"><div class="page-head"><div class="tr-title"><h1>Trade and export watch</h1>' + A.status('Decision support, not policy', 'info', 'info') + '</div>' +
        '<p class="so-what">' + count('Hold') + (count('Hold') === 1 ? ' staple' : ' staples') + ' rated Hold, ' + count('Watch') + ' Watch and ' + count('Open') + ' Open for export this week.' + (holds.length ? ' Hold ' + A.esc(holds.length > 1 ? holds.slice(0, -1).join(', ') + ' and ' + holds[holds.length - 1] : holds[0]) + ' until supply recovers.' : '') + '</p>' +
        '<p class="proto-note">Ratings follow five published rules so they can be challenged. They inform decisions by ministers and agencies; they are not trade policy.</p></div>' +
        '<div class="page-actions"><button class="btn btn-primary" type="button" id="tr-jump">Test an export</button><a class="btn" href="#briefings">Read this week\'s briefing</a></div></header>' +
      '<section class="glass panel" aria-labelledby="rt-h"><div class="panel-head"><div><h2 id="rt-h">Export readiness by staple</h2><p>Select a staple to see why it is rated as it is</p></div>' + A.label('mixed', 'Derived from sourced and sample inputs') + '</div>' + table(ratings, sel) + '</section>' +
      '<div class="tr-grid">' + why(x) + thresholds(t, canEdit, sel) + '</div>' +
      scenarioHtml(scId, tonnes, crops) +
      '<p class="proto-note">Prototype with a fictional brand and sample data. Decision support, not policy.</p>';

    /* thresholds */
    const form = el.querySelector('#th-form');
    if (canEdit) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const { t: nt, err } = readForm(form), msg = el.querySelector('#th-msg');
        if (err) { msg.innerHTML = A.status(err, 'bad', 'alert'); return; }
        A.pref('thresholds', JSON.stringify(nt));
        render(el, ctx);
        el.querySelector('#th-msg').innerHTML = A.status('Saved on this device. Ratings are updated everywhere.', 'good', 'check');
      });
      el.querySelector('#th-reset').addEventListener('click', () => {
        A.pref('thresholds', null);
        render(el, ctx);
        el.querySelector('#th-msg').innerHTML = A.status('Back to the default thresholds.', 'good', 'check');
      });
    }

    /* scenario */
    let id = scId;
    const out = el.querySelector('#sc-out'), input = el.querySelector('#sc-t');
    const extra = [{}, {}];   // the maps read their layer from these objects, so a new amount only needs a repaint
    function setLayers() { const L = scenarioLayers(D, id, tonnes); extra[0].scen = L.before; extra[1].scen = L.after; }
    function drawMaps() {
      maps.forEach((m) => m.destroy());
      setLayers();
      maps = ['#sc-map-a', '#sc-map-b'].map((s, i) => root.GranaryMap.create(el.querySelector(s), { layer: 'scen', crop: id, extraLayers: extra[i], onOpen: (c) => A.go('#state/' + c.slice(3)) }));
    }
    function update(redraw) {
      out.innerHTML = scenarioResult(D, id, tonnes);
      el.querySelectorAll('[data-t]').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.t === tonnes)));
      A.setQuery({ t: tonnes === 100000 ? null : tonnes });
      if (redraw) drawMaps(); else { setLayers(); maps[1].refresh(); }
    }
    el.querySelector('#sc-crop').addEventListener('change', (e) => { id = e.target.value; update(true); });
    let timer;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { tonnes = Math.max(0, Math.round(+input.value || 0)); update(false); }, 250); });
    el.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { tonnes = +b.dataset.t; input.value = tonnes; update(false); }));
    update(true);
    el.querySelector('#tr-jump').addEventListener('click', () => { const sc = el.querySelector('.tr-scen'); sc.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); const i = el.querySelector('#sc-t'); if (i) i.focus({ preventScroll: true }); });
    A.onLeave(() => { maps.forEach((m) => m.destroy()); maps = []; });
  }

  A.register('trade', { render });
})(window);
