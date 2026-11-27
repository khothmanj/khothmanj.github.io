# Granary data

Granary is a prototype with a fictional brand and sample data. Every value is labelled as **sourced**, **derived**, **sample** or **simulated**.

| Folder or file | What it holds | Label |
|---|---|---|
| `boundaries/` | State (37) and LGA (774) shapes from geoBoundaries / GRID3, CC BY 4.0, simplified | sourced |
| `states.json` | Codes, names, capitals, zones, dominant agro-ecological zone, LGA counts, neighbours | reference |
| `indicators.json` | The indicator catalogue: definition, unit, frequency, level, status, sources, owner role, access | |
| `sources.json` | Every source with its link, licence, the date it was checked, and how it's used | |
| `snapshot/` | Real published figures, each file naming its source | sourced |
| `sample/` | Labelled stand-ins where no usable public data exists, built from a fixed seed | sample |
| `sim-rules.json` | Rules for the simulated live feed | simulated |
| `COVERAGE.md` | For each indicator, how many states have real data, sample data or none | |

## Rebuilding

Source files are downloaded outside the repo (see `sources.json` for each URL). Build-time tools are never loaded by the site.

```
MAPSHAPER=/path/to/mapshaper sh data/build/build-boundaries.sh adm1.geojson adm2.geojson
node data/build/build-states.js
python3 data/build/extract-naerls.py Agricultural-Performance-Survey-of-2024-Wet-Season-in-Nigeria.pdf
python3 data/build/build-snapshot.py <downloads folder>
node data/build/build-sample.js
node tests/check-data.js
```

## Rules

- Never add a figure without opening its source and recording the checked date in `sources.json`.
- Where public data is missing for a state, use labelled sample data or "not covered", never an unlabelled guess.
- Sources marked `reference` are named as the real source but their data is not stored, for licence or access reasons.
