#!/usr/bin/env bash
# Descarga de fuentes de las fases 3-4: CONPREL (liquidaciones municipales) y SEPE (paro por municipio).
set -uo pipefail
cd "$(dirname "$0")/.."
UA="Mozilla/5.0"
for y in 2014 2015 2016 2017 2018 2019 2020 2021 2022 2023; do
  f=data/bronze/conprel/liquidaciones_$y.zip
  [[ -s $f ]] || curl -sS -A "$UA" -L --retry 3 -o $f "https://serviciostelematicosext.hacienda.gob.es/SGFAL/CONPREL/Consulta/DescargaFichero?CCAA=&TipoDato=Liquidaciones&Ejercicio=$y&TipoPublicacion=Access"
  echo "CONPREL $y $(stat -f %z $f 2>/dev/null)"
done
for y in 2014 2015 2016 2017 2018 2019 2020 2021 2022 2023 2024; do
  f=data/bronze/sepe/paro_municipios_$y.csv
  [[ -s $f ]] || curl -sS -A "$UA" -L --retry 3 -o $f "https://sede.sepe.gob.es/es/portaltrabaja/resources/sede/datos_abiertos/datos/Paro_por_municipios_${y}_csv.csv"
  echo "SEPE $y $(stat -f %z $f 2>/dev/null)"
done
