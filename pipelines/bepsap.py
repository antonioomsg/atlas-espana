"""Boletín Estadístico del Personal al Servicio de las Administraciones Públicas (BEPSAP), enero 2023.

Fuente: https://digital.gob.es/funcion-publica/dgfp/registro-central-personal/boletin.html (microdatos).
Efectivos («Suma de Num_NIF») por tipo de administración, provincia y tipo de personal. Granularidad
máxima: PROVINCIA (las entidades locales no se desglosan por municipio). Es el empleo público por
administración empleadora: no equivale al sector CNAE «Administración pública» del Censo.
"""
from __future__ import annotations

import json
import math
import unicodedata

import polars as pl

from pipelines.paths import BRONZE, GOLD, SILVER, WEB

FICHERO = BRONZE / "bepsap" / "2023_01" / "Microdatos_Enero_2023" / "Agrupaciones_Total_Enero_2023.txt"
URL = "https://digital.gob.es/content/dam/portal-mtdfp/funcion-publica/rcp/boletin/2023_01/Microdatos_Enero_2023.zip"


def norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().upper()
    for a, b in (("/", " "), ("-", " "), (",", " ")):
        s = s.replace(a, b)
    return " ".join(sorted(s.split()))


def admin(t: str) -> str:
    t = t.upper()
    if "ESTATAL" in t or "ESTADO" in t:
        return "estado"
    if "COMUNIDADES AUTONOMAS" in t:
        return "ccaa"
    if "LOCAL" in t:
        return "eell"
    if "UNIVERSIDAD" in t:
        return "universidades"
    return "otros"


def personal(t: str) -> str:
    t = t.upper()
    if "FUNCIONARIO" in t and "INTERINO" not in t:
        return "funcionario"
    if "INTERINO" in t:
        return "interino"
    if "LABORAL" in t:
        return "laboral"
    if "EVENTUAL" in t:
        return "eventual"
    return "otro"


def build() -> None:
    txt = FICHERO.read_bytes().decode("latin-1")
    import io
    d = pl.read_csv(io.StringIO(txt), separator="\t", infer_schema=False, quote_char=None)
    d = d.rename({d.columns[-1]: "efectivos"}).with_columns(pl.col("efectivos").cast(pl.Float64, strict=False))
    d = d.with_columns(
        pl.col("TIPO_ADMINISTRACION").map_elements(admin, return_dtype=pl.String).alias("admin"),
        (pl.col("TIPO_PERSONAL") + " " + pl.col("SUBTIPO_PERSONAL")).map_elements(personal, return_dtype=pl.String).alias("personal"),
        pl.col("PROVINCIA").map_elements(norm, return_dtype=pl.String).alias("pnorm"),
    )
    dim = pl.read_parquet(SILVER / "dim_seccion_censal.parquet").select("CPRO", "NPRO", "CCA").unique()
    alias = {norm(n): c for c, n in zip(dim["CPRO"], dim["NPRO"])}
    # Variantes de nombre habituales en el boletín
    extra = {"A CORUNA": "15", "ALAVA": "01", "ARABA ALAVA": "01", "BIZKAIA": "48", "VIZCAYA": "48", "GIPUZKOA": "20", "GUIPUZCOA": "20",
             "BALEARES": "07", "ILLES BALEARS": "07", "GIRONA": "17", "LLEIDA": "25", "OURENSE": "32", "LAS PALMAS": "35", "PALMAS LAS": "35",
             "LA RIOJA": "26", "RIOJA LA": "26", "ALACANT ALICANTE": "03", "ALACANT/ALICANTE": "03", "CASTELLON": "12", "VALENCIA": "46", "ALICANTE": "03"}
    for k, v in extra.items():
        alias[norm(k)] = v
    d = d.with_columns(pl.col("pnorm").replace_strict(alias, default=None).alias("prov"))
    sin = d.filter(pl.col("prov").is_null()).group_by("PROVINCIA").agg(pl.col("efectivos").sum()).sort("efectivos", descending=True)
    print("Sin provincia asignada:", sin.head(8).rows(), "total", sin["efectivos"].sum())
    d.write_parquet(SILVER / "bepsap_2023_01.parquet")
    g = d.filter(pl.col("prov").is_not_null())
    a = g.pivot(on="admin", index="prov", values="efectivos", aggregate_function="sum").fill_null(0)
    p = g.pivot(on="personal", index="prov", values="efectivos", aggregate_function="sum").fill_null(0)
    t = a.join(p, on="prov").with_columns(pl.sum_horizontal([c for c in a.columns if c != "prov"]).alias("total"))
    socio = pl.read_parquet(GOLD / "socio_provincia.parquet").select(pl.col("id").alias("prov"), "poblacion")
    censo = pl.read_parquet(GOLD / "censo_provincia.parquet").select(pl.col("id").alias("prov"), "ocupados")
    t = t.join(socio, on="prov", how="left").join(censo, on="prov", how="left").join(dim.select(pl.col("CPRO").alias("prov"), "CCA"), on="prov")
    t = t.with_columns((1000 * pl.col("total") / pl.col("poblacion")).alias("ep_x1000hab"), (100 * pl.col("total") / pl.col("ocupados")).alias("ep_pct_ocupados"),
                       *[(100 * pl.col(c) / pl.col("total")).alias(f"pct_{c}") for c in ["estado", "ccaa", "eell", "universidades", "funcionario", "laboral", "interino"] if c in t.columns])
    t.write_parquet(GOLD / "empleo_publico_provincia.parquet")
    cols = [c for c in t.columns if c not in ("prov", "CCA")]
    (WEB / "empleo_publico").mkdir(exist_ok=True)
    (WEB / "empleo_publico" / "provincia.json").write_text(json.dumps({"ids": t["prov"].to_list(), "cols": {c: [None if v is None or not math.isfinite(v) else round(float(v), 2) for v in t[c].to_list()] for c in cols},
                                                                       "fuente": "BEPSAP enero 2023", "sin_provincia": float(sin["efectivos"].sum())}, separators=(",", ":")))
    print(t.select(pl.col("total").sum(), pl.col("estado").sum(), pl.col("ccaa").sum(), pl.col("eell").sum()))
    print(t.sort("ep_x1000hab", descending=True).select("prov", "total", "ep_x1000hab", "ep_pct_ocupados").head(5))


if __name__ == "__main__":
    build()
