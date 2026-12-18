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


def avance(eid: str, meta: dict, es: dict) -> None:
    """Controles de un avance provisional: sin censo ni nulos, se contrasta con lo publicado por Interior."""
    val = meta["totales_con_cera"]["validos"]
    por_id = {p["id"]: p for p in meta["partidos"]}
    for p, o in meta["provisional"]["oficial"].items():
        check(por_id[p]["escanos"] == o["escanos"], f"[{eid}] {p}: {por_id[p]['escanos']} escaños = escrutinio de Interior")
        check(abs(100 * por_id[p]["votos"] / val - o["pct"]) < 0.02, f"[{eid}] {p}: {100 * por_id[p]['votos'] / val:.2f} % ≈ {o['pct']} %")
    check(sum(p["escanos"] for p in meta["partidos"]) == 350, f"[{eid}] 350 escaños")
    sim = load(f"elecciones/{eid}/simulador.json")
    check(sum(sim["escanos"].values()) == 350, f"[{eid}] 350 diputados en el Real Decreto de convocatoria")
    check(all(b is None or b >= 0 for b in es["cols"]["blancos"]), f"[{eid}] votos a candidaturas ≤ válidos en todas las secciones")
    sec = sum(es["cols"]["validos"])
    check(abs(sec - val) / val < 0.0005, f"[{eid}] suma de secciones ≈ total nacional (desviación {abs(sec - val):,} votos)")
    for n in ("municipio", "provincia", "ccaa", "nacional"):
        v = load(f"elecciones/{eid}/{n}.json")["cols"]["participacion"]
        check(all(x is None or 0 < x <= 100 for x in v), f"[{eid}] participación en (0, 100] por {n}")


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

    # Censo de Población (operación 463)
    cn = load("censo_nacional.json")["cols"]
    check(8 < cn["tasa_paro"][0] < 20, f"Censo: tasa de paro nacional plausible ({cn['tasa_paro'][0]} %)")
    check(19e6 < cn["ocupados"][0] < 22e6, f"Censo: ocupados nacionales plausibles ({cn['ocupados'][0]:,.0f})")
    cs = load("censo_seccion.json")
    cob = sum(1 for v in cs["cols"]["ocupados"] if v is not None) / len(cs["ids"])
    check(cob > 0.97, f"Censo: cobertura de secciones con ocupados {cob:.1%}")
    for k in ("tasa_paro", "pct_cuenta_propia", "pct_servicios", "pct_est_superior"):
        check(all(0 <= v <= 100 for v in cs["cols"][k] if v is not None), f"Censo: {k} en [0, 100]")

    # Hacienda (CONPREL) y SEPE
    ser = load("gasto/serie_nacional.json")
    for r in ser:
        check(35_000 < r["g_total"] < 80_000, f"CONPREL {r['anio']}: gasto total de ayuntamientos plausible ({r['g_total']:,.0f} M€)")
        check(r["ayuntamientos"] > 6000, f"CONPREL {r['anio']}: {r['ayuntamientos']} ayuntamientos con liquidación", critico=False)
    g23 = load("gasto/municipio_2023.json")
    mad = g23["ids"].index("28079")
    check(1000 < g23["cols"]["g_total_pc"][mad] < 3000, f"CONPREL 2023: Madrid gasto €/hab plausible ({g23['cols']['g_total_pc'][mad]})")
    s23 = load("sepe/municipio_2023.json")
    tot = sum(v for v in s23["cols"]["paro_total"] if v)
    check(2.5e6 < tot < 3.1e6, f"SEPE 2023: paro registrado medio nacional plausible ({tot:,.0f})")
    ct = load("contratos/resumen.json")
    check(30e9 < ct["importe_2023"] < 90e9, f"PLACSP 2023: importe adjudicado plausible ({ct['importe_2023']/1e9:,.1f} mil M€)")
    sb = load("subvenciones/resumen.json")
    check(all(2e9 < a["importe"] < 8e9 for a in sb["por_anio"]), "BDNS: importe local anual plausible (2.000-8.000 M€)")
    eco = load("econometria/resultados.json")
    check(all(r["n"] > 1000 for r in eco["h1"]), "Econometría: todas las regresiones H1 con n > 1.000")

    cat = load("catalogo.json")
    for e in cat["elecciones"]:
        eid = e["id"]
        meta = load(f"elecciones/{eid}/meta.json")
        es = load(f"elecciones/{eid}/seccion.json")
        t = meta["totales_con_cera"]
        if "provisional" in meta:
            avance(eid, meta, es)
            continue
        check(t["votantes"] == t["validos"] + t["nulos"], f"[{eid}] votantes = válidos + nulos")
        check(t["votantes"] <= t["censo"], f"[{eid}] votantes ≤ censo")
        sec_ids = set(es["ids"])
        fuera = sec_ids - set(ids)
        check(len(fuera) / max(1, len(sec_ids)) < 0.02, f"[{eid}] secciones electorales sin cartografía 2023: {len(fuera)}", critico=False)
        res = es["cols"]
        check(all((a or 0) <= (b or 0) for a, b in zip(res["votantes"], res["censo"])), f"[{eid}] votantes ≤ censo en todas las secciones", critico=False)
        tot_p = sum(p["votos"] for p in meta["partidos"])
        desv = abs(tot_p + t["blancos"] - t["validos"])
        check(desv / t["validos"] < 0.0025, f"[{eid}] votos oficiales por candidatura + blancos ≈ válidos por mesa (desviación {desv:,} votos)")
        check(desv == 0, f"[{eid}] cuadre exacto entre ficheros 08/10 y 09 (inconsistencia de origen: {desv:,})", critico=False)
        ec = load(f"elecciones/{eid}/ccaa.json")
        check(set(ec["ids"]) <= set(geo["ccaa"]), f"[{eid}] códigos de CCAA en codificación INE")
        if meta.get("tipo", "02") == "02":
            sim = load(f"elecciones/{eid}/simulador.json")
            check(sum(sim["escanos"].values()) == 350, f"[{eid}] 350 escaños en el fichero oficial")
            dif = [p for p in sim["oficial"] if sim["oficial"][p] != sim["calculado"].get(p)]
            check(not dif, f"[{eid}] D'Hondt reproduce los escaños oficiales en las {len(sim['oficial'])} circunscripciones (diferencias: {dif})")
        if eid == "02202307":
            esc = {p["siglas"]: p["escanos"] for p in meta["partidos"] if p["escanos"]}
            check(sorted(esc.values(), reverse=True) == sorted(OFICIAL_2023.values(), reverse=True), f"[{eid}] reparto oficial 137/121/33/31/7/7/6/5/1/1/1")
            pid = {p["id"]: p["siglas"] for p in meta["partidos"]}
            def gana(cc):
                i = ec["ids"].index(cc); return max((k for k in pid if k != "OTROS"), key=lambda k: ec["cols"].get(k, [0]*99)[i] or 0)
            check(pid[gana("13")] == "PP" and pid[gana("09")] == "PSOE", f"[{eid}] ganador en Madrid = PP y en Cataluña = PSOE")

    print(f"\n{len(fallos)} fallos críticos, {len(avisos)} avisos")
    return 1 if fallos else 0


if __name__ == "__main__":
    sys.exit(main())
