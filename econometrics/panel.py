"""Panel municipio-año para la investigación econométrica (fase 6).

Une: CONPREL (ejecución presupuestaria consolidada del ayuntamiento), SEPE (paro registrado medio),
plenos municipales (partido con mayoría absoluta = gobierno INFERIDO) y Gobierno de España (tabla manual
con fuentes BOE). Unidad: ayuntamiento-año, 2015-2023.

Asignación de legislatura municipal: año t usa el pleno elegido en la última municipal de mayo ≤ t
(2015-2018 → 2015; 2019-2022 → 2019; 2023 → 2023). Los años de elección mezclan dos plenos (enero-junio
y junio-diciembre): se marcan con «anio_electoral_municipal» y se prueban exclusiones en sensibilidad.
Gobierno central por año: el que gobierna más meses del año (2018 → PSOE, 7 de 12 meses); 2018 se excluye
en una prueba de sensibilidad.
"""
from __future__ import annotations

import polars as pl

from pipelines.paths import GOLD, SILVER

LEG = {2015: "04201505", 2016: "04201505", 2017: "04201505", 2018: "04201505",
       2019: "04201905", 2020: "04201905", 2021: "04201905", 2022: "04201905", 2023: "04202305"}
GOB = {2014: "PP", 2015: "PP", 2016: "PP", 2017: "PP", 2018: "PSOE", 2019: "PSOE", 2020: "PSOE", 2021: "PSOE", 2022: "PSOE", 2023: "PSOE"}


def build() -> pl.DataFrame:
    c = pl.read_parquet(SILVER / "conprel_panel.parquet").filter(pl.col("anio") >= 2015)
    s = pl.read_parquet(SILVER / "sepe_paro_panel.parquet").select("cumun", "anio", "paro_total")
    g = pl.read_parquet(GOLD / "dim_gobierno_municipal_inferido.parquet").select(
        "cumun", pl.col("eleccion").alias("leg"), pl.col("primera").alias("partido_mayoria"), "mayoria_absoluta")
    d = c.with_columns(pl.col("anio").replace_strict(LEG, return_dtype=pl.String).alias("leg"),
                       pl.col("anio").replace_strict(GOB, return_dtype=pl.String).alias("gobierno_central"))
    d = d.join(s, on=["cumun", "anio"], how="left").join(g, on=["cumun", "leg"], how="left")
    pob = pl.col("poblacion_conprel")
    d = d.filter(pob > 0).with_columns(
        (pl.col("paro_total") / pob * 1000).alias("paro_x1000"),
        pob.log().alias("log_pob"),
        pl.col("cumun").str.slice(0, 2).alias("prov"),
        pl.col("anio").is_in([2015, 2019, 2023]).alias("anio_electoral_municipal"),
        (pl.col("mayoria_absoluta").fill_null(False) & (pl.col("partido_mayoria") == pl.col("gobierno_central"))).alias("alineado_estado"),
        pl.col("mayoria_absoluta").fill_null(False).alias("gobierno_conocido"),
        *[(pl.col(v) / pob).alias(f"{v}_pc") for v in ["g_total", "g_inversiones", "g_personal", "i_tc_estado", "i_tk_estado",
                                                       "i_tc_ccaa", "i_tk_ccaa", "i_tc_eell", "i_tk_eell", "i_tk_exterior",
                                                       "i_transferencias", "i_tributarios"]],
    )
    # Gobierno autonómico (tabla manual, legislaturas completas 2016-2018 y 2020-2022)
    from pipelines.paths import ROOT
    ga = pl.read_csv(ROOT / "data" / "manual" / "gobiernos_autonomicos.csv", schema_overrides={"ccaa_ine": pl.String})
    ga = ga.with_columns(pl.col("anios").str.split(";")).explode("anios").select(
        pl.col("ccaa_ine").alias("CCA"), pl.col("anios").cast(pl.Int32).alias("anio"), pl.col("partido_familia").alias("gobierno_ccaa"))
    p2c = pl.read_parquet(SILVER / "dim_seccion_censal.parquet").select(pl.col("CPRO").alias("prov"), "CCA").unique()
    d = d.join(p2c, on="prov", how="left").join(ga, on=["CCA", "anio"], how="left")
    d = d.with_columns(
        (pl.col("gobierno_ccaa").is_not_null() & (pl.col("gobierno_ccaa") != "NO_DEFINIDO")).alias("ccaa_definida"),
        (pl.col("mayoria_absoluta").fill_null(False) & (pl.col("partido_mayoria") == pl.col("gobierno_ccaa"))).alias("alineado_ccaa"),
    )
    d.write_parquet(GOLD / "panel_municipal.parquet")
    return d


if __name__ == "__main__":
    d = build()
    print(d.shape)
    print(d.group_by("anio").agg(pl.len(), pl.col("gobierno_conocido").sum(), pl.col("alineado_estado").sum(),
                                 pl.col("i_tk_estado_pc").mean().round(1), pl.col("i_tc_estado_pc").mean().round(1),
                                 pl.col("g_inversiones_pc").mean().round(1)).sort("anio"))
