#!/usr/bin/env node
/*
 * Builds data/states.json: every state and the FCT with its ISO code (the stable key used to match
 * map shapes to data), name, capital, geopolitical zone, dominant agro-ecological zone, LGA count and
 * neighbours. Neighbours are worked out from shared borders in nga-states.topo.json, so they always
 * match the map. Usage: node food-security/data/build/build-states.js
 */
'use strict';
const fs = require('fs'), path = require('path');
const DATA = path.join(__dirname, '..');
const topo = JSON.parse(fs.readFileSync(path.join(DATA, 'boundaries/nga-states.topo.json'), 'utf8'));
const lga = JSON.parse(fs.readFileSync(path.join(DATA, 'boundaries/nga-lga.topo.json'), 'utf8'));

// Reference facts. Zones are the six geopolitical zones in common government use.
// Agro-ecological zone is the dominant zone only, a simplification (many states span two or more).
const REF = {
  'NG-AB': ['Abia', 'Umuahia', 'South East', 'Humid forest'],
  'NG-AD': ['Adamawa', 'Yola', 'North East', 'Northern Guinea savanna'],
  'NG-AK': ['Akwa Ibom', 'Uyo', 'South South', 'Humid forest'],
  'NG-AN': ['Anambra', 'Awka', 'South East', 'Humid forest'],
  'NG-BA': ['Bauchi', 'Bauchi', 'North East', 'Sudan savanna'],
  'NG-BY': ['Bayelsa', 'Yenagoa', 'South South', 'Mangrove and swamp forest'],
  'NG-BE': ['Benue', 'Makurdi', 'North Central', 'Southern Guinea savanna'],
  'NG-BO': ['Borno', 'Maiduguri', 'North East', 'Sahel and Sudan savanna'],
  'NG-CR': ['Cross River', 'Calabar', 'South South', 'Humid forest'],
  'NG-DE': ['Delta', 'Asaba', 'South South', 'Mangrove and swamp forest'],
  'NG-EB': ['Ebonyi', 'Abakaliki', 'South East', 'Derived savanna'],
  'NG-ED': ['Edo', 'Benin City', 'South South', 'Humid forest'],
  'NG-EK': ['Ekiti', 'Ado-Ekiti', 'South West', 'Humid forest'],
  'NG-EN': ['Enugu', 'Enugu', 'South East', 'Derived savanna'],
  'NG-FC': ['Federal Capital Territory', 'Abuja', 'North Central', 'Southern Guinea savanna'],
  'NG-GO': ['Gombe', 'Gombe', 'North East', 'Sudan savanna'],
  'NG-IM': ['Imo', 'Owerri', 'South East', 'Humid forest'],
  'NG-JI': ['Jigawa', 'Dutse', 'North West', 'Sudan savanna'],
  'NG-KD': ['Kaduna', 'Kaduna', 'North West', 'Northern Guinea savanna'],
  'NG-KN': ['Kano', 'Kano', 'North West', 'Sudan savanna'],
  'NG-KT': ['Katsina', 'Katsina', 'North West', 'Sudan savanna'],
  'NG-KE': ['Kebbi', 'Birnin Kebbi', 'North West', 'Sudan savanna'],
  'NG-KO': ['Kogi', 'Lokoja', 'North Central', 'Derived savanna'],
  'NG-KW': ['Kwara', 'Ilorin', 'North Central', 'Southern Guinea savanna'],
  'NG-LA': ['Lagos', 'Ikeja', 'South West', 'Mangrove and swamp forest'],
  'NG-NA': ['Nasarawa', 'Lafia', 'North Central', 'Southern Guinea savanna'],
  'NG-NI': ['Niger', 'Minna', 'North Central', 'Southern Guinea savanna'],
  'NG-OG': ['Ogun', 'Abeokuta', 'South West', 'Derived savanna'],
  'NG-ON': ['Ondo', 'Akure', 'South West', 'Humid forest'],
  'NG-OS': ['Osun', 'Osogbo', 'South West', 'Derived savanna'],
  'NG-OY': ['Oyo', 'Ibadan', 'South West', 'Derived savanna'],
  'NG-PL': ['Plateau', 'Jos', 'North Central', 'Mid-altitude (Jos Plateau)'],
  'NG-RI': ['Rivers', 'Port Harcourt', 'South South', 'Mangrove and swamp forest'],
  'NG-SO': ['Sokoto', 'Sokoto', 'North West', 'Sudan and Sahel savanna'],
  'NG-TA': ['Taraba', 'Jalingo', 'North East', 'Southern Guinea savanna'],
  'NG-YO': ['Yobe', 'Damaturu', 'North East', 'Sahel and Sudan savanna'],
  'NG-ZA': ['Zamfara', 'Gusau', 'North West', 'Sudan savanna'],
};

// Neighbours: two states are neighbours if their shapes share at least one arc.
const geoms = Object.values(topo.objects)[0].geometries;
const arcsOf = (g) => {
  const out = new Set();
  const walk = (a) => (Array.isArray(a) ? a.forEach(walk) : out.add(a < 0 ? ~a : a));
  walk(g.arcs);
  return out;
};
const sets = Object.fromEntries(geoms.map((g) => [g.id, arcsOf(g)]));
const neighbours = (id) => Object.keys(sets).filter((o) => o !== id && [...sets[id]].some((a) => sets[o].has(a))).sort();

const lgaCount = {};
Object.values(lga.objects)[0].geometries.forEach((g) => { lgaCount[g.properties.state] = (lgaCount[g.properties.state] || 0) + 1; });

const ids = geoms.map((g) => g.id).sort();
const missing = Object.keys(REF).filter((k) => !ids.includes(k)).concat(ids.filter((k) => !REF[k]));
if (missing.length || ids.length !== 37) throw new Error('State codes do not match the map: ' + missing.join(', '));

const states = ids.map((code) => {
  const [name, capital, zone, aez] = REF[code];
  return { code, short: code.slice(3), name, capital, zone, aez, lgas: lgaCount[code] || 0, neighbours: neighbours(code) };
});

const out = {
  note: 'All 36 states and the FCT. code is the ISO 3166-2:NG code used to match map shapes to data. aez is the dominant agro-ecological zone, a simplification. Neighbours come from shared borders in the map file.',
  zones: ['North Central', 'North East', 'North West', 'South East', 'South South', 'South West'],
  states,
};
fs.writeFileSync(path.join(DATA, 'states.json'), JSON.stringify(out, null, 2) + '\n');
console.log(states.length + ' states, ' + states.reduce((n, s) => n + s.lgas, 0) + ' LGAs');
states.slice(0, 3).forEach((s) => console.log(s.code, s.name, s.neighbours.join(' ')));
console.log('Kano:', states.find((s) => s.code === 'NG-KN').neighbours.join(' '), '| Lagos:', states.find((s) => s.code === 'NG-LA').neighbours.join(' '));
