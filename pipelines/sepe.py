"""SEPE · Paro registrado por municipio (CSV mensual de datos abiertos), 2014-2024.

URL: https://sede.sepe.gob.es/es/portaltrabaja/resources/sede/datos_abiertos/datos/Paro_por_municipios_{AAAA}_csv.csv
Latin-1, «;», primera fila de título. «<5» = valor suprimido por secreto estadístico → nulo (no cero).
Gold: media anual del paro registrado total y por sector, por municipio y año. El paro REGISTRADO
(demandantes inscritos) no es la tasa de paro de la EPA ni la del Censo: se muestra con su propio nombre.
"""
from __future__ import annotations

import io

import polars as pl

from pipelines.paths import BRONZE, SILVER

RAW = BRONZE / "sepe"
COLS = {"total Paro Registrado": "paro_total", "Paro Agricultura": "paro_agricultura", "Paro Industria": "paro_industria",
        "Paro Construcción": "paro_construccion", "Paro Servicios": "paro_servicios", "Paro Sin empleo Anterior": "paro_sin_empleo_anterior"}


def leer(anio: int) -> pl.DataFrame:
    txt = (RAW / f"paro_municipios_{anio}.csv").read_bytes().decode("latin-1")
    lineas = txt.splitlines()
    i = next(k for k, l in enumerate(lineas) if l.lower().startswith("código mes") or l.lower().startswith("codigo mes"))
    df = pl.read_csv(io.StringIO("\n".join(lineas[i:])), separator=";", infer_schema=False, truncate_ragged_lines=True)
    df = df.rename({c: c.strip() for c in df.columns})
    mun = next(c for c in df.columns if c.lower().startswith("codigo municipio") or c.lower().startswith("código municipio"))
    mes = df.columns[0]
    sel = [pl.col(mun).str.strip_chars().str.zfill(5).alias("cumun"), pl.col(mes).str.strip_chars().alias("mes")]
    for c, n in COLS.items():
        cc = next((x for x in df.columns if x.strip().lower() == c.lower()), None)
        if cc:
            sel.append(pl.col(cc).str.strip_chars().cast(pl.Float64, strict=False).alias(n))
    return df.select(sel).filter(pl.col("cumun").str.contains(r"^\d{5}$"))


def build() -> pl.DataFrame:
    frames = []
    for f in sorted(RAW.glob("paro_municipios_*.csv")):
        a = int(f.stem[-4:])
        d = leer(a)
        aggs = [pl.col(c).mean().alias(c) for c in COLS.values() if c in d.columns] + [pl.col("mes").n_unique().alias("meses")]
        frames.append(d.group_by("cumun").agg(aggs).with_columns(pl.lit(a).alias("anio")))
    panel = pl.concat(frames, how="diagonal_relaxed")
    panel.write_parquet(SILVER / "sepe_paro_panel.parquet")
    return panel


if __name__ == "__main__":
    p = build()
    print(p.group_by("anio").agg(pl.col("paro_total").sum().round(0), pl.len()).sort("anio"))
