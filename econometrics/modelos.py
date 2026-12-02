"""Fase 6 · Contraste de hipótesis sobre el reparto de recursos públicos (municipios, 2015-2023).

Todas las estimaciones: efectos fijos de municipio (y de año cuando es identificable), errores típicos
agrupados por municipio, variables en €/habitante winsorizadas al 1 %/99 % por año (los municipios muy
pequeños generan valores extremos). Se publican TODOS los resultados, confirmen o no las hipótesis.

H1 Alineamiento con el Estado: ¿reciben más transferencias del Estado los ayuntamientos gobernados
   (mayoría absoluta) por el partido del Gobierno de España? Se identifica por el cambio de Gobierno de
   2018 y por las alternancias municipales. Se estima por separado con Gobierno PP y con Gobierno PSOE.
H1b Estudio de eventos 2018: municipios con mayoría PSOE estable frente a mayoría PP estable (2015 y 2019).
H2 Ciclo electoral: año de elecciones municipales frente al resto, con placebo de años no electorales.
H3 Alternancia: municipios que cambian de partido mayoritario en 2019 frente a los que no cambian.
H4 Reglado frente a discrecional: art. 42 (participación en tributos del Estado, por fórmula legal) frente
   a art. 72 (transferencias de capital del Estado, con margen discrecional).
Jerarquía de evidencia: los coeficientes son asociaciones condicionadas; solo H1b admite lectura causal
bajo el supuesto de tendencias paralelas, que se contrasta con los coeficientes previos a 2018.
"""
from __future__ import annotations

import json
import math

import numpy as np
import pandas as pd
import polars as pl
from linearmodels.panel import PanelOLS
from statsmodels.stats.multitest import multipletests

from pipelines.paths import GOLD, WEB

OUT = WEB / "econometria"
Y = {
    "i_tk_estado_pc": "Transferencias de capital del Estado (art. 72), €/hab",
    "i_tc_estado_pc": "Transferencias corrientes del Estado (art. 42, sobre todo por fórmula), €/hab",
    "i_tk_ccaa_pc": "Transferencias de capital de la CCAA (art. 75), €/hab",
    "g_inversiones_pc": "Inversiones reales (cap. 6 de gastos), €/hab",
}


def cargar() -> pd.DataFrame:
    d = pl.read_parquet(GOLD / "panel_municipal.parquet").to_pandas()
    for y in list(Y) + ["i_transferencias_pc"]:
        lo = d.groupby("anio")[y].transform(lambda s: s.quantile(0.01))
        hi = d.groupby("anio")[y].transform(lambda s: s.quantile(0.99))
        d[y] = d[y].clip(lo, hi)
    return d


def fe(df: pd.DataFrame, y: str, x: list[str], time_fe: bool = True, extra: str = "") -> dict:
    df = df.dropna(subset=[y, *x]).set_index(["cumun", "anio"])
    m = PanelOLS(df[y], df[x].astype(float), entity_effects=True, time_effects=time_fe, drop_absorbed=True)
    r = m.fit(cov_type="clustered", cluster_entity=True)
    out = {"y": y, "n": int(r.nobs), "municipios": int(df.index.get_level_values(0).nunique()), "nota": extra, "coef": {}}
    ci = r.conf_int()
    for v in x:
        if v in r.params:
            out["coef"][v] = {"b": float(r.params[v]), "se": float(r.std_errors[v]), "p": float(r.pvalues[v]),
                              "ic": [float(ci.loc[v, "lower"]), float(ci.loc[v, "upper"])]}
    out["media_y"] = float(df[y].mean())
    return out


def h1(d: pd.DataFrame) -> list[dict]:
    base = d[d["gobierno_conocido"]].copy()
    base["alineado"] = base["alineado_estado"].astype(float)
    base["alineado_gob_pp"] = base["alineado"] * (base["gobierno_central"] == "PP")
    base["alineado_gob_psoe"] = base["alineado"] * (base["gobierno_central"] == "PSOE")
    res = []
    for y in Y:
        r = fe(base, y, ["alineado", "paro_x1000", "log_pob"], extra="Todos los años con gobierno municipal inferido")
        r["hipotesis"] = "H1"
        res.append(r)
        r2 = fe(base, y, ["alineado_gob_pp", "alineado_gob_psoe", "paro_x1000", "log_pob"], extra="Prima separada con Gobierno PP (2015-2017) y PSOE (2018-2023)")
        r2["hipotesis"] = "H1-simetría"
        res.append(r2)
        r3 = fe(base[(base["anio"] != 2018) & (~base["anio_electoral_municipal"])], y, ["alineado", "paro_x1000", "log_pob"],
                extra="Sensibilidad: sin 2018 (año de cambio de Gobierno) ni años de elecciones municipales")
        r3["hipotesis"] = "H1-sensibilidad"
        res.append(r3)
    return res


def h1c(d: pd.DataFrame) -> list[dict]:
    """Alineamiento con la CCAA (legislaturas completas 2016-2018 y 2020-2022) y modelo conjunto Estado + CCAA."""
    s = d[d["gobierno_conocido"] & d["ccaa_definida"].fillna(False)].copy()
    s["alineado_ccaa_f"] = s["alineado_ccaa"].astype(float)
    s["alineado_estado_f"] = s["alineado_estado"].astype(float)
    s["al_ccaa_pp"] = s["alineado_ccaa_f"] * (s["gobierno_ccaa"] == "PP")
    s["al_ccaa_psoe"] = s["alineado_ccaa_f"] * (s["gobierno_ccaa"] == "PSOE")
    s["al_ccaa_otros"] = s["alineado_ccaa_f"] * (~s["gobierno_ccaa"].isin(["PP", "PSOE"]))
    res = []
    for y in ["i_tk_ccaa_pc", "i_tc_ccaa_pc"]:
        r = fe(s, y, ["alineado_ccaa_f", "paro_x1000", "log_pob"], extra="Alineamiento con el gobierno autonómico; 2016-2018 y 2020-2022")
        r["hipotesis"] = "H1c"; res.append(r)
        r2 = fe(s, y, ["al_ccaa_pp", "al_ccaa_psoe", "al_ccaa_otros", "paro_x1000", "log_pob"], extra="Prima separada según el partido que gobierna la CCAA (PP, PSOE, otros)")
        r2["hipotesis"] = "H1c-simetría"; res.append(r2)
    for y in ["i_tk_estado_pc", "i_tk_ccaa_pc"]:
        r = fe(s, y, ["alineado_estado_f", "alineado_ccaa_f", "paro_x1000", "log_pob"], extra="Modelo conjunto: alineamiento con el Estado y con la CCAA a la vez")
        r["hipotesis"] = "H1-conjunto"; res.append(r)
    return res


def h1b(d: pd.DataFrame) -> dict:
    g = d[d["gobierno_conocido"] & d["anio"].between(2015, 2022)]
    p15 = g[g["leg"] == "04201505"].groupby("cumun")["partido_mayoria"].first()
    p19 = g[g["leg"] == "04201905"].groupby("cumun")["partido_mayoria"].first()
    estables = pd.concat([p15, p19], axis=1, keys=["a", "b"]).dropna()
    estables = estables[(estables["a"] == estables["b"]) & estables["a"].isin(["PP", "PSOE"])]
    s = d[d["cumun"].isin(estables.index) & d["anio"].between(2015, 2022)].copy()
    s["psoe"] = s["cumun"].map(estables["a"]).eq("PSOE").astype(float)
    anios = [a for a in range(2015, 2023) if a != 2017]
    for a in anios:
        s[f"psoe_x_{a}"] = s["psoe"] * (s["anio"] == a)
    out = {"hipotesis": "H1b", "descripcion": "Estudio de eventos: mayoría PSOE estable frente a mayoría PP estable; referencia 2017; cambio de Gobierno en junio de 2018",
           "grupos": {"PSOE": int((estables["a"] == "PSOE").sum()), "PP": int((estables["a"] == "PP").sum())}, "series": {}}
    for y in ["i_tk_estado_pc", "i_tc_estado_pc"]:
        r = fe(s, y, [f"psoe_x_{a}" for a in anios] + ["paro_x1000"])
        post = [f"psoe_x_{a}" for a in anios if a >= 2018]
        ps = [r["coef"][k]["p"] for k in post if k in r["coef"]]
        holm = multipletests(ps, method="holm")[1] if ps else []
        for k, ph in zip(post, holm):
            r["coef"][k]["p_holm"] = float(ph)
        pre = [r["coef"][f"psoe_x_{a}"] for a in (2015, 2016)]
        r["pretendencia_ok"] = all(c["ic"][0] <= 0 <= c["ic"][1] for c in pre)
        out["series"][y] = r
    return out


def h2(d: pd.DataFrame) -> list[dict]:
    res = []
    for y in ["g_inversiones_pc", "i_tk_estado_pc", "i_tk_ccaa_pc"]:
        s = d.copy()
        s["t"] = s["anio"] - 2015
        s["t2"] = s["t"] ** 2
        s["electoral"] = s["anio_electoral_municipal"].astype(float)
        s["preelectoral"] = s["anio"].isin([2018, 2022]).astype(float)
        r = fe(s, y, ["electoral", "preelectoral", "t", "t2", "paro_x1000"], time_fe=False,
               extra="Efectos fijos de municipio + tendencia cuadrática (no se pueden incluir efectos de año: las elecciones son el mismo año en toda España)")
        r["hipotesis"] = "H2"
        # Placebo: años no electorales tratados como «electorales»
        s["placebo"] = s["anio"].isin([2017, 2021]).astype(float)
        rp = fe(s, y, ["placebo", "t", "t2", "paro_x1000"], time_fe=False, extra="Placebo: 2017 y 2021 como falsos años electorales")
        rp["hipotesis"] = "H2-placebo"
        res += [r, rp]
    return res


def h3(d: pd.DataFrame) -> list[dict]:
    g = d[d["gobierno_conocido"]]
    p15 = g[g["leg"] == "04201505"].groupby("cumun")["partido_mayoria"].first()
    p19 = g[g["leg"] == "04201905"].groupby("cumun")["partido_mayoria"].first()
    both = pd.concat([p15, p19], axis=1, keys=["a", "b"]).dropna()
    s = d[d["cumun"].isin(both.index) & d["anio"].between(2015, 2022)].copy()
    s["cambia"] = s["cumun"].map(both["a"] != both["b"]).astype(float)
    s["cambia_post"] = s["cambia"] * (s["anio"] >= 2020)
    res = []
    for y in ["i_transferencias_pc", "i_tk_estado_pc", "i_tk_ccaa_pc", "g_inversiones_pc"]:
        r = fe(s, y, ["cambia_post", "paro_x1000", "log_pob"], extra=f"{int(both.eq(both).all(axis=1).sum())} municipios con mayoría absoluta en 2015 y 2019; {int((both['a'] != both['b']).sum())} cambian de partido")
        r["hipotesis"] = "H3"
        res.append(r)
    return res


def anomalias(d: pd.DataFrame) -> list[dict]:
    """Señales de revisión: transferencias de capital (Estado, CCAA) muy por encima de lo esperado.
    Modelo: log(1+€/hab) ~ efectos de provincia × año + tamaño + paro. Señal si residuo > 3 σ (≈ 0,1 % esperado al azar)."""
    import statsmodels.formula.api as smf
    out = []
    raw = pl.read_parquet(GOLD / "panel_municipal.parquet").to_pandas()
    for y, nombre in [("i_tk_estado_pc", "Transferencias de capital del Estado"), ("i_tk_ccaa_pc", "Transferencias de capital de la CCAA")]:
        s = raw[(raw["poblacion_conprel"] >= 1000) & raw[y].notna() & raw["paro_x1000"].notna()].copy()
        s["ly"] = np.log1p(s[y].clip(lower=0))
        m = smf.ols("ly ~ C(prov):C(anio) + log_pob + I(log_pob**2) + paro_x1000", data=s).fit()
        sigma = float(np.sqrt(m.scale))
        s["esperado"] = np.expm1(m.fittedvalues)
        s["z"] = m.resid / sigma
        s["sup"] = np.expm1(m.fittedvalues + 1.96 * sigma)
        for _, r in s[s["z"] > 3].iterrows():
            out.append({"indicador": nombre, "cumun": r["cumun"], "anio": int(r["anio"]), "observado": round(float(r[y]), 1),
                        "esperado": round(float(r["esperado"]), 1), "limite_95": round(float(r["sup"]), 1), "z": round(float(r["z"]), 2),
                        "poblacion": int(r["poblacion_conprel"]), "partido_mayoria": r["partido_mayoria"] if r["gobierno_conocido"] else None,
                        "alineado_estado": bool(r["alineado_estado"])})
    return out


def limpiar(o):
    if isinstance(o, dict):
        return {k: limpiar(v) for k, v in o.items()}
    if isinstance(o, list):
        return [limpiar(v) for v in o]
    if isinstance(o, float) and not math.isfinite(o):
        return None
    return o


def main() -> None:
    OUT.mkdir(exist_ok=True)
    d = cargar()
    res = {"variables": Y, "h1": h1(d), "h1b": h1b(d), "h1c": h1c(d), "h2": h2(d), "h3": h3(d)}
    an = anomalias(d)
    # Resumen de anomalías por partido mayoritario y alineamiento (descriptivo, para comparar con la base)
    df = pd.DataFrame(an)
    base = pl.read_parquet(GOLD / "panel_municipal.parquet").filter(pl.col("poblacion_conprel") >= 1000).to_pandas()
    res["anomalias_resumen"] = {
        "total": len(an),
        "observaciones_analizadas": int(len(base)) * 2,
        "tasa_esperada_al_azar_aprox": "≈0,13 % bajo normalidad (z > 3)",
        "por_alineamiento": {
            "alineado": int(df["alineado_estado"].sum()) if len(df) else 0,
            "no_alineado": int((~df["alineado_estado"]).sum()) if len(df) else 0,
            "base_alineado_pct": round(100 * float(base["alineado_estado"].mean()), 1),
        },
    }
    (OUT / "resultados.json").write_text(json.dumps(limpiar(res), ensure_ascii=False, indent=1))
    (OUT / "anomalias.json").write_text(json.dumps(limpiar(an), ensure_ascii=False, separators=(",", ":")))
    for r in res["h1"]:
        print(r["hipotesis"], r["y"], {k: (round(v["b"], 2), round(v["p"], 3)) for k, v in r["coef"].items() if k.startswith("alineado")}, r["n"])
    for y, r in res["h1b"]["series"].items():
        print("H1b", y, {k: (round(v["b"], 2), round(v["p"], 3)) for k, v in r["coef"].items() if k.startswith("psoe")}, "pre_ok", r["pretendencia_ok"])
    for r in res["h1c"]:
        print(r["hipotesis"], r["y"], {k: (round(v["b"], 2), round(v["p"], 3)) for k, v in r["coef"].items() if k.startswith("al")}, r["n"])
    for r in res["h2"] + res["h3"]:
        print(r["hipotesis"], r["y"], {k: (round(v["b"], 2), round(v["p"], 3)) for k, v in r["coef"].items() if k in ("electoral", "preelectoral", "placebo", "cambia_post")})
    print(res["anomalias_resumen"])


if __name__ == "__main__":
    main()
