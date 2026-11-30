#!/usr/bin/env python3
"""
Builds data/snapshot/trajectory.json: Granary's multi-year series, from the same two public files as the
main snapshot. Every figure is copied or summed from the source; nothing is estimated here.

Usage: python3 build-trajectory.py <folder with the downloads>   (needs openpyxl; build-time only)

Expected files (see data/sources.json):
  ch_mars26.xlsx   Cadre Harmonisé and IPC, West and Central Africa, 2014 to March 2026 (HDX, CC BY)  [ch-hdx]
  wfp_prices.csv   WFP market prices for Nigeria (HDX, CC BY-IGO)                                    [wfp-prices-hdx]

Need: for each year, the lean season (the March analysis, projected June to August) and the post-harvest
period (the October analysis, current September to December), per state: people analysed and people in each
phase. State figures are the sum of LGA rows, as in the main snapshot.
Prices: monthly retail price per kg (per litre for petrol) in Borno and Yobe, the two states WFP has
monitored without a break since 2017, averaged across markets.
"""
import csv, json, os, re, sys, collections
import openpyxl

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, '..')
STATES = json.load(open(os.path.join(DATA, 'states.json')))['states']

def key(name):
    n = name.lower().replace('federal capital territory', 'fct').replace('fct abuja', 'fct').replace('nassarawa', 'nasarawa')
    return re.sub(r'[^a-z]', '', n)
BY_NAME = {key(s['name']): s['code'] for s in STATES}
BY_NAME.update({'fct': 'NG-FC', 'crossriver': 'NG-CR', 'crivers': 'NG-CR', 'akwaibom': 'NG-AK'})
def code(name):
    c = BY_NAME.get(key(name))
    if not c: raise KeyError('Unknown state name: ' + name)
    return c

F = ['population', 'phase3', 'phase4', 'phase5', 'phase35']

def need(src):
    wb = openpyxl.load_workbook(os.path.join(src, 'ch_mars26.xlsx'), read_only=True)
    it = wb.worksheets[0].iter_rows(values_only=True)
    head = next(it)
    rows = [dict(zip(head, r)) for r in it if r[0] == 'Nigeria']
    def season(ex, ct, ref, years):
        out = {}
        for y in years:
            sel = [r for r in rows if r['exercise_label'] == ex and r['chtype'] == ct and r['reference_label'] == ref and r['reference_year'] == y and r['exercise_year'] == y]
            if not sel: continue
            agg = collections.defaultdict(lambda: collections.defaultdict(float))
            for r in sel:
                c = code(r['adm1_name'])
                for k in F: agg[c][k] += float(r[k] or 0)
            out[str(y)] = {c: {k: round(v[k]) for k in F} for c, v in sorted(agg.items())}
        return out
    # The March analysis projects the lean season of the same year; the October analysis describes the
    # post-harvest months as they are. 2015 has no March analysis for Nigeria.
    lean = season('Jan-May', 'projected', 'Jun-Aug', range(2016, 2027))
    post = season('Sep-Dec', 'current', 'Sep-Dec', range(2015, 2026))
    return lean, post

UNIT_KG = lambda u: float(u.split()[0]) if u.upper().endswith('KG') and ' ' in u else (1.0 if u.upper() == 'KG' else None)
ITEMS = {'Sorghum': 'sorghum', 'Millet': 'millet', 'Rice (local)': 'rice', 'Maize flour': 'maize_flour', 'Cowpeas': 'cowpea', 'Fuel (petrol-gasoline)': 'petrol'}

def prices(src):
    acc = collections.defaultdict(list)
    for r in csv.DictReader(open(os.path.join(src, 'wfp_prices.csv'))):
        if r['date'].startswith('#') or r['pricetype'] != 'Retail' or r['commodity'] not in ITEMS: continue
        if r['admin1'] not in ('Borno', 'Yobe') or r['date'] < '2017-01' or r['date'] > '2026-06-31': continue
        item = ITEMS[r['commodity']]
        if item == 'petrol':
            if r['unit'] != 'L': continue
            per = 1.0
        else:
            per = UNIT_KG(r['unit'])
            if not per: continue
        acc[(code(r['admin1']), item, r['date'][:7])].append(float(r['price']) / per)
    out = collections.defaultdict(lambda: collections.defaultdict(dict))
    for (c, item, m), xs in sorted(acc.items()):
        out[c][item][m] = round(sum(xs) / len(xs), 1)
    return {c: dict(v) for c, v in out.items()}

def main(src):
    lean, post = need(src)
    doc = {
        'source': 'ch-hdx', 'priceSource': 'wfp-prices-hdx', 'label': 'sourced',
        'note': 'Cadre Harmonisé results for Nigeria by state and year. Coverage grew from 8 states in 2016 to 28 in 2026, so totals across all analysed states mix real change with wider coverage. States not listed in a year were not analysed that year.',
        'unit': 'people', 'lean': lean, 'postHarvest': post,
        'priceNote': 'WFP monthly retail prices, naira per kg (per litre for petrol), averaged across monitored markets. Nominal prices, not adjusted for inflation. Borno and Yobe only: the two states with an unbroken series since 2017.',
        'prices': prices(src),
    }
    out = os.path.join(DATA, 'snapshot', 'trajectory.json')
    with open(out, 'w') as f: json.dump(doc, f, separators=(',', ':'), ensure_ascii=False)
    print('wrote trajectory.json', os.path.getsize(out), 'bytes;', 'lean years', list(lean), 'post-harvest years', list(post))

if __name__ == '__main__':
    main(sys.argv[1])
