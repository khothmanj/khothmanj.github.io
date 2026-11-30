/*
 * Trends over time (GranaryTrend): is food security improving, and what moved the numbers?
 * Reads data/snapshot/trajectory.json (Cadre Harmonisé by state and year, WFP prices for Borno and Yobe).
 *
 * The trap this module avoids: the Cadre Harmonisé covered 8 states in 2016 and 28 in 2026, so the national
 * total rises partly because more states were analysed. Every comparison here can therefore be made on
 * "the same states" (analysed in every year of the range), and every change is split into three parts:
 *
 *   start + more states analysed + population growth + change in the share in crisis = end
 *
 *   more states analysed   people in phase 3+ in states analysed in one year but not the other (end minus start)
 *   population growth      (population at the end − population at the start) × share at the start, for states in both
 *   share in crisis        population at the end × (share at the end − share at the start), for states in both
 *
 * The last two add up exactly to the change in the states analysed in both years. No model, no forecast.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const C = node ? require('./core.js') : root.GranaryCore;

  const SEASONS = { lean: { key: 'lean', label: 'Lean season, June to August', short: 'lean season' }, post: { key: 'postHarvest', label: 'After harvest, September to December', short: 'after-harvest period' } };
  // A state counts as worsening or improving when its share in crisis moves by more than this many points.
  const MOVE_POINTS = 2;
  // Staples in the price index (per kg), and fuel shown beside it.
  const STAPLES = ['sorghum', 'millet', 'rice', 'maize_flour'];

  const tbl = (T, season) => T[SEASONS[season].key];
  const years = (T, season) => Object.keys(tbl(T, season)).sort();
  const inArea = (codes) => (c) => !codes || codes.indexOf(c) >= 0;

  // States analysed in every year from..to (inclusive), within the area.
  function sameStates(T, season, from, to, codes) {
    const t = tbl(T, season), ys = years(T, season).filter((y) => y >= String(from) && y <= String(to));
    if (!ys.length) return [];
    return Object.keys(t[ys[0]]).filter(inArea(codes)).filter((c) => ys.every((y) => t[y][c])).sort();
  }

  function total(T, season, year, list) {
    const t = tbl(T, season)[String(year)] || {};
    const xs = (list || Object.keys(t)).filter((c) => t[c]);
    const people = C.sum(xs.map((c) => t[c].phase35)), population = C.sum(xs.map((c) => t[c].population));
    return { year: +year, people, population, share: population ? (people / population) * 100 : null, states: xs.length, phase45: C.sum(xs.map((c) => t[c].phase4 + t[c].phase5)) };
  }

  // One point per year. basis 'all': every analysed state in the area; 'same': only `list`.
  function series(T, season, opts) {
    const o = opts || {}, t = tbl(T, season);
    return years(T, season).filter((y) => (!o.from || y >= String(o.from))).map((y) => {
      const list = o.list ? o.list : Object.keys(t[y]).filter(inArea(o.codes));
      return list.some((c) => t[y][c]) ? total(T, season, y, list) : { year: +y, people: null, population: null, share: null, states: 0 };
    });
  }

  function decompose(T, season, from, to, codes) {
    const t = tbl(T, season), a = t[String(from)] || {}, b = t[String(to)] || {};
    const keep = inArea(codes);
    const both = Object.keys(a).filter((c) => b[c] && keep(c));
    const onlyEnd = Object.keys(b).filter((c) => !a[c] && keep(c)), onlyStart = Object.keys(a).filter((c) => !b[c] && keep(c));
    const A = total(T, season, from, Object.keys(a).filter(keep)), B = total(T, season, to, Object.keys(b).filter(keep));
    const a2 = total(T, season, from, both), b2 = total(T, season, to, both);
    const r1 = a2.population ? a2.people / a2.population : 0, r2 = b2.population ? b2.people / b2.population : 0;
    const population = (b2.population - a2.population) * r1, rate = b2.population * (r2 - r1);
    const coverage = total(T, season, to, onlyEnd).people - total(T, season, from, onlyStart).people;
    return { from: +from, to: +to, start: A.people, end: B.people, coverage, population, rate, both, added: onlyEnd, dropped: onlyStart,
      shareStart: r1 * 100, shareEnd: r2 * 100, sameStart: a2.people, sameEnd: b2.people };
  }

  // Change in each state's share in crisis between two years, for states analysed in both.
  function movers(T, season, from, to, codes) {
    const t = tbl(T, season), a = t[String(from)] || {}, b = t[String(to)] || {};
    return Object.keys(a).filter((c) => b[c] && inArea(codes)(c)).map((c) => {
      const s1 = (a[c].phase35 / a[c].population) * 100, s2 = (b[c].phase35 / b[c].population) * 100;
      return { code: c, start: s1, end: s2, change: s2 - s1, people: b[c].phase35 - a[c].phase35, dir: s2 - s1 > MOVE_POINTS ? 'worse' : s2 - s1 < -MOVE_POINTS ? 'better' : 'flat' };
    }).sort((x, y) => y.change - x.change);
  }

  // How much the harvest helps: share in crisis after the harvest as a share of the lean-season share, same year.
  // 0.5 means the harvest halved the share in crisis; 1 means it brought no relief.
  function recovery(T, year, list) {
    const l = total(T, 'lean', year, list), p = total(T, 'post', year, list);
    return l.share && p.share !== null ? { year: +year, lean: l.share, post: p.share, ratio: p.share / l.share } : null;
  }

  // Annual average price, per kg (per litre for petrol), averaged over the given states and items.
  function annualPrice(T, codes, items, year) {
    const vals = [];
    codes.forEach((c) => items.forEach((i) => {
      const s = (T.prices[c] || {})[i] || {};
      const xs = Object.keys(s).filter((m) => m.slice(0, 4) === String(year)).map((m) => s[m]);
      if (xs.length) vals.push(C.sum(xs) / xs.length);
    }));
    return vals.length ? C.sum(vals) / vals.length : null;
  }
  function priceSeries(T, codes, items, from, to) {
    const out = [];
    for (let y = from; y <= to; y++) out.push({ year: y, value: annualPrice(T, codes, items, y) });
    return out;
  }

  const api = { SEASONS, MOVE_POINTS, STAPLES, years, sameStates, total, series, decompose, movers, recovery, annualPrice, priceSeries };
  if (node) module.exports = api;
  else root.GranaryTrend = api;
})(typeof self !== 'undefined' ? self : this);
