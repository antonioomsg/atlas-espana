"""Gold electoral: resultados agregados por sección, municipio, provincia, CCAA y España.

* Votantes = blancos + nulos + votos a candidaturas.
* Participación = votantes / censo de escrutinio (residentes; el CERA va aparte).
* % de voto sobre votos válidos (candidaturas + blancos), criterio oficial.
* Candidaturas unificadas por el código de acumulación nacional del Ministerio
  (p. ej. coaliciones con siglas distintas por provincia).
* CERA (municipio 999): no tiene sección censal; solo suma a provincia y superiores.
"""
from __future__ import annotations

import json
import sys

import polars as pl

from pipelines.dhondt import ESCANOS_2023, dhondt
from pipelines.partidos import familia
from pipelines.paths import GOLD, SILVER, WEB

MAX_PARTIDOS = 24
MIN_CENSO = 100  # Supresión de desglose por candidatura en secciones muy pequeñas
NOMBRES = {"02": "Generales", "07": "Europeas", "04": "Municipales", "05": "Autonómicas"}


def build(eid: str) -> None:
    cand = pl.read_parquet(SILVER / f"interior_{eid}_candidaturas.parquet")
    mesas = pl.read_parquet(SILVER / f"interior_{eid}_mesas.parquet")
    votos = pl.read_parquet(SILVER / f"interior_{eid}_votos_mesa.parquet")

    cand = cand.with_columns(
        pl.when(pl.col("acum_nac").is_in(["", "000000"]) | pl.col("acum_nac").is_null())
        .then(pl.col("cod_cand")).otherwise(pl.col("acum_nac")).alias("partido")
    )
    # Nombre del partido = siglas de la candidatura con más votos dentro del grupo
    v = votos.join(cand.select("cod_cand", "partido", "siglas", "denominacion"), on="cod_cand", how="left")
    nombres = (v.group_by("partido", "siglas", "denominacion").agg(pl.col("votos").sum())
               .sort("votos", descending=True).unique("partido", keep="first"))
    tot = v.group_by("partido").agg(pl.col("votos").sum()).sort("votos", descending=True)
    # Códigos sin candidatura en el fichero 03 (CERA en 2015) no se nombran: van a «Otros» en las mesas.
    top = [p for p in tot.filter(pl.col("partido").is_not_null()).head(MAX_PARTIDOS)["partido"].to_list()]
    v = v.with_columns(pl.when(pl.col("partido").is_in(top)).then(pl.col("partido")).otherwise(pl.lit("OTROS")).alias("p"))

    es_cera = pl.col("mun") == "999"
    g_base = mesas.with_columns(
        (pl.col("blancos") + pl.col("nulos") + pl.col("votos_candidaturas")).alias("votantes"),
        (pl.col("blancos") + pl.col("votos_candidaturas")).alias("validos"),
        (pl.col("prov") + pl.col("mun")).alias("cumun"),
    )
    v = v.with_columns((pl.col("prov") + pl.col("mun")).alias("cumun"))

    def level(keycol: str | None, df_m: pl.DataFrame, df_v: pl.DataFrame) -> pl.DataFrame:
        k = keycol or "_es"
        if keycol is None:
            df_m = df_m.with_columns(pl.lit("ES").alias("_es")); df_v = df_v.with_columns(pl.lit("ES").alias("_es"))
        m = df_m.group_by(k).agg(pl.col("censo_escrutinio").sum().alias("censo"), pl.col("votantes").sum(),
                                 pl.col("validos").sum(), pl.col("blancos").sum(), pl.col("nulos").sum(),
                                 pl.len().alias("mesas"))
        pv = df_v.group_by(k, "p").agg(pl.col("votos").sum()).pivot(on="p", index=k, values="votos")
        return m.join(pv, on=k, how="left").fill_null(0).rename({k: "id"})

    # El censo de escrutinio del CERA no debe entrar en la participación residente.
    res_m, res_v = g_base.filter(~es_cera), v.filter(~es_cera)
    # Interior numera las CCAA con su propio código (Madrid = 12); el INE, con otro (Madrid = 13).
    # La provincia usa el código INE en ambas fuentes, así que la CCAA se asigna por provincia.
    ccaa_map = (pl.read_parquet(SILVER / "dim_seccion_censal.parquet").select(pl.col("CPRO").alias("prov"), pl.col("CCA").alias("ccaa")).unique())
    levels = {
        "seccion": level("cusec", res_m, res_v),
        "municipio": level("cumun", res_m, res_v),
        "provincia": level("prov", res_m, res_v),
        "ccaa": level("ccaa", res_m.drop("ccaa").join(ccaa_map, on="prov"), res_v.drop("ccaa").join(ccaa_map, on="prov")),
        "nacional": level(None, res_m, res_v),
    }
    # Totales oficiales con CERA (para escaños y comparación nacional)
    cera = {
        "provincia": level("prov", g_base, v),
        "nacional": level(None, g_base, v),
    }

    partidos = [p for p in top] + (["OTROS"] if "OTROS" in v["p"].unique().to_list() else [])
    meta_p = []
    for p in partidos:
        row = nombres.filter(pl.col("partido") == p)
        sig = row["siglas"][0] if row.height else "Otros"
        meta_p.append({"id": p, "siglas": sig, "familia": familia(sig) if row.height else "OTROS",
                       "nombre": row["denominacion"][0] if row.height else "Resto de candidaturas",
                       "votos": int(cera["nacional"][p][0]) if p in cera["nacional"].columns else 0})

    tipo = eid[:2]
    # Escaños oficiales por provincia (fichero 08, filas provinciales: distrito «9», provincia ≠ 99)
    sup_p = SILVER / f"interior_{eid}_superior_cand.parquet"
    sup = pl.read_parquet(sup_p).join(cand.select("cod_cand", "partido"), on="cod_cand", how="left") if sup_p.exists() else None
    oficial_prov: dict[str, dict[str, int]] = {}
    escanos_circ: dict[str, int] = dict(ESCANOS_2023)
    if sup is not None and tipo == "02":
        pr = sup.filter((pl.col("prov") != "99") & (pl.col("dist") == "9") & (pl.col("electos") > 0))
        for r in pr.iter_rows(named=True):
            oficial_prov.setdefault(r["prov"], {})
            oficial_prov[r["prov"]][r["partido"]] = oficial_prov[r["prov"]].get(r["partido"], 0) + int(r["electos"])
        escanos_circ = {k: sum(v.values()) for k, v in oficial_prov.items()}

    # Votos provinciales por candidatura (con CERA): del fichero oficial 08 si existe. En algunas
    # convocatorias (p. ej. 2015) el CERA usa códigos de candidatura propios en el fichero 10.
    if sup is not None and tipo in ("02", "07"):
        pv = (sup.filter((pl.col("prov") != "99") & (pl.col("dist") == "9")).group_by("prov", "partido")
              .agg(pl.col("votos").sum()))
        nac08 = sup.filter((pl.col("prov") == "99") & (pl.col("ccaa") == "99")).group_by("partido").agg(pl.col("votos").sum())
        votos_nac = {r["partido"]: int(r["votos"]) for r in nac08.iter_rows(named=True)}
    else:
        pv = v.group_by("prov", "partido").agg(pl.col("votos").sum())
        votos_nac = None
    bl = g_base.group_by("prov").agg(pl.col("blancos").sum())
    esc: dict[str, int] = {}
    escanos_prov = {}
    simul = None
    if tipo == "02":
        for prov, n in escanos_circ.items():
            d = {r["partido"]: r["votos"] for r in pv.filter(pl.col("prov") == prov).iter_rows(named=True)}
            b = bl.filter(pl.col("prov") == prov)["blancos"]
            r = dhondt(d, n, int(b[0]) if len(b) else 0)
            escanos_prov[prov] = {k: x for k, x in r.items() if x}
            for k, x in r.items():
                esc[k] = esc.get(k, 0) + x
        simul = {
            "escanos": escanos_circ,
            "provincias": {
                prov: {"blancos": int(bl.filter(pl.col("prov") == prov)["blancos"].sum()),
                       "votos": {r["partido"]: int(r["votos"]) for r in pv.filter(pl.col("prov") == prov).iter_rows(named=True) if r["votos"]}}
                for prov in escanos_circ
            },
            "calculado": escanos_prov,
            "oficial": oficial_prov or escanos_prov,
            "partidos": {r["partido"]: r["siglas"] for r in nombres.iter_rows(named=True)},
        }
    elif sup is not None:
        # Europeas: circunscripción única (fila nacional). Municipales: concejales por municipio (fichero 06).
        nac = sup.filter((pl.col("prov") == "99") & (pl.col("ccaa") == "99"))
        for r in nac.iter_rows(named=True):
            esc[r["partido"]] = esc.get(r["partido"], 0) + int(r["electos"] or 0)
    mc_p = SILVER / f"interior_{eid}_municipio_cand.parquet"
    if tipo == "04" and mc_p.exists():
        mc = pl.read_parquet(mc_p).filter(pl.col("dist") == "99").join(cand.select("cod_cand", "partido", "siglas"), on="cod_cand", how="left")
        mc = mc.with_columns((pl.col("prov") + pl.col("mun")).alias("cumun"))
        conc = mc.group_by("partido").agg(pl.col("electos").sum())
        esc = {r["partido"]: int(r["electos"]) for r in conc.iter_rows(named=True)}
        # Composición de plenos (dato observado: concejales por candidatura y municipio)
        plenos = mc.filter(pl.col("electos") > 0).select("cumun", "partido", "siglas", "votos", "electos")
        plenos.write_parquet(GOLD / f"plenos_{eid}.parquet")
    for mp in meta_p:
        mp["escanos"] = esc.get(mp["id"], 0)
        if votos_nac is not None:
            mp["votos"] = votos_nac.get(mp["id"], 0) if mp["id"] != "OTROS" else sum(x for k, x in votos_nac.items() if k not in top)

    WEB_E = WEB / "elecciones" / eid
    WEB_E.mkdir(parents=True, exist_ok=True)
    base_cols = ["censo", "votantes", "validos", "blancos", "nulos"]
    for name, df in levels.items():
        df.write_parquet(GOLD / f"elec_{eid}_{name}.parquet")
        cols = base_cols + [p for p in partidos if p in df.columns]
        if name == "seccion":
            pequenas = pl.col("censo") < MIN_CENSO
            df = df.with_columns([pl.when(pequenas).then(None).otherwise(pl.col(p)).alias(p) for p in partidos if p in df.columns])
        payload = {"ids": df["id"].to_list(), "cols": {c: df[c].cast(pl.Int64).to_list() for c in cols}}
        (WEB_E / f"{name}.json").write_text(json.dumps(payload, separators=(",", ":")))
    for name, df in cera.items():
        df.write_parquet(GOLD / f"elec_{eid}_{name}_con_cera.parquet")
    nac = cera["nacional"].row(0, named=True)
    meta = {"id": eid, "tipo": tipo, "partidos": meta_p,
            "totales_con_cera": {k: int(nac[k]) for k in base_cols + ["mesas"]},
            "totales_residentes": {k: int(levels["nacional"].row(0, named=True)[k]) for k in base_cols + ["mesas"]}}
    (WEB_E / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    if simul:
        (WEB_E / "simulador.json").write_text(json.dumps(simul, ensure_ascii=False, separators=(",", ":")))
    cat_p = WEB / "catalogo.json"
    cat = json.loads(cat_p.read_text()) if cat_p.exists() else {"elecciones": []}
    tipo, anio, mes = eid[:2], eid[2:6], eid[6:]
    meses = ["", "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
    entrada = {"id": eid, "nombre": f"{NOMBRES.get(tipo, 'Elección ' + tipo)} {meses[int(mes)]} {anio}", "fecha": f"{anio}-{mes}"}
    cat["elecciones"] = sorted([e for e in cat["elecciones"] if e["id"] != eid] + [entrada], key=lambda e: e["fecha"])
    cat_p.write_text(json.dumps(cat, ensure_ascii=False, indent=1))
    print(json.dumps(meta, ensure_ascii=False)[:1500])


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "02202307")
