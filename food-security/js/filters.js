/*
 * Shared filters (GranaryApp.filters). One filter bar used across the views, so filtering looks and works
 * the same everywhere:
 * - Area: all of Nigeria, a geopolitical zone or a state. It follows you between pages (saved on this device)
 *   and is in the URL (#...?area=z-ne or ?area=BO), so a filtered view can be shared.
 * - Period: the Cadre Harmonisé analysis (?ch=), a month range for prices (?months=) or a week range for
 *   reporting (?weeks=). Each view offers only the periods its data really has.
 * - Page filters: staple, severity, type, status and so on, each defined by its view.
 * Changing a filter updates the URL and re-renders the view in place.
 */
(function (root) {
  'use strict';
  const A = root.GranaryApp;
  const ZONES = ['North Central', 'North East', 'North West', 'South East', 'South South', 'South West'];
  const zoneId = (z) => 'z-' + z.split(' ').map((w) => w[0]).join('').toLowerCase();

  /* ---------- area ---------- */
  function area() {
    const D = A.D, q = A.parse().query.get('area');
    const raw = q !== null ? q : A.pref('area') || '';
    const all = D.states.states.map((s) => s.code);
    const zone = ZONES.find((z) => zoneId(z) === raw);
    if (zone) return { id: raw, kind: 'zone', label: zone, codes: D.states.states.filter((s) => s.zone === zone).map((s) => s.code) };
    const code = 'NG-' + raw.toUpperCase();
    if (raw && D.byCode[code]) return { id: raw.toUpperCase(), kind: 'state', label: D.byCode[code].name, codes: [code], code };
    return { id: '', kind: 'all', label: 'All Nigeria', codes: all };
  }
  const areaOptions = () => [['', 'All Nigeria'], { group: 'Geopolitical zones', options: ZONES.map((z) => [zoneId(z), z]) },
    { group: 'States', options: A.D.states.states.slice().sort((a, b) => a.name.localeCompare(b.name)).map((s) => [s.short, s.code === 'NG-FC' ? 'FCT Abuja' : s.name]) }];
  const areaItem = () => ({ key: 'area', label: 'Area', icon: 'pin', options: areaOptions(), value: area().id, persist: true });
  // "in the North East", "in Borno", "across Nigeria"
  const areaPhrase = (a) => (a.kind === 'all' ? 'across Nigeria' : 'in ' + (a.kind === 'zone' ? 'the ' : '') + a.label);

  /* ---------- Cadre Harmonisé period ---------- */
  const CH = [
    { id: 'jun-aug-2026', key: 'projected_jun_aug_2026', label: 'Jun to Aug 2026, projected', short: 'June to August 2026 (projected)' },
    { id: 'sep-dec-2025', key: 'current_sep_dec_2025', label: 'Sep to Dec 2025, current', short: 'September to December 2025' },
  ];
  const chPeriod = () => CH.find((p) => p.id === A.parse().query.get('ch')) || CH[0];
  const chItem = () => ({ key: 'ch', label: 'Analysis period', icon: 'calendar', options: CH.map((p) => [p.id === CH[0].id ? '' : p.id, p.label]), value: chPeriod().id === CH[0].id ? '' : chPeriod().id });

  /* ---------- the bar ---------- */
  const ICON = {
    pin: '<path d="M8 14s-4.5-4-4.5-7.5a4.5 4.5 0 0 1 9 0C12.5 10 8 14 8 14z"/><circle cx="8" cy="6.5" r="1.6"/>',
    calendar: '<rect x="2.5" y="3.5" width="11" height="10" rx="2"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3"/>',
    filter: '<path d="M2.5 4h11M4.5 8h7M6.5 12h3"/>',
    crop: '<path d="M8 14c-3-1.5-4.5-4.5-4.5-8.5 2.2 0 3.7 1.5 4.5 3 .8-1.5 2.3-3 4.5-3 0 4-1.5 7-4.5 8.5zM8 9v5"/>',
    level: '<path d="M8 2.5l5.5 10h-11z"/><path d="M8 6.5v2.5"/>',
    status: '<circle cx="8" cy="8" r="5.5"/><path d="M5.5 8.3l1.8 1.8 3.4-3.8"/>',
  };
  const optHtml = (opts, v) => opts.map((o) => (o.group
    ? '<optgroup label="' + A.esc(o.group) + '">' + optHtml(o.options, v) + '</optgroup>'
    : '<option value="' + A.esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + A.esc(o[1]) + '</option>')).join('');
  const firstValue = (opts) => { const o = opts[0]; return o.group ? o.options[0][0] : o[0]; };

  // cfg: { items: [{ key, label, icon, options, value, persist, def }], note, summary }
  function bar(cfg) {
    const active = cfg.items.filter((i) => String(i.value) !== String(i.def !== undefined ? i.def : firstValue(i.options))).length;
    return '<div class="filters" role="group" aria-label="Filters">' +
      cfg.items.map((i) => '<label class="f-sel' + (String(i.value) !== String(i.def !== undefined ? i.def : firstValue(i.options)) ? ' is-set' : '') + '"><svg viewBox="0 0 16 16" aria-hidden="true">' + (ICON[i.icon] || ICON.filter) + '</svg><span class="sr-only">' + A.esc(i.label) + '</span>' +
        '<select class="select" data-f="' + A.esc(i.key) + '">' + optHtml(i.options, i.value) + '</select></label>').join('') +
      (active ? '<button class="f-clear" type="button" data-f-clear>Clear ' + (active === 1 ? 'filter' : active + ' filters') + '</button>' : '') +
      (cfg.summary || cfg.note ? '<p class="f-note">' + (cfg.summary ? '<span>' + A.esc(cfg.summary) + '</span>' : '') + (cfg.note ? '<span class="muted">' + A.esc(cfg.note) + '</span>' : '') + '</p>' : '') +
      '</div>';
  }

  // Wire a bar rendered inside el. onChange defaults to re-rendering the view in place.
  function bind(el, cfg, onChange) {
    const go = onChange || A.refresh;
    el.querySelectorAll('[data-f]').forEach((s) => s.addEventListener('change', () => {
      const item = cfg.items.find((i) => i.key === s.dataset.f), v = s.value;
      const def = item.def !== undefined ? item.def : firstValue(item.options);
      A.setQuery({ [item.key]: String(v) === String(def) ? null : v });
      if (item.persist) A.pref(item.key, v || null);
      go();
      const again = document.querySelector('[data-f="' + item.key + '"]');
      if (again) again.focus();
    }));
    const clr = el.querySelector('[data-f-clear]');
    if (clr) clr.addEventListener('click', () => {
      const ch = {}; cfg.items.forEach((i) => { ch[i.key] = null; if (i.persist) A.pref(i.key, null); });
      A.setQuery(ch); go();
      const first = document.querySelector('[data-f]'); if (first) first.focus();
    });
  }

  A.filters = { ZONES, zoneId, area, areaItem, areaPhrase, CH, chPeriod, chItem, bar, bind };
  A.area = area;
  A.chPeriod = () => chPeriod().key;
})(window);
