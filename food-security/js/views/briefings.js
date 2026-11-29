/*
 * Briefings (#briefings?type=national|state&state=KN). A weekly national briefing and a briefing for each
 * state, generated from templates and the data: situation, key changes, risks, decisions needed and actions
 * taken. Each briefing is built once as a small document model, then rendered both as the on-screen paper
 * and as a Word file (docx 9.15.0, loaded on demand) with the chart and the map of the week as images.
 * A briefing is a snapshot: it does not change while you read it. "Regenerate" rebuilds it from the latest
 * data, and "Mark as reviewed" records who checked it on this device.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore, R = root.GranaryRisk, AL = root.GranaryAlerts;
  const DOCX_URL = 'https://cdn.jsdelivr.net/npm/docx@9.15.0/dist/index.iife.js';
  const COMP = [['need', 'People in crisis'], ['availability', 'Local supply'], ['access', 'Food prices'], ['utilisation', 'Child malnutrition'], ['stability', 'Insecurity, floods and weather']];
  const INK = '#1E2328', MUTED = '#6B6F75', HAIR = '#E4E1DA', GOLD = '#C8962E', FONT = 'Arial, Helvetica, sans-serif';
  let map = null, snap = null;

  const cropName = (id) => C.cropById[id].name.toLowerCase();
  const list = (xs) => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
  const reviews = () => { try { return JSON.parse(A.pref('briefReviews') || '{}'); } catch (e) { return {}; } };
  const simTime = () => (A.feed.log[0] ? A.watTime(A.feed.log[0].time) : '07:00');

  /* ---------- charts and map as print-coloured SVG (also used for the Word images) ---------- */
  function barsSvg(rows, opts) {
    const W = 600, rowH = 24, pad = { l: 200, r: 70, t: 6, b: 6 }, H = pad.t + pad.b + rows.length * rowH;
    const max = opts.max || Math.max(...rows.map((r) => r.v)) || 1, X = (v) => pad.l + (v / max) * (W - pad.l - pad.r);
    let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' + A.esc(opts.label) + '" font-family="' + FONT + '">';
    rows.forEach((r, i) => {
      const y = pad.t + i * rowH;
      s += '<text x="' + (pad.l - 8) + '" y="' + (y + 16) + '" text-anchor="end" font-size="12" fill="' + INK + '">' + A.esc(r.name) + '</text>' +
        '<rect x="' + pad.l + '" y="' + (y + 5) + '" width="' + Math.max(1, X(r.v) - pad.l).toFixed(1) + '" height="14" rx="2" fill="' + (r.color || GOLD) + '"/>' +
        '<text x="' + (X(r.v) + 6).toFixed(1) + '" y="' + (y + 16) + '" font-size="11.5" fill="' + MUTED + '">' + A.esc(r.text) + '</text>';
    });
    return { svg: s + '</svg>', w: W, h: H };
  }

  function mapSvg(D, d, focus) {
    if (!map) return null;
    const live = map.svg || document.querySelector('#br-hidden-map svg');
    if (!live) return null;
    const vb = live.getAttribute('viewBox').split(' ').map(Number), W = vb[2], H = vb[3], f = W / 380, LH = Math.round(34 * f);
    const PAL = root.GranaryMap.PAL.risk;
    const color = (c) => PAL[d.risk.states[c].score >= 65 ? 3 : d.risk.states[c].score >= 45 ? 2 : d.risk.states[c].score >= 25 ? 1 : 0];
    let s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + (H + LH) + '" width="' + W + '" height="' + (H + LH) + '" role="img" aria-label="Map of the food security risk index by state' + (focus ? ', with ' + A.esc(D.byCode[focus].name) + ' outlined' : '') + '." font-family="' + FONT + '">';
    s += '<rect width="' + W + '" height="' + (H + LH) + '" fill="#FFFFFF"/>';
    live.querySelectorAll('.map-state').forEach((p) => {
      const c = p.dataset.code;
      s += '<path d="' + p.getAttribute('d') + '" fill="' + color(c) + '" stroke="#FFFFFF" stroke-width="' + (0.8 * f).toFixed(2) + '"' + (focus && c !== focus ? ' fill-opacity="0.45"' : '') + '/>';
    });
    if (focus) { const p = live.querySelector('.map-state[data-code="' + focus + '"]'); if (p) s += '<path d="' + p.getAttribute('d') + '" fill="none" stroke="' + INK + '" stroke-width="' + (2.2 * f).toFixed(1) + '"/>'; }
    // Name the severe states (and the focus state) on the map.
    const named = Object.entries(d.risk.states).filter(([c, r]) => r.band.id === 'severe' || c === focus).map(([c]) => c);
    named.forEach((c) => {
      const p = live.querySelector('.map-state[data-code="' + c + '"]'); if (!p) return;
      const b = p.getBBox(), x = b.x + b.width / 2, y = b.y + b.height / 2 + 4 * f;
      s += '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="middle" font-size="' + (11 * f).toFixed(1) + '" font-weight="700" fill="' + INK + '" stroke="#FFFFFF" stroke-width="' + (3 * f).toFixed(1) + '" paint-order="stroke">' + A.esc(D.byCode[c].name) + '</text>';
    });
    [['Low risk', PAL[0]], ['Moderate', PAL[1]], ['High', PAL[2]], ['Severe', PAL[3]]].forEach(([t, col], i) => {
      const x = 10 * f + [0, 80, 165, 222][i] * f;
      s += '<rect x="' + x.toFixed(1) + '" y="' + (H + 10 * f).toFixed(1) + '" width="' + (13 * f).toFixed(1) + '" height="' + (13 * f).toFixed(1) + '" rx="' + (2 * f).toFixed(1) + '" fill="' + col + '"/><text x="' + (x + 19 * f).toFixed(1) + '" y="' + (H + 21 * f).toFixed(1) + '" font-size="' + (12 * f).toFixed(1) + '" fill="' + INK + '">' + t + '</text>';
    });
    return { svg: s + '</svg>', w: W, h: H + 34 };
  }

  /* ---------- the document model ---------- */
  function openAlerts(D) {
    let saved; try { saved = JSON.parse(A.pref('alertThresholds') || 'null') || undefined; } catch (e) { saved = undefined; }
    let st; try { st = JSON.parse(A.pref('alertStatus') || '{}'); } catch (e) { st = {}; }
    return { all: AL.merge(AL.standing(D, saved), A.feed.sim.state.alerts, st), statuses: st };
  }

  function actionsTaken(D, alerts, filter) {
    const done = alerts.all.filter((a) => alerts.statuses[a.id] && alerts.statuses[a.id].status !== 'new' && (!filter || filter(a)));
    return done.slice(0, 6).map((a) => { const s = alerts.statuses[a.id]; return a.title + ': ' + (s.status === 'resolved' ? 'resolved' : 'action under way') + ' (' + s.by + ', ' + s.at + ').'; });
  }

  function national(D, d) {
    const O = A.overview, t = O.chTotals(D), ch = D.ch.periods.projected_jun_aug_2026.states, name = (c) => D.byCode[c].name;
    const bands = { severe: [], high: [] };
    Object.entries(d.risk.states).forEach(([c, r]) => { if (bands[r.band.id]) bands[r.band.id].push(c); });
    const comp = A.feed.sim.completeness(), all = comp.reporters, rec = C.sum(all.map((r) => r.received)), due = C.sum(all.map((r) => r.due));
    const afford = C.sum(D.states.states.map((s) => R.basket(D, s.code).affordability)) / D.states.states.length;
    const maize = d.balance.maize.national;
    const alerts = openAlerts(D), open = alerts.all.filter((a) => (alerts.statuses[a.id] || {}).status !== 'resolved');
    const raisedToday = A.feed.sim.state.alerts.length;
    // Prices this week: average weekly change across states, and the biggest single rise.
    const P = A.feed.sim.state;
    const moves = [];
    Object.keys(P.prices).forEach((c) => Object.keys(P.prices[c]).forEach((k) => { if (P.lastWeek[c][k]) moves.push({ c, k, ch: (P.prices[c][k] / P.lastWeek[c][k] - 1) * 100 }); }));
    const avgMove = moves.length ? C.sum(moves.map((m) => m.ch)) / moves.length : 0, top = moves.slice().sort((a, b) => b.ch - a.ch)[0];
    const late = D.states.states.filter((s) => D.season.states[s.code].onset - D.season.states[s.code].normalOnset > 10).map((s) => s.name);
    const assist = D.interventions.interventions.filter((i) => i.type === 'assistance'), aP = C.sum(assist.map((i) => i.planned)), aD = C.sum(assist.map((i) => i.delivered));
    const delayedSevere = D.interventions.interventions.filter((i) => i.status !== 'On track' && bands.severe.includes(i.state));
    const topStates = Object.keys(ch).sort((a, b) => ch[b].phase35 - ch[a].phase35).slice(0, 8);
    const chart = barsSvg(topStates.map((c) => ({ name: name(c), v: ch[c].phase35, text: A.fmt(ch[c].phase35), color: ch[c].phase5 > 0 ? '#8A2B17' : GOLD })),
      { label: 'People projected in phase 3 or worse, June to August 2026, in the eight most affected states' });
    const actions = actionsTaken(D, alerts);
    return {
      key: 'national', file: 'granary-national-briefing-15-june-2026',
      title: 'Weekly food security briefing',
      meta: 'Week of 15 June 2026 · For the Presidency and national coordination · Generated at ' + simTime() + ' WAT from Granary data',
      sections: [
        { h: 'Situation', paras: [O.soWhat(D, d, t)], table: { head: ['Measure', 'This week', 'Data'], rows: [
          ['People in phase 3 or worse, June to August', A.fmt(t.now), 'Sourced'],
          ['States with people in phase 5', t.p5states.length ? list(t.p5states.map((s) => name(s.code))) : 'None', 'Sourced'],
          ['States at severe or high risk', bands.severe.length + ' severe, ' + bands.high.length + ' high', 'Derived'],
          ['National maize stock cover', A.fmt(maize.monthsOfCover, { dp: 1 }) + ' months', 'Derived'],
          ['Food basket cost as a share of the minimum wage', Math.round(afford * 100) + '% on average', 'Partly sample'],
          ['Returns received from reporters', Math.round((rec / due) * 100) + '%', 'Simulated'],
        ] } },
        { h: 'Map of the week', image: 'map', caption: 'Food security risk index by state. Severe states are named. Shading follows the bands on the risk page.' },
        { h: 'Key changes', bullets: [
          'The latest Cadre Harmonisé projection has ' + A.fmt(Math.abs(t.change)) + (t.change >= 0 ? ' more' : ' fewer') + ' people in phase 3 or worse than the October projection.',
          'Staple prices moved ' + (avgMove >= 0 ? 'up ' : 'down ') + Math.abs(avgMove).toFixed(1) + '% on average this week' + (top && top.ch > 0 ? ', most in ' + name(top.c) + ' (' + cropName(top.k) + ', up ' + top.ch.toFixed(1) + '%)' : '') + '. Simulated feed.',
          raisedToday + ' new ' + (raisedToday === 1 ? 'alert was' : 'alerts were') + ' raised today, and ' + open.length + ' alerts are open in all.',
          late.length ? 'Rains are forecast more than 10 days late in ' + list(late) + '. Illustrative season data.' : 'No state has rains forecast more than 10 days late.',
        ] },
        { h: 'Risks', paras: ['The five states at most risk this week:'], bullets: O.attention(D, d).map((a) => name(a.code) + ', ' + a.r.band.label.toLowerCase() + ' risk (' + Math.round(a.r.score) + '): ' + a.why.replace(/ · /g, ', ') + '.'),
          image: 'chart', chart, caption: 'People projected in phase 3 or worse, June to August 2026. Dark bars: states with people in phase 5. Source: Cadre Harmonisé, March 2026.' },
        { h: 'Decisions needed', numbered: O.decisions(D, d, 'presidency').map((x) => x.title + '. ' + x.evidence + ' Options: ' + x.options.join('; ') + '.') },
        { h: 'Actions taken', bullets: [
          'Food assistance has reached ' + Math.round((aD / aP) * 100) + '% of the people planned this lean season (' + A.fmt(aD) + ' of ' + A.fmt(aP) + '). Sample programme data.',
          delayedSevere.length ? delayedSevere.length + ' programmes in severe-risk states are delayed or at risk.' : 'No programmes in severe-risk states are behind.',
        ].concat(actions.length ? actions : ['No alert actions have been recorded in Granary yet this week.']) },
        { h: 'About the data', paras: ['Need figures are the Cadre Harmonisé (March 2026). Production is NAERLS 2024 and FAOSTAT. Prices are WFP where it monitors markets and labelled sample data elsewhere. Floods, conflict, season dates and programmes are sample data. Live figures come from a simulated feed. Granary is a portfolio prototype, not a government system.'] },
      ],
      images: { map: () => mapSvg(D, d, null), chart: () => chart },
    };
  }

  function stateBrief(D, d, code) {
    const st = D.byCode[code], r = d.risk.states[code], ch = D.ch.periods.projected_jun_aug_2026.states[code];
    const bk = R.basket(D, code), plan = root.GranaryPlanting.advise(D, code, { balance: d.balance, asOf: C.SCENARIO.dayOfYear });
    const office = A.feed.sim.completeness().reporters.find((x) => x.id === 'office-' + code);
    const alerts = openAlerts(D), here = alerts.all.filter((a) => (a.states || []).includes(code) && (alerts.statuses[a.id] || {}).status !== 'resolved');
    const progs = D.interventions.interventions.filter((i) => i.state === code);
    const se = plan.season, late = se.onset - se.normalOnset;
    const chart = barsSvg(COMP.map(([k, n]) => { const c = r.components[k]; return { name: n, v: c && c.score !== null ? c.score : 0, text: c && c.score !== null ? String(Math.round(c.score)) : 'No data', color: c && c.score >= 65 ? '#8A2B17' : GOLD }; }),
      { max: 100, label: 'Risk score components for ' + st.name + ', each out of 100, higher is worse' });
    const top = COMP.filter(([k]) => r.components[k] && r.components[k].score !== null).sort((a, b) => r.components[b[0]].score - r.components[a[0]].score)[0];
    const actions = actionsTaken(D, alerts, (a) => (a.states || []).includes(code));
    const lead = st.name + ' is at ' + r.band.label.toLowerCase() + ' food security risk, with a score of ' + Math.round(r.score) + ' out of 100, driven most by ' + top[1].toLowerCase() + '. ' +
      (ch ? A.fmt(ch.phase35) + ' people are projected in phase 3 or worse from June to August' + (ch.phase5 > 0 ? ', including ' + A.fmt(ch.phase5) + ' in phase 5' : '') + '.' : 'The state was not covered by the March 2026 Cadre Harmonisé analysis, so its score leaves out the need component.');
    return {
      key: 'state-' + st.short, file: 'granary-state-briefing-' + st.name.toLowerCase().replace(/[^a-z]+/g, '-') + '-15-june-2026',
      title: 'State food security briefing: ' + (code === 'NG-FC' ? 'Federal Capital Territory' : st.name),
      meta: 'Week of 15 June 2026 · For the ' + (code === 'NG-FC' ? 'FCT Administration' : st.name + ' State government') + ' · Generated at ' + simTime() + ' WAT from Granary data',
      sections: [
        { h: 'Situation', paras: [lead], table: { head: ['Measure', 'This week', 'Data'], rows: [
          ['Risk index', Math.round(r.score) + ', ' + r.band.label + (r.partial ? ' (partial)' : ''), 'Derived'],
          ['People in phase 3 or worse, June to August', ch ? A.fmt(ch.phase35) : 'Not covered', ch ? 'Sourced' : 'No data'],
          ['Staple self-sufficiency', A.pct(r.components.availability.value), 'Derived'],
          ['Food basket cost as a share of the minimum wage', Math.round(bk.affordability * 100) + '%', bk.status === 'sourced' ? 'Derived' : 'Partly sample'],
          ['Rains start', se.onsetLabel + (Math.abs(late) <= 3 ? ', near normal' : ', ' + Math.abs(late) + ' days ' + (late > 0 ? 'late' : 'early')), 'Sample'],
          ['State office returns this week', office ? office.pct + '% received, ' + office.timeliness + '% on time' : 'None due', 'Simulated'],
        ] } },
        { h: 'Where ' + (code === 'NG-FC' ? 'the FCT' : st.name) + ' stands', image: 'map', caption: 'Food security risk index by state, with ' + st.name + ' outlined.' },
        { h: 'What drives the risk', image: 'chart', chart, caption: 'Each part of the risk index, out of 100. Higher is worse. Dark bars are 65 or above.' },
        { h: 'Risks and alerts', bullets: here.length ? here.slice(0, 5).map((a) => a.title + '. ' + (a.action || '')) : ['No open alerts for ' + st.name + ' this week.'] },
        { h: 'Planting this season', bullets: [
          plan.promote.length ? 'Promote ' + list(plan.promote.map((x) => cropName(x.crop))) + '.' : 'No crop meets the bar to promote this season.',
          plan.plant.filter((x) => !x.closed).length ? 'Also suitable to plant: ' + list(plan.plant.filter((x) => !x.closed).map((x) => cropName(x.crop))) + '.' : null,
          plan.avoid.length ? 'Avoid or delay ' + list(plan.avoid.map((x) => cropName(x.crop))) + '.' : 'No crop needs to be avoided.',
        ].filter(Boolean).concat(plan.notes) },
        { h: 'Programmes', table: { head: ['Programme', 'Delivered', 'Status'], rows: progs.map((i) => [i.programme, A.fmt(i.delivered) + ' of ' + A.fmt(i.planned) + ' ' + i.unit, i.status]) } },
        { h: 'Decisions needed', numbered: A.overview.decisions(D, d, 'state', code).map((x) => x.title + '. ' + x.evidence + ' Options: ' + x.options.join('; ') + '.') },
        { h: 'Actions taken', bullets: actions.length ? actions : ['No alert actions have been recorded for ' + st.name + ' yet this week.'] },
        { h: 'About the data', paras: ['Need figures are the Cadre Harmonisé (March 2026). Crops grown are NAERLS 2024. Season dates, floods, conflict and programmes are sample data. Live figures come from a simulated feed. Granary is a portfolio prototype, not a government system.'] },
      ],
      images: { map: () => mapSvg(D, d, code), chart: () => chart },
    };
  }

  /* ---------- on-screen paper ---------- */
  function paper(b) {
    const rv = reviews()[b.key];
    return '<article class="br-paper" aria-labelledby="br-title">' +
      '<p class="br-brand"><b>Granary</b> <span>Prototype with a fictional brand and sample data</span></p>' +
      '<h2 id="br-title">' + A.esc(b.title) + '</h2><p class="br-meta">' + A.esc(b.meta) + '</p>' +
      '<p class="br-review">' + (rv ? A.status('Reviewed by ' + rv.by + ' at ' + rv.at + ' WAT', 'good', 'check') : A.status('Draft, not yet reviewed', 'warn', 'clock')) + '</p>' +
      b.sections.map((s) => {
        let h = '<section><h3>' + A.esc(s.h) + '</h3>';
        (s.paras || []).forEach((p) => { h += '<p>' + A.esc(p) + '</p>'; });
        if (s.table) h += '<div class="table-wrap"><table><thead><tr>' + s.table.head.map((x) => '<th scope="col">' + A.esc(x) + '</th>').join('') + '</tr></thead><tbody>' + s.table.rows.map((r) => '<tr>' + r.map((x, i) => (i ? '<td>' : '<th scope="row">') + A.esc(x) + (i ? '</td>' : '</th>')).join('') + '</tr>').join('') + '</tbody></table></div>';
        if (s.bullets) h += '<ul>' + s.bullets.map((x) => '<li>' + A.esc(x) + '</li>').join('') + '</ul>';
        if (s.numbered) h += '<ol>' + s.numbered.map((x) => '<li>' + A.esc(x) + '</li>').join('') + '</ol>';
        if (s.image) { const img = b.images[s.image](); h += '<figure>' + (img ? img.svg : '') + '<figcaption>' + A.esc(s.caption) + '</figcaption></figure>'; }
        return h + '</section>';
      }).join('') + '</article>';
  }

  /* ---------- Word ---------- */
  function loadDocx() {
    if (root.docx) return Promise.resolve();
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = DOCX_URL; s.onload = () => (root.docx ? res() : rej(new Error('docx'))); s.onerror = rej; document.head.appendChild(s); });
  }
  async function toPng(img) {
    const url = URL.createObjectURL(new Blob([img.svg], { type: 'image/svg+xml' }));
    try {
      const el = new Image();
      await new Promise((res, rej) => { el.onload = res; el.onerror = rej; el.src = url; });
      const c = document.createElement('canvas'); c.width = img.w * 2; c.height = img.h * 2;
      const x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height); x.drawImage(el, 0, 0, c.width, c.height);
      const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      return new Uint8Array(await blob.arrayBuffer());
    } finally { URL.revokeObjectURL(url); }
  }
  async function wordDoc(b) {
    const X = root.docx;
    const { Document, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType, ImageRun, LevelFormat, AlignmentType } = X;
    const font = 'Calibri', rv = reviews()[b.key];
    const run = (text, o) => new TextRun(Object.assign({ text, font, size: 20 }, o || {}));
    const p = (text, o) => new Paragraph({ spacing: { after: 100 }, children: [run(text, o)] });
    const h = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 80 }, children: [run(text, { bold: true, size: 24, color: '1E2328' })] });
    const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, line = { style: BorderStyle.SINGLE, size: 4, color: 'D9D6CE' };
    const cell = (text, head) => new TableCell({ borders: { top: none, left: none, right: none, bottom: line }, shading: head ? { type: ShadingType.CLEAR, fill: 'F3F2EE', color: 'auto' } : undefined, margins: { top: 40, bottom: 40, left: 80, right: 80 }, children: [new Paragraph({ children: [run(text, { size: 18, bold: !!head })] })] });
    const children = [
      new Paragraph({ spacing: { after: 40 }, children: [run('Granary', { bold: true, color: '8A5D0A' }), run('  Prototype with a fictional brand and sample data', { size: 17, color: '6B6F75' })] }),
      new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { after: 60 }, children: [run(b.title, { bold: true, size: 34, color: '1E2328' })] }),
      p(b.meta, { size: 18, color: '6B6F75' }),
      p(rv ? 'Reviewed by ' + rv.by + ' at ' + rv.at + ' WAT.' : 'Draft, not yet reviewed.', { size: 18, italics: true, color: rv ? '1F6B45' : '8A5300' }),
    ];
    for (const s of b.sections) {
      children.push(h(s.h));
      (s.paras || []).forEach((x) => children.push(p(x)));
      if (s.table) children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ tableHeader: true, children: s.table.head.map((x) => cell(x, true)) })].concat(s.table.rows.map((r) => new TableRow({ children: r.map((x) => cell(x)) }))) }));
      (s.bullets || []).forEach((x) => children.push(new Paragraph({ bullet: { level: 0 }, spacing: { after: 40 }, children: [run(x, { size: 19 })] })));
      (s.numbered || []).forEach((x) => children.push(new Paragraph({ numbering: { reference: 'decisions', level: 0 }, spacing: { after: 60 }, children: [run(x, { size: 19 })] })));
      if (s.image) {
        const img = b.images[s.image]();
        if (img) {
          const wide = s.image === 'map' ? 330 : 480, high = Math.round((img.h / img.w) * wide);
          children.push(new Paragraph({ alignment: AlignmentType.LEFT, spacing: { before: 80, after: 40 }, children: [new ImageRun({ type: 'png', data: await toPng(img), transformation: { width: wide, height: high }, altText: { title: s.h, description: s.caption, name: s.image } })] }));
          children.push(p(s.caption, { size: 16, color: '6B6F75', italics: true }));
        }
      }
    }
    return new Document({
      creator: 'Granary prototype', title: b.title,
      numbering: { config: [{ reference: 'decisions', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START, style: { paragraph: { indent: { left: 360, hanging: 260 } } } }] }] },
      sections: [{ properties: { page: { margin: { top: 850, bottom: 850, left: 1000, right: 1000 } } }, children }],
    });
  }
  async function download(btn, b) {
    const label = btn.innerHTML, msg = btn.parentElement.querySelector('.br-msg');
    btn.disabled = true; btn.textContent = 'Preparing the Word file…'; msg.innerHTML = '';
    try {
      await loadDocx();
      const blob = await root.docx.Packer.toBlob(await wordDoc(b));
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob); link.download = b.file + '.docx';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
      msg.innerHTML = A.status('Downloaded ' + b.file + '.docx', 'good', 'check');
    } catch (e) {
      msg.innerHTML = A.status('Could not build the Word file. Check your connection and try again.', 'bad', 'alert');
    }
    btn.innerHTML = label; btn.disabled = false;
  }

  /* ---------- page ---------- */
  function render(el, ctx) {
    if (map) { map.destroy(); map = null; }
    const D = A.D, d = A.compute(), q = ctx.route.query;
    const type = q.get('type') === 'state' || q.get('state') ? 'state' : 'national';
    const code = type === 'state' ? (D.byCode['NG-' + (q.get('state') || '').toUpperCase()] ? 'NG-' + q.get('state').toUpperCase() : ctx.roleState) : null;
    const byName = D.states.states.slice().sort((a, b) => a.name.localeCompare(b.name));

    el.innerHTML =
      '<header class="page-head"><h1>Briefings</h1><p class="so-what">A two-page national briefing and a briefing for each state, written from this week\'s data. Read it here, mark it as reviewed, then download it as Word.</p>' +
        '<p class="proto-note">Prototype with a fictional brand and sample data. Generated text follows fixed templates, so every sentence traces back to a figure on another page.</p></header>' +
      '<div class="br-bar glass">' +
        '<div class="segmented" role="group" aria-label="Briefing"><button type="button" data-type="national" aria-pressed="' + (type === 'national') + '">National</button><button type="button" data-type="state" aria-pressed="' + (type === 'state') + '">State</button></div>' +
        (type === 'state' ? '<label class="sr-only" for="br-state">State</label><select class="select" id="br-state">' + byName.map((s) => '<option value="' + s.short + '"' + (s.code === code ? ' selected' : '') + '>' + A.esc(s.name) + '</option>').join('') + '</select>' : '') +
        '<span class="br-actions"><button class="btn" type="button" id="br-regen">Regenerate with the latest data</button><button class="btn" type="button" id="br-review"></button>' +
        '<button class="btn btn-primary" type="button" id="br-word"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10"/></svg>Download as Word</button><span class="br-msg small" role="status"></span></span>' +
      '</div>' +
      '<div id="br-doc"></div>' +
      '<div id="br-hidden-map" class="br-hidden" aria-hidden="true"></div>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data.</p>';

    // A hidden map supplies the state shapes for the map of the week.
    map = root.GranaryMap.create(el.querySelector('#br-hidden-map'), { layer: 'risk' });
    const build = () => { snap = type === 'state' ? stateBrief(D, A.compute(), code) : national(D, A.compute()); el.querySelector('#br-doc').innerHTML = paper(snap); paintReview(); };
    function paintReview() {
      const rv = reviews()[snap.key], b = el.querySelector('#br-review');
      b.textContent = rv ? 'Undo review' : 'Mark as reviewed';
      b.setAttribute('aria-pressed', String(!!rv));
    }
    build();

    const go = (changes, focusSel) => { A.setQuery(changes); render(el, Object.assign({}, ctx, { route: A.parse() })); const x = focusSel && el.querySelector(focusSel); if (x) x.focus(); };
    el.querySelectorAll('[data-type]').forEach((b) => b.addEventListener('click', () => go(b.dataset.type === 'state' ? { type: 'state', state: (code || ctx.roleState).slice(3) } : { type: null, state: null }, '[data-type="' + b.dataset.type + '"]')));
    const sel = el.querySelector('#br-state');
    if (sel) sel.addEventListener('change', () => go({ type: 'state', state: sel.value }, '#br-state'));
    el.querySelector('#br-regen').addEventListener('click', () => { build(); el.querySelector('.br-msg').innerHTML = A.status('Regenerated at ' + simTime() + ' WAT', 'good', 'check'); });
    el.querySelector('#br-review').addEventListener('click', () => {
      const all = reviews();
      if (all[snap.key]) delete all[snap.key]; else all[snap.key] = { by: ctx.role.short, at: simTime() };
      A.pref('briefReviews', Object.keys(all).length ? JSON.stringify(all) : null);
      el.querySelector('#br-doc').innerHTML = paper(snap); paintReview();
    });
    el.querySelector('#br-word').addEventListener('click', (e) => download(e.currentTarget, snap));
    A.onLeave(() => { if (map) { map.destroy(); map = null; } });
  }

  A.register('briefings', { render });
})(window);
