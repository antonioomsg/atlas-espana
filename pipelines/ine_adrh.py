"""INE · Atlas de Distribución de Renta de los Hogares (ADRH).

Tablas nacionales (todas las secciones censales de España) descargadas en CSV
desde https://www.ine.es/jaxiT3/files/t/es/csv_bdsc/<id>.csv :
  30824  Indicadores de renta media y mediana
  30832  Indicadores demográficos
  30825  Distribución por fuente de ingresos

Formato: ';' separado, cifras con '.' de miles y ',' decimal, '..' = dato ausente.
Salida Silver: adrh_long.parquet  (nivel, codigo, indicador, anio, valor)
"""
from __future__ import annotations

import sys
from pathlib import Path

import polars as pl
import requests

from pipelines.paths import BRONZE, SILVER

TABLES = {
    "30824": "renta",
    "30832": "demografia",
    "30825": "fuentes",
}
BASE_URL = "https://www.ine.es/jaxiT3/files/t/es/csv_bdsc/{id}.csv"
RAW_DIR = BRONZE / "ine_adrh"


def download(force: bool = False) -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    for tid in TABLES:
        dest = RAW_DIR / f"{tid}.csv"
        if dest.exists() and not force:
            continue
        with requests.get(BASE_URL.format(id=tid), stream=True, timeout=600) as r:
            r.raise_for_status()
            with open(dest, "wb") as fh:
                for chunk in r.iter_content(1 << 20):
                    fh.write(chunk)


def parse_number(col: pl.Expr) -> pl.Expr:
    """'17.698' → 17698.0 ; '69,5' → 69.5 ; '..' / '' → null."""
    return (
        col.str.strip_chars()
        .str.replace_all(r"\.", "")
        .str.replace(",", ".")
        .cast(pl.Float64, strict=False)
    )


def read_table(path: Path) -> pl.LazyFrame:
    lf = pl.scan_csv(
        path,
        separator=";",
        infer_schema=False,
        encoding="utf8-lossy",
        quote_char=None,
    )
    cols = lf.collect_schema().names()
    mun, dist, secc, ind, per, tot = cols[:6]
    lf = lf.rename({mun: "mun", dist: "dist", secc: "secc", ind: "indicador", per: "anio", tot: "valor_txt"})
    lf = lf.with_columns(
        pl.when(pl.col("secc").fill_null("") != "")
        .then(pl.lit("seccion"))
        .when(pl.col("dist").fill_null("") != "")
        .then(pl.lit("distrito"))
        .otherwise(pl.lit("municipio"))
        .alias("nivel"),
    )
    lf = lf.with_columns(
        pl.when(pl.col("nivel") == "seccion")
        .then(pl.col("secc"))
        .when(pl.col("nivel") == "distrito")
        .then(pl.col("dist"))
        .otherwise(pl.col("mun"))
        .str.extract(r"^(\d+)", 1)
        .alias("codigo"),
        pl.col("anio").cast(pl.Int32, strict=False),
        parse_number(pl.col("valor_txt")).alias("valor"),
    )
    return lf.filter(pl.col("codigo").is_not_null()).select("nivel", "codigo", "indicador", "anio", "valor")


def build() -> Path:
    frames = []
    for tid, grupo in TABLES.items():
        path = RAW_DIR / f"{tid}.csv"
        if not path.exists():
            raise FileNotFoundError(path)
        frames.append(read_table(path).with_columns(pl.lit(grupo).alias("grupo"), pl.lit(tid).alias("tabla_ine")))
    out = SILVER / "adrh_long.parquet"
    pl.concat(frames).collect(engine="streaming").write_parquet(out, compression="zstd")
    return out


if __name__ == "__main__":
    if "--download" in sys.argv:
        download()
    p = build()
    df = pl.read_parquet(p)
    print(p, df.shape)
    print(df.group_by("nivel", "anio").len().sort("nivel", "anio"))
