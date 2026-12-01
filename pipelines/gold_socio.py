"""Gold socioeconómico: indicadores ADRH por sección, municipio, provincia y CCAA.

Año de referencia: ADRH 2022 (ingresos de 2022, publicado sobre el seccionado
de 01/01/2023, el mismo que rige las generales de julio de 2023).

Agregación a niveles superiores, con su denominador correcto:
  * renta media por persona  → ponderada por población (exacta)
  * renta media por hogar    → ponderada por nº de hogares = población / tamaño medio
  * % de población           → ponderada por población
  * % hogares unipersonales  → ponderada por nº de hogares
  * fuentes de ingreso (%)   → ponderada por renta bruta total (persona × población)
  * medianas                 → NO agregables: solo a nivel sección y municipio (dato INE)
Los municipios usan el dato oficial del INE cuando existe.
"""
from __future__ import annotations

import json
import math

import polars as pl

from pipelines.paths import GOLD, SILVER, WEB

YEAR = 2022
IND = {
    "Renta neta media por persona": "renta_neta_persona",
    "Renta neta media por hogar": "renta_neta_hogar",
    "Renta bruta media por persona": "renta_bruta_persona",
    "Renta bruta media por hogar": "renta_bruta_hogar",
    "Media de la renta por unidad de consumo": "renta_uc_media",
    "Mediana de la renta por unidad de consumo": "renta_uc_mediana",
    "Población": "poblacion",
    "Edad media de la población": "edad_media",
    "Porcentaje de población menor de 18 años": "pct_menor18",
    "Porcentaje de población de 65 y más años": "pct_65mas",
    "Porcentaje de población española": "pct_espanola",
    "Tamaño medio del hogar": "tam_hogar",
    "Porcentaje de hogares unipersonales": "pct_unipersonal",
    "Fuente de ingreso: salario": "fi_salario",
    "Fuente de ingreso: pensiones": "fi_pensiones",
    "Fuente de ingreso: prestaciones por desempleo": "fi_desempleo",
    "Fuente de ingreso: otras prestaciones": "fi_otras_prest",
    "Fuente de ingreso: otros ingresos": "fi_otros",
}
W_POB = ["renta_neta_persona", "renta_bruta_persona", "renta_uc_media", "edad_media", "pct_menor18", "pct_65mas", "pct_espanola"]
W_HOG = ["renta_neta_hogar", "renta_bruta_hogar", "pct_unipersonal"]
W_RENTA = ["fi_salario", "fi_pensiones", "fi_desempleo", "fi_otras_prest", "fi_otros"]


def wide(nivel: str) -> pl.DataFrame:
    a = pl.scan_parquet(SILVER / "adrh_long.parquet").filter(
        (pl.col("nivel") == nivel) & (pl.col("anio") == YEAR) & pl.col("indicador").is_in(list(IND))
    ).collect()
    a = a.with_columns(pl.col("indicador").replace_strict(IND))
    return a.pivot(on="indicador", index="codigo", values="valor", aggregate_function="first").rename({"codigo": "id"})


def aggregate(sec: pl.DataFrame, key: str) -> pl.DataFrame:
    s = sec.with_columns(
        (pl.col("poblacion") / pl.col("tam_hogar")).alias("_hog"),
        (pl.col("renta_bruta_persona") * pl.col("poblacion")).alias("_rb"),
    )
    def wmean(c: str, w: str) -> pl.Expr:
        ok = pl.col(c).is_not_null() & pl.col(w).is_not_null()
        return ((pl.col(c) * pl.col(w)).filter(ok).sum() / pl.col(w).filter(ok).sum()).alias(c)
    aggs = [pl.col("poblacion").sum(), (pl.col("poblacion").sum() / pl.col("_hog").sum()).alias("tam_hogar")]
    aggs += [wmean(c, "poblacion") for c in W_POB]
    aggs += [wmean(c, "_hog") for c in W_HOG]
    aggs += [wmean(c, "_rb") for c in W_RENTA]
    return s.group_by(key).agg(aggs).rename({key: "id"})


def columnar(df: pl.DataFrame, cols: list[str], digits: int = 1) -> dict:
    out = {"ids": df["id"].to_list(), "cols": {}}
    for c in cols:
        if c in df.columns:
            out["cols"][c] = [None if v is None or not math.isfinite(v) else round(float(v), digits) for v in df[c].to_list()]
    return out


def build() -> None:
    dim = pl.read_parquet(SILVER / "dim_seccion_censal.parquet")
    sec = wide("seccion")
    sec = dim.select("CUSEC", "CUMUN", "CPRO", "CCA", "area_km2").rename({"CUSEC": "id"}).join(sec, on="id", how="left")
    sec = sec.with_columns((pl.col("poblacion") / pl.col("area_km2")).alias("densidad"))
    sec.write_parquet(GOLD / "socio_seccion.parquet")

    mun_off = wide("municipio")
    mun_agg = aggregate(sec, "CUMUN")
    # Dato oficial del INE para el municipio; agregado de secciones solo si falta.
    mun = mun_agg.join(mun_off, on="id", how="left", suffix="_ine")
    for c in IND.values():
        if f"{c}_ine" in mun.columns:
            mun = mun.with_columns(pl.coalesce(pl.col(f"{c}_ine"), pl.col(c) if c in mun.columns else pl.lit(None)).alias(c)).drop(f"{c}_ine")
    area = sec.group_by("CUMUN").agg(pl.col("area_km2").sum()).rename({"CUMUN": "id"})
    mun = mun.join(area, on="id").with_columns((pl.col("poblacion") / pl.col("area_km2")).alias("densidad"))

    levels = {"seccion": sec, "municipio": mun}
    for key, name in (("CPRO", "provincia"), ("CCA", "ccaa")):
        agg = aggregate(sec, key)
        area = sec.group_by(key).agg(pl.col("area_km2").sum()).rename({key: "id"})
        levels[name] = agg.join(area, on="id").with_columns((pl.col("poblacion") / pl.col("area_km2")).alias("densidad"))
    nac = aggregate(sec.with_columns(pl.lit("ES").alias("_n")), "_n")
    levels["nacional"] = nac.with_columns((pl.col("poblacion") / sec["area_km2"].sum()).alias("densidad"))

    cols = list(IND.values()) + ["densidad"]
    for name, df in levels.items():
        df.write_parquet(GOLD / f"socio_{name}.parquet")
        (WEB / f"socio_{name}.json").write_text(json.dumps(columnar(df, cols), separators=(",", ":"), allow_nan=False))
    print({k: v.height for k, v in levels.items()})
    print(levels["nacional"].select("poblacion", "renta_neta_persona", "renta_neta_hogar", "pct_65mas"))


if __name__ == "__main__":
    build()
