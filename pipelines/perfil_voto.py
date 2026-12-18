"""Perfil social del voto: cómo vota cada tipo de barrio (análisis ecológico por sección censal).

Unidad: sección censal (unos 36.000 barrios de 1.000-2.500 habitantes). Cruza el voto de
cada elección (Interior, por mesa agregada a sección) con:
  * Censo 2023 (INE): situación profesional, ocupación, rama de actividad, paro, estudios.
  * ADRH 2022 (INE): renta, edad, nacionalidad, densidad.

Dos lecturas, con la misma metodología para todos los partidos:
  1. Descriptiva: diferencia de voto entre el 20 % de secciones con más presencia de cada
     rasgo y el 20 % con menos (ponderado por votos válidos).
  2. Multivariable: regresión de mínimos cuadrados ponderados (pesos = votos válidos) del
     voto a cada partido sobre todos los rasgos a la vez, estandarizados (efecto de +1
     desviación típica, en puntos), con efectos fijos de provincia y errores agrupados por
     provincia. Compara secciones de la misma provincia y separa unos rasgos de otros.

Límite (falacia ecológica): describe barrios, no personas. Que los barrios con más
autónomos voten más a un partido no implica que cada autónomo lo vote.

Solo elecciones desde 2019: el Censo es de 2023 y la renta de 2022; las secciones que han
cambiado de código desde entonces se descartan (se informa de la cobertura).
"""
from __future__ import annotations

import json
import math

import numpy as np
import pandas as pd
import statsmodels.formula.api as smf

from pipelines.paths import WEB

ELECCIONES = ["02202611", "02202307", "07202406", "04202305", "02201911", "07201905", "02201904"]
CAMBIOS = [("02202307", "02202611"), ("02201911", "02202307")]  # cambio de voto entre generales consecutivas
UMBRAL_PARTIDO = 5.0  # % nacional de votos válidos para entrar en el análisis
MIN_VALIDOS = 100

RASGOS = {
    # clave: (etiqueta, grupo, transformación)
    "pct_cuenta_propia": ("Autónomos y empleadores", "Trabajo", None),
    "pct_ocup_alta": ("Directivos, profesionales y técnicos", "Trabajo", None),
    "pct_ocup_elemental": ("Ocupaciones elementales", "Trabajo", None),
    "pct_agricultura": ("Ocupados en agricultura", "Trabajo", None),
    "pct_industria": ("Ocupados en industria", "Trabajo", None),
    "pct_construccion": ("Ocupados en construcción", "Trabajo", None),
    "tasa_paro": ("Tasa de paro", "Trabajo", None),
    "pct_pensionistas": ("Pensionistas", "Trabajo", None),
    "pct_est_superior": ("Estudios superiores", "Educación y renta", None),
    "renta_uc_media": ("Renta por unidad de consumo (log)", "Educación y renta", "log"),
    "edad_media": ("Edad media", "Demografía", None),
    "pct_espanola": ("Población de nacionalidad española", "Demografía", None),
    "densidad": ("Densidad de población (log)", "Demografía", "log"),
}
TRABAJO = [k for k, v in RASGOS.items() if v[1] == "Trabajo"]
TODOS = list(RASGOS)


NOMBRES = {e["id"]: e["nombre"] for e in json.loads((WEB / "catalogo.json").read_text())["elecciones"]}


def _carga(nombre: str) -> pd.DataFrame:
    d = json.loads((WEB / nombre).read_text())
    return pd.DataFrame(d["cols"], index=d["ids"])


def _rasgos() -> pd.DataFrame:
    df = _carga("censo_seccion.json").join(_carga("socio_seccion.json"), how="outer")
    for k, (_, _, t) in RASGOS.items():
        if t == "log":
            df[k] = np.log(df[k].where(df[k] > 0))
    return df[TODOS]


def _voto(eid: str) -> tuple[pd.DataFrame, list[dict], str]:
    """Voto por familia de partido (% de válidos) y participación, por sección."""
    meta = json.loads((WEB / "elecciones" / eid / "meta.json").read_text())
    s = _carga(f"elecciones/{eid}/seccion.json")
    s = s[s["validos"] >= MIN_VALIDOS]
    total = sum(p["votos"] for p in meta["partidos"])
    fams: dict[str, list[str]] = {}
    for p in meta["partidos"]:
        if p["id"] != "OTROS":
            fams.setdefault(p["familia"], []).append(p["id"])
    out = pd.DataFrame(index=s.index)
    out["validos"] = s["validos"]
    con_part = s["censo"].notna().any()  # el avance provisional de 2026 no trae participación por sección
    if con_part:
        out["participacion"] = 100 * s["votantes"] / s["censo"]
    partidos = []
    for fam, ids in fams.items():
        votos = sum(p["votos"] for p in meta["partidos"] if p["familia"] == fam and p["id"] != "OTROS")
        pct = 100 * votos / total
        if pct < UMBRAL_PARTIDO or fam.startswith("AGRUPACIÓN"):
            continue
        siglas = next(p["siglas"] for p in meta["partidos"] if p["familia"] == fam)
        cols = [i for i in ids if i in s.columns]
        out[fam] = 100 * s[cols].sum(axis=1) / s["validos"]
        partidos.append({"id": fam, "siglas": fam if len(fam) <= 12 else siglas, "pct_nacional": round(pct, 1)})
    partidos.sort(key=lambda p: -p["pct_nacional"])
    # Donde un partido no se presenta no hay voto que explicar: esas provincias quedan sin dato para él
    # (p. ej. el PP en Navarra en 2026, que concurre dentro de UPN-PP).
    for p in partidos:
        presente = out[p["id"]].groupby(out.index.str[:2]).transform("max") > 0
        out[p["id"]] = out[p["id"]].where(presente)
    cab = [{"id": "participacion", "siglas": "Participación", "pct_nacional": None}] if con_part else []
    return out, cab + partidos, NOMBRES.get(eid, eid)


def _r(x: float, n: int = 2):
    return None if x is None or not math.isfinite(x) else round(float(x), n)


def _cuantiles(d: pd.DataFrame, ys: list[str]) -> dict:
    res = {}
    for x in TODOS:
        q = d[x].rank(pct=True)
        hi, lo = d[q >= 0.8], d[q <= 0.2]
        media = lambda g, y: np.average(g[y].dropna(), weights=g.validos[g[y].notna()])
        res[x] = {y: _r(media(hi, y) - media(lo, y), 1) for y in ys}
    return res


def _modelo(d: pd.DataFrame, ys: list[str], xs: list[str]) -> dict:
    z = d.copy()
    for x in xs:
        z[x] = (z[x] - z[x].mean()) / z[x].std()
    res: dict = {"r2": {}, "coef": {x: {} for x in xs}}
    for y in ys:
        zy = z.dropna(subset=[y])
        m = smf.wls(f"Q('{y}') ~ " + " + ".join(xs) + " + C(prov)", data=zy, weights=zy.validos).fit(
            cov_type="cluster", cov_kwds={"groups": zy.prov})
        ci = m.conf_int()
        res["r2"][y] = _r(m.rsquared, 3)
        for x in xs:
            res["coef"][x][y] = {"b": _r(m.params[x]), "lo": _r(ci.loc[x, 0]), "hi": _r(ci.loc[x, 1]), "p": _r(m.pvalues[x], 4)}
    return res


def analizar(eid: str, rasgos: pd.DataFrame) -> dict:
    v, partidos, nombre = _voto(eid)
    ys = [p["id"] for p in partidos]
    d = v.join(rasgos, how="inner").dropna(subset=TODOS)
    d["prov"] = d.index.str[:2]
    return {
        "id": eid, "nombre": nombre, "tipo": "nivel", "partidos": partidos,
        "secciones": int(len(d)), "cobertura_pct": _r(100 * len(d) / len(v), 1),
        "cuantiles": _cuantiles(d, ys),
        "modelo_trabajo": _modelo(d, ys, TRABAJO),
        "modelo_completo": _modelo(d, ys, TODOS),
    }


def analizar_cambio(a: str, b: str, rasgos: pd.DataFrame) -> dict:
    va, pa, na = _voto(a)
    vb, pb, nb = _voto(b)
    comunes = [p for p in pb if p["id"] in va.columns]
    ys = [p["id"] for p in comunes]
    d = (vb[ys + ["validos"]] - va[ys].reindex(vb.index).assign(validos=0)).join(rasgos, how="inner")
    d["validos"] = vb["validos"]
    d = d.dropna(subset=TODOS).dropna(subset=ys, how="all")
    d["prov"] = d.index.str[:2]
    return {
        "id": f"{a}-{b}", "nombre": f"Cambio {na} → {nb}", "tipo": "cambio", "partidos": comunes,
        "secciones": int(len(d)), "cobertura_pct": _r(100 * len(d) / len(vb), 1),
        "cuantiles": _cuantiles(d, ys),
        "modelo_trabajo": _modelo(d, ys, TRABAJO),
        "modelo_completo": _modelo(d, ys, TODOS),
    }


def main() -> None:
    rasgos = _rasgos()
    dest = WEB / "perfil_voto"
    dest.mkdir(exist_ok=True)
    indice = []
    for eid in ELECCIONES:
        if not (WEB / "elecciones" / eid / "seccion.json").exists():
            continue
        r = analizar(eid, rasgos)
        (dest / f"{eid}.json").write_text(json.dumps(r, ensure_ascii=False))
        indice.append({"id": r["id"], "nombre": r["nombre"], "tipo": "nivel", "secciones": r["secciones"], "cobertura_pct": r["cobertura_pct"]})
        print(eid, r["secciones"], "secciones", r["cobertura_pct"], "%")
    for a, b in CAMBIOS:
        if all((WEB / "elecciones" / e / "seccion.json").exists() for e in (a, b)):
            r = analizar_cambio(a, b, rasgos)
            (dest / f"{r['id']}.json").write_text(json.dumps(r, ensure_ascii=False))
            indice.append({"id": r["id"], "nombre": r["nombre"], "tipo": "cambio", "secciones": r["secciones"], "cobertura_pct": r["cobertura_pct"]})
            print(r["id"], r["secciones"], "secciones", r["cobertura_pct"], "%")
    rasgos_meta = {k: {"label": v[0], "grupo": v[1]} for k, v in RASGOS.items()}
    (dest / "indice.json").write_text(json.dumps({"elecciones": indice, "rasgos": rasgos_meta, "trabajo": TRABAJO}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
