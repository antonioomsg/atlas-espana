"""Comprueba si las tablas del INE han cambiado (Last-Modified / tamaño) desde la última ingesta.

Escribe `cambios=true|false` (formato GITHUB_OUTPUT) y actualiza data/fuentes.json.
Infoelectoral no se comprueba: está tras un control anti-bots (ingesta manual).
"""
import json
from pathlib import Path

import requests

F = Path(__file__).resolve().parents[1] / "data" / "fuentes.json"
TABLAS = ["30824", "30832", "30825", "70004", "70018"]
estado = json.loads(F.read_text()) if F.exists() else {}
cambios = False
for t in TABLAS:
    r = requests.head(f"https://www.ine.es/jaxiT3/files/t/es/csv_bdsc/{t}.csv", timeout=60, allow_redirects=True)
    firma = f"{r.headers.get('Last-Modified')}|{r.headers.get('Content-Length')}"
    if estado.get(t) != firma:
        cambios = True
        estado[t] = firma
F.parent.mkdir(exist_ok=True)
F.write_text(json.dumps(estado, indent=1))
print(f"cambios={'true' if cambios else 'false'}")
