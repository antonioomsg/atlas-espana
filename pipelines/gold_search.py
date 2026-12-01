"""Índice del buscador: municipios, provincias y CCAA con su bbox (WGS84)."""
import json

import polars as pl

from pipelines.paths import GOLD, WEB


def build() -> None:
    out = []
    for lvl in ("ccaa", "provincia", "municipio"):
        df = pl.read_parquet(GOLD / f"bbox_{lvl}.parquet")
        for r in df.iter_rows(named=True):
            out.append([lvl[0], r["id"], r["nombre"], [r["minx"], r["miny"], r["maxx"], r["maxy"]]])
    (WEB / "buscador.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(len(out))


if __name__ == "__main__":
    build()
