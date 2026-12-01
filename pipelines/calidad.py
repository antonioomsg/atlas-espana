"""Controles de calidad de datos. Sale con código 1 si algún control crítico falla.

Se ejecuta sobre los datasets publicados (public/data), por lo que también corre
en GitHub Actions sin necesidad de los originales.
"""
from __future__ import annotations

import json
import sys

from pipelines.dhondt import ESCANOS_2023
from pipelines.paths import WEB

# Resultado oficial de las generales del 23-J de 2023 (escaños por candidatura,
# Acuerdo de proclamación de la JEC). Sirve para validar el algoritmo D'Hondt.
OFICIAL_2023 = {"PP": 137, "PSOE": 121, "VOX": 33, "SUMAR": 31, "ERC": 7, "JxCAT-JUNTS": 7,
                "EH Bildu": 6, "EAJ-PNV": 5, "B.N.G.": 1, "CCa": 1, "U.P.N.": 1}

fallos: list[str] = []
avisos: list[str] = []


def check(cond: bool, msg: str, critico: bool = True) -> None:
    (fallos if critico else avisos).append(msg) if not cond else None
    print(("OK   " if cond else ("FALLO" if critico else "AVISO")), msg)


def load(p: str) -> dict:
    return json.loads((WEB / p).read_text())


def main() -> int:
    geo = load("geo_meta.json")
    secc = load("socio_seccion.json")
    ids = secc["ids"]
    check(len(ids) == len(set(ids)), f"Secciones sin duplicados ({len(ids)})")
    n = len(ids)
    for c, v in secc["cols"].items():
        check(len(v) == n, f"Columna socio {c} con longitud {n}")
    nulos = sum(1 for v in secc["cols"]["renta_neta_persona"] if v is None)
    check(nulos / n < 0.01, f"Secciones sin renta: {nulos} ({100*nulos/n:.2f} %) < 1 %")
    for c in ("pct_65mas", "pct_menor18", "pct_espanola", "fi_salario"):
        vals = [v for v in secc["cols"][c] if v is not None]
        check(all(0 <= v <= 100 for v in vals), f"{c} en [0, 100]")
    fi = ["fi_salario", "fi_pensiones", "fi_desempleo", "fi_otras_prest", "fi_otros"]
    desv = 0
    for i in range(n):
        vs = [secc["cols"][c][i] for c in fi]
        if None not in vs and abs(sum(vs) - 100) > 1.5:
            desv += 1
    check(desv / n < 0.02, f"Fuentes de ingreso suman ~100 % ({desv} secciones fuera de ±1,5 pp)", critico=False)
    nac = load("socio_nacional.json")["cols"]
    pob_sec = sum(v for v in secc["cols"]["poblacion"] if v)
    check(abs(nac["poblacion"][0] - pob_sec) < 1, "Población nacional = suma de secciones")
    check(46e6 < pob_sec < 50e6, f"Población total plausible ({pob_sec:,.0f})")
    prov = set(geo["provincias"])
    check(len(prov) == 52, "52 provincias en la cartografía")
    check(all(i[:2] in prov for i in ids), "Integridad referencial sección → provincia")

    cat = load("catalogo.json")
    for e in cat["elecciones"]:
        eid = e["id"]
        meta = load(f"elecciones/{eid}/meta.json")
        es = load(f"elecciones/{eid}/seccion.json")
        t = meta["totales_con_cera"]
        check(t["votantes"] == t["validos"] + t["nulos"], f"[{eid}] votantes = válidos + nulos")
        check(t["votantes"] <= t["censo"], f"[{eid}] votantes ≤ censo")
        sim = load(f"elecciones/{eid}/simulador.json")
        tot_v = sum(sum(p["votos"].values()) for p in sim["provincias"].values())
        check(tot_v + t["blancos"] == t["validos"], f"[{eid}] suma de votos a candidaturas + blancos = válidos ({tot_v:,})")
        sec_ids = set(es["ids"])
        fuera = sec_ids - set(ids)
        check(len(fuera) / max(1, len(sec_ids)) < 0.005, f"[{eid}] secciones electorales sin cartografía: {len(fuera)}", critico=False)
        res = load(f"elecciones/{eid}/seccion.json")["cols"]
        check(all((a or 0) <= (b or 0) for a, b in zip(res["votantes"], res["censo"])), f"[{eid}] votantes ≤ censo en todas las secciones", critico=False)
        esc = {p["siglas"]: p["escanos"] for p in meta["partidos"] if p["escanos"]}
        check(sum(esc.values()) == sum(ESCANOS_2023.values()), f"[{eid}] total de escaños = 350")
        ec = load(f"elecciones/{eid}/ccaa.json")
        check(set(ec["ids"]) <= set(geo["ccaa"]), f"[{eid}] códigos de CCAA en codificación INE")
        if eid == "02202307":
            # Ganador por CCAA (INE): Madrid (13) PP, Cataluña (09) PSOE/PSC
            pid = {p["id"]: p["siglas"] for p in meta["partidos"]}
            def gana(cc):
                i = ec["ids"].index(cc); return max((k for k in pid if k != "OTROS"), key=lambda k: ec["cols"].get(k, [0]*99)[i] or 0)
            check(pid[gana("13")] == "PP" and pid[gana("09")] == "PSOE", f"[{eid}] ganador en Madrid = PP y en Cataluña = PSOE")
            perfil = sorted(esc.values(), reverse=True)
            check(perfil == sorted(OFICIAL_2023.values(), reverse=True), f"[{eid}] D'Hondt reproduce el reparto oficial 137/121/33/31/7/7/6/5/1/1/1: {esc}")
            check(esc == OFICIAL_2023, f"[{eid}] siglas idénticas a la proclamación", critico=False)

    print(f"\n{len(fallos)} fallos críticos, {len(avisos)} avisos")
    return 1 if fallos else 0


if __name__ == "__main__":
    sys.exit(main())
