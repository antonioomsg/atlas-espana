"""Metadatos geográficos para la web: jerarquía, nombres y centroides (para Moran)."""
import glob
import json

import geopandas as gpd
import polars as pl

from pipelines.paths import BRONZE, SILVER, WEB


def build() -> None:
    dim = pl.read_parquet(SILVER / "dim_seccion_censal.parquet")
    prov = dim.select("CPRO", "NPRO", "CCA").unique().sort("CPRO")
    ccaa = dim.select("CCA", "NCA").unique().sort("CCA")
    mun = dim.select("CUMUN", "NMUN").unique().sort("CUMUN")
    meta = {
        "provincias": {r["CPRO"]: {"nombre": r["NPRO"], "ccaa": r["CCA"]} for r in prov.iter_rows(named=True)},
        "ccaa": {r["CCA"]: r["NCA"] for r in ccaa.iter_rows(named=True)},
        "municipios": {r["CUMUN"]: r["NMUN"] for r in mun.iter_rows(named=True)},
    }
    (WEB / "geo_meta.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")))
    shp = glob.glob(str(BRONZE / "ine_carto" / "**" / "SECC_CE_20230101.shp"), recursive=True)[0]
    g = gpd.read_file(shp, engine="pyogrio", columns=["CUSEC", "CUMUN"])
    pts = g.geometry.representative_point()
    sec = {"ids": g.CUSEC.tolist(), "x": [round(p.x / 1000, 2) for p in pts], "y": [round(p.y / 1000, 2) for p in pts]}
    m = g.dissolve(by="CUMUN").geometry.representative_point()
    mu = {"ids": m.index.tolist(), "x": [round(p.x / 1000, 2) for p in m], "y": [round(p.y / 1000, 2) for p in m]}
    # Coordenadas en km ETRS89 UTM30 (Canarias queda desplazada pero aislada: válido para vecinos k-NN).
    (WEB / "centroides.json").write_text(json.dumps({"seccion": sec, "municipio": mu}, separators=(",", ":")))


if __name__ == "__main__":
    build()
