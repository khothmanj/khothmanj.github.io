/*
 * Risk and early warning (#alerts?type=flood&severity=high&status=open&state=BO).
 * One ranked list of alerts: standing ones from the season's data (floods, conflict, prices far above a year
 * ago) and ones the simulated feed raises as reports arrive (delayed onset, dry spells, pests, weekly price
 * spikes, late data). Each shows severity, states and people at risk, the trigger, the recommended action,
 * the responsible institution and a status anyone can move on. Analysts can edit thresholds.
 * Statuses and thresholds are saved on this device only.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp, C = root.GranaryCore, AL = root.GranaryAlerts;
  const SEV = { high: ['High', 'bad', 'alert'], medium: ['Medium', 'warn', 'dot'], low: ['Low', '', 'minus'] };
  const STATUS_TONE = { new: ['New', 'gold', 'dot'], acknowledged: ['Acknowledged', 'info', 'eye'], 'in progress': ['In progress', 'warn', 'clock'], resolved: ['Resolved', 'good', 'check'] };
  const FIELDS = [
    ['price_spike_week_pct', 'Weekly price rise above', '%'], ['price_spike_year_pct', 'Price rise on a year ago above', '%'],
    ['rain_below_normal_pct', 'Rainfall below', '% of normal'], ['onset_delay_days', 'Onset late by more than', 'days'],
    ['pest_hectares', 'Pest outbreak larger than', 'ha'], ['flood_lgas_high', 'LGAs at high flood risk, at least', 'LGAs'],
    ['conflict_index', 'Conflict index, at least', 'of 100'], ['late_submission_days', 'Data late by more than', 'days'],
  ];
  const PAGE = 12;
  let map = null, unsub = null;

  const statuses = () => { try { return JSON.parse(A.pref('alertStatus') || '{}'); } catch (e) { return {}; } };
  const savedT = () => { try { return JSON.parse(A.pref('alertThresholds') || 'null'); } catch (e) { return null; } };
  const allAlerts = (D) => AL.merge(AL.standing(D, savedT() || undefined), A.feed.sim.state.alerts, statuses());

  function card(D, a, st) {
    const [sl, stone, ssym] = SEV[a.severity], [tl, ttone, tsym] = STATUS_TONE[a.status];
    const saved = st[a.id];
    const where = a.states.length ? a.states.map((c) => '<a href="#state/' + c.slice(3) + '">' + A.esc(D.byCode[c].name) + '</a>').join(', ') : 'National';
    return '<li class="glass al-card' + (a.status === 'resolved' ? ' is-resolved' : '') + '" data-id="' + A.esc(a.id) + '">' +
      '<div class="al-top">' + A.status(sl, stone, ssym) + '<span class="muted small">' + A.esc(AL.TYPES[a.type] || a.type) + '</span><span class="al-status">' + A.status(tl, ttone, tsym) + '</span></div>' +
      '<h3>' + A.esc(a.title) + '</h3>' +
      '<dl class="al-dl"><dt>Where</dt><dd>' + where + (a.peopleAtRisk ? ' <span class="muted">· ' + A.fmt(a.peopleAtRisk) + ' people in phase 3 or worse</span>' : '') + '</dd>' +
        '<dt>Trigger</dt><dd>' + A.esc(a.trigger.rule) + ' <span class="muted">(value ' + A.esc(A.fmt(a.trigger.value, { dp: 1, compact: false })) + ', threshold ' + A.esc(A.fmt(a.trigger.threshold, { compact: false })) + ')</span></dd>' +
        '<dt>Recommended</dt><dd>' + A.esc(a.action) + '</dd>' +
        '<dt>Responsible</dt><dd>' + A.esc(a.institution) + '</dd></dl>' +
      '<div class="al-foot"><span class="small muted">' + (a.standing ? 'Raised at the start of the week' : 'Raised ' + A.watTime(a.raised) + ' WAT') + ' ' + A.label(a.dataStatus) + (saved ? ' · ' + A.esc(STATUS_TONE[saved.status][0]) + ' by ' + A.esc(saved.by) + ' at ' + A.esc(saved.at) : '') + '</span>' +
        '<div class="segmented al-move" role="group" aria-label="Set status for: ' + A.esc(a.title) + '">' + AL.STATUSES.map((s) => '<button type="button" data-s="' + s + '" aria-pressed="' + (s === a.status) + '">' + STATUS_TONE[s][0] + '</button>').join('') + '</div></div></li>';
  }

  function thresholdsPanel(canEdit) {
    const T = A.feed.sim.thresholds, custom = !!savedT();
    return '<section class="glass panel" aria-labelledby="at-h"><div class="panel-head"><div><h2 id="at-h">Alert thresholds</h2><p>' + (custom ? 'Custom thresholds saved on this device' : 'Granary\'s defaults') + '</p></div>' + (custom ? A.status('Custom', 'gold', 'dot') : '') + '</div>' +
      (canEdit ? '' : '<p class="small" style="margin-bottom:10px">' + A.status('Only analysts can change thresholds.', '', 'info') + ' <a href="#alerts?role=analyst">View as an analyst</a></p>') +
      '<form id="at-form" class="al-form" novalidate>' + FIELDS.map(([k, lab, unit]) => '<label><span>' + A.esc(lab) + '</span><span class="tr-input"><input type="number" min="0" step="any" inputmode="decimal" name="' + k + '" value="' + T[k] + '"' + (canEdit ? '' : ' disabled') + '><span class="muted small">' + A.esc(unit) + '</span></span></label>').join('') +
      (canEdit ? '<div class="tr-actions"><button class="btn btn-primary" type="submit">Apply and save on this device</button><button class="btn" type="button" id="at-reset"' + (custom ? '' : ' disabled') + '>Reset to defaults</button></div><p class="small" id="at-msg" role="status"></p>' : '') +
      '</form><p class="small muted">New thresholds replay this morning\'s simulated feed, so the list shows what would have been raised.</p></section>';
  }

  function layer(list) {
    const PAL = root.GranaryMap.PAL.people;
    const count = {};
    list.filter((a) => a.status !== 'resolved').forEach((a) => a.states.forEach((c) => { count[c] = (count[c] || 0) + 1; }));
    return {
      name: 'Open alerts', unit: 'open alerts per state', source: 'Granary alerts from sample data and the simulated feed', updated: 'Live (simulated)',
      value: (c) => ({ v: count[c] || 0, text: (count[c] || 0) + ((count[c] || 0) === 1 ? ' open alert' : ' open alerts'), status: 'simulated' }),
      color: (v) => PAL[[1, 2, 3, 4].filter((e) => v >= e).length], legend: { type: 'ramp', colors: PAL, from: 'none', to: '4 or more' },
    };
  }

  function render(el, ctx) {
    if (map) { map.destroy(); map = null; }
    if (unsub) { unsub(); unsub = null; }
    const D = A.D, q = ctx.route.query;
    const f = { type: AL.TYPES[q.get('type')] ? q.get('type') : '', severity: SEV[q.get('severity')] ? q.get('severity') : '', status: ['open', 'resolved', 'all'].indexOf(q.get('status')) >= 0 ? q.get('status') : 'open', state: D.byCode['NG-' + (q.get('in') || '').toUpperCase()] ? 'NG-' + q.get('in').toUpperCase() : '' };
    const canEdit = ctx.role.id === 'analyst';
    let showAll = false;

    el.innerHTML =
      '<header class="page-head"><h1>Risk and early warning</h1><p class="so-what" id="al-sum"></p>' +
        '<p class="proto-note">Flood and conflict alerts come from sample data; the rest are raised by the simulated feed when a report crosses a threshold. Status changes are saved on this device.</p></header>' +
      '<div class="al-filters" role="group" aria-label="Filter alerts">' +
        sel('f-type', 'Type', [['', 'All types']].concat(Object.entries(AL.TYPES)), f.type) +
        sel('f-sev', 'Severity', [['', 'All severities'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], f.severity) +
        sel('f-status', 'Status', [['open', 'Open'], ['resolved', 'Resolved'], ['all', 'All']], f.status) +
        sel('f-state', 'State', [['', 'All states']].concat(D.states.states.slice().sort((a, b) => a.name.localeCompare(b.name)).map((s) => [s.code, s.name])), f.state) +
      '</div>' +
      '<div class="al-layout"><div><p class="sr-only" aria-live="polite" id="al-live"></p><ol class="al-list" id="al-list"></ol><div id="al-more"></div></div>' +
        '<aside class="al-side"><section class="glass map-panel" aria-labelledby="am-h"><div class="panel-head" style="margin:0"><div><h2 id="am-h">Where alerts are open</h2><p>Select a state to filter the list</p></div></div><div id="al-map"></div></section>' + thresholdsPanel(canEdit) + '</aside></div>' +
      '<p class="proto-note">Prototype with a fictional brand and sample data. Alerts support decisions; responsible institutions are role names, not real agencies.</p>';

    function paint(announce) {
      const st = statuses(), list = allAlerts(D);
      const shown = list.filter((a) => (!f.type || a.type === f.type) && (!f.severity || a.severity === f.severity) && (f.status === 'all' || (f.status === 'resolved') === (a.status === 'resolved')) && (!f.state || a.states.indexOf(f.state) >= 0));
      const open = list.filter((a) => a.status !== 'resolved'), high = open.filter((a) => a.severity === 'high');
      const people = C.sum([...new Set(high.flatMap((a) => a.states))].map((c) => (D.ch.periods.projected_jun_aug_2026.states[c] || {}).phase35 || 0));
      el.querySelector('#al-sum').textContent = open.length + ' open alerts, ' + high.length + ' of them high severity, in states with ' + A.fmt(people) + ' people in phase 3 or worse. ' + (open.filter((a) => a.status === 'new').length) + ' have not been picked up yet.';
      el.querySelector('#al-list').innerHTML = shown.length ? shown.slice(0, showAll ? shown.length : PAGE).map((a) => card(D, a, st)).join('') : '<li class="glass panel empty-list"><p>No alerts match these filters.</p><a class="btn" href="#alerts">Clear filters</a></li>';
      el.querySelector('#al-more').innerHTML = !showAll && shown.length > PAGE ? '<button class="btn" type="button" id="al-all">Show all ' + shown.length + ' alerts</button>' : '';
      if (announce) el.querySelector('#al-live').textContent = announce;
      if (map) { map.refresh(); }
      return list;
    }
    const list = paint();
    const extra = { al: layer(list) };
    map = root.GranaryMap.create(el.querySelector('#al-map'), { layer: 'al', extraLayers: extra, onOpen: (c) => { A.setQuery({ in: f.state === c ? null : c.slice(3) }); f.state = f.state === c ? '' : c; el.querySelector('#f-state').value = f.state; paint(); } });

    // Filters live in the URL.
    const bind = (id, key, q2) => el.querySelector('#' + id).addEventListener('change', (e) => { f[key] = e.target.value; A.setQuery({ [q2]: key === 'state' ? (e.target.value ? e.target.value.slice(3) : null) : key === 'status' && e.target.value === 'open' ? null : e.target.value || null }); paint(); });
    bind('f-type', 'type', 'type'); bind('f-sev', 'severity', 'severity'); bind('f-status', 'status', 'status'); bind('f-state', 'state', 'in');

    el.querySelector('#al-list').addEventListener('click', (e) => {
      const b = e.target.closest('[data-s]');
      if (!b) return;
      const id = b.closest('[data-id]').dataset.id, st = statuses();
      st[id] = { status: b.dataset.s, by: ctx.role.short, at: A.feed.log[0] ? A.watTime(A.feed.log[0].time) : '07:00' };
      A.pref('alertStatus', JSON.stringify(st));
      extra.al = layer(paint('Status set to ' + b.dataset.s + '.'));
      map.refresh();
      const again = el.querySelector('[data-id="' + CSS.escape(id) + '"] [data-s="' + b.dataset.s + '"]');
      if (again) again.focus();
    });
    el.querySelector('#al-more').addEventListener('click', (e) => { if (e.target.id === 'al-all') { showAll = true; paint(); } });

    if (canEdit) {
      const form = el.querySelector('#at-form');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const t = {}; let err = '';
        FIELDS.forEach(([k, lab]) => { const v = parseFloat(form.elements[k].value); if (!isFinite(v) || v < 0) err = err || lab + ': enter a number of 0 or more.'; t[k] = v; });
        if (err) { el.querySelector('#at-msg').innerHTML = A.status(err, 'bad', 'alert'); return; }
        A.pref('alertThresholds', JSON.stringify(t)); A.restartFeed(); render(el, Object.assign({}, ctx, { route: A.parse() }));
        el.querySelector('#at-msg').innerHTML = A.status('Saved on this device. The feed replayed with the new thresholds.', 'good', 'check');
      });
      el.querySelector('#at-reset').addEventListener('click', () => {
        A.pref('alertThresholds', null); A.restartFeed(); render(el, Object.assign({}, ctx, { route: A.parse() }));
        el.querySelector('#at-msg').innerHTML = A.status('Back to the default thresholds.', 'good', 'check');
      });
    }

    // New alerts from the feed appear as they are raised.
    unsub = A.onFeed((ev) => { if (ev.alert) { extra.al = layer(paint('New alert: ' + ev.alert.title)); map.refresh(); } });
    A.onLeave(() => { if (map) { map.destroy(); map = null; } if (unsub) { unsub(); unsub = null; } });
  }
  const sel = (id, label, opts, v) => '<label class="al-sel"><span class="sr-only">' + label + '</span><select class="select" id="' + id + '">' + opts.map(([k, t]) => '<option value="' + A.esc(k) + '"' + (k === v ? ' selected' : '') + '>' + A.esc(t) + '</option>').join('') + '</select></label>';

  A.register('alerts', { render });
})(window);
