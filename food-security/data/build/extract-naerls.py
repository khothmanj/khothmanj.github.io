#!/usr/bin/env python3
"""
Extracts state crop production from the NAERLS/FMAFS "Agricultural Performance Survey of 2024 Wet
Season in Nigeria" (section 12, Tables 12.1 to 12.10) into data/snapshot/production.json.

Usage: python3 extract-naerls.py <path to the PDF>   (needs pdfplumber; build-time only)
Source: https://naerls.gov.ng/wp-content/uploads/2025/04/Agricultural-Performance-Survey-of-2024-Wet-Season-in-Nigeria.pdf
"""
import json, os, re, sys
import pdfplumber

TABLES = {  # crop id: table title text
    'rice': 'Production Estimates for Rice', 'maize': 'Production Estimates for Maize',
    'sorghum': 'Production Estimates for Sorghum', 'millet': 'Production Estimates for Millet',
    'cowpea': 'Production Estimates for Cowpea', 'groundnut': 'Production Estimates for Groundnut',
    'soybean': 'Production Estimates for Soybean', 'yam': 'Production Estimates for Yam',
    'cassava': 'Production Estimates for Cassava',
}
NAMES = {  # the report's state spellings to ISO codes
    'Abia': 'NG-AB', 'Adamawa': 'NG-AD', 'Akwa Ibom': 'NG-AK', 'Anambra': 'NG-AN', 'Bauchi': 'NG-BA',
    'Bayelsa': 'NG-BY', 'Benue': 'NG-BE', 'Borno': 'NG-BO', 'C/Rivers': 'NG-CR', 'Cross River': 'NG-CR',
    'Delta': 'NG-DE', 'Ebonyi': 'NG-EB', 'Edo': 'NG-ED', 'Ekiti': 'NG-EK', 'Enugu': 'NG-EN', 'FCT': 'NG-FC',
    'Gombe': 'NG-GO', 'Imo': 'NG-IM', 'Jigawa': 'NG-JI', 'Kaduna': 'NG-KD', 'Kano': 'NG-KN', 'Katsina': 'NG-KT',
    'Kebbi': 'NG-KE', 'Kogi': 'NG-KO', 'Kwara': 'NG-KW', 'Lagos': 'NG-LA', 'Nasarawa': 'NG-NA', 'Nassarawa': 'NG-NA',
    'Niger': 'NG-NI', 'Ogun': 'NG-OG', 'Ondo': 'NG-ON', 'Osun': 'NG-OS', 'Oyo': 'NG-OY', 'Plateau': 'NG-PL',
    'Rivers': 'NG-RI', 'Sokoto': 'NG-SO', 'Taraba': 'NG-TA', 'Yobe': 'NG-YO', 'Zamfara': 'NG-ZA',
}
ROW = re.compile(r'^([A-Za-z/ ]+?)\s+([\d,\.]+)\s+([\d,\.]+)\s+([\d,\.]+)\s+([\d,\.]+)\s+([\d,\.]+)\s+([\d,\.]+)\s*$')
num = lambda s: float(s.replace(',', ''))

def main(path):
    pdf = pdfplumber.open(path)
    pages = [(i, p.extract_text() or '') for i, p in enumerate(pdf.pages[150:185], start=150)]
    out, problems = {}, []
    for crop, title in TABLES.items():
        page = next(((i, t) for i, t in pages if re.search(r'Table 12\.\d+:\s*Land Area and ' + title, t)), None)
        if not page:
            problems.append(crop + ': table not found'); continue
        i, text = page
        body = text.split(title, 1)[1]
        rows, national = {}, None
        for line in body.splitlines():
            m = ROW.match(line.strip())
            if not m: continue
            name = m.group(1).strip()
            vals = [num(v) for v in m.groups()[1:]]
            rec = {'area_ha_2023': vals[0], 'area_ha': vals[1], 'production_t_2023': vals[2], 'production_t': vals[3], 'yield_t_ha': vals[5]}
            if name == 'National': national = rec; break
            if name in NAMES: rows[NAMES[name]] = rec
            else: problems.append(crop + ': unknown state ' + name)
        total = sum(r['production_t'] for r in rows.values())
        if national and abs(total - national['production_t']) / national['production_t'] > 0.01:
            problems.append('%s: states add to %.0f but national is %.0f' % (crop, total, national['production_t']))
        not_listed = sorted(set(NAMES.values()) - set(rows))
        out[crop] = {'page': i + 1, 'national': national, 'states': rows, 'notListed': not_listed}
    doc = {
        'source': 'naerls-aps-2024', 'year': 2024, 'unit': 'tonnes, hectares, tonnes per hectare',
        'label': 'sourced',
        'note': 'Wet season 2024 estimates by state from NAERLS and FMAFS. States in notListed are not in that crop\'s table, meaning the crop is not a significant crop there; Granary treats them as negligible production, not missing data. Wheat is not in the survey tables.',
        'crops': out,
    }
    dest = os.path.join(os.path.dirname(__file__), '..', 'snapshot', 'production.json')
    with open(dest, 'w') as f: json.dump(doc, f, indent=1)
    for c, v in out.items(): print('%-10s page %3d  %2d states  national %12.0f t' % (c, v['page'], len(v['states']), (v['national'] or {}).get('production_t', 0)))
    print('Problems:', problems or 'none')

if __name__ == '__main__':
    main(sys.argv[1])
