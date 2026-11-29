#!/usr/bin/env node
/*
 * Builds Granary's labelled sample data (data/sample/*.json) for indicators with no usable public
 * data. Everything here is invented but plausible, made from a fixed seed so it is identical on every
 * run, and every file says "label": "sample". Real figures live in data/snapshot and are never changed.
 * Usage: node food-security/data/build/build-sample.js
 */
'use strict';
const fs = require('fs'), path = require('path');
const DATA = path.join(__dirname, '..');
const OUT = path.join(DATA, 'sample');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
const STATES = read('states.json').states;
const WFP = read('snapshot/prices-wfp.json');

// mulberry32: small seeded generator, same sequence every run.
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng(20260615);
const between = (a, b) => a + (b - a) * R();
const round = (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d;
const pick = (arr) => arr[Math.floor(R() * arr.length)];
const write = (name, doc) => { fs.writeFileSync(path.join(OUT, name), JSON.stringify(Object.assign({ label: 'sample', seed: 20260615 }, doc), null, 1) + '\n'); console.log('wrote', name); };

const NORTH = new Set(['North West', 'North East']);
const FAR_NORTH = new Set(['NG-SO', 'NG-KE', 'NG-ZA', 'NG-KT', 'NG-KN', 'NG-JI', 'NG-YO', 'NG-BO']);
const SOUTH = (s) => s.zone.startsWith('South');

/* ---------- Season: onset, end and length (sample until the NiMet question is settled) ---------- */
// Normal onset and end as day of year, by broad climate belt (illustrative, not NiMet's figures).
function normals(s) {
  if (s.aez.startsWith('Mangrove') || s.aez === 'Humid forest') return [75, 320];
  if (s.aez === 'Derived savanna') return [95, 305];
  if (s.aez.startsWith('Southern Guinea') || s.aez.startsWith('Mid-altitude')) return [110, 295];
  if (s.aez.startsWith('Northern Guinea')) return [130, 285];
  if (FAR_NORTH.has(s.code)) return [165, 270];
  return [150, 278];
}
const season = {};
STATES.forEach((s) => {
  const [on, end] = normals(s);
  const onShift = Math.round(between(-12, 14)) + (s.code === 'NG-BO' || s.code === 'NG-YO' ? 12 : 0);
  const endShift = Math.round(between(-10, 12));
  const onset = on + onShift, cessation = end + endShift;
  season[s.code] = {
    normalOnset: on, normalCessation: end, onset, onsetRange: [onset - Math.round(between(6, 12)), onset + Math.round(between(6, 14))],
    cessation, length: cessation - onset, normalLength: end - on,
    falseStartRisk: NORTH.has(s.zone) && onShift < -5 ? 'high' : onShift < 0 ? 'moderate' : 'low',
    dryspellRisk: FAR_NORTH.has(s.code) || s.zone === 'North East' ? 'high' : s.zone === 'North West' || s.zone === 'North Central' ? 'moderate' : 'low',
  };
});
write('season.json', { unit: 'day of year (2026)', note: 'Illustrative onset, end and season length by climate belt with seeded variation. Not NiMet figures; the real forecast is the NiMet 2026 Seasonal Climate Prediction.', states: season });

/* ---------- Prices for states without WFP markets ---------- */
// Anchor: mean of WFP's real June 2026 (or latest) prices in Adamawa, Borno and Yobe. Other states get a
// regional factor (prices tend to be higher in the south) and seeded noise, with an invented monthly path.
const COMMODITIES = ['maize', 'rice', 'sorghum', 'millet', 'cowpea', 'yam', 'gari'];
const anchor = {};
COMMODITIES.forEach((c) => {
  const vals = [];
  Object.values(WFP.states).forEach((st) => { const s = st[c]; if (s) { const last = Object.keys(s).sort().pop(); vals.push(s[last]); } });
  anchor[c] = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
});
// WFP stopped monitoring maize grain and gari after 2023: maize is assumed to sell 30% above sorghum
// and gari is set at an assumed level. Both assumptions are stated in the file.
if (!anchor.maize) anchor.maize = anchor.sorghum * 1.3;
const FALLBACK = { gari: 1000 };
COMMODITIES.forEach((c) => { if (!anchor[c]) anchor[c] = FALLBACK[c]; });
const months = []; for (let y = 2025; y <= 2026; y++) for (let m = 1; m <= 12; m++) { const k = y + '-' + String(m).padStart(2, '0'); if (k <= '2026-06') months.push(k); }
const prices = {};
STATES.filter((s) => !WFP.states[s.code]).forEach((s) => {
  const factor = (SOUTH(s) ? 1.18 : s.zone === 'North Central' ? 1.05 : 0.95) * between(0.92, 1.08);
  prices[s.code] = {};
  COMMODITIES.forEach((c) => {
    const base = (anchor[c] || FALLBACK[c]) * factor;
    const path = {}; let level = base * between(0.78, 0.9);
    months.forEach((m, i) => {
      const lean = ['2025-06', '2025-07', '2025-08', '2026-05', '2026-06'].includes(m) ? 1.035 : ['2025-10', '2025-11', '2025-12'].includes(m) ? 0.975 : 1.01;
      level *= lean * between(0.985, 1.025);
      path[m] = round(level, 1);
    });
    prices[s.code][c] = path;
  });
});
write('prices.json', { unit: 'NGN per kg, retail, monthly', anchor: Object.fromEntries(Object.entries(anchor).map(([k, v]) => [k, v && round(v, 1)])), note: 'States without WFP-monitored markets. Levels are anchored to WFP\'s real per-kg prices in Adamawa, Borno and Yobe, scaled by region with seeded variation. Maize is assumed to sell 30% above sorghum and gari to an assumed N1,000 per kg, because WFP no longer monitors either. Not NBS figures.', states: prices });

/* ---------- Food inflation by state ---------- */
write('food-inflation.json', { unit: 'percent, year on year, May 2026', note: 'Illustrative state food inflation. NBS publishes the real figures.',
  states: Object.fromEntries(STATES.map((s) => [s.code, round(between(4, 28), 1)])) });

/* ---------- Displacement ---------- */
const IDP_BASE = { 'NG-BO': 1500000, 'NG-AD': 180000, 'NG-YO': 150000, 'NG-ZA': 160000, 'NG-SO': 90000, 'NG-KT': 110000, 'NG-BE': 300000, 'NG-NI': 60000, 'NG-KD': 80000, 'NG-PL': 70000, 'NG-TA': 60000, 'NG-NA': 40000 };
write('displacement.json', { unit: 'people', note: 'Illustrative internally displaced people, concentrated where displacement is known to be high. Real figures: IOM DTM (not republishable).',
  states: Object.fromEntries(STATES.map((s) => [s.code, IDP_BASE[s.code] ? Math.round(IDP_BASE[s.code] * between(0.7, 1.2) / 100) * 100 : 0])) });

/* ---------- Flood risk ---------- */
const RIVERINE = new Set(['NG-KO', 'NG-AN', 'NG-DE', 'NG-BY', 'NG-BE', 'NG-NI', 'NG-KE', 'NG-AD', 'NG-TA', 'NG-JI', 'NG-RI', 'NG-LA', 'NG-KW', 'NG-ED', 'NG-YO']);
write('flood.json', { unit: 'risk class', note: 'Illustrative flood risk, higher along the Niger and Benue rivers and the coast. The real outlook is NIHSA\'s Annual Flood Outlook.',
  states: Object.fromEntries(STATES.map((s) => [s.code, { risk: RIVERINE.has(s.code) ? (R() < 0.7 ? 'high' : 'moderate') : R() < 0.35 ? 'moderate' : 'low', lgasHighRisk: RIVERINE.has(s.code) ? Math.round(between(3, 12)) : Math.round(between(0, 3)) }])) });

/* ---------- Pests ---------- */
const PESTS = [['Fall armyworm', 'maize'], ['Fall armyworm', 'sorghum'], ['Quelea birds', 'rice'], ['Quelea birds', 'millet'], ['Stem borers', 'maize'], ['Striga', 'sorghum'], ['Cassava mosaic disease', 'cassava'], ['Rice blast', 'rice']];
const PRODUCTION = read('snapshot/production.json').crops;
const outbreaks = [];
STATES.forEach((s) => { if (R() < 0.42) {
  // Only pests of crops the state actually grows (listed in the NAERLS 2024 production tables).
  const options = PESTS.filter(([, crop]) => PRODUCTION[crop] && PRODUCTION[crop].states[s.code]);
  if (!options.length) return;
  const [pest, crop] = pick(options); outbreaks.push({ id: 'P' + (outbreaks.length + 1), state: s.code, pest, crop, hectares: Math.round(between(200, 18000) / 50) * 50, yieldLoss: Math.round(between(5, 40)), severity: pick(['light', 'moderate', 'moderate', 'severe']) }); } });
write('pests.json', { note: 'Illustrative outbreaks. Pest types follow those reported in the NAERLS 2024 wet season survey.', outbreaks });

/* ---------- Insecurity affecting farming and markets ---------- */
const CONFLICT_BASE = { 'NG-BO': 78, 'NG-ZA': 72, 'NG-KT': 60, 'NG-SO': 58, 'NG-NI': 55, 'NG-BE': 62, 'NG-PL': 50, 'NG-KD': 54, 'NG-YO': 52, 'NG-AD': 40, 'NG-TA': 45, 'NG-KE': 42, 'NG-NA': 35 };
write('conflict.json', { unit: 'index 0 to 100', note: 'Illustrative index of incidents that stop farming or close markets. Not ACLED data.',
  states: Object.fromEntries(STATES.map((s) => [s.code, Math.round(Math.min(95, (CONFLICT_BASE[s.code] || between(4, 22)) * between(0.85, 1.15)))])) });

/* ---------- Vegetation condition ---------- */
write('ndvi.json', { unit: 'percent of normal, mid-June 2026', note: 'Illustrative NDVI anomaly.',
  states: Object.fromEntries(STATES.map((s) => [s.code, Math.round(between(s.code === 'NG-BO' || s.code === 'NG-YO' ? 78 : 88, 112))])) });

/* ---------- Strategic reserve ---------- */
const STORES = ['North West store A', 'North West store B', 'North East store', 'North Central store A', 'North Central store B', 'South West store', 'South East store'];
write('reserves.json', { unit: 'tonnes', note: 'Illustrative strategic grain reserve stocks. Store names are generic.',
  stores: STORES.map((name, i) => ({ id: 'S' + (i + 1), name, capacity: 25000, stock: { maize: Math.round(between(2000, 9000)), sorghum: Math.round(between(1000, 6000)), millet: Math.round(between(500, 3000)), rice: Math.round(between(500, 4000)) } })) });

/* ---------- Interventions ---------- */
const PROGRAMMES = [
  ['inputs', 'Wet season input support', 'farmers'], ['mechanisation', 'Tractor hire scheme', 'hectares'], ['irrigation', 'Small pump irrigation', 'hectares'],
  ['reserve', 'Grain reserve release', 'tonnes'], ['assistance', 'Lean season food assistance', 'people'],
];
const interventions = [];
STATES.forEach((s) => PROGRAMMES.forEach(([type, name, unit]) => {
  if (type === 'assistance' && !['North West', 'North East', 'North Central'].includes(s.zone) && R() < 0.7) return;
  if (type === 'reserve' && R() < 0.6) return;
  const planned = Math.round(({ farmers: between(4000, 60000), hectares: between(500, 12000), tonnes: between(300, 4000), people: between(20000, 400000) })[unit] / 100) * 100;
  // The random draws stay in the same order so the other sample files do not change.
  const delivered = Math.round(planned * between(0.15, 1.0) / 100) * 100, drawnReach = Math.round(between(2000, 90000) / 100) * 100;
  pick(['On track', 'Delayed', 'On track', 'At risk']);
  // Programmes counted in people or farmers reach exactly the people delivered to; the others report reach separately.
  const peopleReached = unit === 'people' || unit === 'farmers' ? delivered : drawnReach;
  // Mid-season status follows delivery: under 35% is at risk, under 60% is delayed.
  const share = delivered / planned, status = share < 0.35 ? 'At risk' : share < 0.6 ? 'Delayed' : 'On track';
  interventions.push({ id: 'I' + (interventions.length + 1), state: s.code, type, programme: name, unit, planned, delivered, peopleReached, status });
}));
write('interventions.json', { note: 'Illustrative programmes with generic, fictional names. Planned and delivered amounts are invented.', interventions });

/* ---------- Institutions and markets for the simulated feed ---------- */
write('institutions.json', { note: 'Role names, not real agencies, because the data health views show simulated submissions.',
  institutions: [
    { id: 'stats', name: 'Statistics office', owes: ['price', 'food_inflation'], every: 'weekly' },
    { id: 'met', name: 'Meteorological agency', owes: ['rain_vs_normal', 'dry_spells'], every: 'dekadal' },
    { id: 'hydro', name: 'Hydrological services', owes: ['flood_risk'], every: 'weekly' },
    { id: 'agric', name: 'Agriculture ministry', owes: ['intervention', 'pests'], every: 'weekly' },
    { id: 'reserve', name: 'Strategic reserve agency', owes: ['reserve_stock'], every: 'weekly' },
    { id: 'humanitarian', name: 'Humanitarian affairs', owes: ['displaced', 'conflict'], every: 'weekly' },
    { id: 'trade', name: 'Trade ministry', owes: ['trade'], every: 'monthly' },
    { id: 'health', name: 'Health and nutrition', owes: ['stunting'], every: 'quarterly' },
  ],
  stateOffices: STATES.map((s) => ({ state: s.code, name: s.name + ' State Ministry of Agriculture', owes: ['planting_progress', 'rain_vs_normal', 'pests', 'price'], every: 'weekly' })) });

write('markets.json', { note: 'Generic market names for the simulated price feed (real WFP market names are kept for Adamawa, Borno and Yobe).',
  states: Object.fromEntries(STATES.map((s) => [s.code, WFP.markets[s.code] ? WFP.markets[s.code].slice(0, 4) : [s.capital + ' main market', s.capital + ' rural market', s.name + ' border market'].slice(0, s.zone.startsWith('South') ? 2 : 3)])) });

/* ---------- Reporting history for the data health view ---------- */
// Twelve weeks before the scenario week. Completeness and timeliness improve slowly as reporting settles in,
// state offices lag the national institutions, and the live feed supplies the current week.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const WEEKS = 12, FIRST = Date.UTC(2026, 2, 23); // Monday 23 March 2026
write('reporting-history.json', { note: 'Illustrative weekly reporting performance before the scenario week. Completeness is the share of returns due that arrived; timeliness is the share of those that arrived on time.',
  weeks: Array.from({ length: WEEKS }, (_, i) => {
    const t = i / (WEEKS - 1);
    const inst = Math.round(clamp(80 + 10 * t + between(-3, 3), 0, 100)), st = Math.round(clamp(64 + 12 * t + between(-4, 4), 0, 100));
    return { week: new Date(FIRST + i * 7 * 86400000).toISOString().slice(0, 10), institutions: inst, stateOffices: st,
      timeliness: Math.round(clamp(72 + 12 * t + between(-4, 4), 0, 100)), flags: Math.round(between(18, 42)) };
  }) });
