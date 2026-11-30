#!/usr/bin/env node
/*
 * Data checks for Granary, and the coverage table.
 * - Map: all 37 state shapes present, matched to states.json by ISO code, no duplicates; every LGA has a valid state.
 * - Sources: every source used by an indicator or data file exists, and every used source has a checked date.
 * - Snapshot and sample files: every state key is a real code; Cadre Harmonisé LGA ids exist on the map.
 * - Coverage: for each indicator, how many of the 37 states have real data, sample data or no data.
 * - Size: all data under 3 MB.
 * Writes data/COVERAGE.md. Exits with code 1 if any check fails.
 * Usage: node food-security/tests/check-data.js
 */
'use strict';
const fs = require('fs'), path = require('path');
const DATA = path.join(__dirname, '..', 'data');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8'));
let failed = 0, passed = 0;
const check = (ok, msg) => { if (ok) passed++; else { failed++; console.log('FAIL', msg); } };

const states = read('states.json').states;
const CODES = new Set(states.map((s) => s.code));
const topo = read('boundaries/nga-states.topo.json');
const lgaTopo = read('boundaries/nga-lga.topo.json');
const shapes = Object.values(topo.objects)[0].geometries;
const lgas = Object.values(lgaTopo.objects)[0].geometries;
const sources = read('sources.json').sources;
const SRC = Object.fromEntries(sources.map((s) => [s.id, s]));
const cat = read('indicators.json');

/* ---------- map ---------- */
check(shapes.length === 37, 'map has ' + shapes.length + ' state shapes, expected 37');
check(new Set(shapes.map((g) => g.id)).size === shapes.length, 'duplicate state codes on the map');
check(shapes.every((g) => CODES.has(g.id)), 'map state codes that are not in states.json');
check([...CODES].every((c) => shapes.some((g) => g.id === c)), 'states.json codes missing from the map');
check(lgas.length === 774, 'map has ' + lgas.length + ' LGAs, expected 774');
check(lgas.every((g) => CODES.has(g.properties.state)), 'LGAs with an unknown state');
check(states.every((s) => s.lgas === lgas.filter((g) => g.properties.state === s.code).length), 'LGA counts in states.json differ from the map');
check(states.every((s) => s.neighbours.length > 0 && s.neighbours.every((n) => CODES.has(n))), 'states with missing or unknown neighbours');

/* ---------- trends over time ---------- */
{
  const tr = read('snapshot/trajectory.json'), ch = read('snapshot/cadre-harmonise.json').periods;
  check(SRC[tr.source] && SRC[tr.priceSource], 'trajectory sources missing from sources.json');
  ['lean', 'postHarvest'].forEach((k) => Object.entries(tr[k]).forEach(([y, st]) => Object.entries(st).forEach(([c, v]) => {
    check(CODES.has(c), 'trajectory ' + k + ' ' + y + ': unknown state ' + c);
    // The source rounds each LGA separately, so phase 3 + 4 + 5 can differ from phase 3 to 5 by a few people.
    check(v.phase35 <= v.population && Math.abs(v.phase35 - v.phase3 - v.phase4 - v.phase5) <= Math.max(10, v.phase35 * 0.0001), 'trajectory ' + k + ' ' + y + ' ' + c + ': phases do not add up');
  })));
  const sum = (o) => Object.values(o).reduce((a, v) => a + v.phase35, 0);
  const near = (a, b) => Math.abs(a - b) / b < 0.0001;
  check(near(sum(tr.lean['2026']), ch.projected_jun_aug_2026.total35), 'trajectory 2026 lean season differs from the main snapshot');
  check(near(sum(tr.postHarvest['2025']), ch.current_sep_dec_2025.total35), 'trajectory 2025 after-harvest differs from the main snapshot');
  check(Object.keys(tr.lean).length === 11 && Object.keys(tr.postHarvest).length === 11, 'trajectory should hold 11 lean seasons and 11 after-harvest periods');
  Object.entries(tr.prices).forEach(([c, items]) => Object.entries(items).forEach(([i, ms]) => Object.entries(ms).forEach(([m, v]) =>
    check(v > 0 && m >= '2017-01' && m <= '2026-06', 'trajectory price ' + c + ' ' + i + ' ' + m + ' out of range'))));
}

/* ---------- sources and catalogue ---------- */
check(sources.every((s) => s.url && s.publisher && s.checked && s.licence && s.status), 'sources missing a url, publisher, checked date, licence or status');
cat.indicators.forEach((i) => {
  check(i.sources.every((id) => SRC[id]), i.id + ': unknown source');
  check(['sourced', 'derived', 'sample', 'simulated'].includes(i.status), i.id + ': unknown status ' + i.status);
  check(i.status !== 'sourced' || i.sources.some((id) => SRC[id] && SRC[id].status === 'used'), i.id + ': sourced but no used source');
  check(cat.groups.some((g) => g.id === i.group), i.id + ': unknown group');
});
check(new Set(cat.indicators.map((i) => i.id)).size === cat.indicators.length, 'duplicate indicator ids');

/* ---------- data files ---------- */
const snap = (f) => read('snapshot/' + f), sample = (f) => read('sample/' + f);
const files = {
  population: snap('population.json'), ch: snap('cadre-harmonise.json'), nutrition: snap('nutrition.json'),
  wfp: snap('prices-wfp.json'), production: snap('production.json'), fbs: snap('food-balance.json'),
  season: sample('season.json'), prices: sample('prices.json'), inflation: sample('food-inflation.json'), idp: sample('displacement.json'),
  flood: sample('flood.json'), conflict: sample('conflict.json'), ndvi: sample('ndvi.json'), pests: sample('pests.json'),
  interventions: sample('interventions.json'), reserves: sample('reserves.json'), history: sample('reporting-history.json'),
};
['population', 'ch', 'nutrition', 'wfp', 'production', 'fbs'].forEach((k) => {
  const f = files[k];
  check(f.label === 'sourced', k + ': snapshot not labelled sourced');
  check(SRC[f.source] && SRC[f.source].status === 'used' && SRC[f.source].checked, k + ': source ' + f.source + ' missing or not checked');
});
Object.entries(files).forEach(([k, f]) => {
  if (f.label === 'sample') check(f.seed === 20260615, k + ': sample without the fixed seed');
  const keys = f.states ? Object.keys(f.states) : [];
  check(keys.every((c) => CODES.has(c)), k + ': unknown state code');
});
Object.values(files.ch.periods).forEach((p) => check(Object.keys(p.states).every((c) => CODES.has(c)), 'CH period with unknown state'));
const lgaIds = new Set(lgas.map((g) => g.id));
check(Object.keys(files.ch.lgaPhaseJunAug2026).every((id) => lgaIds.has(id)), 'CH LGA ids not on the map');
check(files.ch.lgaUnmatched.length === 0, files.ch.lgaUnmatched.length + ' CH LGAs not matched to the map');
Object.entries(files.production.crops).forEach(([c, v]) => {
  const covered = new Set([...Object.keys(v.states), ...v.notListed]);
  check(covered.size === 37, c + ': production does not account for all 37 states');
});
check(files.pests.outbreaks.every((o) => CODES.has(o.state)), 'pest outbreak with unknown state');
check(files.interventions.interventions.every((o) => CODES.has(o.state)), 'intervention with unknown state');

/* ---------- size ---------- */
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === 'build' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
const bytes = walk(DATA).filter((f) => f.endsWith('.json')).reduce((n, f) => n + fs.statSync(f).size, 0);
check(bytes < 3 * 1024 * 1024, 'data is ' + (bytes / 1048576).toFixed(2) + ' MB, over 3 MB');

/* ---------- coverage table ---------- */
const n = (obj) => Object.keys(obj || {}).length;
const chStates = n(files.ch.periods.projected_jun_aug_2026.states);
const wfpStates = n(files.wfp.states);
const COVER = {
  population: [37, 0, 0, 'UNFPA 2022 estimates'], under5: [37, 0, 0, ''], women15_49: [37, 0, 0, ''],
  ch_phase: [chStates, 0, 37 - chStates, 'Not covered by the March 2026 analysis: shown as "not covered", never guessed'],
  ch_people_3plus: [chStates, 0, 37 - chStates, ''], ch_share_3plus: [chStates, 0, 37 - chStates, 'Derived'], ch_change: [chStates, 0, 37 - chStates, 'Derived'],
  displaced: [0, 37, 0, 'IOM DTM licence does not allow republishing'],
  area_planted: [37, 0, 0, 'Crops not listed for a state count as negligible'], yield: [37, 0, 0, ''], production: [37, 0, 0, 'Wheat national only'],
  demand: [37, 0, 0, 'Derived: population × FAO domestic use per person'], balance: [37, 0, 0, 'Derived'], self_sufficiency: [37, 0, 0, 'Derived'],
  months_cover: [37, 0, 0, 'Derived, moved on by the simulated feed'], reserve_stock: ['national', 'sample', '', 'No public figures'], trade: ['national', '', '', 'FAO 2024'],
  price: [wfpStates, 37 - wfpStates, 0, 'WFP covers Borno and Yobe (Adamawa until November 2025); NBS reports could not be opened'],
  food_inflation: [0, 37, 0, 'NBS reports could not be opened'], basket_cost: [wfpStates, 37 - wfpStates, 0, 'Follows the price coverage'], affordability: [wfpStates, 37 - wfpStates, 0, 'Follows the price coverage'],
  markets_reporting: [0, 0, 0, 'Simulated'],
  stunting: [n(files.nutrition.states), 0, 37 - n(files.nutrition.states), 'NDHS 2023-24'], wasting: [n(files.nutrition.states), 0, 0, ''], underweight: [n(files.nutrition.states), 0, 0, ''],
  onset: [0, 37, 0, 'Illustrative. NiMet\'s forecast is not copied, to respect its data policy'], cessation: [0, 37, 0, 'As above'], season_length: [0, 37, 0, 'As above'],
  rain_vs_normal: [0, 0, 0, 'Simulated'], dry_spells: [0, 0, 0, 'Simulated'], ndvi: [0, 37, 0, ''], flood_risk: [0, 37, 0, 'NIHSA outlook not opened from the primary document'],
  pests: [0, 37, 0, 'Pest types follow NAERLS 2024'], conflict: [0, 37, 0, 'ACLED licence'], post_harvest_loss: ['national', '', '', 'FAO 2024 losses'],
  intervention: [0, 37, 0, 'Fictional programmes'], coverage: [0, 37, 0, 'Derived from sample interventions'],
  completeness: [0, 0, 0, 'Simulated'], timeliness: [0, 0, 0, 'Simulated'], quality_flags: [0, 0, 0, 'Simulated'],
  risk_index: [37, 0, 0, 'Derived from a mix of real and sample inputs; each input keeps its label'], export_rating: ['national', '', '', 'Derived'],
};
cat.indicators.forEach((i) => check(COVER[i.id], i.id + ': missing from the coverage table'));
const rows = cat.indicators.map((i) => {
  const [real, smp, none, note] = COVER[i.id] || ['?', '?', '?', ''];
  return '| ' + i.name + ' | ' + i.status + ' | ' + real + ' | ' + smp + ' | ' + none + ' | ' + note + ' |';
});
const realCount = cat.indicators.filter((i) => i.status === 'sourced').length;
const md = '# Granary data coverage\n\nGenerated by `tests/check-data.js` on ' + new Date().toISOString().slice(0, 10) + '. For each indicator: how many of the 37 states (36 and the FCT) have real data, labelled sample data, or no data. "national" means the figure exists only at national level. Simulated indicators are produced live by the seeded feed.\n\n' +
  '**Summary:** ' + cat.indicators.length + ' indicators: ' + realCount + ' sourced, ' + cat.indicators.filter((i) => i.status === 'derived').length + ' derived, ' + cat.indicators.filter((i) => i.status === 'sample').length + ' sample, ' + cat.indicators.filter((i) => i.status === 'simulated').length + ' simulated. Total data: ' + (bytes / 1048576).toFixed(2) + ' MB.\n\n' +
  '| Indicator | Status | States with real data | States with sample data | States with no data | Notes |\n|---|---|---|---|---|---|\n' + rows.join('\n') + '\n';
fs.writeFileSync(path.join(DATA, 'COVERAGE.md'), md);

console.log(failed ? failed + ' checks failed, ' + passed + ' passed.' : 'All ' + passed + ' data checks passed.');
console.log('Data size: ' + (bytes / 1048576).toFixed(2) + ' MB. Wrote data/COVERAGE.md.');
process.exit(failed ? 1 : 0);
