#!/usr/bin/env python3
"""
Builds Granary's public data snapshot (data/snapshot/*.json) from downloaded public files.
Every figure written here is real and carries its source id; nothing is estimated in this script.

Usage: python3 build-snapshot.py <folder with the downloads>   (needs openpyxl; build-time only)

Expected files in the folder (see data/sources.json for each URL and licence):
  ch_mars26.xlsx                         Cadre Harmonisé and IPC, West and Central Africa (HDX, CC BY)
  pop_adm1.csv                           UNFPA subnational population 2022 (HDX COD-PS, CC BY-IGO)
  dhs.json                               DHS Program API, NDHS 2023-24 state nutrition indicators
  wfp_prices.csv                         WFP market prices for Nigeria (HDX, CC BY-IGO)
  FoodBalanceSheets_E_Africa_NOFLAG.csv  FAOSTAT food balance sheets (CC BY 4.0)
"""
import csv, json, os, re, sys, collections
import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..')
OUT = os.path.join(DATA, 'snapshot')
STATES = json.load(open(os.path.join(DATA, 'states.json')))['states']
LGA_TOPO = json.load(open(os.path.join(DATA, 'boundaries', 'nga-lga.topo.json')))

def key(name):
    n = name.lower().replace('federal capital territory', 'fct').replace('fct abuja', 'fct').replace('nassarawa', 'nasarawa')
    return re.sub(r'[^a-z]', '', n)
BY_NAME = {key(s['name']): s['code'] for s in STATES}
BY_NAME.update({'fct': 'NG-FC', 'crossriver': 'NG-CR', 'crivers': 'NG-CR', 'akwaibom': 'NG-AK'})
def code(name):
    c = BY_NAME.get(key(name))
    if not c: raise KeyError('Unknown state name: ' + name)
    return c

# Cadre Harmonisé LGA spellings that differ from the map's (geoBoundaries) spellings, checked by hand.
LGA_ALIAS = {
    'Obingwa': 'Obi Nwga', 'Osisioma': 'Osisioma Ngwa', 'Umunneoche': 'Umu-Nneochi', 'Damban': 'Dambam', 'Bekwara': 'Bekwarra',
    'IGUEBEN': 'Iguegben', 'Abuja Municipal': 'Municipal Area Council', 'Birni Kudu': 'Birnin Kudu', 'Kiri Kasamma': 'Kiri Kasama',
    'Markafi': 'Makarfi', 'Zango-Kataf': 'Zangon Kataf', 'Garum Mallam': 'Garun Malam', 'Bagudo': 'Bagudu', 'Olamabolo': 'Olamaboro',
    'Nasarawa-Eggon': 'Nasarawa Egon', 'Muya': 'Munya', 'Barikin Ladi': 'Barkin Ladi', 'Emohua': 'Emuoha', 'Obia/Akpor': 'Obio/Akpor',
    'Wamako': 'Wamakko', 'Tarmua': 'Tarmuwa', 'Birnin Magaji': 'Birnin Magaji-Kiyaw', 'Aiyekire (Gbonyin)': 'Gbonyin', 'Ilejemeji': 'Ilejemeje',
}

def write(name, doc):
    with open(os.path.join(OUT, name), 'w') as f: json.dump(doc, f, indent=1, ensure_ascii=False)
    print('wrote', name)

def population(src):
    rows = list(csv.DictReader(open(os.path.join(src, 'pop_adm1.csv'))))
    rows = [r for r in rows if r.get('ADM1_EN') and not r['ADM1_EN'].startswith('#')]
    states = {}
    for r in rows:
        under5 = float(r['T_00_04'])
        women = sum(float(r['F_%s' % b]) for b in ['15_19', '20_24', '25_29', '30_34', '35_39', '40_44', '45_49'])
        states[code(r['ADM1_EN'])] = {'population': round(float(r['T_TL'])), 'under5': round(under5), 'women15_49': round(women)}
    write('population.json', {'source': 'unfpa-codps-2022', 'year': 2022, 'label': 'sourced', 'unit': 'people',
        'note': 'UNFPA 2022 subnational population estimates, the common operational dataset used by humanitarian agencies.', 'states': states})
    return states

def cadre(src):
    wb = openpyxl.load_workbook(os.path.join(src, 'ch_mars26.xlsx'), read_only=True)
    it = wb.worksheets[0].iter_rows(values_only=True)
    head = next(it)
    rows = [dict(zip(head, r)) for r in it if r[0] == 'Nigeria']
    F = ['population', 'phase1', 'phase2', 'phase3', 'phase4', 'phase5', 'phase35']
    periods = {
        'projected_jun_aug_2026': ('Jan-May', 2026, 'projected', 2026, 'March 2026 analysis, projection for June to August 2026'),
        'current_sep_dec_2025': ('Sep-Dec', 2025, 'current', 2025, 'October 2025 analysis, current situation September to December 2025'),
        'earlier_projection_jun_aug_2026': ('Sep-Dec', 2025, 'projected', 2026, 'October 2025 analysis, earlier projection for June to August 2026'),
    }
    out, lga = {}, {}
    for pid, (ex, ey, ct, ry, label) in periods.items():
        sel = [r for r in rows if r['exercise_label'] == ex and r['exercise_year'] == ey and r['chtype'] == ct and r['reference_year'] == ry]
        agg = collections.defaultdict(lambda: collections.Counter())
        worst = {}
        for r in sel:
            c = code(r['adm1_name'])
            for k in F: agg[c][k] += int(float(r[k] or 0))
            worst[c] = max(worst.get(c, 0), int(r['phase_class'] or 0))
            if pid == 'projected_jun_aug_2026' and r['adm2_name']:
                lga.setdefault(c, {})[r['adm2_name']] = {'phase': int(r['phase_class'] or 0), 'population': int(float(r['population'] or 0)), 'phase35': int(float(r['phase35'] or 0))}
        out[pid] = {'label': label, 'states': {c: dict(v, units=sum(1 for r in sel if code(r['adm1_name']) == c), worstLgaPhase=worst[c]) for c, v in agg.items()}}
        out[pid]['total35'] = sum(v['phase35'] for v in agg.values())
        print('  CH', pid, len(agg), 'states,', out[pid]['total35'], 'people in phase 3 to 5')
    # Match CH LGA names to the map's LGA shapes, within each state.
    shapes = collections.defaultdict(dict)
    for g in list(LGA_TOPO['objects'].values())[0]['geometries']:
        shapes[g['properties']['state']][key(g['properties']['name'])] = g['id']
    matched, unmatched = 0, []
    lga_out = {}
    for c, items in lga.items():
        for name, v in items.items():
            sid = shapes[c].get(key(LGA_ALIAS.get(name, name)))
            if sid: lga_out[sid] = dict(v, name=name, state=c); matched += 1
            else: unmatched.append(c + ' ' + name)
    print('  CH LGAs matched to map:', matched, 'unmatched:', len(unmatched))
    write('cadre-harmonise.json', {'source': 'ch-hdx', 'label': 'sourced', 'unit': 'people',
        'note': 'State figures are the sum of LGA results. States not listed were not covered by the analysis.',
        'periods': out, 'lgaPhaseJunAug2026': lga_out, 'lgaUnmatched': unmatched})

def nutrition(src):
    d = json.load(open(os.path.join(src, 'dhs.json')))['Data']
    ind = {'Children stunted': 'stunting', 'Children wasted': 'wasting', 'Children underweight': 'underweight'}
    states = collections.defaultdict(dict)
    for r in d:
        if not r['CharacteristicLabel'].startswith('..'): continue
        states[code(r['CharacteristicLabel'][2:])][ind[r['Indicator']]] = r['Value']
    write('nutrition.json', {'source': 'dhs-ndhs-2023-24', 'survey': 'NDHS 2023-24', 'label': 'sourced', 'unit': 'percent of children under 5',
        'note': 'Height-for-age (stunting), weight-for-height (wasting) and weight-for-age (underweight), below -2 SD.', 'states': states})

def prices(src):
    rows = [r for r in csv.DictReader(open(os.path.join(src, 'wfp_prices.csv'))) if not r['date'].startswith('#')]
    keep = {'Maize': 'maize', 'Rice (local)': 'rice', 'Sorghum': 'sorghum', 'Millet': 'millet', 'Beans (white)': 'cowpea', 'Yam': 'yam', 'Gari (white)': 'gari', 'Maize flour': 'maize_flour'}
    rows = [r for r in rows if r['commodity'] in keep and r['pricetype'] == 'Retail' and r['date'] >= '2024-01-01' and r['date'] <= '2026-06-30']
    series = collections.defaultdict(lambda: collections.defaultdict(list))
    markets = {}
    for r in rows:
        c = code(r['admin1'])
        m = re.match(r'([\d.]+)\s*KG', r['unit'].upper())
        kg = float(m.group(1)) if m else (1.0 if r['unit'].upper() == 'KG' else None)
        if not kg: continue
        series[(c, keep[r['commodity']])][r['date'][:7]].append(float(r['price']) / kg)
        markets.setdefault(c, set()).add(r['market'])
    out = collections.defaultdict(dict)
    for (c, com), months in series.items():
        out[c][com] = {m: round(sum(v) / len(v), 1) for m, v in sorted(months.items())}
    write('prices-wfp.json', {'source': 'wfp-prices-hdx', 'label': 'sourced', 'unit': 'NGN per kg, retail, monthly average across markets (WFP quotes per local measure of 2.1 to 2.8 kg; converted to per kg)',
        'note': 'Only states with WFP-monitored markets. WFP has not monitored maize grain or gari there since 2023. Other states use labelled sample prices.',
        'markets': {c: sorted(m) for c, m in markets.items()}, 'states': out})
    print('  WFP price states:', sorted(out))

def balance(src):
    want = {'Rice and products': 'rice', 'Maize and products': 'maize', 'Sorghum and products': 'sorghum', 'Millet and products': 'millet',
            'Pulses, Other and products': 'cowpea', 'Groundnuts': 'groundnut', 'Soyabeans': 'soybean', 'Yams': 'yam', 'Cassava and products': 'cassava', 'Wheat and products': 'wheat'}
    el = {'Production': 'production', 'Import quantity': 'imports', 'Export quantity': 'exports', 'Domestic supply quantity': 'domesticSupply',
          'Food': 'food', 'Food supply quantity (kg/capita/yr)': 'foodKgPerPerson', 'Losses': 'losses', 'Feed': 'feed', 'Seed': 'seed', 'Processing': 'processing'}
    out = collections.defaultdict(dict)
    pop = None
    for r in csv.DictReader(open(os.path.join(src, 'FoodBalanceSheets_E_Africa_NOFLAG.csv'), encoding='latin-1')):
        if r['Area'] != 'Nigeria': continue
        if r['Item'] == 'Population' and r['Element'] == 'Total Population - Both sexes': pop = float(r['Y2024']) * 1000
        if r['Item'] in want and r['Element'] in el and r['Y2024'] != '':
            v = float(r['Y2024'])
            out[want[r['Item']]][el[r['Element']]] = v if r['Element'].startswith('Food supply') else v * 1000
    for c, v in out.items():
        if pop and 'domesticSupply' in v: v['domesticSupplyKgPerPerson'] = round(v['domesticSupply'] / pop, 2)
    write('food-balance.json', {'source': 'faostat-fbs', 'year': 2024, 'label': 'sourced', 'unit': 'tonnes, kg per person per year', 'population': pop,
        'note': 'National food balance for 2024. Cowpea uses FAO "Pulses, Other and products", which is mostly cowpea in Nigeria.', 'crops': out})

if __name__ == '__main__':
    src = sys.argv[1]
    population(src); cadre(src); nutrition(src); prices(src); balance(src)
