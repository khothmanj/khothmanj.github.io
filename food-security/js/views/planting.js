/*
 * Planting advisory (#planting?state=KN). For one state: when the rains are forecast, each crop's planting
 * window against the scenario week, what to promote, plant, consider or avoid, the reasoning and sources,
 * and a Word advisory for state ministries and extension services. Built on GranaryPlanting.advise.
 * Guidance to support, not replace, agronomic advice. Season dates are illustrative sample data.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore;
  const DOCX_URL = 'https://cdn.jsdelivr.net/npm/docx@9.15.0/dist/index.iife.js';
  const TODAY = C.SCENARIO.dayOfYear;
  const GROUPS = [
    ['promote', 'Promote', 'Well suited here and short nationally. Back with seed, inputs and extension visits.'],
    ['plant', 'Plant', 'Well suited to this season.'],
    ['consider', 'Consider', 'Possible, with care over variety and timing.'],
    ['avoid', 'Avoid or delay', 'The season does not fit, or the crop is poorly suited here.'],
  ];
  const ADVICE_TONE = { promote: ['gold', 'up'], plant: ['good', 'check'], consider: ['', 'dot'], avoid: ['bad', 'minus'] };
  const RISK_TONE = { low: ['good', 'check'], moderate: ['warn', 'dot'], high: ['bad', 'alert'] };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const cropName = (id) => C.cropById[id].name;
  const stateTitle = (st) => (st.code === 'NG-FC' ? 'the Federal Capital Territory' : st.name + ' State');
  const list = (arr) => (arr.length < 2 ? arr.join('') : arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1]);

  // Where the scenario week sits in each crop's window.
  function timing(w) {
    if (!w.viable) return { id: 'none', text: 'No workable window', tone: 'bad', sym: 'minus' };
    if (TODAY < w.earliest) return { id: 'soon', text: 'Opens in ' + (w.earliest - TODAY) + ' days', tone: 'gold', sym: 'clock' };
    if (TODAY <= w.latest) return { id: 'open', text: 'Open, ' + (w.latest - TODAY) + ' days left', tone: 'good', sym: 'check' };
    return { id: 'closed', text: 'Closed for this season', tone: '', sym: 'minus' };
  }

  function summary(st, a) {
    const s = a.season, late = s.onset - s.normalOnset;
    const onset = 'Rains are forecast to start around ' + s.onsetLabel + (Math.abs(late) <= 3 ? ', close to normal' : ', ' + Math.abs(late) + ' days ' + (late > 0 ? 'later' : 'earlier') + ' than normal') + ', and end around ' + s.cessationLabel + '.';
    const go = a.crops.filter((r) => r.advice === 'promote' || r.advice === 'plant').filter((r) => timing(r.window).id !== 'closed');
    const soon = go.filter((r) => timing(r.window).id === 'soon');
    const open = go.filter((r) => timing(r.window).id === 'open');
    const names = (arr) => list(arr.slice(0, 4).map((r) => cropName(r.crop).toLowerCase()));
    let what;
    if (!go.length) what = 'No staple has a comfortable window left this season.';
    else if (!open.length) what = 'Plant ' + names(soon) + ' from ' + soon[0].window.from + ', once the rains are established.';
    else what = 'Planting is open now for ' + names(open) + (soon.length ? ', and from ' + soon[0].window.from + ' for ' + names(soon) : '') + '.';
    const avoid = a.avoid.length ? ' Avoid ' + list(a.avoid.slice(0, 3).map((r) => cropName(r.crop).toLowerCase())) + ' this season.' : '';
    return onset + ' ' + what + avoid;
  }

  /* ---------- planting window chart ---------- */
  function gantt(a) {
    const lo = 32, hi = 335, x = (d) => ((C.clamp(d, lo, hi) - lo) / (hi - lo)) * 100;
    const s = a.season;
    const ticks = [['Feb', 32], ['Mar', 60], ['Apr', 91], ['May', 121], ['Jun', 152], ['Jul', 182], ['Aug', 213], ['Sep', 244], ['Oct', 274], ['Nov', 305]];
    const bg = '<span class="pg-normal" style="left:' + x(s.normalOnset) + '%;width:' + (x(s.normalCessation) - x(s.normalOnset)) + '%"></span>' +
      '<span class="pg-season" style="left:' + x(s.onset) + '%;width:' + (x(s.cessation) - x(s.onset)) + '%"></span>' +
      '<span class="pg-now" style="left:' + x(TODAY) + '%"></span>';
    const rows = a.crops.map((r) => {
      const w = r.window, t = timing(w);
      const bar = w.viable
        ? '<span class="pg-bar ' + r.advice + '" style="left:' + x(w.earliest) + '%;width:' + Math.max(1, x(w.latest) - x(w.earliest)) + '%"></span>'
        : '';
      return '<li class="pg-row"><span class="pg-crop">' + A.esc(cropName(r.crop)) + '<span class="sr-only">: ' + (w.viable ? 'plant ' + w.from + ' to ' + w.to : 'no workable window') + '</span></span>' +
        '<span class="pg-track" aria-hidden="true">' + bg + bar + '</span>' +
        '<span class="pg-when">' + A.status(t.text, t.tone, t.sym) + '</span></li>';
    }).join('');
    return '<ol class="pg" aria-label="Planting windows by crop, February to November 2026">' + rows +
      '<li class="pg-row pg-axis" aria-hidden="true"><span></span><span class="pg-track">' + ticks.map(([n, d]) => '<span class="pg-tick" style="left:' + x(d) + '%">' + n + '</span>').join('') + '</span><span></span></li></ol>' +
      '<div class="sb-key small muted"><span><i class="k-promote"></i>Promote</span><span><i class="k-plant"></i>Plant</span><span><i class="k-consider"></i>Consider</span><span><i class="k-avoid"></i>Avoid or delay</span><span><i class="k-season"></i>Forecast rainy season</span><span><i class="k-normal"></i>Normal season</span><span><i class="k-now"></i>Scenario week, 15 June</span></div>';
  }

  /* ---------- advice cards ---------- */
  function groups(a) {
    return '<div class="pl-groups">' + GROUPS.map(([id, title, sub]) => {
      const rows = a.crops.filter((r) => r.advice === id);
      const [tone, sym] = ADVICE_TONE[id];
      return '<section class="glass panel pl-group" aria-labelledby="g-' + id + '"><div class="panel-head"><div><h2 id="g-' + id + '">' + A.status(title, tone, sym) + ' <span class="muted small">' + rows.length + '</span></h2><p>' + A.esc(sub) + '</p></div></div>' +
        (rows.length ? '<ul class="pl-crops">' + rows.map((r) => {
          const t = timing(r.window);
          return '<li><details><summary><b>' + A.esc(cropName(r.crop)) + '</b><span class="small muted">' + (r.window.viable ? A.esc(r.window.from + ' to ' + r.window.to) : '') + '</span><span class="small">' + A.status(t.text, t.tone, t.sym) + '</span></summary>' +
            '<p class="small muted">Suitability ' + r.suitability + ' out of 100' + (r.grownHere ? '' : '. Not grown here in the 2024 survey') + '.</p>' +
            '<ul class="pl-why">' + r.reasons.map((x) => '<li>' + A.esc(x) + '</li>').join('') + '</ul></details></li>';
        }).join('') + '</ul>' : '<p class="small muted">None this season.</p>') + '</section>';
    }).join('') + '</div>';
  }

  function seasonPanel(a) {
    const s = a.season, late = s.onset - s.normalOnset, shorter = s.normalLength - s.length;
    const fs = RISK_TONE[s.falseStartRisk], ds = RISK_TONE[s.dryspellRisk];
    return '<section class="glass panel" aria-labelledby="ss-h"><div class="panel-head"><div><h2 id="ss-h">The season</h2><p>Forecast for 2026</p></div>' + A.label('sample', 'Illustrative season dates, not the NiMet forecast') + '</div>' +
      '<dl class="kv"><dt>Rains start</dt><dd>' + A.esc(s.onsetLabel) + '</dd><dt>Could start between</dt><dd>' + A.esc(s.onsetRangeLabel.join(' and ')) + '</dd>' +
      '<dt>Against normal</dt><dd>' + (Math.abs(late) <= 3 ? A.status('Near normal', 'good', 'check') : A.status(Math.abs(late) + ' days ' + (late > 0 ? 'late' : 'early'), late > 10 ? 'warn' : '', late > 0 ? 'clock' : 'dot')) + '</dd>' +
      '<dt>Rains end</dt><dd>' + A.esc(s.cessationLabel) + '</dd><dt>Season length</dt><dd>' + s.length + ' days' + (Math.abs(shorter) > 3 ? ' <span class="muted">(' + (shorter > 0 ? shorter + ' shorter' : -shorter + ' longer') + ')</span>' : '') + '</dd>' +
      '<dt>False start risk</dt><dd>' + A.status(cap(s.falseStartRisk), fs[0], fs[1]) + '</dd><dt>Dry spell risk</dt><dd>' + A.status(cap(s.dryspellRisk), ds[0], ds[1]) + '</dd></dl>' +
      (a.notes.length ? '<ul class="pl-why" style="margin-top:10px">' + a.notes.map((n) => '<li>' + A.esc(n) + '</li>').join('') + '</ul>' : '') + '</section>';
  }

  function sourcesPanel() {
    const S = A.D.sourceById;
    const src = (id, what) => (S[id] ? '<li><a href="' + A.esc(S[id].url) + '" target="_blank" rel="noopener">' + A.esc(S[id].publisher + ', ' + S[id].title) + '</a><span class="small muted"> ' + A.esc(what) + '</span></li>' : '');
    return '<section class="glass panel" aria-labelledby="rs-h"><div class="panel-head"><div><h2 id="rs-h">How this advice is made</h2><p>Simple rules you can check</p></div>' + A.label('derived') + '</div>' +
      '<ol class="pl-steps small"><li><b>Planting window.</b> From a week after the rains are established (two weeks where false starts are common) to the last date a crop can still finish: the end of the rains, less the rain days early varieties need, plus about 10 days on stored soil moisture.</li>' +
      '<li><b>Suitability.</b> Season fit counts for half, how usual the crop is in the agro-ecological zone for 30%, and tolerance of the forecast dry spell risk for 20%.</li>' +
      '<li><b>Promote.</b> At most three well-suited crops the state already grows and Nigeria is short of (under 100% self-sufficient or under four months of cover).</li></ol>' +
      '<h3 class="sub-h">Sources</h3><ul class="plain">' + src('naerls-aps-2024', 'Which crops each state grows.') + src('faostat-fbs', 'National supply and use.') + src('nimet-scp-2026', 'The real season forecast. Not reproduced here, so season dates are sample.') + '</ul>' +
      '<p class="small" style="margin-top:10px"><a href="#method">Read the full method</a></p></section>';
  }

  // Every state at a glance, for national users.
  function allStates(D, bal) {
    const rows = D.states.states.slice().sort((x, y) => x.name.localeCompare(y.name)).map((s) => {
      const a = root.GranaryPlanting.advise(D, s.code, { balance: bal, asOf: TODAY }), se = a.season, late = se.onset - se.normalOnset;
      return '<tr><th scope="row"><a href="#planting?state=' + s.short + '">' + A.esc(s.name) + '</a></th><td>' + A.esc(se.onsetLabel) + '</td><td class="r num">' + (Math.abs(late) <= 3 ? 'Normal' : Math.abs(late) + (late > 0 ? ' late' : ' early')) + '</td><td class="r num">' + se.length + '</td><td>' + A.esc(a.promote.map((r) => cropName(r.crop)).join(', ') || '–') + '</td><td>' + A.esc(a.avoid.map((r) => cropName(r.crop)).join(', ') || '–') + '</td></tr>';
    }).join('');
    return '<details class="glass panel pl-all"><summary><b>All 37 states at a glance</b> <span class="small muted">Onset, season length, what to promote and avoid</span></summary>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">State</th><th scope="col">Rains start</th><th scope="col" class="r">Against normal, days</th><th scope="col" class="r">Season days</th><th scope="col">Promote</th><th scope="col">Avoid or delay</th></tr></thead><tbody>' + rows + '</tbody></table></div></details>';
  }

  /* ---------- Word advisory ---------- */
  function loadDocx() {
    if (root.docx) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = DOCX_URL; s.onload = () => (root.docx ? res() : rej(new Error('docx'))); s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  function wordDoc(st, a) {
    const X = root.docx;
    const { Document, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType } = X;
    const font = 'Calibri';
    const p = (text, o) => new Paragraph(Object.assign({ spacing: { after: 120 }, children: [new TextRun({ text, font, size: 21 })] }, o || {}));
    const h = (text, level) => new Paragraph({ heading: level || HeadingLevel.HEADING_2, spacing: { before: 240, after: 100 }, children: [new TextRun({ text, font, bold: true, color: '1E2328', size: level === HeadingLevel.HEADING_1 ? 36 : 26 })] });
    const bullet = (text) => new Paragraph({ bullet: { level: 0 }, spacing: { after: 60 }, children: [new TextRun({ text, font, size: 20 })] });
    const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, line = { style: BorderStyle.SINGLE, size: 4, color: 'D9D6CE' };
    const cell = (text, o) => new TableCell({ borders: { top: none, left: none, right: none, bottom: line }, shading: o && o.head ? { type: ShadingType.CLEAR, fill: 'F3F2EE', color: 'auto' } : undefined, margins: { top: 60, bottom: 60, left: 80, right: 80 }, children: [new Paragraph({ children: [new TextRun({ text, font, size: 19, bold: !!(o && o.head) })] })] });
    const table = (head, rows) => new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ tableHeader: true, children: head.map((t) => cell(t, { head: true })) })].concat(rows.map((r) => new TableRow({ children: r.map((t) => cell(t)) }))) });
    const s = a.season, late = s.onset - s.normalOnset;
    const crops = (id) => a.crops.filter((r) => r.advice === id);
    const cropRows = (arr) => arr.map((r) => [cropName(r.crop), r.window.viable ? r.window.from + ' to ' + r.window.to : 'No workable window', String(r.suitability), r.window.viable ? r.reasons.slice(1).join(' ') || 'A good fit for this season.' : r.reasons.join(' ')]);
    const children = [
      new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: 'Granary', font, bold: true, color: '8A5D0A', size: 20 }), new TextRun({ text: '  Prototype with a fictional brand and sample data', font, color: '6B6F75', size: 18 })] }),
      h('Planting advisory for ' + stateTitle(st), HeadingLevel.HEADING_1),
      p('Wet season 2026. Prepared for the scenario week of 15 June 2026 for state ministries of agriculture and extension services.', { children: [new TextRun({ text: 'Wet season 2026. Prepared for the scenario week of 15 June 2026 for state ministries of agriculture and extension services.', font, size: 20, color: '6B6F75' })] }),
      h('In brief'),
      p(summary(st, a)),
      h('The season'),
      table(['Measure', 'Forecast'], [
        ['Rains start', s.onsetLabel + ' (could be ' + s.onsetRangeLabel.join(' to ') + ')'],
        ['Against normal', Math.abs(late) <= 3 ? 'Near normal' : Math.abs(late) + ' days ' + (late > 0 ? 'late' : 'early')],
        ['Rains end', s.cessationLabel],
        ['Season length', s.length + ' days (normal ' + s.normalLength + ')'],
        ['False start risk', cap(s.falseStartRisk)],
        ['Dry spell risk', cap(s.dryspellRisk)],
      ]),
    ].concat(a.notes.length ? a.notes.map(bullet) : []);
    GROUPS.forEach(([id, title, sub]) => {
      const arr = crops(id);
      if (!arr.length) return;
      children.push(h(title), p(sub), table(['Crop', 'Planting window', 'Suitability', 'Why'], cropRows(arr)));
    });
    children.push(
      h('How this advice was made'),
      bullet('Planting window: from a week after the rains are established (two weeks where false starts are common) to the end of the rains, less the rain days early varieties need, plus about 10 days on stored soil moisture.'),
      bullet('Suitability out of 100: season fit 50%, how usual the crop is in the agro-ecological zone 30%, and dry spell tolerance 20%.'),
      bullet('Promote: at most three well-suited crops the state already grows and Nigeria is short of.'),
      h('Sources'),
      bullet('NAERLS Agricultural Performance Survey 2024: which crops the state grows.'),
      bullet('FAOSTAT food balance sheets 2024: national supply and use.'),
      bullet('Season dates are illustrative sample data. The real forecast is the NiMet 2026 Seasonal Climate Prediction, which is not reproduced here.'),
      new Paragraph({ spacing: { before: 280 }, children: [new TextRun({ text: a.disclaimer + ' Granary is a portfolio prototype, not a government system.', font, size: 19, italics: true, color: '6B6F75' })] })
    );
    return new Document({ creator: 'Granary prototype', title: 'Planting advisory, ' + st.name, sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } } }, children }] });
  }

  async function download(btn, st, a) {
    const label = btn.innerHTML;
    btn.disabled = true; btn.textContent = 'Preparing the Word file…';
    try {
      await loadDocx();
      const blob = await root.docx.Packer.toBlob(wordDoc(st, a));
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob); link.download = 'granary-planting-advisory-' + st.name.toLowerCase().replace(/[^a-z]+/g, '-') + '.docx';
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 4000);
      btn.innerHTML = label;
    } catch (e) {
      btn.innerHTML = label;
      btn.insertAdjacentHTML('afterend', '<span class="small" role="status"> ' + A.status('Could not load the Word library. Check your connection and try again.', 'bad', 'alert') + '</span>');
    }
    btn.disabled = false;
  }

  /* ---------- page ---------- */
  function render(el, ctx) {
    const D = A.D, d = A.compute();
    const code = ctx.roleState, st = D.byCode[code];
    const a = root.GranaryPlanting.advise(D, code, { balance: d.balance, asOf: TODAY });
    const options = D.states.states.slice().sort((x, y) => x.name.localeCompare(y.name)).map((x) => '<option value="' + x.short + '"' + (x.code === code ? ' selected' : '') + '>' + A.esc(x.name) + '</option>').join('');
    document.title = 'Planting advisory, ' + st.name + ' · Granary';
    el.innerHTML =
      '<header class="page-head pl-head"><div><h1>Planting advisory for ' + A.esc(st.name) + '</h1><p class="so-what">' + A.esc(summary(st, a)) + '</p>' +
        '<p class="proto-note">' + A.esc(st.aez) + ' zone, ' + A.esc(st.zone) + '. Guidance to support, not replace, agronomic advice from extension officers.</p></div>' +
        '<div class="sh-tools"><label class="sr-only" for="pl-state">Choose a state</label><select class="select" id="pl-state">' + options + '</select>' +
        '<button class="btn btn-primary" id="pl-word" type="button"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v8M4.5 7.5L8 11l3.5-3.5M3 13.5h10"/></svg>Download Word advisory</button>' +
        '<a class="btn" href="#state/' + st.short + '">State profile</a></div></header>' +
      '<section class="glass panel" aria-labelledby="pw-h"><div class="panel-head"><div><h2 id="pw-h">Planting windows</h2><p>When each crop can go in, against the forecast rains and the scenario week</p></div>' + A.label('derived', 'Derived from sample season dates and Granary\'s crop rain needs') + '</div>' + gantt(a) + '</section>' +
      groups(a) +
      '<div class="pl-foot">' + seasonPanel(a) + sourcesPanel() + '</div>' +
      allStates(D, d.balance) +
      '<p class="proto-note">Prototype with a fictional brand and sample data. ' + A.esc(a.disclaimer) + '</p>';

    el.querySelector('#pl-state').addEventListener('change', (e) => A.go('#planting?state=' + e.target.value));
    el.querySelector('#pl-word').addEventListener('click', (e) => download(e.currentTarget, st, a));
  }

  A.register('planting', { render });
})(window);
