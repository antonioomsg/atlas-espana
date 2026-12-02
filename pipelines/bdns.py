"""BDNS (Base de Datos Nacional de Subvenciones) · concesiones de ENTIDADES LOCALES, 2022-2024.

API pública: https://www.infosubvenciones.es/bdnstrans/api (sin clave). Se limita el ritmo (≥1,5 s entre
llamadas). Las concesiones visibles empiezan en 2022 (ventana de publicación limitada).
Privacidad: los nombres de los beneficiarios NUNCA se publican. Solo se usa la letra del NIF para
clasificar el tipo de beneficiario (las personas físicas ya vienen enmascaradas por la BDNS) y el NIF
de personas jurídicas para medir la CONCENTRACIÓN (índice de Herfindahl, cuota del mayor beneficiario).
"""
from __future__ import annotations

import gzip
import json
import math
import time
import unicodedata

import polars as pl
import requests

from pipelines.paths import BRONZE, GOLD, SILVER, WEB

API = "https://www.infosubvenciones.es/bdnstrans/api"
RAW = BRONZE / "bdns"
H = {"User-Agent": "Mozilla/5.0 (ATLAS ESPAÑA; investigación con datos abiertos)"}
ANIOS = [2022, 2023, 2024]


def get(path: str, params: dict) -> dict:
    for intento in range(5):
        try:
            r = requests.get(API + path, params=params, headers=H, timeout=300)
            if r.status_code == 200:
                time.sleep(1.5)
                return r.json()
            if 400 <= r.status_code < 500:
                raise RuntimeError(f"BDNS {r.status_code}: {r.text[:300]}")
        except (requests.RequestException, ValueError):
            pass
        time.sleep(10 * (intento + 1))
    raise RuntimeError(f"BDNS no responde: {path} {params}")


def descargar() -> None:
    RAW.mkdir(parents=True, exist_ok=True)
    (RAW / "organos_L.json").write_text(json.dumps(get("/organos", {"vpd": "GE", "idAdmon": "L"}), ensure_ascii=False))
    for a in ANIOS:
        dest = RAW / f"concesiones_L_{a}.jsonl.gz"
        if dest.exists():
            continue
        tmp = dest.with_suffix(".part")
        with gzip.open(tmp, "wt", encoding="utf-8") as fh:
            page = 0
            while True:
                d = get("/concesiones/busqueda", {"vpd": "GE", "page": page, "pageSize": 5000, "fechaDesde": f"01/01/{a}",
                                                  "fechaHasta": f"31/12/{a}", "tipoAdministracion": "L", "order": "codConcesion", "direccion": "asc"})
                for c in d.get("content", []):
                    fh.write(json.dumps({k: c.get(k) for k in ("id", "fechaConcesion", "beneficiario", "instrumento", "importe",
                                                                "ayudaEquivalente", "numeroConvocatoria", "nivel2", "nivel3")}, ensure_ascii=False) + "\n")
                print(a, "página", page, "de", d.get("totalPages"), flush=True)
                page += 1
                if page >= (d.get("totalPages") or 0):
                    break
        tmp.rename(dest)


def norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().upper()
    for a in "/-,.()'":
        s = s.replace(a, " ")
    return " ".join(sorted(w for w in s.split() if w not in ("DE", "DEL", "LA", "LAS", "LOS", "EL", "L", "D", "A", "O", "ES", "SA")))


def tipo_benef(b: str) -> str:
    nif = (b or "").split(" ")[0]
    if "*" in nif:
        return "persona_fisica"
    c = nif[:1].upper()
    if c in ("A", "B"):
        return "sociedad"
    if c in ("G", "F", "V", "R", "W", "N", "U", "J", "C", "E", "H"):
        return "asociacion_fundacion_otras"
    if c in ("P", "Q", "S"):
        return "ente_publico"
    return "otro"


def build() -> None:
    org = json.loads((RAW / "organos_L.json").read_text())
    geo = json.loads((WEB / "geo_meta.json").read_text())
    from pipelines.bepsap import norm as normp
    prov_alias = {normp(v["nombre"]): k for k, v in geo["provincias"].items()}
    prov_alias.update({normp(x): y for x, y in [("ALACANT / ALICANTE", "03"), ("A CORUÑA", "15"), ("ILLES BALEARS", "07"), ("BALEARES", "07"),
                                                 ("ARABA/ALAVA", "01"), ("BIZKAIA", "48"), ("GIPUZKOA", "20"), ("LAS PALMAS", "35"), ("LA RIOJA", "26"),
                                                 ("CASTELLÓN/CASTELLÓ", "12"), ("VALENCIA/VALÈNCIA", "46"), ("NAFARROA / NAVARRA", "31"), ("ILLES BALEARS / ISLAS BALEARES", "07")]})
    filas = []
    for p in org:
        cp = prov_alias.get(normp(p["descripcion"]))
        for n2 in p.get("children") or []:
            filas.append({"prov": cp, "prov_desc": p["descripcion"], "nivel2": n2["descripcion"]})
    t = pl.DataFrame(filas)
    sin = t.filter(pl.col("prov").is_null())["prov_desc"].unique().to_list()
    print("Provincias BDNS sin código:", sin)
    amb = t.group_by("nivel2").agg(pl.col("prov").n_unique().alias("n")).filter(pl.col("n") > 1)["nivel2"].to_list()
    unico = t.filter(~pl.col("nivel2").is_in(amb)).select("nivel2", "prov").unique("nivel2")
    mun_alias = {}
    for k, v in geo["municipios"].items():
        mun_alias.setdefault((k[:2], norm(v)), k)
    frames = []
    for a in ANIOS:
        d = pl.read_ndjson(RAW / f"concesiones_L_{a}.jsonl.gz", infer_schema_length=None)
        d = d.with_columns(pl.lit(a).alias("anio"))
        frames.append(d)
    c = pl.concat(frames, how="diagonal_relaxed").unique("id")
    c = c.join(unico, on="nivel2", how="left")
    c = c.with_columns(
        pl.struct("prov", "nivel2").map_elements(lambda r: mun_alias.get((r["prov"], norm(r["nivel2"]))) if r["prov"] else None, return_dtype=pl.String).alias("cumun"),
        pl.col("beneficiario").map_elements(tipo_benef, return_dtype=pl.String).alias("tipo_benef"),
        pl.col("beneficiario").str.split(" ").list.first().alias("nif"),
        pl.col("importe").cast(pl.Float64, strict=False),
    )
    resumen = {"concesiones": c.height, "importe_total": float(c["importe"].sum()),
               "con_municipio": int(c["cumun"].is_not_null().sum()), "nombres_ambiguos": len(amb),
               "importe_con_municipio": float(c.filter(pl.col("cumun").is_not_null())["importe"].sum())}
    print(resumen)
    # Silver SIN nombres: solo NIF (para concentración) y tipo
    c.drop("beneficiario").write_parquet(SILVER / "bdns_local.parquet")
    m = c.filter(pl.col("cumun").is_not_null())
    juridicas = m.filter(pl.col("tipo_benef") != "persona_fisica")
    conc = (juridicas.group_by("cumun", "anio", "nif").agg(pl.col("importe").sum().alias("imp"))
            .with_columns((pl.col("imp") / pl.col("imp").sum().over("cumun", "anio")).alias("s"))
            .group_by("cumun", "anio").agg((pl.col("s") ** 2).sum().alias("hhi"), pl.col("s").max().alias("cuota_max"), pl.len().alias("n_benef_juridicos")))
    tip = m.pivot(on="tipo_benef", index=["cumun", "anio"], values="importe", aggregate_function="sum").fill_null(0)
    agg = m.group_by("cumun", "anio").agg(pl.len().alias("n_concesiones"), pl.col("importe").sum().alias("importe"))
    g = agg.join(tip, on=["cumun", "anio"], how="left").join(conc, on=["cumun", "anio"], how="left")
    pob = pl.read_parquet(SILVER / "conprel_panel.parquet").select("cumun", "anio", "poblacion_conprel")
    pob = pob.with_columns(pl.when(pl.col("anio") == 2023).then(pl.lit(2024)).otherwise(None).alias("a2")).filter(pl.col("anio") >= 2022)
    pob = pl.concat([pob.select("cumun", "anio", "poblacion_conprel"), pob.filter(pl.col("a2").is_not_null()).select("cumun", pl.col("a2").alias("anio"), "poblacion_conprel")])
    g = g.join(pob, on=["cumun", "anio"], how="left").with_columns((pl.col("importe") / pl.col("poblacion_conprel")).alias("importe_pc"))
    for t_ in ["sociedad", "asociacion_fundacion_otras", "ente_publico", "persona_fisica", "otro"]:
        if t_ in g.columns:
            g = g.with_columns((100 * pl.col(t_) / pl.col("importe")).alias(f"pct_{t_}"))
    g.write_parquet(GOLD / "bdns_municipio.parquet")
    (WEB / "subvenciones").mkdir(exist_ok=True)
    cols = ["n_concesiones", "importe", "importe_pc", "hhi", "cuota_max", "n_benef_juridicos"] + [x for x in g.columns if x.startswith("pct_")]
    for a in ANIOS:
        x = g.filter(pl.col("anio") == a)
        (WEB / "subvenciones" / f"municipio_{a}.json").write_text(json.dumps({"ids": x["cumun"].to_list(), "cols": {k: [None if v is None or not math.isfinite(v) else round(float(v), 3 if k in ("hhi", "cuota_max") else 1) for v in x[k].to_list()] for k in cols}}, separators=(",", ":")))
    nivel = c.group_by("anio").agg(pl.len(), pl.col("importe").sum()).sort("anio")
    resumen["por_anio"] = nivel.to_dicts()
    supra = c.filter(pl.col("cumun").is_null() & pl.col("nivel2").str.contains("(?i)DIPUTACI|CABILDO|CONSELL|CONSEJO INSULAR|MANCOMUN|COMARCA|CONSORCI|ÁREA METROPOLITANA|AREA METROPOLITANA"))
    resumen["supramunicipales"] = supra.group_by("nivel2").agg(pl.len().alias("concesiones"), pl.col("importe").sum()).sort("importe", descending=True).head(40).to_dicts()
    resumen["importe_supramunicipal"] = float(supra["importe"].sum())
    resumen["sin_asignar_otros"] = float(c.filter(pl.col("cumun").is_null())["importe"].sum()) - resumen["importe_supramunicipal"]
    resumen["por_tipo"] = c.group_by("tipo_benef").agg(pl.col("importe").sum()).sort("importe", descending=True).to_dicts()
    (WEB / "subvenciones" / "resumen.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    import sys
    if "--download" in sys.argv:
        descargar()
    build()
