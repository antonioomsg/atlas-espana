"""Cartografía oficial INE de secciones censales (seccionado 01/01/2023).

Fuente: https://www.ine.es/prodyser/cartografia/seccionado_2023.zip (ETRS89 UTM30)
Genera capas por nivel (sección, municipio, provincia, CCAA) en EPSG:4326 y un
único fichero PMTiles con cuatro capas. Las teselas solo contienen geometría,
identificador y nombre: los indicadores se cargan aparte y se unen en el
navegador (feature-state), de modo que nuevas elecciones o variables no
obligan a regenerar las teselas.
"""
from __future__ import annotations

import glob
import io
import subprocess
import zipfile
from pathlib import Path

import geopandas as gpd
import pandas as pd
import requests

from pipelines.paths import BRONZE, GOLD, SILVER, WEB

URL = "https://www.ine.es/prodyser/cartografia/seccionado_2023.zip"
RAW = BRONZE / "ine_carto"


def download() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    if glob.glob(str(RAW / "*" / "SECC_CE_20230101.shp")):
        return
    data = requests.get(URL, timeout=600).content
    with zipfile.ZipFile(io.BytesIO(data)) as zf:
        for info in zf.infolist():
            # Los nombres vienen en CP437 ("Espa§a"); normalizamos la carpeta.
            name = Path(info.filename)
            target = RAW / "seccionado_2023" / name.name
            if info.is_dir():
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(zf.read(info))


def load_sections() -> gpd.GeoDataFrame:
    shp = glob.glob(str(RAW / "**" / "SECC_CE_20230101.shp"), recursive=True)[0]
    g = gpd.read_file(shp, engine="pyogrio")
    g = g[["CUSEC", "CUMUN", "CUDIS", "CPRO", "CCA", "NMUN", "NPRO", "NCA", "geometry"]]
    g["area_km2"] = g.geometry.area / 1e6
    return g


def build() -> None:
    download()
    g = load_sections()
    # Dimensión geográfica (Silver)
    dim = pd.DataFrame(g.drop(columns="geometry"))
    dim.to_parquet(SILVER / "dim_seccion_censal.parquet", index=False)

    levels = {
        "seccion": g.rename(columns={"CUSEC": "id"}).assign(nombre=lambda d: d.NMUN + " · secc. " + d.id.str[5:7] + "-" + d.id.str[7:])[["id", "nombre", "geometry"]],
        "municipio": g.dissolve(by="CUMUN", as_index=False).rename(columns={"CUMUN": "id", "NMUN": "nombre"})[["id", "nombre", "geometry"]],
        "provincia": g.dissolve(by="CPRO", as_index=False).rename(columns={"CPRO": "id", "NPRO": "nombre"})[["id", "nombre", "geometry"]],
        "ccaa": g.dissolve(by="CCA", as_index=False).rename(columns={"CCA": "id", "NCA": "nombre"})[["id", "nombre", "geometry"]],
    }
    # Zooms por capa: las secciones solo se cargan cuando el zoom lo justifica.
    zooms = {"ccaa": (0, 7), "provincia": (0, 9), "municipio": (5, 12), "seccion": (8, 13)}
    tmp = GOLD / "geo"
    tmp.mkdir(exist_ok=True)
    cmd = ["tippecanoe", "-o", str(WEB / "atlas.pmtiles"), "--force", "-Z0", "-z13",
           "--coalesce-densest-as-needed", "--detect-shared-borders", "--simplification=4",
           "--no-tile-size-limit" if False else "--maximum-tile-bytes=1500000",
           "--attribution=INE · Cartografía de secciones censales 2023"]
    for name, gdf in levels.items():
        out = tmp / f"{name}.geojson"
        gdf.to_crs(4326).to_file(out, driver="GeoJSON", engine="pyogrio", COORDINATE_PRECISION=6)
        zmin, zmax = zooms[name]
        cmd += ["-L", f'{{"file":"{out}","layer":"{name}","minzoom":{zmin},"maxzoom":{zmax}}}']
        # Centroides/bbox para el buscador
        c = gdf.to_crs(4326)
        b = c.geometry.bounds
        pd.DataFrame({"id": c.id, "nombre": c.nombre, "minx": b.minx.round(4), "miny": b.miny.round(4),
                      "maxx": b.maxx.round(4), "maxy": b.maxy.round(4)}).to_parquet(GOLD / f"bbox_{name}.parquet", index=False)
    subprocess.run(cmd, check=True)


if __name__ == "__main__":
    build()
    print("PMTiles:", (WEB / "atlas.pmtiles").stat().st_size / 1e6, "MB")
