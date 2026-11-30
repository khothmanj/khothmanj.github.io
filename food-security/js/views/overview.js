/*
 * National overview (#overview): the map as the hero, the situation in one sentence, people in crisis,
 * states needing attention, decisions for the selected role, then supply, prices, season, reporting and
 * the simulated live stream. Layer, crop, overlay, comparison and table state live in the URL.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore;
  const PHASE_COLORS = [1, 2, 3, 4, 5].map((p) => root.GranaryMap.PAL.phase[p]);
  const PHASE_NAMES = ['Minimal', 'Stressed', 'Crisis', 'Emergency', 'Catastrophe'];
  const COMPONENT_NAMES = { need: 'people in crisis', availability: 'low local supply', access: 'food prices', utilisation: 'child malnutrition', stability: 'insecurity, floods and weather' };

  function chTotals(D, o) {
    o = o || {};
    const P = D.ch.periods, key = o.period || 'projected_jun_aug_2026';
    const now = P[key], before = key === 'projected_jun_aug_2026' ? P.earlier_projection_jun_aug_2026 : null;
    const keep = (st) => Object.entries(st).filter(([c]) => !o.codes || o.codes.indexOf(c) >= 0);
    const tot = (st) => C.sum(keep(st).map(([, s]) => s.phase35));
    const phases = [1, 2, 3, 4, 5].map((p) => C.sum(keep(now.states).map(([, s]) => s['phase' + p])));
    const p5states = keep(now.states).filter(([, s]) => s.phase5 > 0).map(([c, s]) => ({ code: c, people: s.phase5 }));
    const n = tot(now.states), b = before ? tot(before.states) : null;
    return { now: n, before: b, change: before ? n - b : null, phases, p5states, covered: keep(now.states).length, of: o.codes ? o.codes.length : 37, current: tot(P.current_sep_dec_2025.states), label: now.label };
  }

  function soWhat(D, d, t) {
    const holds = d.ratings.filter((r) => r.rating === 'Hold').map((r) => C.cropById[r.commodity].name.toLowerCase());
    const p5 = t.p5states.map((s) => D.byCode[s.code].name);
    return A.fmt(t.now) + ' people are projected to be in crisis or worse this lean season, ' + A.fmt(Math.abs(t.change)) + (t.change >= 0 ? ' more' : ' fewer') + ' than the October projection.' +
      (p5.length ? ' ' + p5.join(' and ') + (p5.length === 1 ? ' has' : ' have') + ' people in famine conditions.' : '') +
      (holds.length ? ' ' + holds.join(' and ').replace(/^./, (c) => c.toUpperCase()) + ' stocks are low enough to hold exports.' : '');
  }

  const LEVELS = { '': () => true, severe: (r) => r.band.id === 'severe', high: (r) => r.band.id === 'severe' || r.band.id === 'high' };
  function attention(D, d, o) {
    o = o || {};
    const lv = LEVELS[o.level || ''] || LEVELS[''];
    return Object.entries(d.risk.states).filter(([c, r]) => (!o.codes || o.codes.indexOf(c) >= 0) && lv(r)).sort((a, b) => b[1].score - a[1].score).slice(0, o.n || 5).map(([code, r]) => {
      const ch = D.ch.periods[o.period || 'projected_jun_aug_2026'].states[code];
      const top = Object.entries(r.components).filter(([, c]) => c.score !== null).sort((a, b) => b[1].score - a[1].score)[0][0];
      const bits = [];
      if (r.floor) bits.push(r.floor.reason.toLowerCase().replace(/^./, (c) => c.toUpperCase()));
      if (ch) bits.push(A.fmt(ch.phase35) + ' people in phase 3+');
      bits.push('driven most by ' + COMPONENT_NAMES[top]);
      return { code, r, why: bits.join(' · ') };
    });
  }

  /* ---------- decisions for each role ---------- */
  function decisions(D, d, roleId, stateCode) {
    const ch = D.ch.periods.projected_jun_aug_2026.states;
    const name = (c) => D.byCode[c].name;
    const holds = d.ratings.filter((r) => r.rating === 'Hold');
    const severe = Object.entries(d.risk.states).filter(([, r]) => r.band.id === 'severe').map(([c]) => c);
    const late = D.states.states.filter((s) => D.season.states[s.code].onset - D.season.states[s.code].normalOnset > 10).map((s) => s.code);
    const bigPests = D.pests.outbreaks.filter((o) => o.hectares > D.simRules.thresholds.pest_hectares);
    const delayed = D.interventions.interventions.filter((i) => i.status !== 'On track' && severe.indexOf(i.state) >= 0);
    const comp = A.feed.sim.completeness();
    const out = [];
    const holdItem = () => holds.length && out.push({
      title: 'Hold export permits for ' + holds.map((h) => C.cropById[h.commodity].name.toLowerCase()).join(' and '),
      evidence: holds.map((h) => C.cropById[h.commodity].name + ': ' + h.why.join('; ')).join('. ') + '.',
      options: ['Hold permits until the next harvest assessment', 'Allow limited exports with monthly review'], href: '#trade', link: 'See the export rules',
    });
    if (roleId === 'presidency') {
      const t = chTotals(D);
      t.p5states.forEach((s) => out.push({ title: 'Emergency response for ' + name(s.code), evidence: 'About ' + A.fmt(s.people) + ' people are projected in phase 5 (catastrophe) in June to August, and ' + A.fmt(ch[s.code].phase35) + ' in phase 3 or worse.', options: ['Authorise emergency food assistance', 'Release reserve grain to the state', 'Ask humanitarian partners to scale up'], href: '#state/' + s.code.slice(3), link: 'Open ' + name(s.code) }));
      holdItem();
      out.push({ title: 'Approve the lean season response', evidence: 'People in crisis or worse are projected at ' + A.fmt(t.now) + ', ' + A.fmt(t.change) + ' more than the October analysis expected. ' + severe.length + ' states are at severe risk.', options: ['Approve the plan as proposed', 'Ask for a costed option for the ' + severe.length + ' severe states'], href: '#briefings', link: 'Read this week\'s briefing' });
    } else if (roleId === 'ministry') {
      if (late.length) out.push({ title: 'Issue planting advisories for late-onset states', evidence: 'Rains are forecast more than 10 days late in ' + late.map(name).join(', ') + ' (illustrative season data).', options: ['Advise early-maturing varieties', 'Delay input distribution by two weeks'], href: '#planting', link: 'Open the planting advisory' });
      if (bigPests.length) out.push({ title: 'Send extension teams to ' + bigPests.length + ' pest outbreaks', evidence: bigPests.slice(0, 3).map((o) => o.pest + ' on ' + o.crop + ' in ' + name(o.state) + ' (' + A.fmt(o.hectares) + ' ha)').join('; ') + '.', options: ['Deploy plant protection teams', 'Release pesticide stocks'], href: '#alerts', link: 'See early warnings' });
      if (delayed.length) out.push({ title: 'Unblock ' + delayed.length + ' delayed programmes in severe states', evidence: delayed.slice(0, 3).map((i) => i.programme + ' in ' + name(i.state) + ': ' + A.fmt(i.delivered) + ' of ' + A.fmt(i.planned) + ' ' + i.unit).join('; ') + '.', options: ['Escalate to state commissioners', 'Reallocate from on-track states'], href: '#interventions', link: 'See interventions' });
    } else if (roleId === 'state') {
      const r = d.risk.states[stateCode];
      const plan = root.GranaryPlanting.advise(D, stateCode, { balance: d.balance, asOf: C.SCENARIO.dayOfYear });
      const office = comp.reporters.find((x) => x.id === 'office-' + stateCode);
      out.push({ title: name(stateCode) + ' is at ' + r.band.label.toLowerCase() + ' risk (' + r.score + ')', evidence: (ch[stateCode] ? A.fmt(ch[stateCode].phase35) + ' people are projected in phase 3 or worse. ' : 'Not covered by the March 2026 Cadre Harmonisé analysis. ') + 'Staple self-sufficiency is ' + A.pct(r.components.availability.value) + '.', options: ['Brief the state executive council', 'Request federal support'], href: '#state/' + stateCode.slice(3), link: 'Open the state profile' });
      out.push({ title: 'Publish this season\'s planting advisory', evidence: 'Best suited now: ' + plan.crops.filter((c) => c.advice !== 'avoid' && !c.closed).slice(0, 3).map((c) => C.cropById[c.crop].name.toLowerCase()).join(', ') + '. Avoid or delay: ' + (plan.avoid.map((c) => C.cropById[c.crop].name.toLowerCase()).slice(0, 3).join(', ') || 'none') + '.', options: ['Publish through extension officers', 'Adjust for local conditions first'], href: '#planting?state=' + stateCode.slice(3), link: 'Open the advisory' });
      if (office) out.push({ title: 'Submit outstanding data', evidence: 'The state office has submitted ' + office.pct + '% of this week\'s data, ' + office.timeliness + '% of it on time.', options: ['Remind reporting officers', 'Name a data focal person'], href: '#data', link: 'See data health' });
    } else if (roleId === 'agencies') {
      holdItem();
      const floods = D.states.states.filter((s) => D.flood.states[s.code].risk === 'high');
      out.push({ title: 'Prepare for flooding in ' + floods.length + ' high-risk states', evidence: floods.slice(0, 6).map((s) => s.name).join(', ') + (floods.length > 6 ? ' and others' : '') + ' (illustrative flood outlook).', options: ['Pre-position relief stocks', 'Issue community flood warnings'], href: '#alerts', link: 'See early warnings' });
      const lowCov = Object.keys(ch).filter((c) => ch[c].worstLgaPhase >= 4).slice(0, 4);
      out.push({ title: 'Scale up assistance where emergency phases are projected', evidence: 'Phase 4 or 5 LGAs are projected in ' + lowCov.map(name).join(', ') + '.', options: ['Target food assistance to those LGAs', 'Coordinate with humanitarian partners'], href: '#interventions', link: 'See coverage against need' });
    } else {
      const partial = Object.entries(d.risk.states).filter(([, r]) => r.partial).map(([c]) => c);
      out.push({ title: 'Review ' + partial.length + ' states with a partial risk score', evidence: partial.map(name).join(', ') + ' are not covered by the March 2026 Cadre Harmonisé analysis, so their need component is left out.', options: ['Flag as partial in briefings', 'Request coverage in the next cycle'], href: '#method', link: 'See how the index works' });
      out.push({ title: 'Clear ' + A.feed.sim.state.quality + ' data quality flags', evidence: 'Flags this week cover outliers, missing values and inconsistent units in incoming submissions.', options: ['Query the submitting institutions', 'Exclude flagged values from this week\'s brief'], href: '#data', link: 'Open data health' });
      if (comp.low.length) out.push({ title: 'Chase ' + comp.low.length + ' reporters below ' + D.simRules.thresholds.completeness_low_pct + '%', evidence: comp.low.slice(0, 4).map((x) => x.name + ' (' + x.pct + '%)').join(', ') + '.', options: ['Send reminders', 'Escalate to the coordination unit'], href: '#data', link: 'See submissions' });
    }
    return out.slice(0, 5);
  }

  function render(el, ctx) {
    const D = A.D, d = A.compute();
    const q = ctx.route.query;
    const layer = root.GranaryMap.LAYER_ORDER.indexOf(q.get('layer')) >= 0 ? q.get('layer') : A.pref('layer') || 'risk';
    const crop = q.get('crop') || 'maize';
    const overlay = q.get('overlay') || '';
    const compare = (q.get('compare') || '').split(',').filter(Boolean).map((c) => 'NG-' + c.toUpperCase()).filter((c) => D.byCode[c]);
    const showTable = q.get('table') === '1';
    const F = A.filters, ar = F.area(), per = F.chPeriod();
    const level = LEVELS[q.get('level') || ''] ? q.get('level') || '' : '';
    const codes = ar.kind === 'all' ? null : ar.codes;
    const inA = (c) => !codes || codes.indexOf(c) >= 0;
    const t = chTotals(D, { period: per.key, codes });
    const L = root.GranaryMap.layers();
    const roleName = ctx.role.id === 'state' ? D.byCode[ctx.roleState].name + ' State government' : ctx.role.label;
    const riskIn = Object.entries(d.risk.states).filter(([c]) => inA(c));
    const nSevere = riskIn.filter(([, r]) => r.band.id === 'severe').length, nHigh = riskIn.filter(([, r]) => r.band.id === 'high').length;
    const holds = d.ratings.filter((r) => r.rating === 'Hold');
    const comp = A.feed.sim.completeness();
    const offices = comp.reporters.filter((x) => (codes ? x.kind === 'state' && inA(x.state) : true));
    const recPct = offices.length ? Math.round((C.sum(offices.map((x) => x.received)) / C.sum(offices.map((x) => x.due))) * 100) : null;
    const lowIn = offices.filter((x) => x.pct < D.simRules.thresholds.completeness_low_pct);
    const att = attention(D, d, { codes, level, period: per.key });
    const projected = per.key === 'projected_jun_aug_2026';
    const lede = codes
      ? A.fmt(t.now) + ' people ' + (projected ? 'are projected to be' : 'were') + ' in crisis or worse ' + F.areaPhrase(ar) + ', ' + per.short + '. ' +
        (nSevere ? nSevere + (nSevere === 1 ? ' state is' : ' states are') + ' at severe risk' : 'No state here is at severe risk') + (nHigh ? ' and ' + nHigh + ' at high risk.' : '.') +
        (t.p5states.length ? ' ' + t.p5states.map((x) => D.byCode[x.code].name).join(' and ') + (t.p5states.length === 1 ? ' has' : ' have') + ' people in famine conditions.' : '')
      : projected ? soWhat(D, d, t) : A.fmt(t.now) + ' people were in crisis or worse in September to December 2025, the current situation in the October 2025 analysis. Switch to the June to August projection to see the lean season.';
    const kpi = (lab, val, sub, tag) => '<div class="kpi"><span class="kpi-l">' + lab + (tag || '') + '</span><b class="kpi-v">' + val + '</b><span class="kpi-s">' + sub + '</span></div>';

    el.innerHTML =
      '<header class="page-top"><div class="page-head"><h1>National overview</h1><p class="so-what">' + A.esc(lede) + '</p>' +
          '<p class="quick"><span class="muted">Start with</span> <a href="#trends">Is it getting better?</a> <a href="#trade?commodity=maize">Can we export maize?</a> <a href="#planting?state=KN">What should Kano plant?</a> <a href="#scenarios">What if the rains are late?</a></p></div>' +
        '<div class="page-actions"><a class="btn btn-primary" href="#briefings">Read this week\'s briefing</a><button class="btn" type="button" id="present">Presentation mode</button></div></header>' +
      F.bar({ items: [F.areaItem(), F.chItem(), { key: 'level', label: 'Risk level', icon: 'level', options: [['', 'All risk levels'], ['high', 'High and severe'], ['severe', 'Severe only']], value: level }],
        note: (projected ? '' : 'Risk scores always use the June to August 2026 projection. ') + 'Export ratings and stocks are national.' }) +
      '<section class="glass kpis" aria-label="Key figures">' +
        kpi('People in crisis or worse', A.fmt(t.now), t.change !== null ? A.status(A.signed(t.change / 1e6, ' million', 2) + ' on the October projection', t.change > 0 ? 'bad' : 'good', t.change > 0 ? 'up' : 'down') : A.esc(t.covered + ' of ' + t.of + ' states analysed'), ' ' + A.label('sourced')) +
        kpi('States at severe risk', nSevere + '<small> of ' + riskIn.length + '</small>', A.esc(nHigh + ' more at high risk'), ' ' + A.label('derived')) +
        kpi('Staples to hold from export', holds.length + '<small> of ' + d.ratings.length + '</small>', holds.length ? A.esc(holds.map((h) => C.cropById[h.commodity].name).join(', ') + ', national') : 'None this week', ' ' + A.label('mixed')) +
        kpi(codes ? 'State data received' : 'Data received this week', (recPct === null ? '–' : recPct + '%'), lowIn.length ? A.status(lowIn.length + ' below ' + D.simRules.thresholds.completeness_low_pct + '%', 'warn', 'alert') : A.status('Everyone above ' + D.simRules.thresholds.completeness_low_pct + '%', 'good', 'check'), ' ' + A.label('simulated')) +
      '</section>' +
      '<div class="overview">' +
        '<section class="glass map-panel" aria-labelledby="map-h">' +
          '<div class="panel-head" style="margin:0"><div><h2 id="map-h">' + (codes ? A.esc(ar.label) : 'Nigeria') + ' by state</h2><p>Hover a state for its figures, select it to open its profile</p></div></div>' +
          '<div class="map-tools">' +
            '<label class="sr-only" for="layer">Map layer</label><select class="select layer-select" id="layer">' + root.GranaryMap.LAYER_ORDER.map((id) => '<option value="' + id + '"' + (id === layer ? ' selected' : '') + '>' + A.esc(L[id].name.replace(/^Maize /, 'Crop ')) + '</option>').join('') + '</select>' +
            '<label class="sr-only" for="crop">Crop</label><select class="select" id="crop"' + (layer === 'supply' ? '' : ' hidden') + '>' + C.CROPS.filter((c) => !c.irrigated).map((c) => '<option value="' + c.id + '"' + (c.id === crop ? ' selected' : '') + '>' + c.name + '</option>').join('') + '</select>' +
            '<div class="segmented" role="group" aria-label="Overlay">' + [['', 'No overlay'], ['zones', 'Zones'], ['aez', 'Agro-ecological']].map(([v, n]) => '<button type="button" data-overlay="' + v + '" aria-pressed="' + (v === overlay) + '">' + n + '</button>').join('') + '</div>' +
            '<span class="spacer"></span>' +
            '<button class="btn btn-quiet" type="button" id="compare-mode" aria-pressed="false"><svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="3" width="5" height="10" rx="1.5"/><rect x="9" y="3" width="5" height="10" rx="1.5"/></svg>Compare</button>' +
            '<button class="btn btn-quiet" type="button" id="table-toggle" aria-pressed="' + showTable + '"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3.5h11v9h-11zM2.5 6.5h11M2.5 9.5h11M6.5 3.5v9"/></svg>Table</button>' +
          '</div>' +
          '<div id="map"></div>' +
          '<div id="map-table" class="map-table-wrap"' + (showTable ? '' : ' hidden') + '></div>' +
          '<div id="compare-tray" class="compare-tray"></div>' +
        '</section>' +
        '<div class="ov-side">' +
          '<section class="glass panel" aria-labelledby="att-h"><div class="panel-head"><div><h2 id="att-h">States needing attention</h2><p>Highest risk ' + A.esc(F.areaPhrase(ar)) + (level ? ', ' + (level === 'severe' ? 'severe only' : 'high and severe') : '') + '</p></div>' + A.label('derived') + '</div>' +
            (att.length ? '<ol class="attention">' + att.map((a) => '<li><a href="#state/' + a.code.slice(3) + '"><span class="att-name">' + A.esc(D.byCode[a.code].name) + '<span class="att-score num">' + a.r.score + '</span></span>' + A.band(a.r.band) + '<span class="why">' + A.esc(a.why) + '</span></a></li>').join('') + '</ol>' : '<p class="muted small">No states match these filters.</p>') + '</section>' +
          '<section class="glass panel" aria-labelledby="crisis-h"><div class="panel-head"><div><h2 id="crisis-h">People by phase</h2><p>Cadre Harmonisé, ' + A.esc(per.short) + '</p></div>' + A.label('sourced') + '</div>' +
            '<div class="phase-bar" role="img" aria-label="' + t.phases.map((n, i) => 'Phase ' + (i + 1) + ': ' + A.fmt(n)).join(', ') + '">' + t.phases.map((n, i) => '<span style="flex:' + n + ';background:' + PHASE_COLORS[i] + '"></span>').join('') + '</div>' +
            '<dl class="phase-list">' + t.phases.map((n, i) => '<div><dt><i style="background:' + PHASE_COLORS[i] + '"></i>' + (i + 1) + ' ' + PHASE_NAMES[i] + '</dt><dd class="num">' + A.fmt(n) + '</dd></div>').join('') + '</dl>' +
            '<p class="small muted" style="margin-top:10px">' + t.covered + ' of ' + t.of + ' states analysed. ' + A.esc(t.label) + '.</p></section>' +
        '</div>' +
      '</div>' +
      '<section class="glass panel" aria-labelledby="dec-h"><div class="panel-head"><div><h2 id="dec-h">Decisions needed</h2><p>For ' + A.esc(roleName) + '. Change the role with "View as" in the top bar.</p></div></div><ol class="dec-list">' +
        decisions(D, d, ctx.role.id, ctx.roleState).map((x, i) => '<li><span class="dec-n num" aria-hidden="true">' + (i + 1) + '</span><div class="dec-main"><h3>' + A.esc(x.title) + '</h3><p class="evidence">' + A.esc(x.evidence) + '</p><div class="options" aria-label="Options">' + x.options.map((o) => '<span>' + A.esc(o) + '</span>').join('') + '</div></div><a class="dec-go" href="' + x.href + '">' + A.esc(x.link) + '</a></li>').join('') + '</ol></section>' +
      '<div class="bento ov-secondary">' +
        '<section class="glass panel span-2" aria-labelledby="sup-h"><div class="panel-head"><div><h2 id="sup-h">Staple supply outlook</h2><p>National months of cover in mid-June, self-sufficiency and export rating</p></div>' + A.label('derived') + '</div>' +
          '<div class="table-wrap"><table class="table supply-table"><thead><tr><th scope="col">Staple</th><th scope="col" class="r">Months of cover</th><th scope="col" class="r">Self-sufficiency</th><th scope="col" class="r">States relying on others</th><th scope="col">Export rating</th></tr></thead><tbody>' +
          d.ratings.map((r) => '<tr><th scope="row"><a href="#commodity/' + r.commodity + '">' + C.cropById[r.commodity].name + '</a></th><td class="r">' + A.fmt(r.national.monthsOfCover, { dp: 1 }) + '</td><td class="r">' + A.pct(r.national.selfSufficiency) + '</td><td class="r">' + (r.national.stateData ? d.balance[r.commodity].deficitStates.length : '–') + '</td><td>' + A.rating(r.rating) + '</td></tr>').join('') +
          '</tbody></table></div><div style="margin-top:10px">' + A.updated('NAERLS 2024 survey, FAO 2024, mid-June stock estimate') + '</div></section>' +
        '<section class="glass panel" aria-labelledby="al-h" id="alert-panel"></section>' +
        '<section class="glass panel" aria-labelledby="pr-h" id="price-panel"></section>' +
        '<section class="glass panel" aria-labelledby="se-h" id="season-panel"></section>' +
        '<section class="glass panel" aria-labelledby="dq-h" id="data-panel"></section>' +
        '<section class="glass panel span-2" aria-labelledby="live-h"><div class="panel-head"><div><h2 id="live-h">Live activity</h2><p>Submissions, field reports and alerts as they arrive</p></div>' + A.label('simulated') + '</div><ol class="stream" id="stream" aria-live="off"></ol></section>' +
      '</div>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data. ' + A.esc(C.SCENARIO.label) + '. Figures marked sourced come from public data; others are labelled.</p>';
    F.bind(el, { items: [F.areaItem(), F.chItem(), { key: 'level', options: [['', '']], value: level }] });

    /* ---------- map ---------- */
    const map = root.GranaryMap.create(el.querySelector('#map'), {
      layer, overlay, compare, startState: ctx.roleState, fit: codes,
      dim: codes || level ? (c) => inA(c) && LEVELS[level](d.risk.states[c]) : null,
      onOpen: (c) => A.go('#state/' + c.slice(3)),
      onCompare: (list) => { A.setQuery({ compare: list.map((c) => c.slice(3)).join(',') }); paintCompare(list); },
    });
    A.onLeave(() => map.destroy());
    const layerSel = el.querySelector('#layer'), cropSel = el.querySelector('#crop');
    layerSel.addEventListener('change', () => { A.pref('layer', layerSel.value); A.setQuery({ layer: layerSel.value }); cropSel.hidden = layerSel.value !== 'supply'; map.setLayer(layerSel.value); paintTable(); });
    cropSel.addEventListener('change', () => { A.setQuery({ crop: cropSel.value }); map.refresh(); paintTable(); });
    el.querySelectorAll('[data-overlay]').forEach((b) => b.addEventListener('click', () => {
      el.querySelectorAll('[data-overlay]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      A.setQuery({ overlay: b.dataset.overlay }); map.setOverlay(b.dataset.overlay);
    }));
    const cm = el.querySelector('#compare-mode');
    cm.addEventListener('click', () => { const on = cm.getAttribute('aria-pressed') !== 'true'; cm.setAttribute('aria-pressed', String(on)); map.setCompareMode(on); });
    const tt = el.querySelector('#table-toggle');
    tt.addEventListener('click', () => { const on = tt.getAttribute('aria-pressed') !== 'true'; tt.setAttribute('aria-pressed', String(on)); el.querySelector('#map-table').hidden = !on; A.setQuery({ table: on ? '1' : null }); paintTable(); });

    function paintTable() {
      const box = el.querySelector('#map-table');
      if (box.hidden) return;
      const Lr = root.GranaryMap.layers()[layerSel.value];
      const rows = D.states.states.map((s) => ({ s, v: Lr.value(s.code), r: d.risk.states[s.code] })).sort((a, b) => (b.v ? b.v.v : -1e9) - (a.v ? a.v.v : -1e9));
      box.innerHTML = '<table class="table"><caption class="sr-only">' + A.esc(Lr.name) + ' by state</caption><thead><tr><th scope="col">State</th><th scope="col">' + A.esc(Lr.name) + '</th><th scope="col">Data</th><th scope="col" class="r">Risk</th></tr></thead><tbody>' +
        rows.map(({ s, v, r }) => '<tr><th scope="row"><a href="#state/' + s.short + '">' + A.esc(s.name) + '</a></th><td>' + (v ? A.esc(v.text) : 'No data') + '</td><td>' + A.label(v ? v.status : 'not covered') + '</td><td class="r">' + r.score + '</td></tr>').join('') + '</tbody></table>';
    }
    paintTable();

    function paintCompare(list) {
      const tray = el.querySelector('#compare-tray');
      if (!list.length) { tray.innerHTML = '<p class="small muted">Shift-click states, or turn on Compare, to compare up to three side by side.</p>'; return; }
      const ch = D.ch.periods.projected_jun_aug_2026.states;
      tray.innerHTML = '<div class="panel-head" style="margin:0"><h2 style="font-size:0.9rem">Comparing ' + list.length + (list.length === 1 ? ' state' : ' states') + '</h2><button class="btn btn-quiet" type="button" id="clear-compare">Clear</button></div><div class="compare-grid">' +
        list.map((c) => { const r = d.risk.states[c], bk = root.GranaryRisk.basket(D, c); return '<article class="decision"><h3><a href="#state/' + c.slice(3) + '">' + A.esc(D.byCode[c].name) + '</a></h3>' + A.band(r.band) +
          '<dl class="kv"><dt>Risk</dt><dd>' + r.score + '</dd><dt>People in phase 3+</dt><dd>' + (ch[c] ? A.fmt(ch[c].phase35) : 'Not covered') + '</dd><dt>Staple self-sufficiency</dt><dd>' + A.pct(r.components.availability.value) + '</dd><dt>Basket ÷ wage</dt><dd>' + bk.affordability + '</dd><dt>Wasting</dt><dd>' + A.pct(D.nutrition.states[c].wasting, 1) + '</dd></dl></article>'; }).join('') + '</div>';
      tray.querySelector('#clear-compare').addEventListener('click', () => { map.setCompare([]); A.setQuery({ compare: null }); paintCompare([]); });
    }
    paintCompare(compare);

    /* ---------- secondary panels ---------- */
    function paintPrices() {
      const changes = D.states.states.filter((s) => inA(s.code)).map((s) => ({ s, v: root.GranaryRisk.priceChange(D, s.code) })).filter((x) => x.v !== null);
      if (!changes.length) { el.querySelector('#price-panel').innerHTML = '<div class="panel-head"><div><h2 id="pr-h">Price movement</h2></div></div><p class="muted small">No price series ' + A.esc(F.areaPhrase(ar)) + '.</p>'; return; }
      const avg = C.sum(changes.map((x) => x.v)) / changes.length;
      const top = changes.sort((a, b) => b.v - a.v).slice(0, 3);
      const spikes = A.feed.sim.state.alerts.filter((a) => a.type === 'price_spike').length;
      el.querySelector('#price-panel').innerHTML = '<div class="panel-head"><div><h2 id="pr-h">Price movement</h2><p>Staple basket, June 2026 on June 2025</p></div>' + A.label('mixed', 'Real WFP prices in Borno and Yobe (and Adamawa until November 2025); sample elsewhere') + '</div>' +
        '<div class="figure-row"><span class="mid-figure">' + A.signed(avg, '%') + '</span><span class="muted small">average ' + A.esc(F.areaPhrase(ar)) + '</span></div>' +
        '<dl class="kv" style="margin-top:10px">' + top.map((x) => '<dt>' + A.esc(x.s.name) + '</dt><dd>' + A.status(A.signed(x.v, '%'), x.v > 20 ? 'bad' : 'warn', 'up') + '</dd>').join('') + '</dl>' +
        '<p class="small muted" style="margin-top:8px">' + spikes + ' weekly price spike ' + (spikes === 1 ? 'alert' : 'alerts') + ' today.</p><div style="margin-top:6px">' + A.updated('Monthly prices, spikes live (simulated)') + '</div>';
    }
    function paintSeason() {
      const st = A.feed.sim.state;
      const started = D.states.states.filter((s) => st.rain[s.code] !== null);
      const below = started.filter((s) => st.rain[s.code] < D.simRules.thresholds.rain_below_normal_pct);
      const progress = Math.round(C.sum(started.map((s) => st.planting[s.code])) / Math.max(1, started.length));
      el.querySelector('#season-panel').innerHTML = '<div class="panel-head"><div><h2 id="se-h">Season status</h2><p>Rains and planting this week</p></div>' + A.label('simulated') + '</div>' +
        '<dl class="kv"><dt>Rains established</dt><dd>' + started.length + ' of 37 states</dd><dt>Average planting progress</dt><dd>' + progress + '%</dd><dt>Rain below ' + D.simRules.thresholds.rain_below_normal_pct + '% of normal</dt><dd>' + below.length + (below.length === 1 ? ' state' : ' states') + '</dd></dl>' +
        '<div class="meter" style="margin-top:12px" role="img" aria-label="Planting ' + progress + '% complete"><span style="width:' + progress + '%"></span></div>' +
        '<div style="margin-top:10px">' + A.updated('Live (simulated), illustrative season') + '</div>';
    }
    function paintData() {
      const c = A.feed.sim.completeness();
      el.querySelector('#data-panel').innerHTML = '<div class="panel-head"><div><h2 id="dq-h">Reporting completeness</h2><p>Institutions and state offices this week</p></div>' + A.label('simulated') + '</div>' +
        '<div class="figure-row"><span class="mid-figure">' + c.overall + '%</span><span class="muted small">of submissions received</span></div>' +
        '<p class="small" style="margin-top:8px">' + (c.low.length ? A.status(c.low.length + ' below ' + D.simRules.thresholds.completeness_low_pct + '%', 'warn', 'alert') + ' <span class="muted">' + A.esc(c.low.slice(0, 2).map((x) => x.name).join(', ')) + '</span>' : A.status('Everyone above ' + D.simRules.thresholds.completeness_low_pct + '%', 'good', 'check')) + '</p>' +
        '<p class="small muted" style="margin-top:6px">' + A.feed.sim.state.quality + ' data quality flags raised.</p><div style="margin-top:6px">' + A.updated('Live (simulated)') + '</div>';
    }
    function paintAlerts() {
      const al = A.feed.sim.state.alerts.slice().reverse();
      const sev = { high: ['bad', 'alert'], medium: ['warn', 'alert'], low: ['', 'info'] };
      el.querySelector('#alert-panel').innerHTML = '<div class="panel-head"><div><h2 id="al-h">Latest alerts</h2><p>Raised when a threshold is crossed</p></div>' + A.label('simulated') + '</div>' +
        (al.length ? '<ul class="attention">' + al.slice(0, 4).map((a) => '<li><a href="#alerts"><b>' + A.esc(a.title) + '</b>' + A.status(a.severity, sev[a.severity][0], sev[a.severity][1]) + '<span class="why">' + A.esc(a.trigger.rule) + ' · ' + A.watTime(a.raised) + '</span></a></li>').join('') + '</ul>' : '<p class="muted small">No alerts yet today.</p>');
    }
    const streamEl = el.querySelector('#stream');
    const line = (e, isNew) => '<li' + (isNew ? ' class="new"' : '') + '><time datetime="' + e.time + '">' + A.watTime(e.time) + '</time><span>' + A.esc(e.text) + (e.alert ? '<span class="alert-line">Alert: ' + A.esc(e.alert.title) + '</span>' : '') + '</span></li>';
    streamEl.innerHTML = A.feed.log.slice(0, 14).map((e) => line(e, false)).join('');
    paintPrices(); paintSeason(); paintData(); paintAlerts();

    A.onLeave(A.onFeed((ev) => {
      streamEl.insertAdjacentHTML('afterbegin', line(ev, true));
      while (streamEl.children.length > 14) streamEl.lastElementChild.remove();
      if (ev.type === 'price') paintPrices();
      if (ev.type === 'field_report') paintSeason();
      if (ev.type === 'submission') paintData();
      if (ev.alert) paintAlerts();
      const lid = layerSel.value;
      if ((lid === 'rain' && ev.kind === 'rainfall') || (lid === 'completeness' && ev.type === 'submission') || (lid === 'risk' && ev.kind === 'rainfall')) { map.refresh(); paintTable(); }
    }));

    /* ---------- presentation mode ---------- */
    let cycle = null;
    const present = el.querySelector('#present');
    function exitPresent() { document.documentElement.classList.remove('present'); clearInterval(cycle); present.textContent = 'Presentation mode'; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
    present.addEventListener('click', () => {
      if (document.documentElement.classList.contains('present')) return exitPresent();
      document.documentElement.classList.add('present');
      present.textContent = 'Exit presentation mode';
      if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      const order = ['risk', 'phase', 'people', 'rain', 'price'];
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) cycle = setInterval(() => { const i = (order.indexOf(layerSel.value) + 1) % order.length; layerSel.value = order[i]; layerSel.dispatchEvent(new Event('change')); }, 20000);
    });
    const onKey = (e) => { if (e.key === 'Escape' && document.documentElement.classList.contains('present')) exitPresent(); };
    document.addEventListener('keydown', onKey);
    A.onLeave(() => { exitPresent(); document.removeEventListener('keydown', onKey); });
  }

  A.register('overview', { render });
  A.overview = { decisions, chTotals, soWhat, attention };
})(window);
