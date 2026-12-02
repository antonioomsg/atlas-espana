"""INE · Censo de Población (operación 463): perfil laboral y educativo por sección censal.

Tablas por provincia (una por provincia y tema) con desglose hasta sección censal, 2021-2024:
  * situación profesional (agregada) de los ocupados   → cuenta ajena / cuenta propia
  * rama de actividad de los ocupados                  → agricultura, industria, construcción, servicios
  * ocupación (agregada) de los ocupados [tabla nacional 70004]
  * relación con la actividad de la población ≥ 16     → ocupado, parado, estudiante, pensionista, otra inactividad
  * nivel de estudios de la población ≥ 15             → 4 niveles
Se guardan RECUENTOS (Silver) y se calculan porcentajes en cada nivel territorial sumando recuentos
(agregación exacta). Año de referencia en la web: 2023 (mismo seccionado que la cartografía y el 23-J).
Las celdas suprimidas por secreto estadístico (vacías o «..») quedan como nulas.
"""
from __future__ import annotations

import json
import math
from concurrent.futures import ThreadPoolExecutor

import polars as pl
import requests

from pipelines.paths import BRONZE, GOLD, SILVER, WEB

RAW = BRONZE / "ine_censo2021"
URL = "https://www.ine.es/jaxiT3/files/t/es/csv_bdsc/{id}.csv"
API = "https://servicios.ine.es/wstempus/js/ES/TABLAS_OPERACION/463"
TEMAS = {
    "situacion": "Ocupados de 16 y más años por sexo y situación profesional (agregada)",
    "rama": "Ocupados de 16 y más años por sexo y rama de actividad",
    "estudios": "Población de 15 y más años por sexo y nivel de estudios (agrupado)",
    "actividad": "Población de 16 y más años por sexo y relación con la actividad (agrupado)",
}
OCUPACION_NACIONAL = "70004"
ANIO = 2023

CATS = {
    "situacion": {"Total": "ocupados", "Trabajador por cuenta ajena y otra situación": "cuenta_ajena", "Trabajador por cuenta propia": "cuenta_propia"},
    "rama": {"Total CNAE": "ocupados_rama", "Agricultura, ganadería y pesca": "agricultura", "Industria": "industria",
             "Construcción": "construccion", "Servicios": "servicios", "No consta": "rama_no_consta"},
    "estudios": {"Total": "pob15", "Educación primaria e inferior": "est_primaria",
                 "Primera etapa de Educación Secundaria y similar": "est_secundaria1",
                 "Segunda etapa de Educación Secundaria y Educación Postsecundaria no Superior": "est_secundaria2",
                 "Educación superior": "est_superior"},
    "actividad": {"Total": "pob16", "Ocupado/a": "act_ocupado", "Parado/a": "act_parado", "Estudiante": "act_estudiante",
                  "Perceptor/a pensión de incapacidad, jubilación, prejubilación": "act_pensionista",
                  "Otra situación de inactividad": "act_otra_inactividad"},
    "ocupacion": {"Total": "ocupados_ocup", "Directores/gerentes y profesionales/técnicos de nivel medio o alto": "ocup_alta",
                  "Trabajadores cualificados y oficiales/operarios de nivel bajo": "ocup_media",
                  "Ocupaciones elementales": "ocup_elemental", "No consta": "ocup_no_consta"},
}


def ids_tema() -> dict[str, list[str]]:
    tablas = requests.get(API, timeout=120).json()
    out = {k: [str(t["Id"]) for t in tablas if t["Nombre"].strip() == v] for k, v in TEMAS.items()}
    out["ocupacion"] = [OCUPACION_NACIONAL]
    return out


def download(force: bool = False) -> dict[str, list[str]]:
    RAW.mkdir(parents=True, exist_ok=True)
    ids = ids_tema()
    (RAW / "tablas.json").write_text(json.dumps(ids, indent=1))
    todos = [i for v in ids.values() for i in v]

    def get(i: str) -> None:
        p = RAW / f"t{i}.csv"
        if p.exists() and p.stat().st_size > 0 and not force:
            return
        r = requests.get(URL.format(id=i), timeout=600, headers={"User-Agent": "Mozilla/5.0"})
        r.raise_for_status()
        p.write_bytes(r.content)

    with ThreadPoolExecutor(6) as ex:
        list(ex.map(get, todos))
    return ids


def parse(i: str, tema: str) -> pl.DataFrame:
    lf = pl.scan_csv(RAW / f"t{i}.csv", separator=";", infer_schema=False, encoding="utf8-lossy", quote_char=None)
    cols = lf.collect_schema().names()
    secc, sexo, cat, per, tot = cols[-5 - (0 if tema != "ocupacion" else 0) + 0], None, None, None, None
    # Columnas: [...geografía..., Secciones, Sexo, <categoría>, Periodo, Total]
    secc, sexo, cat, per, tot = cols[-5], cols[-4], cols[-3], cols[-2], cols[-1]
    return (
        lf.filter((pl.col(secc).fill_null("") != "") & (pl.col(sexo) == "Total"))
        .select(
            pl.col(secc).str.extract(r"^(\d{10})", 1).alias("cusec"),
            pl.col(cat).replace_strict(CATS[tema], default=None).alias("var"),
            pl.col(per).cast(pl.Int32, strict=False).alias("anio"),
            pl.col(tot).str.replace_all(r"\.", "").str.replace(",", ".").cast(pl.Float64, strict=False).alias("n"),
        )
        .filter(pl.col("var").is_not_null() & pl.col("cusec").is_not_null())
        .collect()
    )


def build(ids: dict[str, list[str]] | None = None) -> None:
    ids = ids or json.loads((RAW / "tablas.json").read_text())
    frames = [parse(i, tema) for tema, lista in ids.items() for i in lista]
    long = pl.concat(frames).unique(["cusec", "var", "anio"])
    long.write_parquet(SILVER / "censo_secciones_long.parquet")
    wide = long.filter(pl.col("anio") == ANIO).pivot(on="var", index="cusec", values="n").rename({"cusec": "id"})
    # Agregación por el propio código (no por la cartografía): las secciones del Censo que no existen en
    # el seccionado 2023 (p. ej. divididas después) siguen contando en su municipio, provincia y CCAA.
    p2c = (pl.read_parquet(SILVER / "dim_seccion_censal.parquet").select(pl.col("CPRO"), pl.col("CCA")).unique())
    sec = wide.with_columns(pl.col("id").str.slice(0, 5).alias("CUMUN"), pl.col("id").str.slice(0, 2).alias("CPRO")).join(p2c, on="CPRO", how="left")
    cnt = [c for c in sec.columns if c not in ("id", "CUMUN", "CPRO", "CCA")]
    niveles = {
        "seccion": sec.drop("CUMUN", "CPRO", "CCA"),
        "municipio": sec.group_by("CUMUN").agg([pl.col(c).sum() for c in cnt]).rename({"CUMUN": "id"}),
        "provincia": sec.group_by("CPRO").agg([pl.col(c).sum() for c in cnt]).rename({"CPRO": "id"}),
        "ccaa": sec.group_by("CCA").agg([pl.col(c).sum() for c in cnt]).rename({"CCA": "id"}),
        "nacional": sec.with_columns(pl.lit("ES").alias("n")).group_by("n").agg([pl.col(c).sum() for c in cnt]).rename({"n": "id"}),
    }

    def pct(a: str, b: str) -> pl.Expr:
        return pl.when(pl.col(b) > 0).then(100 * pl.col(a) / pl.col(b)).otherwise(None)

    indicadores = {
        "pct_cuenta_propia": pct("cuenta_propia", "ocupados"),
        "pct_cuenta_ajena": pct("cuenta_ajena", "ocupados"),
        "pct_agricultura": pct("agricultura", "ocupados_rama"),
        "pct_industria": pct("industria", "ocupados_rama"),
        "pct_construccion": pct("construccion", "ocupados_rama"),
        "pct_servicios": pct("servicios", "ocupados_rama"),
        "pct_ocup_alta": pct("ocup_alta", "ocupados_ocup"),
        "pct_ocup_media": pct("ocup_media", "ocupados_ocup"),
        "pct_ocup_elemental": pct("ocup_elemental", "ocupados_ocup"),
        "tasa_paro": pl.when((pl.col("act_ocupado") + pl.col("act_parado")) > 0)
                       .then(100 * pl.col("act_parado") / (pl.col("act_ocupado") + pl.col("act_parado"))).otherwise(None),
        "tasa_empleo": pct("act_ocupado", "pob16"),
        "pct_parados": pct("act_parado", "pob16"),
        "pct_pensionistas": pct("act_pensionista", "pob16"),
        "pct_estudiantes": pct("act_estudiante", "pob16"),
        "pct_otra_inactividad": pct("act_otra_inactividad", "pob16"),
        "pct_est_superior": pct("est_superior", "pob15"),
        "pct_est_primaria": pct("est_primaria", "pob15"),
    }
    for nombre, df in niveles.items():
        df = df.with_columns([e.alias(k) for k, e in indicadores.items()])
        df.write_parquet(GOLD / f"censo_{nombre}.parquet")
        out = {"ids": df["id"].to_list(), "cols": {}}
        for k in list(indicadores) + ["ocupados", "pob16"]:
            out["cols"][k] = [None if v is None or not math.isfinite(v) else round(float(v), 1 if k.startswith(("pct", "tasa")) else 0) for v in df[k].to_list()]
        (WEB / f"censo_{nombre}.json").write_text(json.dumps(out, separators=(",", ":")))
    nac = niveles["nacional"].with_columns([e.alias(k) for k, e in indicadores.items()])
    print(nac.select(list(indicadores)).transpose(include_header=True))


if __name__ == "__main__":
    import sys
    ids = download() if "--download" in sys.argv else None
    build(ids)
