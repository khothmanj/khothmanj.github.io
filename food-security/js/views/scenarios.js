/*
 * Scenarios (#scenarios?onset=4&flood=BE,KO&pest=maize:20&export=maize:100000&release=maize:20000&map=risk).
 * A planning what-if: adjust the levers, see supply, months of cover, prices and people at risk change state by
 * state, with before and after maps side by side. Runs GranaryScenario.run; every coefficient is on #method.
 * Planning approximations, not forecasts.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore, S = root.GranaryScenario;
  const RAINFED = C.CROPS.filter((c) => !c.irrigated);
  const RESERVE = C.CROPS.filter((c) => c.reserve);
  const PRESETS = [
    ['late', 'Late rains in the north', 'onset=4'],
    ['floods', 'River floods', 'flood=high'],
    ['pest', 'Fall armyworm on maize', 'pest=maize:25'],
    ['worst', 'Late rains, floods and an export', 'onset=4&flood=high&export=maize:250000'],
    ['respond', 'The same, with a reserve release', 'onset=4&flood=high&export=maize:250000&release=maize:40000'],
  ];
  let maps = [];

  const pair = (v) => { if (!v) return null; const [c, n] = v.split(':'); return C.cropById[c] && +n > 0 ? [c, +n] : null; };
  function levers(D, q) {
    const fl = q.get('flood');
    const flood = fl === 'high' ? D.states.states.filter((s) => D.flood.states[s.code].risk === 'high').map((s) => s.code)
      : (fl || '').split(',').map((x) => 'NG-' + x.toUpperCase()).filter((c) => D.byCode[c]);
    const pest = pair(q.get('pest')), ex = pair(q.get('export')), rel = pair(q.get('release'));
    return {
      onsetDelayWeeks: [0, 2, 4, 6].indexOf(+q.get('onset')) >= 0 ? +q.get('onset') : 0,
      floodStates: flood,
      pest: pest && RAINFED.some((c) => c.id === pest[0]) ? { crop: pest[0], pct: Math.min(80, pest[1]) } : null,
      exportTonnes: ex ? { crop: ex[0], tonnes: ex[1] } : null,
      reserveRelease: rel && C.cropById[rel[0]].reserve ? { crop: rel[0], tonnes: Math.min(rel[1], Math.round(root.GranaryBalance.reserveStock(D, rel[0]))) } : null,
    };
  }
  const toQuery = (lv) => ({
    onset: lv.onsetDelayWeeks || null,
    flood: lv.floodStates.length ? lv.floodStates.map((c) => c.slice(3)).join(',') : null,
    pest: lv.pest ? lv.pest.crop + ':' + lv.pest.pct : null,
    export: lv.exportTonnes ? lv.exportTonnes.crop + ':' + lv.exportTonnes.tonnes : null,
    release: lv.reserveRelease ? lv.reserveRelease.crop + ':' + lv.reserveRelease.tonnes : null,
  });
  const anyLever = (lv) => lv.onsetDelayWeeks || lv.floodStates.length || lv.pest || lv.exportTonnes || lv.reserveRelease;

  /* ---------- results ---------- */
  function summary(D, lv, r) {
    if (!anyLever(lv)) return 'Choose a scenario or move a lever to see its effect by the next lean season.';
    const p0 = C.sum(RAINFED.map((c) => r.national[c.id].production.before)), p1 = C.sum(RAINFED.map((c) => r.national[c.id].production.after));
    const prod = ((p1 - p0) / p0) * 100, added = r.peopleAtRisk.after - r.peopleAtRisk.before;
    const parts = [];
    if (lv.onsetDelayWeeks) parts.push('a ' + lv.onsetDelayWeeks + '-week late onset');
    if (lv.floodStates.length) parts.push('floods in ' + lv.floodStates.length + (lv.floodStates.length === 1 ? ' state' : ' states'));
    if (lv.pest) parts.push('a ' + lv.pest.pct + '% ' + C.cropById[lv.pest.crop].name.toLowerCase() + ' pest loss');
    if (lv.exportTonnes) parts.push('exporting ' + A.fmt(lv.exportTonnes.tonnes) + ' t of ' + C.cropById[lv.exportTonnes.crop].name.toLowerCase());
    if (lv.reserveRelease) parts.push('releasing ' + A.fmt(lv.reserveRelease.tonnes) + ' t of reserve ' + C.cropById[lv.reserveRelease.crop].name.toLowerCase());
    const what = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0];
    return what.charAt(0).toUpperCase() + what.slice(1) + ' would ' + (Math.abs(prod) < 0.05 ? 'leave staple production unchanged' : (prod < 0 ? 'cut' : 'raise') + ' staple production by ' + A.fmt(Math.abs(prod), { dp: 1 }) + '%') +
      ', move staple prices by about ' + A.signed(r.basketChange, '%') + ' and ' + (added > 0 ? 'add ' + A.fmt(added) + ' people in phase 3 or worse' : added < 0 ? 'take ' + A.fmt(-added) + ' people out of phase 3 or worse' : 'leave people at risk unchanged') + ' by June 2027.';
  }

  function kpis(r) {
    const added = r.peopleAtRisk.after - r.peopleAtRisk.before;
    const worst = Object.entries(r.national).filter(([id]) => r.national[id].monthsOfCover.before !== null).map(([id, n]) => [id, n.monthsOfCover.after - n.monthsOfCover.before]).sort((a, b) => a[1] - b[1])[0];
    const arrow = (a, b) => '<span class="tr-arrow"><span class="num">' + a + '</span> <span class="muted">to</span> <b class="num">' + b + '</b></span>';
    return '<div class="tr-kpis sc-kpis">' +
      '<div><span class="small muted">People in phase 3 or worse</span>' + arrow(A.fmt(r.peopleAtRisk.before), A.fmt(r.peopleAtRisk.after)) + (added ? A.status(A.signed(added / 1e6, ' million', 2), added > 0 ? 'bad' : 'good', added > 0 ? 'up' : 'down') : '') + '</div>' +
      '<div><span class="small muted">Staple prices</span><b class="num">' + A.signed(r.basketChange, '%') + '</b><span class="small muted">national average change</span></div>' +
      '<div><span class="small muted">Months of cover, worst hit</span>' + (worst && Math.abs(worst[1]) >= 0.05 ? arrow(A.fmt(r.national[worst[0]].monthsOfCover.before, { dp: 1 }), A.fmt(r.national[worst[0]].monthsOfCover.after, { dp: 1 })) + '<span class="small muted">' + C.cropById[worst[0]].name + '</span>' : '<b>No change</b>') + '</div>' +
      '<div><span class="small muted">Flood-affected outside the analysis</span><b class="num">' + A.fmt(r.peopleAtRisk.floodAffectedNotCovered) + '</b><span class="small muted">in states the Cadre Harmonisé does not cover</span></div>' +
      '</div>';
  }

  function stateTable(D, r, all) {
    const rows = Object.entries(r.states).map(([code, s]) => ({ code, s, change: s.peopleAtRisk.change || 0, prod: s.production.changePct }))
      .sort((a, b) => b.change - a.change || a.prod - b.prod);
    const shown = all ? rows : rows.slice(0, 10);
    return '<div class="table-wrap"><table class="table"><caption class="sr-only">Effect by state</caption><thead><tr><th scope="col">State</th><th scope="col" class="r">Staple production</th><th scope="col" class="r">Prices</th><th scope="col" class="r">Self-sufficiency</th><th scope="col" class="r">People in phase 3+</th></tr></thead><tbody>' +
      shown.map(({ code, s }) => '<tr><th scope="row"><a href="#state/' + code.slice(3) + '">' + A.esc(D.byCode[code].name) + '</a>' + (s.floodAffected ? ' <span class="small muted">flooded</span>' : '') + '</th>' +
        '<td class="r num">' + A.signed(s.production.changePct, '%') + '</td><td class="r num">' + A.signed(s.priceChange, '%') + '</td>' +
        '<td class="r num">' + A.pct(s.selfSufficiency.before) + ' <span class="muted">to</span> ' + A.pct(s.selfSufficiency.after) + '</td>' +
        '<td class="r">' + (s.peopleAtRisk.covered ? '<span class="num">' + A.fmt(s.peopleAtRisk.after) + '</span> ' + (s.peopleAtRisk.change ? A.status(A.signed(s.peopleAtRisk.change / 1000, 'k', 0), s.peopleAtRisk.change > 0 ? 'bad' : 'good', s.peopleAtRisk.change > 0 ? 'up' : 'down') : '') : '<span class="muted small">Not covered' + (s.floodAffected ? ', ' + A.fmt(s.floodAffected) + ' flood-affected' : '') + '</span>') + '</td></tr>').join('') +
      '</tbody></table></div>' + (all ? '' : '<button class="btn" type="button" id="sc-all" style="margin-top:10px">Show all 37 states</button>');
  }

  function cropTable(r) {
    return '<div class="table-wrap"><table class="table"><thead><tr><th scope="col">Staple</th><th scope="col" class="r">Production</th><th scope="col" class="r">Months of cover</th><th scope="col" class="r">Price</th></tr></thead><tbody>' +
      C.CROPS.map((c) => { const n = r.national[c.id], d = n.production.before ? ((n.production.after - n.production.before) / n.production.before) * 100 : 0;
        return '<tr><th scope="row">' + A.esc(c.name) + '</th><td class="r num">' + A.signed(d, '%') + '</td><td class="r num">' + (n.monthsOfCover.before === null ? '–' : A.fmt(n.monthsOfCover.before, { dp: 1 }) + ' <span class="muted">to</span> ' + A.fmt(n.monthsOfCover.after, { dp: 1 })) + '</td><td class="r num">' + A.signed(n.priceChange, '%') + '</td></tr>'; }).join('') +
      '</tbody></table></div>';
  }

  /* ---------- map layers ---------- */
  function mapLayers(D, r, metric) {
    const PAL = root.GranaryMap.PAL;
    const bin = (v, e) => e.filter((x) => v >= x).length;
    if (metric === 'ssr') {
      const mk = (k, name) => ({ name, unit: 'staple self-sufficiency, % of demand met by the state\'s own production', source: 'Derived from NAERLS 2024 and FAO 2024 with the scenario levers', updated: 'Scenario',
        value: (c) => { const v = r.states[c].selfSufficiency[k]; return v === null ? null : { v, text: A.pct(v) + ' self-sufficient', status: 'derived' }; },
        color: (v) => PAL.diverge[bin(v - 100, [-60, -30, -5, 5, 30, 60])], legend: { type: 'ramp', colors: PAL.diverge, from: 'relies on others', to: 'large surplus' } });
      return { before: mk('before', 'Staple self-sufficiency now'), after: mk('after', 'Staple self-sufficiency in the scenario') };
    }
    const mk = (k, name) => ({ name, unit: 'people in phases 3 to 5', source: 'Cadre Harmonisé March 2026 projection, adjusted by the scenario', updated: 'Scenario',
      value: (c) => { const p = r.states[c].peopleAtRisk; return p.covered ? { v: p[k], text: A.fmt(p[k]) + ' people' + (k === 'after' && p.change ? ' (' + A.signed(p.change / 1000, 'k', 0) + ')' : ''), status: 'derived' } : null; },
      color: (v) => PAL.people[bin(v, [250000, 600000, 1200000, 2000000])], legend: { type: 'ramp', colors: PAL.people, from: 'fewer', to: '2 million or more', nodata: 'Not covered' } });
    return { before: mk('before', 'People in phase 3 or worse now'), after: mk('after', 'People in phase 3 or worse in the scenario') };
  }

  /* ---------- levers ---------- */
  function leverHtml(D, lv) {
    const cropOpts = (list, sel, none) => (none ? '<option value="">' + none + '</option>' : '') + list.map((c) => '<option value="' + c.id + '"' + (c.id === sel ? ' selected' : '') + '>' + A.esc(c.name) + '</option>').join('');
    const floodOpts = D.states.states.slice().sort((a, b) => a.name.localeCompare(b.name)).filter((s) => lv.floodStates.indexOf(s.code) < 0).map((s) => '<option value="' + s.short + '">' + A.esc(s.name) + (D.flood.states[s.code].risk === 'high' ? ' (high flood risk)' : '') + '</option>').join('');
    return '<section class="glass panel sc-levers" aria-labelledby="lv-h"><div class="panel-head"><div><h2 id="lv-h">Levers</h2><p>Combine as many as you like</p></div><button class="btn btn-quiet" type="button" id="lv-reset"' + (anyLever(lv) ? '' : ' disabled') + '>Reset</button></div>' +
      '<fieldset class="lv"><legend>Rainy season onset delayed by</legend><div class="segmented" role="group" aria-label="Onset delay">' + [0, 2, 4, 6].map((w) => '<button type="button" data-onset="' + w + '" aria-pressed="' + (w === lv.onsetDelayWeeks) + '">' + (w ? w + ' weeks' : 'None') + '</button>').join('') + '</div></fieldset>' +
      '<fieldset class="lv"><legend>Flooding in</legend><div class="chips">' + (lv.floodStates.length ? lv.floodStates.map((c) => '<button type="button" class="chip" data-unflood="' + c.slice(3) + '" aria-label="Remove ' + A.esc(D.byCode[c].name) + '">' + A.esc(D.byCode[c].name) + '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 5l6 6M11 5l-6 6"/></svg></button>').join('') : '<span class="small muted">No states</span>') + '</div>' +
        '<div class="lv-row"><label class="sr-only" for="lv-flood">Add a flooded state</label><select class="select" id="lv-flood"><option value="">Add a state</option>' + floodOpts + '</select><button class="btn" type="button" id="lv-flood-high">All high-risk states</button></div></fieldset>' +
      '<fieldset class="lv"><legend>Pest outbreak</legend><div class="lv-row"><label class="sr-only" for="lv-pest-c">Crop</label><select class="select" id="lv-pest-c">' + cropOpts(RAINFED, lv.pest && lv.pest.crop, 'No outbreak') + '</select>' +
        '<label class="lv-range">Yield loss <input type="range" id="lv-pest-p" min="5" max="60" step="5" value="' + (lv.pest ? lv.pest.pct : 20) + '"' + (lv.pest ? '' : ' disabled') + '><output class="num" for="lv-pest-p">' + (lv.pest ? lv.pest.pct : 20) + '%</output></label></div></fieldset>' +
      '<fieldset class="lv"><legend>Extra exports this season</legend><div class="lv-row"><label class="sr-only" for="lv-ex-c">Crop</label><select class="select" id="lv-ex-c">' + cropOpts(C.CROPS, lv.exportTonnes && lv.exportTonnes.crop, 'No export') + '</select>' +
        '<span class="tr-input"><label class="sr-only" for="lv-ex-t">Tonnes</label><input type="number" id="lv-ex-t" min="0" step="10000" value="' + (lv.exportTonnes ? lv.exportTonnes.tonnes : 100000) + '"' + (lv.exportTonnes ? '' : ' disabled') + '><span class="muted small">t</span></span></div></fieldset>' +
      '<fieldset class="lv"><legend>Release from the national reserve</legend><div class="lv-row"><label class="sr-only" for="lv-rel-c">Grain</label><select class="select" id="lv-rel-c">' + cropOpts(RESERVE, lv.reserveRelease && lv.reserveRelease.crop, 'No release') + '</select>' +
        '<span class="tr-input"><label class="sr-only" for="lv-rel-t">Tonnes</label><input type="number" id="lv-rel-t" min="0" step="5000" value="' + (lv.reserveRelease ? lv.reserveRelease.tonnes : 20000) + '"' + (lv.reserveRelease ? '' : ' disabled') + '><span class="muted small">t</span></span></div>' +
        '<p class="small muted">' + (lv.reserveRelease ? 'Up to the ' + A.fmt(root.GranaryBalance.reserveStock(D, lv.reserveRelease.crop)) + ' t in stock (sample). ' : '') + 'Sent to the states that rely on others, split by the size of their gap.</p></fieldset></section>';
  }

  /* ---------- page ---------- */
  function render(el, ctx) {
    maps.forEach((m) => m.destroy()); maps = [];
    const D = A.D, q = ctx.route.query;
    const lv = levers(D, q);
    const metric = q.get('map') === 'ssr' ? 'ssr' : 'risk';
    const r = S.run(D, lv);
    const active = PRESETS.find(([, , qs]) => { const p = new URLSearchParams(qs); return JSON.stringify(levers(D, p)) === JSON.stringify(lv); });

    el.innerHTML =
      '<header class="page-top"><div class="page-head"><h1>Scenarios</h1><p class="so-what">' + A.esc(summary(D, lv, r)) + '</p>' +
        '<p class="proto-note">Planning approximations, not forecasts. Results describe the next lean season (June 2027), assuming the same demand. Every coefficient is on the <a href="#method">Method page</a>.</p></div>' +
        '<div class="page-actions"><a class="btn" href="#interventions">See current interventions</a></div></header>' +
      '<div class="sc-presets" role="group" aria-label="Ready-made scenarios"><span class="small muted">Try</span>' + PRESETS.map(([id, t, qs]) => '<a class="btn' + (active && active[0] === id ? '" aria-current="true' : '') + '" href="#scenarios?' + qs + '&keep=1">' + A.esc(t) + '</a>').join('') + '</div>' +
      '<div class="sc-layout">' + leverHtml(D, lv) +
        '<div class="sc-main">' + kpis(r) +
          '<section class="glass panel" aria-labelledby="scm-h"><div class="panel-head"><div><h2 id="scm-h">Before and after</h2><p>Same colour scale on both maps</p></div><div class="segmented" role="group" aria-label="Maps show">' + [['risk', 'People at risk'], ['ssr', 'Self-sufficiency']].map(([v, t]) => '<button type="button" data-map="' + v + '" aria-pressed="' + (v === metric) + '">' + t + '</button>').join('') + '</div></div>' +
            '<div class="tr-maps"><figure><figcaption><b>Now</b> <span class="small muted">' + (metric === 'risk' ? 'June to August 2026 projection' : '2024 harvest') + '</span></figcaption><div id="sc-a"></div></figure><figure><figcaption><b>Scenario</b> <span class="small muted">Next lean season</span></figcaption><div id="sc-b"></div></figure></div></section>' +
        '</div></div>' +
      '<div class="bento">' +
        '<section class="glass panel span-2" aria-labelledby="st-h"><div class="panel-head"><div><h2 id="st-h">States most affected</h2><p>Ranked by the change in people in phase 3 or worse</p></div>' + A.label('derived') + '</div><div id="sc-states">' + stateTable(D, r, false) + '</div></section>' +
        '<section class="glass panel span-2" aria-labelledby="sk-h"><div class="panel-head"><div><h2 id="sk-h">By staple, nationally</h2><p>Change in production, months of cover at the next lean season, and price</p></div>' + A.label('derived') + '</div>' + cropTable(r) +
          '<h3 class="sub-h">How it is worked out</h3><ul class="pl-why"><li>Each week of late onset cuts cereal and legume yields by ' + S.COEFFICIENTS.YIELD_LOSS_PER_WEEK['North West'] + '% in the north, ' + S.COEFFICIENTS.YIELD_LOSS_PER_WEEK['North Central'] + '% in the middle belt and ' + S.COEFFICIENTS.YIELD_LOSS_PER_WEEK['South West'] + '% in the south. Roots lose ' + S.COEFFICIENTS.ROOT_FACTOR * 100 + '% as much.</li><li>Floods cut each crop by a set share (rice ' + S.COEFFICIENTS.FLOOD_LOSS.rice + '%) and add ' + S.COEFFICIENTS.FLOOD_AFFECTED_SHARE + '% of the state\'s population to people at risk.</li><li>Prices move ' + Math.abs(S.COEFFICIENTS.PRICE_ELASTICITY) + '% for each 1% change in supply, capped at ' + S.COEFFICIENTS.PRICE_CAP + '%. Each 1% price rise adds ' + S.COEFFICIENTS.RISK_PER_PRICE + '% to people in phase 3 or worse.</li></ul></section>' +
      '</div>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data. Scenario results are illustrative planning estimates.</p>';

    const L = mapLayers(D, r, metric);
    maps = [['#sc-a', L.before], ['#sc-b', L.after]].map(([s, layer]) => root.GranaryMap.create(el.querySelector(s), { layer: 'sc', extraLayers: { sc: layer }, onOpen: (c) => A.go('#state/' + c.slice(3)) }));

    const apply = (changes) => { const next = Object.assign({}, lv, changes); A.setQuery(Object.assign(toQuery(next), { map: metric === 'risk' ? null : metric })); render(el, Object.assign({}, ctx, { route: A.parse() })); };
    const refocus = (sel) => { const x = el.querySelector(sel); if (x) x.focus(); };
    el.querySelectorAll('[data-onset]').forEach((b) => b.addEventListener('click', () => { apply({ onsetDelayWeeks: +b.dataset.onset }); refocus('[data-onset="' + b.dataset.onset + '"]'); }));
    el.querySelectorAll('[data-unflood]').forEach((b) => b.addEventListener('click', () => { apply({ floodStates: lv.floodStates.filter((c) => c !== 'NG-' + b.dataset.unflood) }); refocus('#lv-flood'); }));
    el.querySelector('#lv-flood').addEventListener('change', (e) => { if (e.target.value) { apply({ floodStates: lv.floodStates.concat('NG-' + e.target.value) }); refocus('#lv-flood'); } });
    el.querySelector('#lv-flood-high').addEventListener('click', () => { apply({ floodStates: D.states.states.filter((s) => D.flood.states[s.code].risk === 'high').map((s) => s.code) }); refocus('#lv-flood-high'); });
    const pestC = el.querySelector('#lv-pest-c'), pestP = el.querySelector('#lv-pest-p');
    pestC.addEventListener('change', () => { apply({ pest: pestC.value ? { crop: pestC.value, pct: +pestP.value } : null }); refocus('#lv-pest-c'); });
    pestP.addEventListener('input', () => { el.querySelector('output[for="lv-pest-p"]').textContent = pestP.value + '%'; });
    pestP.addEventListener('change', () => { if (pestC.value) { apply({ pest: { crop: pestC.value, pct: +pestP.value } }); refocus('#lv-pest-p'); } });
    const num = (id, cropId, key) => {
      const c = el.querySelector(cropId), t = el.querySelector(id);
      const go = () => { const n = Math.max(0, Math.round(+t.value || 0)); apply({ [key]: c.value && n > 0 ? { crop: c.value, tonnes: n } : null }); };
      c.addEventListener('change', () => { go(); refocus(cropId); });
      t.addEventListener('change', () => { go(); refocus(id); });
    };
    num('#lv-ex-t', '#lv-ex-c', 'exportTonnes'); num('#lv-rel-t', '#lv-rel-c', 'reserveRelease');
    el.querySelector('#lv-reset').addEventListener('click', () => { apply({ onsetDelayWeeks: 0, floodStates: [], pest: null, exportTonnes: null, reserveRelease: null }); refocus('[data-onset="0"]'); });
    el.querySelectorAll('[data-map]').forEach((b) => b.addEventListener('click', () => { A.setQuery({ map: b.dataset.map === 'risk' ? null : b.dataset.map }); render(el, Object.assign({}, ctx, { route: A.parse() })); refocus('[data-map="' + b.dataset.map + '"]'); }));
    el.querySelector('#sc-states').addEventListener('click', (e) => { if (e.target.id === 'sc-all') el.querySelector('#sc-states').innerHTML = stateTable(D, r, true); });
    A.onLeave(() => { maps.forEach((m) => m.destroy()); maps = []; });
  }

  A.register('scenarios', { render });
})(window);
