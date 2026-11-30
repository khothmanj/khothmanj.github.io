/*
 * Reporting and data health (#data?who=states&area=KN&weeks=8&kind=&group=&q=). Who owes what and whether
 * it arrived (on time, late or missing), completeness and timeliness over the last 13 weeks, data quality flags
 * and the indicator catalogue. Submissions are the simulated feed and the history is sample data; the checks on
 * sourced data are real (GranaryQuality), so late and messy data is shown openly as a risk in itself.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore, Q = root.GranaryQuality;
  const DUE = { weekly: 'Fri 19 June', dekadal: 'Sat 20 June', monthly: 'Tue 30 June', quarterly: 'Tue 30 June' };
  const EVERY = { weekly: 'Weekly', dekadal: 'Every 10 days', monthly: 'Monthly', quarterly: 'Quarterly' };
  const KIND_TONE = { outlier: ['warn', 'alert'], missing_value: ['bad', 'minus'], unit: ['info', 'info'], stale: ['bad', 'clock'], coverage: ['warn', 'minus'] };
  let map = null, unsub = null;

  const itemName = (D, id) => { const i = D.indicators.indicators.find((x) => x.id === id); return i ? i.name : id.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()); };
  const shortName = (r) => (r.kind === 'state' ? r.name.replace(' State Ministry of Agriculture', '') : r.name);

  function reporterStatus(r, low) {
    if (r.pct < low) return A.status('Missing returns', 'bad', 'alert');
    if (r.timeliness < 80) return A.status('Often late', 'warn', 'clock');
    return A.status('Up to date', 'good', 'check');
  }

  function kpis(D, comp) {
    const all = comp.reporters, due = C.sum(all.map((r) => r.due)), rec = C.sum(all.map((r) => r.received)), on = C.sum(all.map((r) => r.onTime));
    return '<div class="tr-kpis dh-kpis">' +
      '<div><span class="small muted">Returns received</span><b class="num">' + Math.round((rec / due) * 100) + '%</b><span class="small muted">' + A.fmt(rec) + ' of ' + A.fmt(due) + ' due this week</span></div>' +
      '<div><span class="small muted">Arrived on time</span><b class="num">' + Math.round((on / rec) * 100) + '%</b><span class="small muted">' + A.fmt(rec - on) + ' late</span></div>' +
      '<div><span class="small muted">Still missing</span><b class="num">' + A.fmt(due - rec) + '</b><span class="small muted">' + comp.low.length + ' reporters below ' + D.simRules.thresholds.completeness_low_pct + '%</span></div>' +
      '<div><span class="small muted">Quality flags today</span><b class="num">' + A.feed.sim.state.quality + '</b><span class="small muted">from incoming submissions</span></div>' +
    '</div>';
  }

  // Weekly lines: the last point is the live week from the feed.
  function history(D, comp, n) {
    const H = n ? D.reportingHistory.weeks.slice(-(n - 1)) : D.reportingHistory.weeks, inst = comp.reporters.filter((r) => r.kind === 'institution'), st = comp.reporters.filter((r) => r.kind === 'state');
    const pct = (xs, k) => Math.round((C.sum(xs.map((r) => r[k])) / C.sum(xs.map((r) => (k === 'onTime' ? r.received : r.due)))) * 100);
    const weeks = H.map((w) => w.week).concat([C.SCENARIO.date]);
    const series = [
      { name: 'Institutions', cls: 's1', v: H.map((w) => w.institutions).concat([pct(inst, 'received')]) },
      { name: 'State offices', cls: 's2', v: H.map((w) => w.stateOffices).concat([pct(st, 'received')]) },
      { name: 'On time', cls: 's3', v: H.map((w) => w.timeliness).concat([pct(comp.reporters, 'onTime')]) },
    ];
    const W = 640, Hh = 230, pad = { l: 40, r: 100, t: 14, b: 28 }, lo = 50, hi = 100;
    const X = (i) => pad.l + (i / (weeks.length - 1)) * (W - pad.l - pad.r), Y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (Hh - pad.t - pad.b);
    let s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="Completeness and timeliness over ' + weeks.length + ' weeks. This week: institutions ' + series[0].v.at(-1) + '%, state offices ' + series[1].v.at(-1) + '%, on time ' + series[2].v.at(-1) + '%.">';
    s += '<rect class="ch-band" x="' + X(weeks.length - 1.5) + '" y="' + pad.t + '" width="' + (X(weeks.length - 1) - X(weeks.length - 1.5)) + '" height="' + (Hh - pad.t - pad.b) + '"/>';
    [50, 60, 70, 80, 90, 100].forEach((t) => { s += '<line class="ch-grid" x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text class="ch-axis" x="' + (pad.l - 6) + '" y="' + (Y(t) + 3) + '" text-anchor="end">' + t + '%</text>'; });
    const low = D.simRules.thresholds.completeness_low_pct;
    s += '<line class="dh-thresh" x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + Y(low) + '" y2="' + Y(low) + '"/>';
    weeks.forEach((w, i) => { if (i % (weeks.length > 8 ? 3 : weeks.length > 4 ? 2 : 1) === 0 || i === weeks.length - 1) s += '<text class="ch-axis" x="' + X(i) + '" y="' + (Hh - 9) + '" text-anchor="middle">' + (i === weeks.length - 1 ? 'This week so far' : Number(w.slice(8)) + ' ' + ['Mar', 'Apr', 'May', 'Jun'][Number(w.slice(5, 7)) - 3]) + '</text>'; });
    const ends = series.map((se) => ({ se, y: Y(se.v.at(-1)) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;
    series.forEach((se) => {
      s += '<path class="ch-line dh-' + se.cls + '" d="' + se.v.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ') + '"/>';
      s += '<circle class="dh-dot dh-' + se.cls + '" cx="' + X(weeks.length - 1) + '" cy="' + Y(se.v.at(-1)) + '" r="3.5"/>';
    });
    ends.forEach(({ se, y }) => { s += '<text class="ch-end dh-' + se.cls + '-t" x="' + (W - pad.r + 8) + '" y="' + (y + 3) + '">' + se.name + ' ' + se.v.at(-1) + '%</text>'; });
    return s + '</svg>';
  }

  function tracker(D, comp, who, codes, all) {
    const low = D.simRules.thresholds.completeness_low_pct, sel = codes && codes.length === 1 ? codes[0] : '';
    const rows = comp.reporters.filter((r) => (who === 'states' ? r.kind === 'state' && (!codes || codes.indexOf(r.state) >= 0) : r.kind === 'institution')).sort((a, b) => a.pct - b.pct || a.timeliness - b.timeliness);
    const shown = all || who !== 'states' ? rows : rows.slice(0, 12);
    return '<div class="table-wrap"><table class="table dh-table"><thead><tr><th scope="col">Reporter</th><th scope="col">Owes</th><th scope="col">Next due</th><th scope="col">This week\'s returns</th><th scope="col" class="r">On time</th><th scope="col" class="r">Flags</th><th scope="col">Status</th></tr></thead><tbody>' +
      shown.map((r) => '<tr' + (r.state && r.state === sel ? ' class="sel" id="dh-sel"' : '') + '><th scope="row">' + (r.state ? '<a href="#state/' + r.state.slice(3) + '">' + A.esc(shortName(r)) + '</a><span class="small muted"> state office</span>' : A.esc(r.name)) + '</th>' +
        '<td class="small">' + A.esc(r.owes.map((o) => itemName(D, o)).join(', ')) + '</td>' +
        '<td class="small">' + A.esc(DUE[r.every]) + '<span class="muted"> · ' + A.esc(EVERY[r.every]) + '</span></td>' +
        '<td><span class="dh-split" role="img" aria-label="' + r.onTime + ' on time, ' + r.late + ' late, ' + r.missing + ' missing of ' + r.due + '">' +
          ['onTime', 'late', 'missing'].map((k) => r[k] ? '<span class="dh-' + k + '" style="width:' + ((r[k] / r.due) * 100).toFixed(1) + '%"></span>' : '').join('') + '</span>' +
          '<span class="small num dh-nums">' + r.onTime + ' on time · ' + r.late + ' late · ' + r.missing + ' missing</span></td>' +
        '<td class="r num">' + r.timeliness + '%</td><td class="r num">' + (r.flags || '<span class="muted">0</span>') + '</td><td>' + reporterStatus(r, low) + '</td></tr>').join('') +
      '</tbody></table></div>' + (!all && shown.length < rows.length ? '<button class="btn" type="button" id="dh-all" style="margin-top:10px">Show all ' + rows.length + ' state offices</button>' : '');
  }

  function feedFlags(D) {
    const f = A.feed.sim.state.flags.slice(0, 8);
    if (!f.length) return '<p class="small muted">No flags on today\'s submissions yet.</p>';
    return '<ul class="dh-flags">' + f.map((x) => { const [tone, sym] = KIND_TONE[x.kind];
      return '<li>' + A.status(Q.KINDS[x.kind], tone, sym) + '<span>' + A.esc(itemName(D, x.item)) + ' from ' + A.esc(x.state ? D.byCode[x.state].name + ' state office' : x.name) + '</span><span class="small muted">' + A.watTime(x.time) + ' WAT</span></li>'; }).join('') + '</ul>' +
      (A.feed.sim.state.quality > f.length ? '<p class="small muted">' + (A.feed.sim.state.quality - f.length) + ' earlier flags today.</p>' : '');
  }

  function sourcedFlags(D, checks, kind) {
    const xs = checks.filter((c) => !kind || c.kind === kind);
    return '<ul class="dh-checks">' + xs.map((x) => { const [tone, sym] = KIND_TONE[x.kind];
      return '<li>' + A.status(Q.KINDS[x.kind], tone, sym) + '<p>' + A.esc(x.text) + '</p><p class="small muted">' + A.esc(x.handling) + '</p></li>'; }).join('') + '</ul>';
  }

  function lastUpdated(D, i) {
    if (i.status === 'sourced') { const s = D.sourceById[i.sources[0]]; return s ? 'Checked ' + new Date(s.checked).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sourced'; }
    if (i.status === 'simulated') return 'Live (simulated)';
    if (i.status === 'derived') return 'When its inputs change';
    return 'Fixed sample';
  }

  function catalogue(D, group, q) {
    const term = (q || '').trim().toLowerCase();
    const xs = D.indicators.indicators.filter((i) => (!group || i.group === group) && (!term || (i.name + ' ' + i.definition + ' ' + i.owner).toLowerCase().includes(term)));
    return '<p class="small muted" aria-live="polite" style="margin-bottom:8px">' + xs.length + ' of ' + D.indicators.indicators.length + ' indicators</p>' +
      '<div class="table-wrap"><table class="table dh-cat"><thead><tr><th scope="col">Indicator</th><th scope="col">Unit</th><th scope="col">Frequency</th><th scope="col">Level</th><th scope="col">Source</th><th scope="col">Owner</th><th scope="col">Access</th><th scope="col">Last updated</th></tr></thead><tbody>' +
      (xs.length ? xs.map((i) => '<tr><th scope="row"><span class="dh-name">' + A.esc(i.name) + ' ' + A.label(i.status) + '</span><span class="small muted">' + A.esc(i.definition) + '</span></th>' +
        '<td class="small">' + A.esc(i.unit) + '</td><td class="small">' + A.esc(i.frequency) + '</td><td class="small">' + A.esc(i.level) + '</td>' +
        '<td class="small">' + (i.sources && i.sources.length ? i.sources.map((id) => { const s = D.sourceById[id]; return s ? '<a href="#sources">' + A.esc(s.publisher.split(/,| \(/)[0]) + '</a>' : A.esc(id); }).join(', ') : '<span class="muted">Granary</span>') + '</td>' +
        '<td class="small">' + A.esc(i.owner) + '</td><td class="small">' + A.esc(i.access) + '</td><td class="small">' + A.esc(lastUpdated(D, i)) + '</td></tr>').join('')
        : '<tr><td colspan="8" class="muted">No indicators match. Try another word or group.</td></tr>') +
      '</tbody></table></div>';
  }

  function render(el, ctx) {
    if (map) { map.destroy(); map = null; }
    if (unsub) { unsub(); unsub = null; }
    const D = A.D, q = ctx.route.query, F = A.filters;
    const ar = F.area(), codes = ar.kind === 'all' ? null : ar.codes;
    // Choosing an area narrows the tracker to its state offices; institutions report nationally.
    const who = codes || q.get('who') === 'states' ? 'states' : 'institutions';
    const weeks = ['4', '8'].indexOf(q.get('weeks')) >= 0 ? q.get('weeks') : '';
    const kind = Q.KINDS[q.get('kind')] ? q.get('kind') : '';
    const group = D.indicators.groups.some((g) => g.id === q.get('group')) ? q.get('group') : '';
    const checks = Q.checks(D);
    let comp = A.feed.sim.completeness(), showAll = false;
    const low = D.simRules.thresholds.completeness_low_pct;
    const cfg = { items: [F.areaItem(),
      { key: 'who', label: 'Reporters', icon: 'filter', options: [['', 'Institutions'], ['states', 'State offices']], value: who === 'states' && !codes ? 'states' : '' },
      { key: 'weeks', label: 'Weeks shown', icon: 'calendar', options: [['', 'Last 13 weeks'], ['8', 'Last 8 weeks'], ['4', 'Last 4 weeks']], value: weeks }],
      note: codes ? 'Showing state offices ' + F.areaPhrase(ar) + '. Institutions report nationally.' : 'Reporters are role names, not real agencies. Earlier weeks are sample data.' };
    if (codes) cfg.items.splice(1, 1);

    el.innerHTML =
      '<header class="page-top"><div class="page-head"><h1>Reporting and data health</h1><p class="so-what" id="dh-sum"></p></div>' +
        '<div class="page-actions">' + (who !== 'states' ? '<a class="btn btn-primary" href="#data?who=states">See state offices</a>' : '') + '<a class="btn" href="#method">How the checks work</a></div></header>' +
      F.bar(cfg) +
      '<div id="dh-kpis"></div>' +
      '<section class="glass panel" aria-labelledby="tk-h"><div class="panel-head"><div><h2 id="tk-h">Submission tracker' + (codes ? ' ' + A.esc(F.areaPhrase(ar)) : '') + '</h2><p>What each reporter owes, when it is due, and what has arrived. Weakest first.</p></div>' + A.label('simulated') + '</div>' +
        '<div id="dh-track"></div></section>' +
      '<div class="pr-top">' +
        '<section class="glass panel" aria-labelledby="dt-h"><div class="panel-head"><div><h2 id="dt-h">Completeness and timeliness</h2><p>National share of returns received, and share of those on time, by week</p></div>' + A.label('mixed', 'Earlier weeks are sample data; this week is the simulated feed') + '</div><div id="dh-hist"></div></section>' +
        '<section class="glass map-panel" aria-labelledby="dm-h"><div class="panel-head" style="margin:0"><div><h2 id="dm-h">State offices this week</h2><p>Select a state to see its office in the tracker</p></div></div><div id="dh-map"></div></section>' +
      '</div>' +
      '<div class="dh-two">' +
        '<section class="glass panel" aria-labelledby="qf-h"><div class="panel-head"><div><h2 id="qf-h">Flags on today\'s submissions</h2><p>Outliers, missing values and inconsistent units, newest first</p></div>' + A.label('simulated') + '</div><div id="dh-feedflags" aria-live="polite"></div></section>' +
        '<section class="glass panel" aria-labelledby="qc-h"><div class="panel-head"><div><h2 id="qc-h">Checks on the sourced data</h2><p>' + checks.length + ' issues found in the real data Granary holds, and how each is handled</p></div>' + A.label('sourced') + '</div>' +
          '<label class="sr-only" for="dh-kind">Kind of issue</label><select class="select" id="dh-kind" style="margin-bottom:10px"><option value="">All ' + checks.length + ' issues</option>' +
            Object.keys(Q.KINDS).filter((k) => checks.some((c) => c.kind === k)).map((k) => '<option value="' + k + '"' + (k === kind ? ' selected' : '') + '>' + Q.KINDS[k] + ' (' + checks.filter((c) => c.kind === k).length + ')</option>').join('') + '</select>' +
          '<div id="dh-checks" class="dh-scroll" tabindex="0" aria-label="Issues in the sourced data">' + sourcedFlags(D, checks, kind) + '</div></section>' +
      '</div>' +
      '<section class="glass panel" aria-labelledby="ic-h"><div class="panel-head"><div><h2 id="ic-h">Indicator catalogue</h2><p>Every indicator Granary uses: what it means, who owns it, how often it arrives and who may see it</p></div></div>' +
        '<div class="al-filters" style="margin-bottom:10px"><label class="sr-only" for="dh-group">Group</label><select class="select" id="dh-group"><option value="">All groups</option>' + D.indicators.groups.map((g) => '<option value="' + g.id + '"' + (g.id === group ? ' selected' : '') + '>' + A.esc(g.label) + '</option>').join('') + '</select>' +
          '<label class="sr-only" for="dh-q">Search indicators</label><input class="input" id="dh-q" type="search" placeholder="Search indicators" value="' + A.esc(q.get('q') || '') + '"></div>' +
        '<div id="dh-cat">' + catalogue(D, group, q.get('q')) + '</div></section>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data. Reporters are role names, not real agencies. Submissions are the simulated feed and earlier weeks are sample data. The checks on sourced data are real.</p>';

    function paint() {
      comp = A.feed.sim.completeness();
      const mine0 = codes ? comp.reporters.filter((r) => r.kind === 'state' && codes.indexOf(r.state) >= 0) : null;
      const all = comp.reporters, rec = C.sum(all.map((r) => r.received)), due = C.sum(all.map((r) => r.due));
      const lows = (mine0 || all).filter((r) => r.pct < low).sort((a, b) => a.pct - b.pct);
      const mine = mine0;
      const areaLine = mine ? Math.round((C.sum(mine.map((r) => r.received)) / C.sum(mine.map((r) => r.due))) * 100) + '% of returns from state offices ' + F.areaPhrase(ar) + ' are in, against ' : '';
      el.querySelector('#dh-sum').textContent = (areaLine ? areaLine + Math.round((rec / due) * 100) + '% nationally. ' : Math.round((rec / due) * 100) + '% of this week\'s returns are in. ') +
        (lows.length ? lows.length + (lows.length === 1 ? (codes ? ' office is' : ' reporter is') : (codes ? ' offices are' : ' reporters are')) + ' below ' + low + '% and need a follow-up, led by ' + lows.slice(0, 3).map(shortName).join(', ') + '. ' : (codes ? 'Every office here is above ' : 'Every reporter is above ') + low + '%. ') +
        'Checks on the sourced data found ' + checks.length + ' issues, each shown below with how it is handled.';
      el.querySelector('#dh-kpis').innerHTML = kpis(D, mine0 ? { reporters: mine0, low: mine0.filter((r) => r.pct < low) } : comp);
      el.querySelector('#dh-hist').innerHTML = history(D, comp, +weeks || 0);
      el.querySelector('#dh-track').innerHTML = tracker(D, comp, who, codes, showAll);
      el.querySelector('#dh-feedflags').innerHTML = feedFlags(D);
    }
    paint();

    map = root.GranaryMap.create(el.querySelector('#dh-map'), { layer: 'completeness', fit: codes, dim: codes ? (c) => codes.indexOf(c) >= 0 : null,
      onOpen: (c) => { const v = ar.code === c ? null : c.slice(3); A.setQuery({ area: v }); A.pref('area', v); A.refresh(); } });
    F.bind(el, cfg);
    el.querySelector('#dh-track').addEventListener('click', (e) => { if (e.target.id === 'dh-all') { showAll = true; el.querySelector('#dh-track').innerHTML = tracker(D, comp, who, codes, true); } });
    el.querySelector('#dh-kind').addEventListener('change', (e) => { A.setQuery({ kind: e.target.value || null }); el.querySelector('#dh-checks').innerHTML = sourcedFlags(D, checks, e.target.value); });
    const cat = () => el.querySelector('#dh-cat').innerHTML = catalogue(D, el.querySelector('#dh-group').value, el.querySelector('#dh-q').value);
    el.querySelector('#dh-group').addEventListener('change', (e) => { A.setQuery({ group: e.target.value || null }); cat(); });
    el.querySelector('#dh-q').addEventListener('input', (e) => { A.setQuery({ q: e.target.value || null }); cat(); });

    unsub = A.onFeed((ev) => { if (ev.type === 'submission') { paint(); if (map) map.refresh(); } });
    A.onLeave(() => { if (map) { map.destroy(); map = null; } if (unsub) { unsub(); unsub = null; } });
  }

  A.register('data', { render });
})(window);
