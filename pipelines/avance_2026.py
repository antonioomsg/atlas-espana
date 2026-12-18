"""Avance PROVISIONAL de las generales del 29-N de 2026 (02202611).

Origen: datos provisionales del Ministerio del Interior (censo de residentes), tal como los publica
RTVE en su mapa por municipios y secciones. Se sustituye por el fichero oficial por mesa en cuanto
Interior lo publique (`scripts/ingesta_interior.sh` sobrescribe esta carpeta).

Entrada, guardada a mano (sin descarga automática):
  data/bronze/rtve/2026-mapa-municipios.json · data/bronze/rtve/2026-mapa-secciones-censales.json

Qué trae la fuente y qué se deduce:
  * Votos por candidatura: directos.
  * Votos válidos: deducidos por sección. El porcentaje es sobre válidos, así que cada pareja
    votos/porcentaje acota el total; el cruce de todas da un único entero en casi todas.
  * Participación: directa por municipio. Para provincia y superiores se agrega ponderando por
    válidos/participación (supone un peso uniforme del voto nulo; probado con 2023: error < 0,01 pp).
  * Censo, votantes y nulos: NO constan. Se publican vacíos, no estimados.
  * Escaños: D'Hondt propio con los diputados por provincia del Real Decreto 806/2026.

Incidencia de la fuente: en el fichero de secciones, la candidatura «29» (Málaga) suma unos 16.000
votos frente a 1.501 en el de municipios, y los votos superan a los válidos. Se descarta por sección
y se toma el dato municipal para los niveles superiores.
"""
from __future__ import annotations

import json
import math
from collections import Counter, defaultdict

import polars as pl

from pipelines.dhondt import dhondt
from pipelines.partidos import familia
from pipelines.paths import BRONZE, GOLD, SILVER, WEB

EID = "02202611"
MAX_PARTIDOS = 24
MIN_CENSO = 100

# Real Decreto 806/2026, de 5 de octubre (BOE-A-2026-20742), anexo.
ESCANOS = {
    "02": 4, "03": 12, "04": 6, "01": 4, "33": 7, "05": 3, "06": 5, "07": 8, "08": 32, "48": 8, "09": 4, "10": 4,
    "11": 8, "39": 5, "12": 5, "13": 5, "14": 6, "15": 8, "16": 3, "20": 6, "17": 6, "18": 7, "19": 3, "21": 5,
    "22": 3, "23": 5, "24": 4, "25": 4, "27": 4, "28": 38, "29": 11, "30": 10, "31": 5, "32": 4, "34": 3, "35": 8,
    "36": 7, "26": 4, "37": 4, "38": 7, "40": 3, "41": 12, "42": 2, "43": 6, "44": 3, "45": 6, "46": 16, "47": 5,
    "49": 3, "50": 7, "51": 1, "52": 1,
}

# Agrupación de marcas territoriales igual que en el cómputo nacional de Interior (con ella se obtienen
# sus porcentajes: PSOE 28,87 % y Frente Amplio 4,80 %). El resto usa la regla general de `familia`.
GRUPOS = {
    "COMUNS-FRONT AMPLI": "FA", "CHA-IU-MS-FRENTE AMPLIO": "FA", "FRENTE AMPLIO-FRONTE ZABALA": "FA",
    "FRENTE AMPLIO-FRONTE AMPLA": "FA", "FRENTE AMPLIO - FRONTE AMPLA": "FA",
    "1.ºCAN-CCa": "CCa", "CCa-1ºCAN": "CCa", "JxCat": "JUNTS", "FRENTE OBRERO": "FO", "FIA": "F.I.A.",
    "PCTC": "PCTE", "PCTG": "PCTE", "PCTE/ELAK": "PCTE", "ELAK/PCTE": "PCTE",
}
NOMBRES = {"PP": "Partido Popular", "PSOE": "Partido Socialista Obrero Español (incluye PSC, PSdeG, PSE-EE, PSIB y PSN)",
           "VOX": "Vox", "FA": "Frente Amplio (incluye Comuns y CHA-IU-MS)", "ERC": "Esquerra Republicana de Catalunya"}
# Interior, resultados provisionales (99,99 % escrutado, 30/11/2026 03:12): escaños y % de válidos.
OFICIAL = {"PP": (132, 32.53), "PSOE": (116, 28.87), "VOX": (52, 16.10), "ERC": (11, 3.00), "FA": (9, 4.80), "EH Bildu": (7, 1.81)}


def grupo(siglas: str) -> str:
    return GRUPOS.get(siglas.strip()) or familia(siglas)


def validos(pares: list[tuple[int, float]]) -> int:
    """Votos válidos compatibles con todos los porcentajes (dos decimales)."""
    suma = sum(v for v, _ in pares)
    lo = max([suma] + [100 * v / (p + 0.005) for v, p in pares if p > 0])
    hi = min([100 * v / (p - 0.005) for v, p in pares if p > 0.01], default=suma)
    if math.ceil(lo - 1e-6) > math.floor(hi + 1e-6):  # incompatible: manda la candidatura con más votos
        v, p = max(pares)
        return max(suma, round(100 * v / p))
    return (math.ceil(lo - 1e-6) + math.floor(hi + 1e-6)) // 2


def main() -> None:
    lee = lambda n: json.loads((BRONZE / "rtve" / n).read_text())["mapa"]["zonas"]
    mun_f, sec_f = lee("2026-mapa-municipios.json"), lee("2026-mapa-secciones-censales.json")

    votos: dict[str, dict[str, Counter]] = {n: defaultdict(Counter) for n in ("seccion", "municipio", "provincia", "ccaa", "nacional")}
    val: dict[str, Counter] = {n: Counter() for n in votos}
    ccaa = dict(pl.read_parquet(SILVER / "dim_seccion_censal.parquet").select("CPRO", "CCA").unique().iter_rows())
    arriba = lambda cumun: (("municipio", cumun), ("provincia", cumun[:2]), ("ccaa", ccaa[cumun[:2]]), ("nacional", "ES"))

    for z in sec_f:
        pares = [(p["s"], p["v"], p["p"]) for p in z["lp"] if not (z["cod"][:2] == "29" and p["s"] == "29")]
        if not pares:
            continue
        for s, v, _ in pares:
            votos["seccion"][z["cod"]][grupo(s)] += v
        val["seccion"][z["cod"]] = validos([(v, p) for _, v, p in pares])
    val_mun = Counter()
    for c, n in val["seccion"].items():
        val_mun[c[:5]] += n
    part: dict[str, dict[str, float]] = {n: {} for n in votos}
    num, den = defaultdict(Counter), defaultdict(Counter)
    for z in mun_f:
        cumun = f"{z['id_provincia']:02d}{z['id_municipio']:03d}"
        if not z["partidos"]:
            continue
        cand = sum(p["votos"] for p in z["partidos"])
        n_val = max(val_mun[cumun], cand)
        for niv, k in arriba(cumun):
            for p in z["partidos"]:
                votos[niv][k][grupo(p["siglas"])] += p["votos"]
            val[niv][k] += n_val
            if z["participacion"]:
                num[niv][k] += n_val
                den[niv][k] += 100 * n_val / z["participacion"]
        part["municipio"][cumun] = z["participacion"]
    for niv in ("provincia", "ccaa", "nacional"):
        part[niv] = {k: round(100 * num[niv][k] / den[niv][k], 2) for k in num[niv]}

    nac = votos["nacional"]["ES"]
    top = [g for g, _ in nac.most_common(MAX_PARTIDOS)]
    partidos = top + ["OTROS"]

    calculado = {}
    for pv, n in ESCANOS.items():
        bl = val["provincia"][pv] - sum(votos["provincia"][pv].values())
        calculado[pv] = {k: x for k, x in dhondt(dict(votos["provincia"][pv]), n, bl).items() if x}
    esc = Counter()
    for r in calculado.values():
        esc.update(r)

    dest = WEB / "elecciones" / EID
    dest.mkdir(parents=True, exist_ok=True)
    for niv in votos:
        ids = sorted(votos[niv])
        filas = []
        for k in ids:
            c, n = votos[niv][k], val[niv][k]
            f = {"id": k, "censo": None, "votantes": None, "validos": n, "blancos": n - sum(c.values()), "nulos": None,
                 "participacion": part[niv].get(k)}
            # Sin censo por sección: se aplica el umbral de 100 electores con el censo aproximado del municipio.
            p_mun = part["municipio"].get(k[:5]) if niv == "seccion" else None
            pequena = niv == "seccion" and 100 * n / (p_mun or 100) < MIN_CENSO
            if pequena:
                f["blancos"] = None
            f |= {g: None if pequena else c[g] for g in top}
            f["OTROS"] = None if pequena else sum(v for g, v in c.items() if g not in top)
            filas.append(f)
        if niv == "seccion":
            # En Málaga no se puede separar el voto en blanco del de la candidatura «29» por sección.
            for f in filas:
                if f["id"][:2] == "29":
                    f["blancos"] = None
        cols = {c: [f[c] for f in filas] for c in filas[0] if c != "id"}
        if niv == "seccion":
            del cols["participacion"]
        (dest / f"{niv}.json").write_text(json.dumps({"ids": ids, "cols": cols}, separators=(",", ":")))
        pl.DataFrame(filas, infer_schema_length=None).write_parquet(GOLD / f"elec_{EID}_{niv}.parquet")

    total_val = val["nacional"]["ES"]
    totales = {"censo": None, "votantes": None, "validos": total_val, "blancos": total_val - sum(nac.values()), "nulos": None,
               "mesas": None, "participacion": part["nacional"]["ES"]}
    meta = {
        "id": EID, "tipo": "02",
        "provisional": {
            "etiqueta": "Provisional · Interior vía RTVE",
            "nota": "Datos provisionales del Ministerio del Interior (30/11/2026, 99,99 % escrutado), recogidos por RTVE. Solo residentes, sin voto exterior (CERA). "
                    "No incluyen censo, nulos ni participación por sección. Los escaños se calculan con D'Hondt. Se sustituirán por los datos definitivos por mesa.",
            "fuente": "https://www.rtve.es/noticias/20261130/resultados-elecciones-2026-mapa-calle/17321482.shtml",
            "oficial": {k: {"escanos": e, "pct": p} for k, (e, p) in OFICIAL.items()},
        },
        "partidos": [{"id": g, "siglas": g, "familia": g, "nombre": NOMBRES.get(g, g), "votos": nac[g], "escanos": esc.get(g, 0)} for g in top]
        + [{"id": "OTROS", "siglas": "Otros", "familia": "OTROS", "nombre": "Resto de candidaturas",
            "votos": sum(v for g, v in nac.items() if g not in top), "escanos": sum(x for g, x in esc.items() if g not in top)}],
        "totales_con_cera": totales, "totales_residentes": totales,
    }
    (dest / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    (dest / "simulador.json").write_text(json.dumps({
        "escanos": ESCANOS,
        "provincias": {pv: {"blancos": val["provincia"][pv] - sum(votos["provincia"][pv].values()), "votos": dict(votos["provincia"][pv])} for pv in ESCANOS},
        "calculado": calculado, "oficial": calculado, "partidos": {g: g for g in nac},
    }, ensure_ascii=False, separators=(",", ":")))

    cat_p = WEB / "catalogo.json"
    cat = json.loads(cat_p.read_text())
    cat["elecciones"] = sorted([e for e in cat["elecciones"] if e["id"] != EID]
                               + [{"id": EID, "nombre": "Generales noviembre 2026 (provisional)", "fecha": "2026-11"}], key=lambda e: e["fecha"])
    cat_p.write_text(json.dumps(cat, ensure_ascii=False, indent=1))

    print(f"Válidos {total_val:,} · participación {part['nacional']['ES']} % · secciones {len(val['seccion']):,}")
    for g in top:
        o = OFICIAL.get(g)
        print(f"{g:28s} {nac[g]:>10,} {100 * nac[g] / total_val:6.2f} % {esc.get(g, 0):4d}", f"· oficial {o[1]} % {o[0]}" if o else "")
    print("escaños", sum(esc.values()), "· negativos:", sum(1 for niv in val for k in val[niv] if val[niv][k] < sum(votos[niv][k].values())))


if __name__ == "__main__":
    main()
