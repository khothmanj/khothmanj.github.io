/*
 * Granary map (GranaryMap): Nigeria's 36 states and the FCT as SVG, drawn with d3-geo and topojson-client.
 * - Layers with colour-blind safe palettes and a legend that names the unit and the source.
 * - Hover (or tap on touch screens) shows a glass panel; click opens the state; Shift-click or Compare
 *   mode selects up to three states to compare.
 * - Wheel or buttons to zoom, drag to pan, reset. Arrow keys move between neighbouring states, Enter
 *   opens, Space adds to compare. The view also offers a full data table for screen readers.
 * - Overlays: geopolitical zones and agro-ecological zones, as dashed outlines.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore;
  const W = 800, H = 690;

  /* ---------- palettes (colour-blind safe) ---------- */
  const PAL = {
    risk: ['#EEE6D3', '#E2C189', '#CC8A57', '#9A4733'],
    // Cadre Harmonisé phase colours, softened but in the official order and hue so they read the same.
    phase: { 1: '#D5EBCB', 2: '#F2DF7C', 3: '#E8A25A', 4: '#C4503F', 5: '#7A2A27' },
    people: ['#F2EBD9', '#E5CF9F', '#D0AA67', '#A67B3A', '#6B4A1F'],
    diverge: ['#9A5520', '#D79A5A', '#EFD9BA', '#E9E7E0', '#BCD2E0', '#6E9BBD', '#35658C'],
    rain: ['#94643A', '#D7BC86', '#ECE6D5', '#86BDB4', '#2F7A70'],
    cool: ['#E5EAEE', '#C1CCD7', '#93A6B8', '#667F97', '#425B73'],
  };
  const bin = (v, edges) => { let i = 0; while (i < edges.length && v >= edges[i]) i++; return i; };

  // Each layer: value(code) -> { v, text, status } or null for no data; color(v); legend.
  function layers(cropOverride) {
    const D = A.D, d = A.derived, P = D.ch.periods[A.chPeriod ? A.chPeriod() : 'projected_jun_aug_2026'], ch = P.states;
    const chWhen = P === D.ch.periods.projected_jun_aug_2026 ? 'June to August 2026 projection' : 'September to December 2025, current';
    const crop = cropOverride || A.parse().query.get('crop') || 'maize';
    const cropName = (C.cropById[crop] || C.cropById.maize).name;
    const feed = A.feed.sim.state;
    return {
      risk: {
        name: 'Food security risk index', unit: 'index 0 to 100, higher is worse', source: 'Granary composite, from sourced and sample inputs (see Method)', updated: 'Recalculated with the live feed',
        value: (c) => { const r = d.risk.states[c]; return { v: r.score, text: A.fmt(r.score, { dp: 0 }) + ' · ' + r.band.label, status: r.partial ? 'derived' : 'derived', note: r.partial ? 'Partial: not covered by the Cadre Harmonisé' : '' }; },
        color: (v) => PAL.risk[bin(v, [25, 45, 65])],
        legend: { type: 'cats', items: [['Low', PAL.risk[0], 'below 25'], ['Moderate', PAL.risk[1], '25 to 44'], ['High', PAL.risk[2], '45 to 64'], ['Severe', PAL.risk[3], '65 and above']] },
      },
      phase: {
        name: 'Cadre Harmonisé phase (highest LGA)', unit: 'phase 1 to 5, ' + chWhen, source: 'Cadre Harmonisé (HDX, CC BY)', updated: P.label,
        value: (c) => (ch[c] ? { v: ch[c].worstLgaPhase, text: 'Highest LGA classification: phase ' + ch[c].worstLgaPhase, status: 'sourced' } : null),
        color: (v) => PAL.phase[v], label: (c, val) => (val ? String(val.v) : ''),
        legend: { type: 'cats', items: [['1 Minimal', PAL.phase[1]], ['2 Stressed', PAL.phase[2]], ['3 Crisis', PAL.phase[3]], ['4 Emergency', PAL.phase[4]], ['5 Catastrophe', PAL.phase[5]]], nodata: 'Not covered' },
      },
      people: {
        name: 'People in crisis or worse', unit: 'people in phases 3 to 5, ' + chWhen, source: 'Cadre Harmonisé', updated: P.label,
        value: (c) => (ch[c] ? { v: ch[c].phase35, text: A.fmt(ch[c].phase35) + ' people', status: 'sourced' } : null),
        color: (v) => PAL.people[bin(v, [250000, 600000, 1200000, 2000000])],
        legend: { type: 'ramp', colors: PAL.people, from: 'fewer', to: '2 million or more', nodata: 'Not covered' },
      },
      production: {
        name: cropName + ' production', unit: 'tonnes, 2024 wet season', source: 'NAERLS 2024 Agricultural Performance Survey', updated: '2024 survey', crop: true,
        value: (c) => { const p = D.production.crops[crop]; const r = p && p.states[c]; return r ? { v: r.production_t, text: A.fmt(r.production_t) + ' t (' + ((r.production_t / p.national.production_t) * 100).toFixed(1) + '% of national)', status: 'sourced' } : null; },
        color: (v) => PAL.people[bin(v, [50000, 150000, 400000, 1000000])],
        legend: { type: 'ramp', colors: PAL.people, from: 'under 50,000 t', to: 'over 1 million t', nodata: 'Not grown' },
      },
      supply: {
        name: cropName + ' supply against demand', unit: '% surplus or gap against demand, 2024 harvest', source: 'NAERLS 2024 survey and FAO food balance 2024 (derived)', updated: '2024 survey', crop: true,
        value: (c) => { const r = d.balance[crop].states[c]; if (!r || !r.demand || !d.balance[crop].national.stateData) return null; const g = ((r.production - r.demand) / r.demand) * 100; return { v: g, text: A.signed(g, '%', 0) + ' (' + (g < 0 ? 'relies on other states' : 'surplus') + ')', status: 'derived' }; },
        color: (v) => PAL.diverge[bin(v, [-60, -30, -5, 5, 30, 60])],
        legend: { type: 'ramp', colors: PAL.diverge, from: 'gap', to: 'surplus' },
      },
      price: {
        name: 'Staple price change', unit: '% change in staple prices, June 2026 on June 2025', source: 'WFP prices (Adamawa, Borno, Yobe); sample elsewhere', updated: 'June 2026',
        value: (c) => { const v = root.GranaryRisk.priceChange(D, c); return v === null ? null : { v, text: A.signed(v, '%') + ' on a year ago', status: D.pricesWfp.states[c] ? 'sourced' : 'sample' }; },
        color: (v) => PAL.diverge.slice().reverse()[bin(v, [-10, -2, 2, 10, 20, 30])],
        legend: { type: 'ramp', colors: PAL.diverge.slice().reverse(), from: 'falling', to: 'rising fast' },
      },
      rain: {
        name: 'Rainfall against normal', unit: '% of the long-term average, latest dekad', source: 'Simulated live feed', updated: 'Live (simulated)',
        value: (c) => (feed.rain[c] === null || feed.rain[c] === undefined ? null : { v: feed.rain[c], text: feed.rain[c] + '% of normal', status: 'simulated' }),
        color: (v) => PAL.rain[bin(v, [70, 90, 110, 130])],
        legend: { type: 'ramp', colors: PAL.rain, from: 'below 70%', to: 'above 130%', nodata: 'Rains not yet established' },
      },
      onset: {
        name: 'Rainy season onset against normal', unit: 'days earlier (−) or later (+) than normal', source: 'Illustrative sample (NiMet holds the real forecast)', updated: 'Season forecast',
        value: (c) => { const s = D.season.states[c]; const v = s.onset - s.normalOnset; return { v, text: (v === 0 ? 'On time' : Math.abs(v) + ' days ' + (v > 0 ? 'late' : 'early')) + ' · ' + C.doyToDate(s.onset).label, status: 'sample' }; },
        color: (v) => PAL.rain.slice().reverse()[bin(v, [-10, -3, 3, 10])],
        legend: { type: 'ramp', colors: PAL.rain.slice().reverse(), from: 'early', to: 'late' },
      },
      coverage: {
        name: 'Food assistance coverage', unit: 'people reached as % of people in phases 3 to 5', source: 'Sample interventions against the Cadre Harmonisé', updated: 'Monthly',
        value: (c) => { if (!ch[c]) return null; const reached = C.sum(D.interventions.interventions.filter((i) => i.state === c && i.type === 'assistance').map((i) => i.peopleReached)); const v = ch[c].phase35 ? (reached / ch[c].phase35) * 100 : 0; return { v, text: A.fmt(v, { dp: 1 }) + '% of people in need reached', status: 'sample' }; },
        color: (v) => PAL.cool[bin(v, [1, 2.5, 5, 10])],
        legend: { type: 'ramp', colors: PAL.cool, from: 'under 1%', to: 'over 10%', nodata: 'Not covered' },
      },
      completeness: {
        name: 'Reporting completeness', unit: '% of this week\'s submissions received from the state office', source: 'Simulated live feed', updated: 'Live (simulated)',
        value: (c) => { const r = feed.completeness['office-' + c]; const v = Math.round((r.received / r.due) * 100); return { v, text: v + '% received', status: 'simulated' }; },
        color: (v) => PAL.cool[bin(v, [60, 75, 85, 95])],
        legend: { type: 'ramp', colors: PAL.cool, from: 'under 60%', to: '95% or more' },
      },
    };
  }
  const LAYER_ORDER = ['risk', 'phase', 'people', 'supply', 'price', 'rain', 'onset', 'coverage', 'completeness'];

  const luminance = (hex) => { const n = parseInt(hex.slice(1), 16); const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

  function legendHtml(L) {
    const g = L.legend;
    let html = '';
    if (g.type === 'cats') html = '<div class="legend-cats">' + g.items.map((i) => '<span title="' + A.esc(i[2] || '') + '"><i style="background:' + i[1] + '"></i>' + A.esc(i[0]) + '</span>').join('') + '</div>';
    else html = '<div class="legend-ramp"><span>' + A.esc(g.from) + '</span><span class="bar">' + g.colors.map((c) => '<span style="background:' + c + '"></span>').join('') + '</span><span>' + A.esc(g.to) + '</span></div>';
    if (g.nodata) html += '<span class="legend-cats"><span><i class="hatch"></i>' + A.esc(g.nodata) + '</span></span>';
    return html + '<span>' + A.esc(L.unit) + '</span><span class="src">Source: ' + A.esc(L.source) + '</span>';
  }

  // Key indicators for the hover panel.
  function tipHtml(code, L, val, pinned) {
    const D = A.D, d = A.derived, s = D.byCode[code];
    const ch = D.ch.periods[A.chPeriod ? A.chPeriod() : 'projected_jun_aug_2026'].states[code];
    const r = d.risk.states[code];
    const bk = root.GranaryRisk.basket(D, code);
    const months = ['2025-01', '2025-04', '2025-07', '2025-10', '2026-01', '2026-03', '2026-05', '2026-06'];
    const trend = months.map((m) => root.GranaryRisk.basket(D, code, m).cost);
    return '<h3>' + A.esc(s.name) + '</h3>' +
      '<div class="tip-value"><span>' + A.esc(L.name) + '</span>' + (val ? A.label(val.status) : A.label('not covered')) + '</div>' +
      '<div class="tip-value"><b>' + (val ? A.esc(val.text) : 'No data for this layer') + '</b></div>' +
      '<dl><dt>Risk</dt><dd>' + A.esc(r.score) + ' · ' + A.esc(r.band.label) + '</dd>' +
      '<dt>People in phase 3+</dt><dd>' + (ch ? A.fmt(ch.phase35) : 'Not covered') + '</dd>' +
      '<dt>Staple self-sufficiency</dt><dd>' + A.pct(r.components.availability.value) + '</dd>' +
      '<dt>Food basket ÷ minimum wage</dt><dd>' + A.esc(bk.affordability) + '</dd></dl>' +
      '<div class="spark">' + A.spark(trend) + '<span>Food basket cost, Jan 2025 to Jun 2026</span></div>' +
      A.updated(L.updated) +
      (pinned ? '<div class="tip-actions"><a class="btn btn-primary" href="#state/' + code.slice(3) + '">Open state profile</a><button class="btn" type="button" data-compare="' + code + '">Compare</button></div>' : '');
  }

  let uid = 0;
  function create(container, opts) {
    const hid = 'g-hatch-' + (++uid);
    const D = A.D;
    // Views can add their own layers (for example the export scenario's before and after maps).
    const allLayers = () => Object.assign(layers(opts.crop), opts.extraLayers || {});
    const topo = D.topoStates;
    const obj = topo.objects[Object.keys(topo.objects)[0]];
    const fc = root.topojson.feature(topo, obj);
    const projection = root.d3.geoMercator().fitExtent([[12, 12], [W - 12, H - 12]], fc);
    const path = root.d3.geoPath(projection);
    const feats = fc.features.map((f) => ({ code: f.id, d: path(f), c: path.centroid(f), area: path.area(f), bounds: path.bounds(f) }));
    const byCode = Object.fromEntries(feats.map((f) => [f.code, f]));
    const zoneOf = (g) => D.byCode[g.id].zone, aezOf = (g) => D.byCode[g.id].aez;
    const zoneMesh = path(root.topojson.mesh(topo, obj, (a, b) => a !== b && zoneOf(a) !== zoneOf(b)));
    const aezMesh = path(root.topojson.mesh(topo, obj, (a, b) => a !== b && aezOf(a) !== aezOf(b)));
    const tip = document.getElementById('map-tip');
    let layerId = opts.layer || 'risk', overlay = opts.overlay || '', focus = null, compare = (opts.compare || []).slice(), compareMode = false;
    let k = 1, tx = 0, ty = 0, pinned = null, dim = opts.dim || null;

    container.innerHTML =
      '<div class="map-stage" tabindex="0" role="group" aria-roledescription="map" aria-label="Map of Nigeria\'s states. Use the arrow keys to move between states, Enter to open a state, Space to add it to the comparison.">' +
        '<svg viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"><defs><pattern id="' + hid + '" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--surface-2)"/><rect width="1.4" height="6" fill="var(--nodata)"/></pattern></defs>' +
        '<g class="zoom">' + feats.map((f) => '<path class="map-state" data-code="' + f.code + '" d="' + f.d + '"/>').join('') +
        '<path class="map-overlay" data-overlay="zones" d="' + zoneMesh + '" style="display:none"/><path class="map-overlay" data-overlay="aez" d="' + aezMesh + '" style="display:none"/><g class="labels"></g></g></svg>' +
        '<div class="map-zoom"><button type="button" data-z="in" aria-label="Zoom in"><svg viewBox="0 0 16 16"><path d="M8 3.5v9M3.5 8h9"/></svg></button><button type="button" data-z="out" aria-label="Zoom out"><svg viewBox="0 0 16 16"><path d="M3.5 8h9"/></svg></button><button type="button" data-z="reset" aria-label="Reset the map view"><svg viewBox="0 0 16 16"><path d="M3 8a5 5 0 1 0 1.5-3.6M3 3v3h3"/></svg></button></div>' +
      '</div><div class="legend" data-legend></div>';
    const stage = container.querySelector('.map-stage');
    const svg = stage.querySelector('svg'), g = svg.querySelector('.zoom'), labelsG = svg.querySelector('.labels');
    const paths = Object.fromEntries([...svg.querySelectorAll('.map-state')].map((p) => [p.dataset.code, p]));

    function paint() {
      const L = allLayers()[layerId];
      let labels = '';
      feats.forEach((f) => {
        const val = L.value(f.code);
        const fill = val ? L.color(val.v) : 'url(#' + hid + ')';
        const p = paths[f.code];
        p.setAttribute('fill', fill);
        p.classList.toggle('is-compare', compare.indexOf(f.code) >= 0);
        p.classList.toggle('is-focus', focus === f.code);
        p.classList.toggle('is-dim', !!dim && !dim(f.code));
        // Labels: short name where there's room at this zoom; phase numbers on every covered state.
        const room = f.area * k * k;
        // Full names where the state is big enough at this zoom, codes where it is smaller, nothing in the
        // smallest states (they're named on hover, focus and zoom).
        const name = f.code === 'NG-FC' ? 'FCT' : room > 7000 ? D.byCode[f.code].name : D.byCode[f.code].short;
        const extra = L.label ? L.label(f.code, val) : '';
        const text = room > 2600 ? name + (extra ? ' · ' + extra : '') : room > 700 ? (extra || name) : extra;
        if (text) {
          const light = val && fill[0] === '#' && luminance(fill) < 0.25;
          labels += '<text class="map-label' + (light ? ' light' : '') + '" x="' + f.c[0].toFixed(1) + '" y="' + (f.c[1] + 3).toFixed(1) + '" style="font-size:' + (10.8 / Math.sqrt(k)).toFixed(2) + 'px;stroke-width:' + (2.4 / Math.sqrt(k)).toFixed(2) + 'px">' + A.esc(text) + '</text>';
        }
      });
      labelsG.innerHTML = labels;
      container.querySelector('[data-legend]').innerHTML = legendHtml(L);
      svg.querySelectorAll('.map-overlay').forEach((o) => { o.style.display = o.dataset.overlay === overlay ? '' : 'none'; }); // SVG ignores the hidden attribute
      stage.setAttribute('aria-label', 'Map of Nigeria\'s states showing ' + L.name.toLowerCase() + '. Use the arrow keys to move between states, Enter to open a state, Space to add it to the comparison.');
    }
    const applyZoom = () => { g.setAttribute('transform', 'translate(' + tx.toFixed(1) + ' ' + ty.toFixed(1) + ') scale(' + k.toFixed(3) + ')'); paint(); };
    function zoomAt(factor, cx, cy) {
      const nk = C.clamp(k * factor, 1, 8);
      tx = cx - ((cx - tx) * nk) / k; ty = cy - ((cy - ty) * nk) / k; k = nk;
      if (k === 1) { tx = 0; ty = 0; }
      tx = C.clamp(tx, W - W * k, 0); ty = C.clamp(ty, H - H * k, 0);
      applyZoom();
    }
    const svgPoint = (e) => { const r = svg.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };

    /* ---------- tooltip ---------- */
    function showTip(code, x, y, pin) {
      const L = allLayers()[layerId];
      tip.innerHTML = tipHtml(code, L, L.value(code), pin);
      tip.hidden = false; tip.classList.toggle('pinned', !!pin);
      const w = tip.offsetWidth, h = tip.offsetHeight;
      let left = x + 16, top = y + 16;
      if (left + w > innerWidth - 12) left = x - w - 16;
      if (top + h > innerHeight - 12) top = Math.max(12, y - h - 16);
      tip.style.left = Math.max(12, left) + 'px'; tip.style.top = top + 'px';
      Object.values(paths).forEach((p) => p.classList.toggle('is-hover', p.dataset.code === code));
      if (opts.onHover) opts.onHover(code);
    }
    function hideTip(force) { if (pinned && !force) return; pinned = null; tip.hidden = true; Object.values(paths).forEach((p) => p.classList.remove('is-hover')); }
    tip.addEventListener('click', (e) => { const b = e.target.closest('[data-compare]'); if (b) { toggleCompare(b.dataset.compare); hideTip(true); } });
    const tipForState = (code) => { const r = paths[code].getBoundingClientRect(); showTip(code, r.left + r.width / 2, r.top + r.height / 2, false); };

    function toggleCompare(code) {
      if (!code || !byCode[code]) return;
      const i = compare.indexOf(code);
      if (i >= 0) compare.splice(i, 1); else { if (compare.length >= 3) compare.shift(); compare.push(code); }
      paint();
      if (opts.onCompare) opts.onCompare(compare.slice());
    }

    /* ---------- pointer: hover, click, drag, wheel ---------- */
    let drag = null;
    stage.addEventListener('pointerdown', (e) => { if (e.target.closest('.map-zoom')) return; drag = { x: e.clientX, y: e.clientY, tx, ty, moved: false, type: e.pointerType }; try { stage.setPointerCapture(e.pointerId); } catch (err) { /* pointer already released */ } });
    stage.addEventListener('pointermove', (e) => {
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true;
        if (drag.moved && k > 1) { const r = svg.getBoundingClientRect(); tx = C.clamp(drag.tx + (dx / r.width) * W, W - W * k, 0); ty = C.clamp(drag.ty + (dy / r.height) * H, H - H * k, 0); g.setAttribute('transform', 'translate(' + tx + ' ' + ty + ') scale(' + k + ')'); stage.classList.add('dragging'); hideTip(true); }
        return;
      }
      if (e.pointerType !== 'mouse') return;
      const p = e.target.closest('.map-state');
      if (p) showTip(p.dataset.code, e.clientX, e.clientY, false); else hideTip();
    });
    stage.addEventListener('pointerleave', () => { if (!drag) hideTip(); });
    stage.addEventListener('pointerup', (e) => {
      const was = drag; drag = null; stage.classList.remove('dragging');
      if (!was || was.moved) return;
      const p = document.elementFromPoint(e.clientX, e.clientY);
      const st = p && p.closest && p.closest('.map-state');
      if (!st) { hideTip(true); return; }
      const code = st.dataset.code;
      if (was.type !== 'mouse') { pinned = code; showTip(code, e.clientX, e.clientY, true); return; }
      if (e.shiftKey || compareMode) toggleCompare(code); else if (opts.onOpen) opts.onOpen(code);
    });
    stage.addEventListener('wheel', (e) => { e.preventDefault(); const [x, y] = svgPoint(e); zoomAt(e.deltaY < 0 ? 1.25 : 0.8, x, y); }, { passive: false });
    stage.querySelector('.map-zoom').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.z === 'reset') { k = 1; tx = 0; ty = 0; applyZoom(); } else zoomAt(b.dataset.z === 'in' ? 1.5 : 1 / 1.5, W / 2, H / 2);
    });
    document.addEventListener('pointerdown', (e) => { if (pinned && !tip.contains(e.target) && !stage.contains(e.target)) hideTip(true); });

    /* ---------- keyboard: move between neighbours ---------- */
    stage.addEventListener('focus', () => { if (!focus) { focus = opts.startState || 'NG-FC'; paint(); } tipForState(focus); });
    stage.addEventListener('blur', () => { hideTip(true); });
    stage.addEventListener('keydown', (e) => {
      if (!focus) { focus = opts.startState || 'NG-FC'; paint(); }
      const dirs = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (dirs[e.key]) {
        e.preventDefault();
        const [dx, dy] = dirs[e.key], from = byCode[focus].c;
        // Best neighbour in that direction; fall back to any state in that direction.
        const cands = (D.byCode[focus].neighbours.length ? D.byCode[focus].neighbours : Object.keys(byCode)).map((c) => {
          const v = [byCode[c].c[0] - from[0], byCode[c].c[1] - from[1]], len = Math.hypot(v[0], v[1]) || 1;
          return { c, cos: (v[0] * dx + v[1] * dy) / len, len };
        }).filter((x) => x.cos > 0.35).sort((a, b) => b.cos / Math.sqrt(b.len) - a.cos / Math.sqrt(a.len));
        if (cands.length) { focus = cands[0].c; paint(); tipForState(focus); if (opts.onFocus) opts.onFocus(focus); }
      } else if (e.key === 'Enter') { e.preventDefault(); if (opts.onOpen) opts.onOpen(focus); }
      else if (e.key === ' ') { e.preventDefault(); toggleCompare(focus); }
      else if (e.key === 'Escape') { hideTip(true); }
      else if (e.key === '+' || e.key === '=') zoomAt(1.5, W / 2, H / 2);
      else if (e.key === '-') zoomAt(1 / 1.5, W / 2, H / 2);
    });

    const onTheme = () => paint();
    document.addEventListener('granary:theme', onTheme);
    // Zoom so a set of states fills the map (used by the area filter).
    function fitTo(codes) {
      if (!codes || !codes.length || codes.length >= feats.length) { k = 1; tx = 0; ty = 0; applyZoom(); return; }
      const bs = codes.map((c) => byCode[c] && byCode[c].bounds).filter(Boolean);
      const x0 = Math.min(...bs.map((b) => b[0][0])), y0 = Math.min(...bs.map((b) => b[0][1])), x1 = Math.max(...bs.map((b) => b[1][0])), y1 = Math.max(...bs.map((b) => b[1][1]));
      k = C.clamp(0.82 * Math.min(W / (x1 - x0), H / (y1 - y0)), 1, 4);
      tx = C.clamp(W / 2 - k * (x0 + x1) / 2, W - W * k, 0); ty = C.clamp(H / 2 - k * (y0 + y1) / 2, H - H * k, 0);
      applyZoom();
    }
    if (opts.fit) fitTo(opts.fit); else applyZoom();
    return {
      setDim(fn) { dim = fn; paint(); }, fitTo,
      setLayer(id) { layerId = id; paint(); }, setOverlay(o) { overlay = o; paint(); }, refresh: paint,
      setCompareMode(on) { compareMode = on; }, getCompare: () => compare.slice(), setCompare(list) { compare = list.slice(0, 3); paint(); },
      destroy() { document.removeEventListener('granary:theme', onTheme); hideTip(true); },
      layer: () => allLayers()[layerId],
    };
  }

  root.GranaryMap = { create, layers, LAYER_ORDER, PAL };
})(window);
