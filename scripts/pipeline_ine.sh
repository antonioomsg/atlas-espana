#!/usr/bin/env bash
# Pipeline completo de fuentes del INE (descarga + Silver + Gold). Lo usa también GitHub Actions.
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PYTHON:-.venv/bin/python}
$PY -m pipelines.ine_adrh --download
[[ "${SKIP_GEO:-0}" == "1" ]] || $PY -m pipelines.geo
$PY -m pipelines.gold_socio
$PY -m pipelines.ine_censo --download
[[ "${SKIP_GEO:-0}" == "1" ]] || { $PY -m pipelines.gold_search; $PY -m pipelines.gold_geo_meta; }
$PY -m pipelines.calidad
