/*
 * Granary app shell (GranaryApp): data loading, derived results, roles, hash routing, the simulated live
 * feed clock, sidebar, theme and back button. Views register themselves with GranaryApp.register().
 * Preferences (role, layer, sidebar, theme, feed paused) are saved on this device only.
 */
(function (root) {
  'use strict';
  const C = root.GranaryCore;

  /* ---------- device preferences ---------- */
  const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem('granary.' + k); if (v === null) localStorage.removeItem('granary.' + k); else localStorage.setItem('granary.' + k, v); } catch (e) { return null; } return null; };

  /* ---------- formatting ---------- */
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function fmt(n, opts) {
    if (n === null || n === undefined || isNaN(n)) return '–';
    opts = opts || {};
    const a = Math.abs(n);
    if (opts.compact !== false && a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.0+$/, '') + ' million';
    if (opts.compact !== false && a >= 1e4 && opts.k) return Math.round(n / 1e3).toLocaleString('en-GB') + 'k';
    return Number(n).toLocaleString('en-GB', { maximumFractionDigits: opts.dp === undefined ? 0 : opts.dp });
  }
  const pct = (n, dp) => (n === null || n === undefined ? '–' : (n > 0 && dp !== false ? '' : '') + fmt(n, { dp: dp === undefined ? 0 : dp, compact: false }) + '%');
  const signed = (n, unit, dp) => (n === null || n === undefined ? '–' : (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n), { dp: dp === undefined ? 1 : dp, compact: false }) + (unit || ''));
  const naira = (n) => 'N' + fmt(n, { compact: false });
  const watTime = (iso) => { const d = new Date(Date.parse(iso) + 3600000); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };

  const SYMBOL = {
    up: '<path d="M4 11.5l7.5-7.5M6 4h5.5v5.5"/>', down: '<path d="M4 4.5l7.5 7.5M11.5 6.5V12H6"/>', alert: '<path d="M8 2.5l6 10.5H2z"/><path d="M8 6.5v3M8 11.3v.2"/>',
    check: '<path d="M3.5 8.5l3 3 6-7"/>', clock: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.3"/>', minus: '<path d="M4 8h8"/>', dot: '<circle cx="8" cy="8" r="2.2" fill="currentColor"/>',
    hold: '<rect x="4" y="3.5" width="2.5" height="9" rx="1"/><rect x="9.5" y="3.5" width="2.5" height="9" rx="1"/>', eye: '<path d="M1.8 8s2.3-4.3 6.2-4.3S14.2 8 14.2 8s-2.3 4.3-6.2 4.3S1.8 8 1.8 8z"/><circle cx="8" cy="8" r="1.8"/>',
    open: '<circle cx="8" cy="8" r="5.5"/><path d="M5.5 8.3l1.8 1.8 3.4-3.8"/>', info: '<circle cx="8" cy="8" r="5.5"/><path d="M8 7.3v3.5M8 5.3v.2"/>',
  };
  const status = (text, tone, sym) => '<span class="status ' + (tone || '') + '"><svg viewBox="0 0 16 16" aria-hidden="true">' + (SYMBOL[sym] || SYMBOL.dot) + '</svg>' + esc(text) + '</span>';
  const LABEL_TEXT = { sourced: 'Sourced', derived: 'Derived', sample: 'Sample data', simulated: 'Simulated', mixed: 'Partly sample', 'not covered': 'Not covered', 'no data': 'No data' };
  const label = (st, title) => '<span class="label ' + esc((st || '').replace(' ', '-')) + '"' + (title ? ' title="' + esc(title) + '"' : '') + '>' + esc(LABEL_TEXT[st] || st) + '</span>';
  const updated = (text) => '<span class="updated"><svg viewBox="0 0 16 16" aria-hidden="true">' + SYMBOL.clock + '</svg>' + esc(text) + '</span>';
  const BAND_TONE = { severe: ['bad', 'alert'], high: ['warn', 'up'], moderate: ['gold', 'dot'], low: ['good', 'check'] };
  const band = (b) => (b ? status(b.label, BAND_TONE[b.id][0], BAND_TONE[b.id][1]) : status('Not covered', '', 'minus'));
  const RATING_TONE = { Hold: ['bad', 'hold'], Watch: ['warn', 'eye'], Open: ['good', 'open'] };
  const rating = (r) => status(r, RATING_TONE[r][0], RATING_TONE[r][1]);
  // Small trend line as inline SVG.
  function spark(values, w, h) {
    w = w || 90; h = h || 24;
    const v = values.filter((x) => x !== null && x !== undefined);
    if (v.length < 2) return '';
    const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
    const d = v.map((x, i) => (i ? 'L' : 'M') + ((i / (v.length - 1)) * w).toFixed(1) + ' ' + (h - ((x - lo) / span) * (h - 2) - 1).toFixed(1)).join(' ');
    return '<svg class="spark-svg" viewBox="0 0 ' + w + ' ' + h + '" aria-hidden="true"><path d="' + d + '"/></svg>';
  }

  /* ---------- data and derived results ---------- */
  const D = {};
  let derived = null;
  async function load() {
    const files = Object.assign({}, C.FILES, { topoStates: 'boundaries/nga-states.topo.json' });
    const got = await Promise.all(Object.entries(files).map(([k, f]) => fetch('data/' + f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); }).then((j) => [k, j])));
    got.forEach(([k, j]) => { D[k] = j; });
    D.byCode = C.stateBy(D);
    D.sourceById = Object.fromEntries(D.sources.sources.map((s) => [s.id, s]));
  }
  let lgaPromise = null;
  const loadLgas = () => (lgaPromise = lgaPromise || fetch('data/boundaries/nga-lga.topo.json').then((r) => r.json()));

  function compute() {
    const balance = root.GranaryBalance.all(D);
    const live = { rainVsNormal: Object.fromEntries(Object.entries(feed.sim.state.rain).filter(([, v]) => v !== null)) };
    derived = {
      balance, live,
      risk: root.GranaryRisk.index(D, { balance, live, weights: savedWeights() }),
      ratings: root.GranaryTrade.rateAll(D, { balance, thresholds: savedThresholds() }),
    };
    return derived;
  }
  const savedThresholds = () => { try { return JSON.parse(pref('thresholds') || 'null') || undefined; } catch (e) { return undefined; } };
  const savedWeights = () => { try { return JSON.parse(pref('weights') || 'null') || undefined; } catch (e) { return undefined; } };

  /* ---------- roles ---------- */
  const ROLES = [
    { id: 'presidency', label: 'Presidency and national coordination', short: 'Presidency' },
    { id: 'ministry', label: 'Ministry of Agriculture and Food Security', short: 'Agriculture ministry' },
    { id: 'state', label: 'State government', short: 'State government' },
    { id: 'agencies', label: 'Other ministries and agencies', short: 'Ministries and agencies' },
    { id: 'analyst', label: 'Analysts and data officers', short: 'Analysts' },
  ];
  const role = () => { const q = parse().query.get('role'); return ROLES.find((r) => r.id === (q || pref('role'))) || ROLES[0]; };
  const roleState = () => { const q = parse().query.get('state'); const c = q ? 'NG-' + q.toUpperCase() : pref('state') || 'NG-KN'; return D.byCode && D.byCode[c] ? c : 'NG-KN'; };

  /* ---------- simulated live feed ---------- */
  const feed = { sim: null, log: [], subs: new Set(), timer: null, paused: false };
  function startFeed() {
    let saved; try { saved = JSON.parse(pref('alertThresholds') || 'null') || undefined; } catch (e) { saved = undefined; }
    feed.sim = root.GranarySim.create(D, { thresholds: saved });
    // The scenario week opens with a morning's worth of activity already in.
    feed.log = feed.sim.run(30).reverse();
    feed.paused = pref('feedPaused') === '1';
    paintLive();
    schedule();
  }
  function schedule() {
    clearInterval(feed.timer);
    if (feed.paused) return;
    feed.timer = setInterval(() => {
      if (document.hidden) return;
      const ev = feed.sim.next();
      feed.log.unshift(ev); feed.log.length = Math.min(feed.log.length, 120);
      if (ev.type === 'field_report' && ev.kind === 'rainfall') compute();
      feed.subs.forEach((fn) => { try { fn(ev); } catch (e) { console.error(e); } });
      paintLive();
    }, D.simRules.tick.realSeconds * 1000);
  }
  function paintLive() {
    const chip = document.getElementById('live-chip');
    chip.setAttribute('aria-pressed', String(feed.paused));
    const t = feed.log[0] ? watTime(feed.log[0].time) : '07:00';
    document.getElementById('live-label').textContent = (feed.paused ? 'Simulated feed paused' : 'Simulated live feed') + ' · ' + t;
  }
  // Analysts' alert thresholds change what the feed raises, so the scenario morning is replayed with them.
  function restartFeed() { clearInterval(feed.timer); startFeed(); compute(); }
  const onFeed = (fn) => { feed.subs.add(fn); return () => feed.subs.delete(fn); };

  /* ---------- navigation ---------- */
  const I = (inner) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>';
  const NAV = [
    { group: 'Situation' },
    { id: 'overview', label: 'National overview', icon: I('<path class="a" d="M4 6.5l5-2 6 2 5-2v13l-5 2-6-2-5 2z"/><path class="b" d="M4 6.5l5-2 6 2 5-2v13l-5 2-6-2-5 2zM9 4.5v13M15 6.5v13"/>') },
    { id: 'trends', label: 'Trends over time', icon: I('<path class="a" d="M4 19l5-7 4 3 7-9v13z"/><path class="b" d="M4 19l5-7 4 3 7-9M4 4v15h16M17 6h3v3"/>') },
    { id: 'state', label: 'State profiles', icon: I('<path class="a" d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z"/><path class="b" d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z"/><circle class="b" cx="12" cy="10" r="2.3"/>') },
    { id: 'commodities', label: 'Commodities', icon: I('<path class="a" d="M12 20c-4-2-6-6-6-11 3 0 5 2 6 4 1-2 3-4 6-4 0 5-2 9-6 11z"/><path class="b" d="M12 20c-4-2-6-6-6-11 3 0 5 2 6 4 1-2 3-4 6-4 0 5-2 9-6 11zM12 13v7"/>') },
    { id: 'alerts', label: 'Risk and early warning', icon: I('<path class="a" d="M12 3.5l9 16H3z"/><path class="b" d="M12 3.5l9 16H3zM12 10v4M12 16.8v.2"/>') },
    { group: 'Decide' },
    { id: 'planting', label: 'Planting advisory', icon: I('<rect class="a" x="4" y="5" width="16" height="15" rx="3"/><path class="b" d="M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM8 3v4M16 3v4M4 10h16"/>') },
    { id: 'trade', label: 'Trade and export watch', icon: I('<path class="a" d="M4 8h13l-3-3M20 16H7l3 3"/><path class="b" d="M4 8h13l-3-3M20 16H7l3 3"/>') },
    { id: 'prices', label: 'Prices and markets', icon: I('<path class="a" d="M4 19l5-6 4 3 7-9v12z"/><path class="b" d="M4 19l5-6 4 3 7-9M4 4v15h16"/>') },
    { id: 'scenarios', label: 'Scenarios', icon: I('<circle class="a" cx="12" cy="12" r="8"/><path class="b" d="M12 4a8 8 0 1 0 8 8M12 4v8h8M12 4a8 8 0 0 1 8 8"/>') },
    { id: 'interventions', label: 'Interventions', icon: I('<path class="a" d="M5 10h14v9H5z"/><path class="b" d="M5 10h14v9H5zM3 10l9-6 9 6M10 19v-5h4v5"/>') },
    { group: 'Data' },
    { id: 'data', label: 'Reporting and data health', icon: I('<ellipse class="a" cx="12" cy="6.5" rx="7" ry="2.5"/><path class="b" d="M5 6.5v11c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-11M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/><ellipse class="b" cx="12" cy="6.5" rx="7" ry="2.5"/>') },
    { id: 'briefings', label: 'Briefings', icon: I('<path class="a" d="M6 3.5h8l4 4v13H6z"/><path class="b" d="M6 3.5h8l4 4v13H6zM14 3.5v4h4M9 12h6M9 15.5h6"/>') },
    { group: 'About' },
    { id: 'method', label: 'Method and sources', icon: I('<circle class="a" cx="12" cy="12" r="8"/><path class="b" d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 11v5M12 8v.3"/>') },
    { id: 'design-system', label: 'Design system', icon: I('<rect class="a" x="4" y="4" width="7" height="7" rx="2"/><path class="b" d="M6 4h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM15 4h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM6 13h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2zM15 13h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-3a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2z"/>') },
    { id: 'case-study', label: 'Case study', icon: I('<path class="a" d="M4 5.5c2.7-1.3 5.3-1.3 8 0v14c-2.7-1.3-5.3-1.3-8 0z"/><path class="b" d="M4 5.5c2.7-1.3 5.3-1.3 8 0v14c-2.7-1.3-5.3-1.3-8 0zM12 5.5c2.7-1.3 5.3-1.3 8 0v14c-2.7-1.3-5.3-1.3-8 0z"/>') },
  ];
  const NAV_NAME = Object.fromEntries(NAV.filter((n) => n.id).map((n) => [n.id, n.label]));
  const ROUTE_NAV = { state: 'state', commodity: 'commodities', compare: 'state', sources: 'method' };

  /* ---------- routing ---------- */
  const views = {};
  let leave = [];
  function parse() {
    const raw = location.hash.replace(/^#/, '') || 'overview';
    const [path, qs] = raw.split('?');
    const parts = path.split('/').filter(Boolean);
    return { name: parts[0] || 'overview', args: parts.slice(1), query: new URLSearchParams(qs || '') };
  }
  // Update the query part of the hash without adding a history entry (layer, filters).
  function setQuery(changes) {
    const r = parse();
    Object.entries(changes).forEach(([k, v]) => { if (v === null || v === undefined || v === '') r.query.delete(k); else r.query.set(k, v); });
    const qs = r.query.toString();
    history.replaceState(null, '', '#' + [r.name].concat(r.args).join('/') + (qs ? '?' + qs : ''));
  }
  const trail = [];
  // refresh: re-render the current view in place after a filter change (no scroll jump, no new back step).
  function render(refresh) {
    leave.forEach((fn) => fn()); leave = [];
    const route = parse();
    const h = location.hash || '#overview';
    if (refresh === true) trail[trail.length - 1] = h;
    else if (trail.length > 1 && trail[trail.length - 2] === h) trail.pop(); else if (trail[trail.length - 1] !== h) trail.push(h);
    document.getElementById('back-btn').hidden = trail.length < 2;
    const rq = route.query.get('role');
    if (rq && ROLES.some((x) => x.id === rq)) pref('role', rq);
    const sq = route.query.get('state');
    if (sq && D.byCode['NG-' + sq.toUpperCase()]) pref('state', 'NG-' + sq.toUpperCase());
    paintNav(route); paintRole();
    const el = document.getElementById('view');
    const v = views[route.name];
    const navName = NAV_NAME[ROUTE_NAV[route.name] || route.name];
    document.getElementById('crumb').innerHTML = '<b>Granary</b> / ' + esc(navName || 'Not found');
    document.title = (navName ? navName + ' · ' : '') + 'Granary';
    if (!v) {
      el.innerHTML = navName
        ? '<section class="glass empty"><h1>' + esc(navName) + '</h1><p class="muted">This view is being built in Phase 3. Start with the national overview.</p><a class="btn btn-primary" href="#overview">Go to the national overview</a></section>'
        : '<section class="glass empty"><h1>Page not found</h1><a class="btn btn-primary" href="#overview">Go to the national overview</a></section>';
    } else {
      try { v.render(el, { route, role: role(), roleState: roleState() }); }
      catch (e) { console.error(e); el.innerHTML = '<section class="glass empty"><h1>Something went wrong on this page</h1><p class="muted">Please go back and try again.</p></section>'; }
    }
    closeNav();
    if (refresh !== true && !route.query.get('keep')) window.scrollTo(0, 0);
  }
  const register = (name, def) => { views[name] = def; };
  const onLeave = (fn) => leave.push(fn);

  function paintNav(route) {
    const active = ROUTE_NAV[route.name] || route.name;
    document.getElementById('nav').innerHTML = NAV.map((n) => n.group
      ? '<div class="nav-group">' + esc(n.group) + '</div>'
      : '<a href="#' + n.id + (n.id === 'state' ? '/' + roleState().slice(3) : '') + '"' + (n.id === active ? ' aria-current="page"' : '') + ' title="' + esc(n.label) + '">' + n.icon + '<span>' + esc(n.label) + '</span>' + (views[n.id] ? '' : '<span class="soon">Soon</span>') + '</a>').join('');
  }
  function paintRole() {
    const sel = document.getElementById('role-select');
    const r = role();
    sel.innerHTML = ROLES.map((x) => '<option value="' + x.id + '"' + (x.id === r.id ? ' selected' : '') + '>' + esc(x.short) + '</option>').join('');
  }

  /* ---------- sidebar, theme, mobile nav ---------- */
  function setCollapsed(on, save) {
    document.documentElement.classList.toggle('side-collapsed', on);
    const b = document.getElementById('side-toggle');
    b.setAttribute('aria-expanded', String(!on)); b.setAttribute('aria-label', on ? 'Expand sidebar' : 'Collapse sidebar');
    if (save) pref('side', on ? 'collapsed' : 'open');
  }
  const theme = () => document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  function paintTheme() {
    const dark = theme() === 'dark';
    const b = document.getElementById('theme-btn');
    b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    b.innerHTML = dark ? '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
    document.querySelector('meta[name="theme-color"]').setAttribute('content', dark ? '#101315' : '#F3F2EE');
    document.dispatchEvent(new CustomEvent('granary:theme'));
  }
  function openNav() { document.documentElement.classList.add('nav-open'); document.getElementById('scrim').hidden = false; document.getElementById('menu-btn').setAttribute('aria-expanded', 'true'); }
  function closeNav() { document.documentElement.classList.remove('nav-open'); document.getElementById('scrim').hidden = true; document.getElementById('menu-btn').setAttribute('aria-expanded', 'false'); }

  async function start() {
    const $ = (id) => document.getElementById(id);
    setCollapsed(document.documentElement.classList.contains('side-collapsed'), false);
    paintTheme();
    $('side-toggle').addEventListener('click', () => setCollapsed(!document.documentElement.classList.contains('side-collapsed'), true));
    $('menu-btn').addEventListener('click', () => (document.documentElement.classList.contains('nav-open') ? closeNav() : openNav()));
    $('scrim').addEventListener('click', closeNav);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeNav(); });
    $('theme-btn').addEventListener('click', () => { const next = theme() === 'dark' ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', next); pref('theme', next); paintTheme(); });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintTheme);
    $('back-btn').addEventListener('click', () => history.back());
    $('live-chip').addEventListener('click', () => { feed.paused = !feed.paused; pref('feedPaused', feed.paused ? '1' : null); paintLive(); schedule(); });
    $('role-select').addEventListener('change', (e) => { pref('role', e.target.value); setQuery({ role: e.target.value }); render(); });
    try { await load(); }
    catch (e) { $('view').innerHTML = '<section class="glass empty"><h1>Granary could not load its data</h1><p class="muted">Check your connection and reload the page. (' + esc(e.message) + ')</p></section>'; return; }
    if (!root.d3 || !root.d3.geoPath || !root.topojson) { $('view').innerHTML = '<section class="glass empty"><h1>The map library could not load</h1><p class="muted">Granary loads its mapping library from jsDelivr. Check your connection and reload.</p></section>'; return; }
    $('scenario-week').textContent = C.SCENARIO.label;
    startFeed();
    compute();
    window.addEventListener('hashchange', () => render());
    render();
  }

  const app = {
    start, register, onLeave, onFeed, restartFeed, parse, setQuery, pref, go: (h) => { location.hash = h; }, refresh: () => render(true),
    D, get derived() { return derived; }, compute, feed, ROLES, role, roleState, loadLgas, NAV,
    esc, fmt, pct, signed, naira, watTime, status, label, updated, band, rating, spark, SYMBOL,
  };
  root.GranaryApp = app;
})(window);
