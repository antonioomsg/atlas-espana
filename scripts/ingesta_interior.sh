#!/usr/bin/env bash
# Ingesta de resultados del Ministerio del Interior (descarga manual por el control anti-bots).
# Uso: scripts/ingesta_interior.sh [ruta/al/02YYYYMM_MESA.zip]
# Sin argumento, busca *_MESA.zip en ~/Downloads y en data/bronze/interior.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p data/bronze/interior
ZIP="${1:-}"
if [[ -z "$ZIP" ]]; then
  ZIP=$(ls -t ~/Downloads/*_MESA.zip data/bronze/interior/*_MESA.zip 2>/dev/null | head -1 || true)
fi
[[ -n "$ZIP" && -f "$ZIP" ]] || { echo "No encuentro ningún *_MESA.zip. Descárgalo de https://infoelectoral.interior.gob.es/es/elecciones-celebradas/area-de-descargas/"; exit 1; }
unzip -tq "$ZIP" >/dev/null || { echo "ZIP corrupto o incompleto: $ZIP"; exit 1; }
DEST="data/bronze/interior/$(basename "$ZIP")"
[[ "$ZIP" -ef "$DEST" ]] || cp "$ZIP" "$DEST"
EID=$(basename "$ZIP" | sed -E 's/^([0-9]{8})_MESA.*/\1/')
PY=.venv/bin/python
$PY -m pipelines.interior "$DEST"
$PY -m pipelines.gold_electoral "$EID"
[[ "$EID" == 04* ]] && $PY -m pipelines.gold_plenos
$PY -m pipelines.perfil_voto
$PY -m pipelines.calidad
echo "Elección $EID lista en public/data/elecciones/$EID"
