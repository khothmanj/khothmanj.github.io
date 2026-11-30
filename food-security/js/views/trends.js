/*
 * Trends over time (#trends?area=z-nw&season=post&measure=people&from=2019). Is food security getting better?
 * Ten years of Cadre Harmonisé results, compared on the same states so wider coverage is not mistaken for
 * worsening, then split into what moved the number, which states moved, how prices moved alongside, whether
 * the harvest still brings relief, and where to look next. All need figures are sourced (Cadre Harmonisé via
 * HDX); prices are WFP (Borno and Yobe); the splits and suggestions are derived by fixed rules (GranaryTrend).
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore, TR = root.GranaryTrend;
  const PRICE_STATES = ['NG-BO', 'NG-YO'];
  const pct1 = (v) => (v === null || v === undefined ? '–' : v.toFixed(1) + '%');
  const mil = (v) => A.fmt(v);

  /* ---------- charts ---------- */
  // Year line chart. series: [{ name, points: [{ year, v }], color, width, dash }]
  function yearChart(cfg) {
    const W = 640, H = cfg.height || 250, pad = { l: 46, r: 150, t: 16, b: cfg.counts ? 44 : 28 };
    const ys = cfg.years, vals = [].concat(...cfg.series.map((s) => s.points.map((p) => p.v))).filter((v) => v !== null && v !== undefined);
    if (!vals.length) return '<p class="muted small">No figures for this choice.</p>';
    const lo = 0, raw = Math.max(...vals) * 1.05 || 1;
    // Round the top of the scale so the three gridlines land on tidy numbers.
    const mag = Math.pow(10, Math.floor(Math.log10(raw / 3))), step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((x) => x * 3 >= raw), hi = step * 3;
    const X = (y) => pad.l + ((y - ys[0]) / Math.max(1, ys[ys.length - 1] - ys[0])) * (W - pad.l - pad.r);
    const Y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
    let s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + A.esc(cfg.label) + '">';
    [0, 1, 2, 3].forEach((i) => { const v = lo + ((hi - lo) * i) / 3; s += '<line class="ch-grid" x1="' + pad.l + '" x2="' + (W - pad.r) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text class="ch-axis" x="' + (pad.l - 6) + '" y="' + (Y(v) + 3) + '" text-anchor="end">' + A.esc(cfg.fmt(v, true)) + '</text>'; });
    ys.forEach((y, i) => { if (ys.length <= 11 || i % 2 === 0 || i === ys.length - 1) s += '<text class="ch-axis" x="' + X(y) + '" y="' + (H - pad.b + 14) + '" text-anchor="middle">' + y + '</text>'; });
    if (cfg.counts) {
      s += '<text class="ch-axis tr-count-l" x="' + (pad.l - 6) + '" y="' + (H - 6) + '" text-anchor="end">States</text>';
      ys.forEach((y) => { const n = cfg.counts[y]; if (n) s += '<text class="ch-axis tr-count" x="' + X(y) + '" y="' + (H - 6) + '" text-anchor="middle">' + n + '</text>'; });
    }
    if (cfg.mark) s += '<line class="ch-note" x1="' + X(cfg.mark) + '" x2="' + X(cfg.mark) + '" y1="' + pad.t + '" y2="' + (H - pad.b) + '"/>';
    const ends = [];
    cfg.series.forEach((se) => {
      const pts = se.points.filter((p) => p.v !== null && p.v !== undefined);
      if (!pts.length) return;
      s += '<path class="ch-line" style="stroke:' + se.color + ';stroke-width:' + (se.width || 1.6) + '"' + (se.dash ? ' stroke-dasharray="4 3"' : '') + ' d="' + pts.map((p, k) => (k ? 'L' : 'M') + X(p.year).toFixed(1) + ' ' + Y(p.v).toFixed(1)).join(' ') + '"/>';
      pts.forEach((p) => { s += '<circle cx="' + X(p.year).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="' + (se.width > 2 ? 2.8 : 2.2) + '" style="fill:' + se.color + '"><title>' + A.esc(se.name + ', ' + p.year + ': ' + cfg.fmt(p.v)) + '</title></circle>'; });
      const last = pts[pts.length - 1];
      ends.push({ x: X(last.year), y: Y(last.v), text: se.name + ' ' + cfg.fmt(last.v), color: se.color });
    });
    ends.sort((a, b) => a.y - b.y).forEach((e, i, arr) => { if (i && e.y - arr[i - 1].y < 13) e.y = arr[i - 1].y + 13; });
    ends.forEach((e) => { s += '<text class="ch-end" x="' + (e.x + 8) + '" y="' + (e.y + 4) + '" style="fill:' + e.color + '">' + A.esc(e.text) + '</text>'; });
    return s + '</svg>';
  }

  // Slope chart: each state's share in crisis at the start and the end.
  function slope(D, ms, from, to) {
    if (!ms.length) return '<p class="muted small">No state here was analysed in both ' + from + ' and ' + to + '.</p>';
    const W = 640, H = Math.max(220, 40 + ms.length * 15), pad = { l: 150, r: 170, t: 22, b: 14 };
    const hi = Math.max(...ms.map((m) => Math.max(m.start, m.end))) * 1.05 || 1;
    const Y = (v) => pad.t + (1 - v / hi) * (H - pad.t - pad.b), x1 = pad.l, x2 = W - pad.r;
    const col = (m) => (m.dir === 'worse' ? 'var(--bad)' : m.dir === 'better' ? 'var(--good)' : 'var(--muted)');
    const name = (c) => (c === 'NG-FC' ? 'FCT' : D.byCode[c].name);
    const place = (key) => {
      const xs = ms.map((m) => ({ m, y: Y(m[key]) })).sort((a, b) => a.y - b.y);
      xs.forEach((e, i) => { if (i && e.y - xs[i - 1].y < 12) e.y = xs[i - 1].y + 12; });
      // If the labels run off the bottom, push them back up.
      let limit = H - 4;
      for (let i = xs.length - 1; i >= 0; i--) { if (xs[i].y > limit) xs[i].y = limit; limit = xs[i].y - 12; }
      return new Map(xs.map((e) => [e.m.code, e.y]));
    };
    const L = place('start'), R = place('end');
    let s = '<svg class="chart tr-slope" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Share of people in crisis or worse in each state, ' + from + ' against ' + to + '. ' + ms.filter((m) => m.dir === 'worse').length + ' states worsened by more than ' + TR.MOVE_POINTS + ' points and ' + ms.filter((m) => m.dir === 'better').length + ' improved.">';
    s += '<text class="ch-axis" x="' + x1 + '" y="12" text-anchor="middle">' + from + '</text><text class="ch-axis" x="' + x2 + '" y="12" text-anchor="middle">' + to + '</text>';
    s += '<line class="ch-grid" x1="' + x1 + '" x2="' + x1 + '" y1="' + pad.t + '" y2="' + (H - pad.b) + '"/><line class="ch-grid" x1="' + x2 + '" x2="' + x2 + '" y1="' + pad.t + '" y2="' + (H - pad.b) + '"/>';
    ms.slice().reverse().forEach((m) => {
      const c = col(m), st = D.byCode[m.code];
      s += '<a href="#state/' + st.short + '"><g class="tr-sl ' + m.dir + '"><title>' + A.esc(name(m.code) + ': ' + pct1(m.start) + ' in ' + from + ', ' + pct1(m.end) + ' in ' + to) + '</title>' +
        '<line x1="' + x1 + '" y1="' + Y(m.start).toFixed(1) + '" x2="' + x2 + '" y2="' + Y(m.end).toFixed(1) + '" style="stroke:' + c + '"/>' +
        '<circle cx="' + x1 + '" cy="' + Y(m.start).toFixed(1) + '" r="2.4" style="fill:' + c + '"/><circle cx="' + x2 + '" cy="' + Y(m.end).toFixed(1) + '" r="2.4" style="fill:' + c + '"/>' +
        '<text class="ch-end" x="' + (x1 - 8) + '" y="' + (L.get(m.code) + 3.5).toFixed(1) + '" text-anchor="end">' + A.esc(name(m.code)) + ' ' + pct1(m.start) + '</text>' +
        '<text class="ch-end" x="' + (x2 + 8) + '" y="' + (R.get(m.code) + 3.5).toFixed(1) + '" style="fill:' + c + '">' + pct1(m.end) + ' ' + A.esc(name(m.code)) + '</text></g></a>';
    });
    return s + '</svg>';
  }

  // What moved the number: start, three parts, end, as horizontal bars.
  function split(r, ar) {
    const rows = [
      { label: 'In ' + r.from, v: r.start, kind: 'total' },
      { label: 'More states analysed', v: r.coverage, kind: 'part', note: r.added.length ? r.added.length + (r.added.length === 1 ? ' state' : ' states') + ' added' + (r.dropped.length ? ', ' + r.dropped.length + ' dropped' : '') : (r.dropped.length ? r.dropped.length + ' dropped' : 'No change in coverage') },
      { label: 'Population growth', v: r.population, kind: 'part', note: 'Same states, same share' },
      { label: 'Higher share in crisis', v: r.rate, kind: 'part', note: pct1(r.shareStart) + ' to ' + pct1(r.shareEnd) + ' of people' },
      { label: 'In ' + r.to, v: r.end, kind: 'total' },
    ];
    if (r.rate < 0) rows[3].label = 'Lower share in crisis';
    const max = Math.max(r.start, r.end, ...[r.coverage, r.population, r.rate].map(Math.abs), 1);
    let run = 0;
    return '<ol class="tr-split" aria-label="What moved the number of people in crisis or worse ' + A.esc(A.filters.areaPhrase(ar)) + ', ' + r.from + ' to ' + r.to + '">' + rows.map((x) => {
      let left, width;
      if (x.kind === 'total') { left = 0; width = x.v / max; run = x.v; }
      else { const a = run, b = run + x.v; left = Math.min(a, b) / max; width = Math.abs(x.v) / max; run = b; }
      const tone = x.kind === 'total' ? 'total' : x.v >= 0 ? 'up' : 'down';
      return '<li class="' + tone + '"><span class="ts-l">' + A.esc(x.label) + (x.note ? '<span class="small muted">' + A.esc(x.note) + '</span>' : '') + '</span>' +
        '<span class="ts-bar"><span style="left:' + (left * 100).toFixed(2) + '%;width:' + Math.max(0.6, width * 100).toFixed(2) + '%"></span></span>' +
        '<span class="ts-v num">' + (x.kind === 'total' ? mil(x.v) : (x.v >= 0 ? '+' : '−') + mil(Math.abs(x.v))) + '</span></li>';
    }).join('') + '</ol>';
  }

  /* ---------- where to look ---------- */
  function suggestions(D, T, o) {
    const out = [], name = (c) => D.byCode[c].name, F = A.filters;
    const { ar, season, from, to, dec, ms, same } = o;
    const S = TR.SEASONS[season];
    // 1. Real change or wider coverage?
    if (dec.both.length) {
      const d = dec.shareEnd - dec.shareStart;
      out.push({ tone: d > TR.MOVE_POINTS ? 'bad' : d < -TR.MOVE_POINTS ? 'good' : 'info', sym: d > 0 ? 'up' : 'down',
        title: Math.abs(d) <= TR.MOVE_POINTS ? 'Little real change ' + F.areaPhrase(ar) : d > 0 ? 'The worsening is real, not just wider coverage' : 'The improvement is real',
        text: 'In the ' + dec.both.length + (dec.both.length === 1 ? ' state' : ' states') + ' analysed in both ' + from + ' and ' + to + ', the share in crisis went from ' + pct1(dec.shareStart) + ' to ' + pct1(dec.shareEnd) + '. ' +
          (Math.abs(dec.coverage) > 0 ? 'Adding states to the analysis accounts for ' + mil(Math.max(0, dec.coverage)) + ' of the change in people.' : ''),
        href: '#method', link: 'How the split works' });
    }
    // 2. Where it got worse fastest.
    const worse = ms.filter((m) => m.dir === 'worse').slice(0, 3);
    if (worse.length) out.push({ tone: 'bad', sym: 'alert', title: 'Look first at ' + worse.map((m) => name(m.code)).join(', '),
      text: worse.map((m) => name(m.code) + ' ' + pct1(m.start) + ' to ' + pct1(m.end)).join('; ') + '. These rose most since ' + from + '. Check what changed there: security, prices, harvests and whether assistance kept pace.',
      href: '#state/' + D.byCode[worse[0].code].short, link: 'Open ' + name(worse[0].code) });
    // 3. Recent turnarounds: better over the last two analyses, to learn from.
    const recentFrom = String(Math.max(+from, +to - 2));
    const recent = TR.movers(T, season, recentFrom, to, ar.kind === 'all' ? null : ar.codes).filter((m) => m.dir === 'better');
    if (recent.length) out.push({ tone: 'good', sym: 'down', title: 'Learn from ' + recent.slice(-3).reverse().map((m) => name(m.code)).join(', '),
      text: 'The share in crisis fell by more than ' + TR.MOVE_POINTS + ' points since ' + recentFrom + ' in ' + recent.length + (recent.length === 1 ? ' state' : ' states') + '. Find out what worked before scaling it: which programmes ran, and whether the harvest or security improved.',
      href: '#interventions?area=' + D.byCode[recent[recent.length - 1].code].short, link: 'See programmes in ' + name(recent[recent.length - 1].code) });
    // 4. Does the harvest still bring relief? (same states, lean then after-harvest share in the same year)
    const rec = same.length ? TR.years(T, 'post').filter((y) => y >= String(from) && y <= String(to)).map((y) => TR.recovery(T, y, same)).filter(Boolean) : [];
    if (rec.length >= 3) {
      const first = rec[0], last = rec[rec.length - 1];
      if (last.ratio - first.ratio > 0.15) out.push({ tone: 'warn', sym: 'clock', title: 'Harvests bring less relief than they did',
        text: 'After the ' + first.year + ' harvest the share in crisis fell to ' + Math.round(first.ratio * 100) + '% of its lean-season level; after the ' + last.year + ' harvest only to ' + Math.round(last.ratio * 100) + '%. Hunger is lasting through the year, so look at stocks, post-harvest prices and access to markets, not just the lean season.',
        href: '#commodities?sort=cover', link: 'Compare months of cover' });
    }
    // 5. Prices (Borno and Yobe only).
    const P = TR.priceSeries(T, PRICE_STATES, TR.STAPLES, 2017, 2026).filter((p) => p.value);
    if (P.length > 2 && (ar.kind === 'all' || ar.codes.some((c) => PRICE_STATES.indexOf(c) >= 0))) {
      const peak = P.reduce((a, b) => (b.value > a.value ? b : a)), low = P.reduce((a, b) => (b.value < a.value ? b : a));
      const fuel = TR.priceSeries(T, PRICE_STATES, ['petrol'], 2017, 2026).filter((p) => p.value);
      out.push({ tone: 'warn', sym: 'up', title: 'Watch prices: staples cost ' + (peak.value / low.value).toFixed(1) + ' times more at the ' + peak.year + ' peak than in ' + low.year,
        text: 'In Borno and Yobe markets, staples averaged N' + A.fmt(Math.round(low.value)) + ' a kg in ' + low.year + ' and N' + A.fmt(Math.round(peak.value)) + ' in ' + peak.year + '. Petrol went from N' + A.fmt(Math.round(fuel[0].value)) + ' a litre in ' + fuel[0].year + ' to N' + A.fmt(Math.round(fuel[fuel.length - 1].value)) + ' in ' + fuel[fuel.length - 1].year + ', which raises transport and milling costs. Prices moving with need does not prove one caused the other.',
        href: '#prices?area=z-ne', link: 'Open prices in the North East' });
    }
    // 6. Blind spots.
    const never = D.states.states.filter((s) => (ar.kind === 'all' || ar.codes.indexOf(s.code) >= 0) && !TR.years(T, season).some((y) => T[S.key][y][s.code]));
    if (never.length) out.push({ tone: 'info', sym: 'minus', title: never.length + (never.length === 1 ? ' state has' : ' states have') + ' never been analysed',
      text: never.map((s) => s.name).join(', ') + '. Need there is unknown, not zero. Ask for them to be included in the next Cadre Harmonisé cycle.',
      href: '#data', link: 'See data health' });
    return out;
  }

  /* ---------- page ---------- */
  function render(el, ctx) {
    const D = A.D, T = D.trajectory, q = ctx.route.query, F = A.filters;
    A.compute();
    const season = q.get('season') === 'post' ? 'post' : 'lean';
    const measure = q.get('measure') === 'people' ? 'people' : 'share';
    const ys = TR.years(T, season), to = ys[ys.length - 1];
    const fromOpts = ys.filter((y) => y >= '2017' && y < to);
    const from = fromOpts.indexOf(q.get('from')) >= 0 ? q.get('from') : fromOpts[0];
    const ar = F.area(), codes = ar.kind === 'all' ? null : ar.codes;
    const S = TR.SEASONS[season];
    const same = TR.sameStates(T, season, from, to, codes);
    const sameNat = TR.sameStates(T, season, from, to, null);
    const dec = TR.decompose(T, season, from, to, codes);
    const ms = TR.movers(T, season, from, to, codes);
    const all = TR.series(T, season, { codes }), sameS = same.length ? TR.series(T, season, { list: same, from }) : [];
    const natSame = codes ? TR.series(T, season, { list: sameNat, from }) : [];
    const v = (p) => (measure === 'share' ? p.share : p.people);
    const fmt = measure === 'share' ? (x, axis) => (axis ? Math.round(x) + '%' : pct1(x)) : (x) => A.fmt(x);
    const end = all[all.length - 1], start = all.find((p) => String(p.year) === from);
    const worse = ms.filter((m) => m.dir === 'worse'), better = ms.filter((m) => m.dir === 'better');
    const where = F.areaPhrase(ar);
    const cfg = { items: [F.areaItem(),
      { key: 'season', label: 'Season', icon: 'calendar', options: [['', 'Lean season'], ['post', 'After harvest']], value: season === 'post' ? 'post' : '' },
      { key: 'measure', label: 'Measure', icon: 'level', options: [['', 'Share in crisis'], ['people', 'People in crisis']], value: measure === 'people' ? 'people' : '' },
      { key: 'from', label: 'Compare from', icon: 'filter', options: fromOpts.map((y) => [y === fromOpts[0] ? '' : y, 'From ' + y]), value: from === fromOpts[0] ? '' : from }],
      note: 'Lean season is June to August, after harvest September to December. Cadre Harmonisé coverage grew from 8 states in 2016 to 28 in 2026, so like-for-like lines use the same states every year.' };

    const d = dec.shareEnd - dec.shareStart;
    const firstYear = (all.find((p) => p.people !== null) || {}).year;
    const lede = !end || end.people === null ? A.esc(ar.label) + ' has not been analysed by the Cadre Harmonisé, so there is no trend to show.'
      : !same.length ? (ar.kind === 'zone' ? 'The ' : '') + A.esc(ar.label) + ' was first analysed in ' + firstYear + ', so it cannot be compared with ' + from + '. In ' + to + ', ' + mil(end.people) + ' people there (' + pct1(end.share) + ') were in crisis or worse in the ' + S.short + '.' + (firstYear < +to ? ' Compare from ' + firstYear + ' to see its trend.' : '')
      : 'In ' + (same.length === 1 ? A.esc(ar.label) : 'the ' + same.length + ' states ' + (codes ? 'here ' : '') + 'analysed every year since ' + from) + ', the share of people in crisis or worse in the ' + S.short + ' went from ' + pct1(dec.shareStart) + ' to ' + pct1(dec.shareEnd) + (same.length === 1 ? ' between ' + from + ' and ' + to : '') + '. ' +
        (Math.abs(d) <= TR.MOVE_POINTS ? 'That is little real change. ' : d > 0 ? 'Food security is getting worse' + (same.length === 1 ? '. ' : ', and it is not just wider coverage. ') : 'Food security has improved. ') +
        (dec.coverage > 0 && start && start.people ? 'Of the rise from ' + mil(dec.start) + ' to ' + mil(dec.end) + ' people ' + where + ', ' + mil(dec.coverage) + ' comes from analysing more states.' : '');

    const series = [];
    if (same.length) series.push({ name: same.length === 1 ? ar.label : 'Same ' + same.length + ' states', points: sameS.map((p) => ({ year: p.year, v: v(p) })), color: 'var(--gold-bright)', width: 2.6 });
    if (same.length !== 1) series.push({ name: 'All states analysed', points: all.map((p) => ({ year: p.year, v: v(p) })), color: 'var(--ink-2)', width: 1.4 });
    if (codes && measure === 'share') series.push({ name: 'Nigeria, same ' + sameNat.length, points: natSame.map((p) => ({ year: p.year, v: p.share })), color: 'var(--muted)', dash: true });
    const counts = Object.fromEntries(all.map((p) => [p.year, p.states]));
    const chartYears = all.map((p) => p.year);

    // Prices against need, Borno and Yobe, indexed to the first year with both.
    const pFrom = Math.max(2017, +from), pTo = 2026;
    const staple = TR.priceSeries(T, PRICE_STATES, TR.STAPLES, pFrom, pTo), fuel = TR.priceSeries(T, PRICE_STATES, ['petrol'], pFrom, pTo);
    const need = [];
    for (let y = pFrom; y <= pTo; y++) { const t = TR.total(T, season, y, PRICE_STATES); need.push({ year: y, value: t.states ? t.share : null }); }
    const idx = (xs) => { const b = xs.find((p) => p.value); return xs.map((p) => ({ year: p.year, v: p.value && b ? (p.value / b.value) * 100 : null })); };
    const showPrices = ar.kind === 'all' || ar.codes.some((c) => PRICE_STATES.indexOf(c) >= 0);

    // Does the harvest still help? Share after harvest as a share of the lean-season share, same states.
    const recList = sameNat.length && !codes ? sameNat : same;
    const rec = TR.years(T, 'post').filter((y) => y >= from).map((y) => TR.recovery(T, y, recList)).filter(Boolean);

    const sug = suggestions(D, T, { ar, season, from, to, dec, ms, same });
    const kpi = (lab, val, sub, tag) => '<div class="kpi"><span class="kpi-l">' + lab + (tag || '') + '</span><b class="kpi-v">' + val + '</b><span class="kpi-s">' + sub + '</span></div>';

    el.innerHTML =
      '<header class="page-top"><div class="page-head"><h1>Trends over time</h1><p class="so-what">' + lede + '</p></div>' +
        '<div class="page-actions">' + (ar.kind === 'state' ? '<a class="btn btn-primary" href="#state/' + ar.id + '">Open ' + A.esc(ar.label) + '\'s profile</a>' : !same.length && firstYear && firstYear < +to ? '<a class="btn btn-primary" href="#trends?area=' + ar.id + '&from=' + firstYear + (season === 'post' ? '&season=post' : '') + '">Compare from ' + firstYear + '</a>' : worse.length ? '<a class="btn btn-primary" href="#state/' + D.byCode[worse[0].code].short + '">Open ' + A.esc(D.byCode[worse[0].code].name) + ', the biggest rise</a>' : '') + '<a class="btn" href="#briefings">Read this week\'s briefing</a></div></header>' +
      F.bar(cfg) +
      '<section class="glass kpis" aria-label="Key figures">' +
        kpi('Share in crisis, same states', same.length ? pct1(dec.shareEnd) : '–', same.length ? A.status(A.signed(d, ' points', 1) + ' since ' + from, d > TR.MOVE_POINTS ? 'bad' : d < -TR.MOVE_POINTS ? 'good' : 'info', d > 0 ? 'up' : 'down') : 'Not analysed in every year', ' ' + A.label('derived')) +
        kpi('People in crisis or worse, ' + to, end && end.people !== null ? mil(end.people) : '–', start && end && end.people !== null ? A.esc((end.people >= start.people ? '+' : '−') + mil(Math.abs(end.people - start.people)) + ' since ' + from) : '', ' ' + A.label('sourced')) +
        kpi('Rise from wider coverage', dec.coverage > 0 ? mil(dec.coverage) : 'None', A.esc((dec.added.length ? dec.added.length + ' more states analysed than in ' + from : 'Same states in both years')), ' ' + A.label('derived')) +
        kpi('States worse, better', worse.length + '<small> worse</small> ' + better.length + '<small> better</small>', A.esc('of ' + ms.length + ' analysed in both years, by more than ' + TR.MOVE_POINTS + ' points'), ' ' + A.label('derived')) +
      '</section>' +
      '<div class="tr-grid"><div class="tr-col">' +
        '<section class="glass panel tr-o1" aria-labelledby="tc-h"><div class="panel-head"><div><h2 id="tc-h">Is it getting better?</h2><p>' + (measure === 'share' ? 'Share of people analysed who are in phase 3 or worse' : 'People in phase 3 or worse') + ', ' + A.esc(S.label.charAt(0).toLowerCase() + S.label.slice(1)) + ', ' + A.esc(where) + '</p></div>' + A.label('sourced', 'Cadre Harmonisé, March and October analyses') + '</div>' +
          yearChart({ years: chartYears, series, fmt, counts, mark: +from, label: (measure === 'share' ? 'Share' : 'Number') + ' of people in crisis or worse ' + where + ', ' + chartYears[0] + ' to ' + to + '. ' + A.esc(lede.replace(/<[^>]+>/g, '')) }) +
          '<p class="small muted">The gold line follows the same states every year, so it shows real change. The darker line adds every state analysed that year. The dotted line marks ' + from + '. The row under the years counts the states analysed.</p>' +
          '<details class="tr-table"><summary>See the figures</summary><div class="table-wrap"><table class="table"><thead><tr><th scope="col">Year</th><th scope="col" class="r">States analysed</th><th scope="col" class="r">People in crisis or worse</th><th scope="col" class="r">Share</th>' + (same.length ? '<th scope="col" class="r">Same ' + same.length + ', share</th>' : '') + '</tr></thead><tbody>' +
            all.map((p) => { const sp = sameS.find((x) => x.year === p.year); return '<tr><th scope="row">' + p.year + '</th><td class="r num">' + (p.states || '–') + '</td><td class="r num">' + (p.people === null ? '–' : A.fmt(p.people, { compact: false })) + '</td><td class="r num">' + pct1(p.share) + '</td>' + (same.length ? '<td class="r num">' + (sp ? pct1(sp.share) : '–') + '</td>' : '') + '</tr>'; }).join('') +
          '</tbody></table></div></details></section>' +
        '<section class="glass panel tr-o4" aria-labelledby="sl-h"><div class="panel-head"><div><h2 id="sl-h">States compared</h2><p>Share in crisis in ' + from + ' and ' + to + '. Red rose by more than ' + TR.MOVE_POINTS + ' points, green fell. Select a state for its profile.</p></div>' + A.label('sourced') + '</div>' + slope(D, ms, from, to) + '</section>' +
        (showPrices ? '<section class="glass panel tr-o5" aria-labelledby="tp-h"><div class="panel-head"><div><h2 id="tp-h">Prices and need in Borno and Yobe</h2><p>Each line indexed to ' + pFrom + ' = 100. Staples are sorghum, millet, local rice and maize flour, per kg. Nominal prices.</p></div>' + A.label('sourced', 'WFP market prices and Cadre Harmonisé') + '</div>' +
          yearChart({ years: Array.from({ length: pTo - pFrom + 1 }, (_, i) => pFrom + i), height: 230, fmt: (x) => String(Math.round(x)),
            series: [{ name: 'Staple prices', points: idx(staple), color: 'var(--gold-bright)', width: 2.4 }, { name: 'Petrol', points: idx(fuel), color: 'var(--ink-2)', width: 1.4 }, { name: 'Share in crisis', points: idx(need), color: 'var(--bad)', width: 1.6, dash: true }],
            label: 'Staple prices, petrol and the share of people in crisis in Borno and Yobe, indexed to ' + pFrom + ' = 100.' }) +
          '<p class="small muted">WFP has monitored Borno and Yobe markets without a break since 2017; other states have no long series. Petrol had no WFP quote in 2024. Lines moving together is a reason to look closer, not proof of cause.</p></section>'
          : '<section class="glass panel tr-o5"><div class="panel-head"><div><h2>Prices over time</h2><p>WFP has a long price series only for Borno and Yobe.</p></div></div><p class="small muted">Choose all of Nigeria or the North East to compare prices with need. <a href="#prices">Open this year\'s prices</a></p></section>') +
      '</div><div class="tr-col">' +
        '<section class="glass panel tr-o2" aria-labelledby="wl-h"><div class="panel-head"><div><h2 id="wl-h">Where to look next</h2><p>Suggestions from fixed rules on the figures on this page</p></div>' + A.label('derived') + '</div>' +
          (sug.length ? '<ol class="tr-sug">' + sug.map((x) => '<li><p class="tr-sug-t">' + A.status(x.title, x.tone, x.sym) + '</p><p>' + A.esc(x.text) + '</p><a href="' + x.href + '">' + A.esc(x.link) + '</a></li>').join('') + '</ol>' : '<p class="small muted">Nothing stands out for this choice.</p>') +
        '</section>' +
        '<section class="glass panel tr-o3" aria-labelledby="ts-h"><div class="panel-head"><div><h2 id="ts-h">What moved the number</h2><p>People in crisis or worse ' + A.esc(where) + ', ' + from + ' to ' + to + ', split three ways</p></div>' + A.label('derived') + '</div>' +
          split(dec, ar) +
          '<p class="small muted">More states analysed is a change in what is measured, not in hunger. Population growth would raise the number even at the same share. Only the last part is a real change in how many people are in crisis.</p></section>' +
        '<section class="glass panel tr-o6" aria-labelledby="rc-h"><div class="panel-head"><div><h2 id="rc-h">Does the harvest still help?</h2><p>Share in crisis after the harvest as a percentage of the lean-season share, same year' + (recList.length ? ', same ' + recList.length + ' states' : '') + '</p></div>' + A.label('derived') + '</div>' +
          (rec.length ? '<ol class="tr-rec">' + rec.map((r) => '<li><span class="num">' + r.year + '</span><span class="tr-rec-bar"><span style="width:' + Math.min(100, r.ratio * 100 / 1.3).toFixed(1) + '%" class="' + (r.ratio > 1 ? 'over' : '') + '"></span><i style="left:' + (100 / 1.3).toFixed(1) + '%"></i></span><span class="num small">' + Math.round(r.ratio * 100) + '%</span></li>').join('') + '</ol>' +
            '<p class="small muted">Shorter is better: the harvest cut the share in crisis by more. The line marks 100%, no relief at all.' + (rec.some((r) => r.ratio > 1) ? ' In ' + rec.filter((r) => r.ratio > 1).map((r) => r.year).join(' and ') + ' the after-harvest share was higher than the lean season.' : '') + '</p>' : '<p class="small muted">Not enough analyses for this area.</p>') +
        '</section>' +
      '</div></div>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data. Need figures are real Cadre Harmonisé results (HDX, CC BY) and prices are WFP market prices (HDX, CC BY-IGO); the splits and suggestions are Granary\'s own rules. <a href="#sources">All sources</a></p>';

    F.bind(el, cfg);
  }

  A.register('trends', { render });
})(window);
