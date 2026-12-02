"""Hacienda · CONPREL · Liquidaciones de presupuestos de ayuntamientos (fase 4).

Fuente: https://serviciostelematicosext.hacienda.gob.es/SGFAL/CONPREL (descarga Access por ejercicio).
Tablas: tb_inventario (entes; codbdgel PPMMMTT###, TT = «AA» ayuntamiento), tb_economica_cons (clasificación
económica CONSOLIDADA por entidad principal: tipreig G/I, cdcta capítulo/artículo/concepto, importer = obligaciones o derechos
RECONOCIDOS, que es la cifra de ejecución que se usa aquí; imported = créditos/previsiones definitivos).

Se distinguen así presupuesto definitivo (imported) y ejecución (importer). Solo ayuntamientos: las
transferencias se miden en el lado RECEPTOR (ingresos cap. 4 y 7 por artículo de origen), sin sumar las
del concedente, para no contar dos veces.
Artículos de origen: 42/72 Estado, 45/75 CCAA, 46/76 Entidades locales (diputaciones…), 49/79 Exterior (UE).
"""
from __future__ import annotations

import io
import json
import math
import re
import subprocess
import tempfile
import zipfile
from pathlib import Path

import polars as pl

from pipelines.paths import BRONZE, GOLD, SILVER, WEB

RAW = BRONZE / "conprel"
ANIOS = list(range(2014, 2024))
CUENTAS = {
    ("G", "1"): "g_personal", ("G", "2"): "g_bienes_corrientes", ("G", "3"): "g_intereses", ("G", "4"): "g_transf_corrientes",
    ("G", "6"): "g_inversiones", ("G", "7"): "g_transf_capital", ("G", "8"): "g_activos_fin", ("G", "9"): "g_pasivos_fin",
    ("I", "1"): "i_impuestos_directos", ("I", "2"): "i_impuestos_indirectos", ("I", "3"): "i_tasas", ("I", "4"): "i_transf_corrientes",
    ("I", "5"): "i_patrimoniales", ("I", "6"): "i_enajenacion", ("I", "7"): "i_transf_capital", ("I", "9"): "i_pasivos_fin",
    ("I", "42"): "i_tc_estado", ("I", "45"): "i_tc_ccaa", ("I", "46"): "i_tc_eell", ("I", "49"): "i_tc_exterior",
    ("I", "72"): "i_tk_estado", ("I", "75"): "i_tk_ccaa", ("I", "76"): "i_tk_eell", ("I", "79"): "i_tk_exterior",
}


def mdb_table(db: Path, table: str) -> pl.DataFrame:
    out = subprocess.run(["mdb-export", "-D", "%Y-%m-%d", str(db), table], check=True, capture_output=True).stdout
    return pl.read_csv(io.BytesIO(out), infer_schema=False)


def tablas(db: Path) -> list[str]:
    return subprocess.run(["mdb-tables", "-1", str(db)], check=True, capture_output=True, text=True).stdout.split()


def procesar_anio(anio: int) -> pl.DataFrame:
    z = RAW / f"liquidaciones_{anio}.zip"
    with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(z) as zf:
        nombre = next(n for n in zf.namelist() if re.search(r"\.(mdb|accdb)$", n, re.I))
        zf.extract(nombre, tmp)
        db = Path(tmp) / nombre
        ts = {t.lower(): t for t in tablas(db)}
        inv = mdb_table(db, ts["tb_inventario"])
        # Consolidada por entidad principal (ayuntamiento + organismos, sin transferencias internas)
        eco = mdb_table(db, ts["tb_economica_cons"])
    inv = inv.rename({c: c.lower() for c in inv.columns})
    eco = eco.rename({c: c.lower() for c in eco.columns})
    # El inventario repite la entidad principal por cada organismo dependiente: una fila por ayuntamiento.
    ayto = (inv.filter(pl.col("codbdgel").str.slice(5, 2) == "AA").select(
        pl.col("id").alias("idente"), pl.col("codbdgel").str.slice(0, 5).alias("cumun"),
        pl.col("poblacion").cast(pl.Float64, strict=False).alias("poblacion_conprel")).unique("idente"))
    if "idente" not in eco.columns and "id" in eco.columns:
        eco = eco.rename({"id": "idente"})
    eco = eco.with_columns(pl.col("cdcta").str.strip_chars().alias("cdcta"), pl.col("tipreig").str.strip_chars().alias("tipreig"))
    claves = pl.DataFrame({"tipreig": [k[0] for k in CUENTAS], "cdcta": [k[1] for k in CUENTAS], "var": list(CUENTAS.values())})
    num = lambda c: pl.col(c).str.replace(",", ".").cast(pl.Float64, strict=False)
    e = (eco.join(claves, on=["tipreig", "cdcta"], how="inner")
         .with_columns(num("importer").alias("ejecutado"), num("imported").alias("presupuestado")))
    e = e.join(ayto, on="idente", how="inner")
    w = e.pivot(on="var", index=["cumun", "poblacion_conprel"], values="ejecutado", aggregate_function="sum")
    p = e.filter(pl.col("var").is_in(["g_inversiones"])).group_by("cumun").agg(pl.col("presupuestado").sum().alias("g_inversiones_presupuestado"))
    return w.join(p, on="cumun", how="left").with_columns(pl.lit(anio).alias("anio"))


def build(anios: list[int] | None = None) -> None:
    frames = []
    for a in anios or ANIOS:
        if not (RAW / f"liquidaciones_{a}.zip").exists():
            print("falta", a); continue
        df = procesar_anio(a)
        print(a, df.height, "ayuntamientos")
        frames.append(df)
    panel = pl.concat(frames, how="diagonal_relaxed").fill_null(0)
    panel = panel.with_columns(
        (pl.col("g_personal") + pl.col("g_bienes_corrientes") + pl.col("g_intereses") + pl.col("g_transf_corrientes")
         + pl.col("g_inversiones") + pl.col("g_transf_capital") + pl.col("g_activos_fin") + pl.col("g_pasivos_fin")).alias("g_total"),
        (pl.col("i_impuestos_directos") + pl.col("i_impuestos_indirectos") + pl.col("i_tasas")).alias("i_tributarios"),
        (pl.col("i_transf_corrientes") + pl.col("i_transf_capital")).alias("i_transferencias"),
    ).with_columns(
        (pl.col("i_transferencias") / (pl.col("i_tributarios") + pl.col("i_transferencias") + pl.col("i_patrimoniales"))).alias("dependencia"),
    )
    panel.write_parquet(SILVER / "conprel_panel.parquet")
    # Gold web: €/habitante por municipio y año (población oficial de CONPREL)
    pc = ["g_total", "g_personal", "g_inversiones", "g_transf_corrientes", "i_tributarios", "i_transferencias",
          "i_tc_estado", "i_tc_ccaa", "i_tc_eell", "i_tc_exterior", "i_tk_estado", "i_tk_ccaa", "i_tk_eell", "i_tk_exterior"]
    out = {}
    for a in sorted(panel["anio"].unique().to_list()):
        d = panel.filter((pl.col("anio") == a) & (pl.col("poblacion_conprel") > 0))
        cols = {f"{c}_pc": [None if not math.isfinite(v) else round(v, 1) for v in (d[c] / d["poblacion_conprel"]).to_list()] for c in pc}
        cols["dependencia"] = [None if v is None or not math.isfinite(v) else round(100 * v, 1) for v in d["dependencia"].to_list()]
        cols["poblacion"] = d["poblacion_conprel"].to_list()
        out[str(a)] = {"ids": d["cumun"].to_list(), "cols": cols}
    (WEB / "gasto").mkdir(exist_ok=True)
    for a, payload in out.items():
        (WEB / "gasto" / f"municipio_{a}.json").write_text(json.dumps(payload, separators=(",", ":")))
    (WEB / "gasto" / "anios.json").write_text(json.dumps(sorted(out)))
    panel.write_parquet(GOLD / "conprel_panel.parquet")


if __name__ == "__main__":
    import sys
    build([int(x) for x in sys.argv[1:]] or None)
