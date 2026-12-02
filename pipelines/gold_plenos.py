"""Fase 5 · Composición de los plenos municipales (Interior, fichero 06 de municipales).

Dato OBSERVADO: concejales electos por candidatura y municipio (municipios de más de 250 habitantes;
los de menos van en ficheros 11/12 con listas abiertas y no se incluyen todavía).

Gobierno municipal: Interior no publica investiduras ni mociones de censura. Solo se INFIERE la alcaldía
cuando una candidatura tiene mayoría absoluta de concejales (estimación etiquetada como tal). Sin
mayoría absoluta, el gobierno queda como «no determinable» con esta fuente: no se deduce de la lista
más votada.
"""
from __future__ import annotations

import json

import polars as pl

from pipelines.partidos import familia
from pipelines.paths import GOLD, WEB

ELECCIONES = ["04201505", "04201905", "04202305"]


def build() -> None:
    out_dir = WEB / "politica"
    out_dir.mkdir(exist_ok=True)
    legislaturas = []
    for eid in ELECCIONES:
        p = pl.read_parquet(GOLD / f"plenos_{eid}.parquet")
        # Familia de partido y suma de concejales por familia (p. ej. dos marcas del PSOE en un municipio)
        p = (p.with_columns(pl.col("siglas").map_elements(familia, return_dtype=pl.String).alias("siglas"))
              .group_by("cumun", "siglas").agg(pl.col("electos").sum(), pl.col("votos").sum()))
        tot = p.group_by("cumun").agg(pl.col("electos").sum().alias("concejales"))
        top = p.sort("electos", descending=True).unique("cumun", keep="first").select("cumun", pl.col("siglas").alias("primera"), pl.col("electos").alias("esc_primera"))
        segunda = (p.sort("electos", descending=True).group_by("cumun").agg(pl.col("electos").slice(1, 1).first().alias("esc_segunda")))
        d = tot.join(top, on="cumun").join(segunda, on="cumun", how="left").with_columns(
            (pl.col("esc_primera") * 2 > pl.col("concejales")).alias("mayoria_absoluta"),
            pl.lit(eid).alias("eleccion"),
        )
        legislaturas.append(d)
        payload = {
            "ids": d["cumun"].to_list(),
            "cols": {
                "concejales": d["concejales"].to_list(),
                "esc_primera": d["esc_primera"].to_list(),
                "esc_segunda": d["esc_segunda"].fill_null(0).to_list(),
                "mayoria_absoluta": [int(x) for x in d["mayoria_absoluta"].to_list()],
            },
            "primera": d["primera"].to_list(),
        }
        (out_dir / f"plenos_{eid}.json").write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    allp = pl.concat(legislaturas)
    allp.write_parquet(GOLD / "dim_gobierno_municipal_inferido.parquet")

    # Alternancia (estimación): cambio de la candidatura con mayoría absoluta entre dos legislaturas.
    trans = []
    for a, b in zip(ELECCIONES, ELECCIONES[1:]):
        x = allp.filter(pl.col("eleccion") == a).select("cumun", pl.col("primera").alias("antes"), pl.col("mayoria_absoluta").alias("ma_antes"))
        y = allp.filter(pl.col("eleccion") == b).select("cumun", pl.col("primera").alias("despues"), pl.col("mayoria_absoluta").alias("ma_despues"))
        j = x.join(y, on="cumun")
        ambos = j.filter(pl.col("ma_antes") & pl.col("ma_despues"))
        cambio = ambos.filter(pl.col("antes") != pl.col("despues"))
        flujos = cambio.group_by("antes", "despues").len().sort("len", descending=True).head(15)
        trans.append({"de": a, "a": b, "municipios_comparables": j.height, "con_mayoria_en_ambas": ambos.height,
                      "alternancias": cambio.height, "flujos": flujos.rows(named=True)})
    resumen = {
        "legislaturas": [
            {"eleccion": e, "municipios": int(d.height), "concejales": int(d["concejales"].sum()),
             "con_mayoria_absoluta": int(d["mayoria_absoluta"].sum()),
             "mayorias_por_partido": d.filter(pl.col("mayoria_absoluta")).group_by("primera").len().sort("len", descending=True).head(12).rows(named=True)}
            for e, d in zip(ELECCIONES, legislaturas)
        ],
        "transiciones": trans,
        "nota": "Gobierno inferido solo con mayoría absoluta de concejales (estimación). Sin investiduras oficiales.",
    }
    (out_dir / "resumen.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=1))
    print(json.dumps(resumen["transiciones"], ensure_ascii=False)[:800])


if __name__ == "__main__":
    build()
