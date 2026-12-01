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
SPEC_06 = {  # candidaturas por municipio (concejales electos en municipales)
    "tipo": (1, 2), "anio": (3, 6), "mes": (7, 8), "vuelta": (9, 9), "prov": (10, 11), "mun": (12, 14),
    "dist": (15, 16), "cod_cand": (17, 22), "votos": (23, 30), "electos": (31, 33),
}
SPEC_08 = {  # candidaturas en ámbito superior al municipio (escaños oficiales)
    "tipo": (1, 2), "anio": (3, 6), "mes": (7, 8), "vuelta": (9, 9), "ccaa": (10, 11), "prov": (12, 13),
    "dist": (14, 14), "cod_cand": (15, 20), "votos": (21, 28), "electos": (29, 33),
}
SPEC_10 = {  # votos por candidatura y mesa
    "tipo": (1, 2), "anio": (3, 6), "mes": (7, 8), "vuelta": (9, 9),
    "ccaa": (10, 11), "prov": (12, 13), "mun": (14, 16), "dist": (17, 18),
    "secc": (19, 22), "mesa": (23, 23), "cod_cand": (24, 29), "votos": (30, 36),
}
INT_COLS = {"censo_ine", "censo_escrutinio", "censo_cere", "votantes_cere", "votantes_av1",
            "votantes_av2", "blancos", "nulos", "votos_candidaturas", "votos", "electos"}


def parse_fixed(lines: list[str], spec: dict[str, tuple[int, int]]) -> pl.DataFrame:
    s = pl.Series("l", lines, dtype=pl.String)
    df = pl.DataFrame({k: s.str.slice(a - 1, b - a + 1).str.strip_chars() for k, (a, b) in spec.items()})
    return df.with_columns([pl.col(c).cast(pl.Int64, strict=False) for c in df.columns if c in INT_COLS])


class Fuente:
    """ZIP oficial o carpeta descomprimida (Safari descomprime los ZIP automáticamente)."""

    def __init__(self, path: Path):
        self.path = Path(path)
        self.zf = zipfile.ZipFile(self.path) if self.path.is_file() else None

    def names(self) -> list[str]:
        return self.zf.namelist() if self.zf else [p.name for p in self.path.iterdir()]

    def read(self, name: str) -> bytes:
        return self.zf.read(name) if self.zf else (self.path / name).read_bytes()

    def __enter__(self):
        return self

    def __exit__(self, *a):
        if self.zf:
            self.zf.close()


def read_member(zf, prefix: str, tipo: str | None = None, required: bool = True) -> list[str]:
    t = tipo or r"\d{2}"
    pat = r"(^|/)" + prefix + t + r"\d{4}\.DAT$"
    names = [n for n in zf.names() if re.search(pat, n, re.I)] if isinstance(zf, Fuente) else [n for n in zf.namelist() if re.search(pat, n, re.I)]
    if not names:
        if required:
            raise FileNotFoundError(f"{prefix}xxaamm.DAT no está en la fuente")
        return []
    raw = zf.read(names[0]).decode("latin-1")
    return [ln for ln in raw.splitlines() if ln.strip()]


def cusec(df: pl.DataFrame) -> pl.DataFrame:
    """Código INE de sección = prov(2) + mun(3) + distrito(2) + sección(3)."""
    return df.with_columns((pl.col("prov") + pl.col("mun") + pl.col("dist") + pl.col("secc").str.slice(-3)).alias("cusec"))


def build(zip_path: Path) -> dict[str, Path]:
    zip_path = Path(zip_path)
    m = re.search(r"(\d{2})(\d{4})(\d{2})_MESA", zip_path.name)
    if not m:
        raise ValueError(f"Nombre inesperado: {zip_path.name}")
    tipo, anio, mes = m.groups()
    eid = f"{tipo}{anio}{mes}"
    with Fuente(zip_path) as zf:
        cand = parse_fixed(read_member(zf, "03", tipo), SPEC_03)
        mesas = cusec(parse_fixed(read_member(zf, "09", tipo), SPEC_09))
        votos = cusec(parse_fixed(read_member(zf, "10", tipo), SPEC_10))
        l06 = read_member(zf, "06", tipo, required=False)
        l08 = read_member(zf, "08", tipo, required=False)
    extra = {}
    if l06:
        extra["municipio_cand"] = parse_fixed(l06, SPEC_06)
    if l08:
        extra["superior_cand"] = parse_fixed(l08, SPEC_08)
    # Las filas con provincia «99» son subtotales del CERA por CCAA y para toda España:
    # repiten votos ya presentes en las filas provinciales (municipio 999). Se descartan.
    mesas = mesas.filter(pl.col("prov") != "99")
    votos = votos.filter(pl.col("prov") != "99")
    out = {}
    for name, df in (("candidaturas", cand), ("mesas", mesas), ("votos_mesa", votos), *extra.items()):
        p = SILVER / f"interior_{eid}_{name}.parquet"
        df.with_columns(pl.lit(eid).alias("eleccion")).write_parquet(p)
        out[name] = p
    return out


if __name__ == "__main__":
    for z in sys.argv[1:] or sorted(RAW.glob("*_MESA*")):
        print(build(Path(z)))
