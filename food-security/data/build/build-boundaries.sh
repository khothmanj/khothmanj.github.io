#!/bin/sh
# Builds Granary's map files from geoBoundaries (gbOpen, Nigeria, source GRID3, CC BY 4.0).
# Usage: MAPSHAPER=/path/to/mapshaper sh build-boundaries.sh <adm1.geojson> <adm2.geojson>
# mapshaper 0.7.71 is a build-time tool only; it is never loaded by the site.
set -e
M=${MAPSHAPER:-mapshaper}
OUT=$(cd "$(dirname "$0")/../boundaries" && pwd)
TMP=$(mktemp -d)

# States: keep the ISO code as the id, simplify while keeping every state's shape.
$M "$1" -rename-fields code=shapeISO,name=shapeName -filter-fields code,name \
  -simplify 15% keep-shapes planar -clean \
  -o "$OUT/nga-states.topo.json" format=topojson id-field=code quantization=20000 precision=0.0001

# LGAs: give each LGA its state code (from a point inside it), then simplify harder.
$M "$2" -points inner -join "$1" fields=shapeISO prefix=state_ -o "$TMP/pts.json" format=geojson
$M "$2" -join "$TMP/pts.json" keys=shapeID,shapeID fields=state_shapeISO \
  -rename-fields state=state_shapeISO,name=shapeName,id=shapeID -filter-fields id,name,state \
  -simplify 9% keep-shapes planar -clean \
  -o "$OUT/nga-lga.topo.json" format=topojson id-field=id quantization=20000 precision=0.0001
rm -rf "$TMP"
ls -la "$OUT"
