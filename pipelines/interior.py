"""Ministerio del Interior · resultados por mesa (formato de ancho fijo).

ZIP oficial: https://infoelectoral.interior.gob.es/estaticos/docxl/apliextr/02YYYYMM_MESA.zip
El servidor está detrás de un reto anti-bots de Cloudflare: la descarga es
MANUAL desde un navegador y el ZIP se deja en data/bronze/interior/ (o en
~/Downloads, de donde lo recoge scripts/ingesta_interior.sh).

Ficheros usados (especificación «FICHEROS.doc» del Ministerio):
  03xxaamm.DAT  candidaturas
  09xxaamm.DAT  datos globales por mesa (censo, blancos, nulos…)
  10xxaamm.DAT  votos por candidatura y mesa
Posiciones 1-indexadas, inclusivas.
"""
from __future__ import annotations

import io
import re
import sys
import zipfile
from pathlib import Path

import polars as pl

from pipelines.paths import BRONZE, SILVER

RAW = BRONZE / "interior"

SPEC_03 = {  # candidaturas
    "tipo": (1, 2), "anio": (3, 6), "mes": (7, 8), "cod_cand": (9, 14),
    "siglas": (15, 64), "denominacion": (65, 214),
    "acum_prov": (215, 220), "acum_ccaa": (221, 226), "acum_nac": (227, 232),
}
SPEC_09 = {  # mesas
    "tipo": (1, 2), "anio": (3, 6), "mes": (7, 8), "vuelta": (9, 9),
    "ccaa": (10, 11), "prov": (12, 13), "mun": (14, 16), "dist": (17, 18),
    "secc": (19, 22), "mesa": (23, 23),
    "censo_ine": (24, 30), "censo_escrutinio": (31, 37), "censo_cere": (38, 44),
    "votantes_cere": (45, 51), "votantes_av1": (52, 58), "votantes_av2": (59, 65),
    "blancos": (66, 72), "nulos": (73, 79), "votos_candidaturas": (80, 86),
}
SPEC_10 = {  # votos por candidatura y mesa
    "tipo": (1, 2), "anio": (3, 6), "mes": (7, 8), "vuelta": (9, 9),
    "ccaa": (10, 11), "prov": (12, 13), "mun": (14, 16), "dist": (17, 18),
    "secc": (19, 22), "mesa": (23, 23), "cod_cand": (24, 29), "votos": (30, 36),
}
INT_COLS = {"censo_ine", "censo_escrutinio", "censo_cere", "votantes_cere", "votantes_av1",
            "votantes_av2", "blancos", "nulos", "votos_candidaturas", "votos"}


def parse_fixed(lines: list[str], spec: dict[str, tuple[int, int]]) -> pl.DataFrame:
    s = pl.Series("l", lines, dtype=pl.String)
    df = pl.DataFrame({k: s.str.slice(a - 1, b - a + 1).str.strip_chars() for k, (a, b) in spec.items()})
    return df.with_columns([pl.col(c).cast(pl.Int64, strict=False) for c in df.columns if c in INT_COLS])


def read_member(zf: zipfile.ZipFile, prefix: str) -> list[str]:
    names = [n for n in zf.namelist() if re.search(rf"(^|/){prefix}\d{{6}}\.DAT$", n, re.I)]
    if not names:
        raise FileNotFoundError(f"{prefix}xxaamm.DAT no está en el ZIP")
    raw = zf.read(names[0]).decode("latin-1")
    return [ln for ln in raw.splitlines() if ln.strip()]


def cusec(df: pl.DataFrame) -> pl.DataFrame:
    """Código INE de sección = prov(2) + mun(3) + distrito(2) + sección(3)."""
    return df.with_columns((pl.col("prov") + pl.col("mun") + pl.col("dist") + pl.col("secc").str.slice(-3)).alias("cusec"))


def build(zip_path: Path) -> dict[str, Path]:
    m = re.search(r"(\d{2})(\d{4})(\d{2})_MESA", zip_path.name)
    if not m:
        raise ValueError(f"Nombre de ZIP inesperado: {zip_path.name}")
    tipo, anio, mes = m.groups()
    eid = f"{tipo}{anio}{mes}"
    with zipfile.ZipFile(zip_path) as zf:
        cand = parse_fixed(read_member(zf, "03"), SPEC_03)
        mesas = cusec(parse_fixed(read_member(zf, "09"), SPEC_09))
        votos = cusec(parse_fixed(read_member(zf, "10"), SPEC_10))
    # Las filas con provincia «99» son subtotales del CERA por CCAA y para toda España:
    # repiten votos ya presentes en las filas provinciales (municipio 999). Se descartan.
    mesas = mesas.filter(pl.col("prov") != "99")
    votos = votos.filter(pl.col("prov") != "99")
    out = {}
    for name, df in (("candidaturas", cand), ("mesas", mesas), ("votos_mesa", votos)):
        p = SILVER / f"interior_{eid}_{name}.parquet"
        df.with_columns(pl.lit(eid).alias("eleccion")).write_parquet(p)
        out[name] = p
    return out


if __name__ == "__main__":
    for z in sys.argv[1:] or sorted(RAW.glob("*_MESA.zip")):
        print(build(Path(z)))
