"""Descarga de la Plataforma de Contratación del Sector Público (PLACSP), año 2023.
Usa requests + certifi: curl rechaza la cadena TLS en este equipo, pero es válida con el bundle de Mozilla."""
import sys
from pathlib import Path

import certifi
import requests

DEST = Path(__file__).resolve().parents[1] / "data" / "bronze" / "placsp"
URLS = {
    "licitaciones_2023.zip": "https://contrataciondelsectorpublico.gob.es/sindicacion/sindicacion_643/licitacionesPerfilesContratanteCompleto3_2023.zip",
    "agregadas_2023.zip": "https://contrataciondelsectorpublico.gob.es/sindicacion/sindicacion_1044/PlataformasAgregadasSinMenores_2023.zip",
}
for nombre, url in URLS.items():
    dest = DEST / nombre
    if dest.exists() and dest.stat().st_size > 1_000_000 and __import__("zipfile").is_zipfile(dest):
        print("ya existe", nombre); continue
    tmp = dest.with_suffix(".part")
    with requests.get(url, stream=True, timeout=600, verify=certifi.where(), headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36", "Accept": "*/*", "Accept-Language": "es-ES,es;q=0.9"}) as r:
        r.raise_for_status()
        n = 0
        with open(tmp, "wb") as fh:
            for ch in r.iter_content(1 << 20):
                fh.write(ch); n += len(ch)
                if n % (100 << 20) < (1 << 20):
                    print(nombre, n >> 20, "MB", flush=True)
    tmp.rename(dest)
    print("OK", nombre, dest.stat().st_size >> 20, "MB", flush=True)
