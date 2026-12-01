#!/usr/bin/env bash
# Espera a que aparezca el ZIP de Interior en ~/Downloads, lo procesa y publica.
set -uo pipefail
cd "$(dirname "$0")/.."
for i in $(seq 1 1440); do   # hasta 12 h, cada 30 s
  Z=$(ls -t ~/Downloads/*_MESA.zip 2>/dev/null | head -1)
  if [[ -n "$Z" ]] && unzip -tq "$Z" >/dev/null 2>&1; then
    echo "ZIP detectado: $Z"
    scripts/ingesta_interior.sh "$Z" || { echo "INGESTA FALLIDA"; exit 2; }
    git add public/data && git commit -q -m "datos: resultados por mesa $(basename "$Z" _MESA.zip) (Ministerio del Interior)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01YYyk3g3KaaA9yBXRSFsksM" && git push -q && echo "PUBLICADO"
    exit 0
  fi
  sleep 30
done
echo "Sin ZIP tras 12 h"; exit 3
