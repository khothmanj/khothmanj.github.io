/*
 * Interventions (#interventions?type=assistance&in=BO&status=Delayed). Programmes by state (inputs,
 * mechanisation, irrigation, reserve releases, food assistance), planned against delivered, people reached,
 * and coverage against need: a map, a need-against-coverage chart, and the states with high need and low
 * coverage called out. Programme names and amounts are sample data; need is the Cadre Harmonisé projection.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore;
  const TYPES = [['', 'All programmes'], ['assistance', 'Food assistance'], ['reserve', 'Reserve releases'], ['inputs', 'Inputs'], ['mechanisation', 'Mechanisation'], ['irrigation', 'Irrigation']];
  const TYPE_NAME = Object.fromEntries(TYPES);
  const STATUS = { 'On track': ['good', 'check'], Delayed: ['warn', 'clock'], 'At risk': ['bad', 'alert'] };
  // A state is a gap when a million or more people need help and it is reached less than the country as a whole.
  const GAP = { need: 1000000, coverage: 0 };
  let map = null;

  function coverage(D) {
    const ch = D.ch.periods.projected_jun_aug_2026.states;
    const rows = D.states.states.map((s) => {
      const c = ch[s.code];
      if (!c) return null;
      const reached = C.sum(D.interventions.interventions.filter((i) => i.state === s.code && i.type === 'assistance').map((i) => i.peopleReached));
      const pct = c.phase35 ? (reached / c.phase35) * 100 : 0;
      return { code: s.code, need: c.phase35, reached, pct, uncovered: Math.max(0, c.phase35 - reached) };
    }).filter(Boolean);
    const need = C.sum(rows.map((r) => r.need)), reached = C.sum(rows.map((r) => Math.min(r.reached, r.need)));
    GAP.coverage = need ? (reached / need) * 100 : 0;
    rows.forEach((r) => { r.gap = r.need >= GAP.need && r.pct < GAP.coverage; });
    return rows;
  }

  // Need against coverage, one dot per covered state; the high need, low coverage corner is shaded.
  function scatter(D, rows, sel) {
    const W = 560, H = 300, pad = { l: 52, r: 16, t: 14, b: 38 };
    const maxNeed = Math.max(...rows.map((r) => r.need)) * 1.05, maxPct = Math.max(5, Math.ceil(Math.max(...rows.map((r) => r.pct)) * 1.15));
    const X = (v) => pad.l + (v / maxNeed) * (W - pad.l - pad.r), Y = (v) => pad.t + (1 - Math.min(v, maxPct) / maxPct) * (H - pad.t - pad.b);
    let s = '<svg class="chart in-scatter" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Need against food assistance coverage for ' + rows.length + ' states. ' + rows.filter((r) => r.gap).length + ' states have high need and low coverage.">';
    s += '<rect class="in-gapzone" x="' + X(GAP.need) + '" y="' + Y(GAP.coverage) + '" width="' + (X(maxNeed) - X(GAP.need)) + '" height="' + (Y(0) - Y(GAP.coverage)) + '"/>';
    [0, 1, 2, 3].forEach((i) => { const v = (maxPct * i) / 3; s += '<line class="ch-grid" x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text class="ch-axis" x="' + (pad.l - 6) + '" y="' + (Y(v) + 3) + '" text-anchor="end">' + (maxPct < 20 ? v.toFixed(1) : Math.round(v)) + '%</text>'; });
    s += '<line class="in-avg" x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + Y(GAP.coverage) + '" y2="' + Y(GAP.coverage) + '"/><text class="ch-band-label" x="' + (pad.l + 6) + '" y="' + (Y(GAP.coverage) - 5) + '">National ' + GAP.coverage.toFixed(1) + '%</text>';
    [0, 1, 2, 3].forEach((i) => { const v = (maxNeed * i) / 3; s += '<text class="ch-axis" x="' + X(v) + '" y="' + (H - pad.b + 14) + '" text-anchor="middle">' + A.fmt(v) + '</text>'; });
    s += '<text class="ch-axis" x="' + ((pad.l + W - pad.r) / 2) + '" y="' + (H - 6) + '" text-anchor="middle">People in phase 3 or worse</text>';
    s += '<text class="ch-axis" transform="translate(12 ' + ((pad.t + H - pad.b) / 2) + ') rotate(-90)" text-anchor="middle">Reached by food assistance</text>';
    rows.slice().sort((a, b) => a.gap - b.gap).forEach((r) => {
      const st = D.byCode[r.code];
      s += '<a href="#interventions?in=' + st.short + '&keep=1"><circle class="in-dot' + (r.gap ? ' gap' : '') + (r.code === sel ? ' sel' : '') + '" cx="' + X(r.need).toFixed(1) + '" cy="' + Y(r.pct).toFixed(1) + '" r="' + (r.code === sel ? 7 : 5.5) + '"><title>' + A.esc(st.name) + ': ' + A.fmt(r.need) + ' in need, ' + r.pct.toFixed(1) + '% reached</title></circle>' +
        (r.code === sel ? '<text class="in-dot-label" x="' + (X(r.need) + 8).toFixed(1) + '" y="' + (Y(r.pct) + 4).toFixed(1) + '">' + A.esc(st.code === 'NG-FC' ? 'FCT' : st.name) + '</text>' : '') + '</a>';
    });
    return s + '</svg>';
  }

  function typeSummary(list) {
    return '<div class="in-types">' + TYPES.slice(1).map(([id, name]) => {
      const xs = list.filter((i) => i.type === id);
      if (!xs.length) return '';
      const p = C.sum(xs.map((i) => i.planned)), d = C.sum(xs.map((i) => i.delivered)), pct = p ? (d / p) * 100 : 0;
      const late = xs.filter((i) => i.status !== 'On track').length;
      return '<div class="glass in-type"><span class="small muted">' + name + '</span><b class="num">' + Math.round(pct) + '%</b><span class="small">' + A.fmt(d) + ' of ' + A.fmt(p) + ' ' + xs[0].unit + ' delivered</span>' +
        '<span class="in-bar"><span style="width:' + Math.min(100, pct).toFixed(1) + '%"></span></span>' +
        '<span class="small">' + (late ? A.status(late + ' of ' + xs.length + ' behind', 'warn', 'clock') : A.status('All on track', 'good', 'check')) + '</span></div>';
    }).join('') + '</div>';
  }

  function programmeTable(D, list, all) {
    const rows = list.slice().sort((a, b) => a.delivered / a.planned - b.delivered / b.planned);
    const shown = all ? rows : rows.slice(0, 20);
    return '<div class="table-wrap"><table class="table in-table"><thead><tr><th scope="col">Programme</th><th scope="col">State</th><th scope="col">Delivered against planned</th><th scope="col" class="r">People reached</th><th scope="col">Status</th></tr></thead><tbody>' +
      (shown.length ? shown.map((i) => { const pct = (i.delivered / i.planned) * 100; const [tone, sym] = STATUS[i.status];
        return '<tr><th scope="row">' + A.esc(i.programme) + '<span class="small muted"> ' + A.esc(TYPE_NAME[i.type]) + '</span></th><td><a href="#state/' + i.state.slice(3) + '">' + A.esc(D.byCode[i.state].name) + '</a></td>' +
          '<td><span class="in-prog"><span class="in-bar"><span style="width:' + Math.min(100, pct).toFixed(1) + '%"></span></span><span class="small num">' + A.fmt(i.delivered) + ' of ' + A.fmt(i.planned) + ' ' + A.esc(i.unit) + '</span></span></td>' +
          '<td class="r num">' + A.fmt(i.peopleReached) + '</td><td>' + A.status(i.status, tone, sym) + '</td></tr>'; }).join('') : '<tr><td colspan="5" class="muted">No programmes match these filters.</td></tr>') +
      '</tbody></table></div>' + (!all && rows.length > 20 ? '<button class="btn" type="button" id="in-all" style="margin-top:10px">Show all ' + rows.length + ' programmes</button>' : '');
  }

  function render(el, ctx) {
    if (map) { map.destroy(); map = null; }
    const D = A.D, q = ctx.route.query;
    A.compute();
    const type = TYPE_NAME[q.get('type')] && q.get('type') ? q.get('type') : '';
    const sel = D.byCode['NG-' + (q.get('in') || '').toUpperCase()] ? 'NG-' + q.get('in').toUpperCase() : '';
    const status = STATUS[q.get('status')] ? q.get('status') : '';
    const cov = coverage(D), gaps = cov.filter((r) => r.gap).sort((a, b) => b.uncovered - a.uncovered);
    const need = C.sum(cov.map((r) => r.need)), reached = C.sum(cov.map((r) => Math.min(r.reached, r.need)));
    const all = D.interventions.interventions;
    const list = all.filter((i) => (!type || i.type === type) && (!sel || i.state === sel) && (!status || i.status === status));
    const name = (c) => D.byCode[c].name;

    el.innerHTML =
      '<header class="page-head"><h1>Interventions</h1><p class="so-what">Food assistance reaches ' + GAP.coverage.toFixed(1) + '% of the ' + A.fmt(need) + ' people projected in phase 3 or worse. ' +
        (gaps.length ? gaps.length + ' states have high need and low coverage: ' + A.esc(gaps.slice(0, 4).map((g) => name(g.code)).join(', ')) + (gaps.length > 4 ? ' and others' : '') + '.' : 'No state has both high need and low coverage.') + '</p>' +
        '<p class="proto-note">Programmes, amounts and people reached are sample data with generic names. Need is the Cadre Harmonisé June to August 2026 projection.</p></header>' +
      '<div class="pr-top">' +
        '<section class="glass map-panel" aria-labelledby="im-h"><div class="panel-head" style="margin:0"><div><h2 id="im-h">Coverage against need</h2><p>People reached by food assistance as a share of people in phase 3 or worse</p></div></div><div id="in-map"></div></section>' +
        '<section class="glass panel" aria-labelledby="gp-h"><div class="panel-head"><div><h2 id="gp-h">High need, low coverage</h2><p>' + '1 million or more people in need, and reached less than the national ' + GAP.coverage.toFixed(1) + '%</p></div>' + A.label('mixed', 'Need is sourced; people reached are sample') + '</div>' +
          (gaps.length ? '<ol class="in-gaps">' + gaps.map((g) => '<li><a href="#interventions?in=' + D.byCode[g.code].short + '&keep=1">' + A.esc(name(g.code)) + '</a><span class="num">' + A.fmt(g.uncovered) + ' <span class="muted small">not reached</span></span><span class="small">' + A.status(g.pct.toFixed(1) + '% reached', 'bad', 'alert') + '</span></li>').join('') + '</ol>' : '<p class="small muted">None at these thresholds.</p>') +
          '<h3 class="sub-h">Need against coverage</h3>' + scatter(D, cov, sel) + '<p class="small muted">Each dot is a state. Red dots sit in the shaded corner: high need, below the national rate. Select a dot to filter the programmes.</p></section>' +
      '</div>' +
      typeSummary(sel ? all.filter((i) => i.state === sel) : all) +
      '<section class="glass panel" aria-labelledby="pg-h"><div class="panel-head"><div><h2 id="pg-h">Programmes' + (sel ? ' in ' + A.esc(name(sel)) : '') + '</h2><p>Least delivered first</p></div>' + A.label('sample') + '</div>' +
        '<div class="al-filters" style="margin-bottom:12px">' +
          '<div class="segmented" role="group" aria-label="Programme type">' + TYPES.map(([id, t]) => '<button type="button" data-type="' + id + '" aria-pressed="' + (id === type) + '">' + t + '</button>').join('') + '</div>' +
          '<label class="sr-only" for="in-status">Status</label><select class="select" id="in-status"><option value="">Any status</option>' + Object.keys(STATUS).map((s) => '<option' + (s === status ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>' +
          (sel ? '<a class="btn" href="#interventions' + (type ? '?type=' + type : '') + '">All states</a>' : '') +
        '</div><div id="in-table">' + programmeTable(D, list, false) + '</div></section>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data.</p>';

    map = root.GranaryMap.create(el.querySelector('#in-map'), { layer: 'coverage', onOpen: (c) => A.go('#interventions?in=' + c.slice(3) + (type ? '&type=' + type : '') + '&keep=1') });
    const go = (changes) => { A.setQuery(changes); render(el, Object.assign({}, ctx, { route: A.parse() })); };
    el.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => { go({ type: b.dataset.type || null }); const x = el.querySelector('[data-type="' + b.dataset.type + '"]'); if (x) x.focus(); }));
    el.querySelector('#in-status').addEventListener('change', (e) => { go({ status: e.target.value || null }); el.querySelector('#in-status').focus(); });
    el.querySelector('#in-table').addEventListener('click', (e) => { if (e.target.id === 'in-all') el.querySelector('#in-table').innerHTML = programmeTable(D, list, true); });
    A.onLeave(() => { if (map) { map.destroy(); map = null; } });
  }

  A.register('interventions', { render });
})(window);
