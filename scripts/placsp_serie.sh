#!/usr/bin/env bash
# Serie de contratación pública: descarga, procesa y libera espacio, año a año.
set -uo pipefail
cd "$(dirname "$0")/.."
for a in "$@"; do
  echo "== $a $(date +%H:%M)"
  .venv/bin/python -I scripts/descargar_placsp.py "$a" || { echo "FALLO descarga $a"; continue; }
  .venv/bin/python -m pipelines.placsp "$a" > /dev/null 2>&1 || echo "FALLO proceso $a"
  [[ -s data/silver/placsp_$a.parquet ]] && rm -f "data/bronze/placsp/licitaciones_$a.zip"
done
echo FIN
