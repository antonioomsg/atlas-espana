"""Plataforma de Contratación del Sector Público (PLACSP + plataformas autonómicas agregadas), 2023.

Formato Atom + CODICE. Lectura en streaming; deduplicación por entry/id quedándose con el `updated` más
reciente (el fichero anual trae instantáneas sucesivas). Se toman los resultados (lotes) con fecha de
adjudicación en 2023. Municipio: del NIF del órgano contratante cuando es de entidad local
(P + provincia(2) + municipio(3) + …; municipio «000» = diputación u otra entidad supramunicipal).
Indicadores de revisión (H5): % de importe por procedimiento negociado sin publicidad (código 3),
% de lotes con un solo licitador, licitadores medios, concentración de adjudicatarios (Herfindahl,
cuota del mayor). Son señales, no pruebas: un único licitador puede deberse a un mercado pequeño.
"""
from __future__ import annotations

import json
import math
import re
import zipfile
import xml.etree.ElementTree as ET

import polars as pl

from pipelines.paths import BRONZE, GOLD, SILVER, WEB

RAW = BRONZE / "placsp"
NS = {
    "a": "http://www.w3.org/2005/Atom",
    "cac": "urn:dgpe:names:draft:codice:schema:xsd:CommonAggregateComponents-2",
    "cbc": "urn:dgpe:names:draft:codice:schema:xsd:CommonBasicComponents-2",
    "cacx": "urn:dgpe:names:draft:codice-place-ext:schema:xsd:CommonAggregateComponents-2",
    "cbcx": "urn:dgpe:names:draft:codice-place-ext:schema:xsd:CommonBasicComponents-2",
}
RE_P = re.compile(r"^P(\d{2})(\d{3})\d{2}[A-Z]$")


def txt(el, path):
    x = el.find(path, NS) if el is not None else None
    return x.text.strip() if x is not None and x.text else None


def num(s):
    try:
        return float(s)
    except (TypeError, ValueError):
        return None


def parse_entry(e) -> list[dict]:
    cfs = e.find("cacx:ContractFolderStatus", NS)
    if cfs is None:
        return []
    party = cfs.find("cacx:LocatedContractingParty", NS)
    nif = None
    if party is not None:
        for pid in party.findall("cac:Party/cac:PartyIdentification/cbc:ID", NS):
            if pid.get("schemeName") == "NIF":
                nif = (pid.text or "").strip().upper()
    tipo_org = txt(party, "cbc:ContractingPartyTypeCode")
    proc = txt(cfs, "cac:TenderingProcess/cbc:ProcedureCode")
    tipo_contrato = txt(cfs, "cac:ProcurementProject/cbc:TypeCode")
    out = []
    for tr in cfs.findall("cac:TenderResult", NS):
        fecha = txt(tr, "cbc:AwardDate")
        if not fecha or not fecha.startswith("2023"):
            continue
        out.append({
            "id": txt(e, "a:id"), "updated": txt(e, "a:updated"), "lote": txt(tr, "cac:AwardedTenderedProject/cbc:ProcurementProjectLotID") or "0",
            "nif_organo": nif, "tipo_organo": tipo_org, "procedimiento": proc, "tipo_contrato": tipo_contrato, "fecha": fecha,
            "importe": num(txt(tr, "cac:AwardedTenderedProject/cac:LegalMonetaryTotal/cbc:TaxExclusiveAmount")),
            "licitadores": num(txt(tr, "cbc:ReceivedTenderQuantity")),
            "nif_adjudicatario": (txt(tr, "cac:WinningParty/cac:PartyIdentification/cbc:ID") or "").upper() or None,
        })
    return out


def leer_zip(path) -> list[dict]:
    filas = []
    with zipfile.ZipFile(path) as zf:
        for n in sorted(x for x in zf.namelist() if x.endswith(".atom")):
            with zf.open(n) as fh:
                for _, el in ET.iterparse(fh, events=("end",)):
                    if el.tag == "{http://www.w3.org/2005/Atom}entry":
                        filas += parse_entry(el)
                        el.clear()
    return filas


def build() -> None:
    filas = []
    for z in ("licitaciones_2023.zip", "agregadas_2023.zip"):
        if (RAW / z).exists():
            f = leer_zip(RAW / z)
            for r in f:
                r["fuente"] = z.split("_")[0]
            filas += f
            print(z, len(filas), flush=True)
    d = pl.DataFrame(filas, infer_schema_length=None)
    d = d.sort("updated").unique(["id", "lote"], keep="last")
    d = d.with_columns(
        pl.col("nif_organo").map_elements(lambda s: (lambda m: m.group(1) + m.group(2) if m and m.group(2) != "000" else None)(RE_P.match(s or "")), return_dtype=pl.String).alias("cumun"),
        # Las personas físicas adjudicatarias no se publican: solo se usa el NIF para medir concentración.
    )
    d.write_parquet(SILVER / "placsp_2023.parquet")
    m = d.filter(pl.col("cumun").is_not_null() & pl.col("importe").is_not_null())
    conc = (m.filter(pl.col("nif_adjudicatario").is_not_null()).group_by("cumun", "nif_adjudicatario").agg(pl.col("importe").sum().alias("imp"))
            .with_columns((pl.col("imp") / pl.col("imp").sum().over("cumun")).alias("s"))
            .group_by("cumun").agg((pl.col("s") ** 2).sum().alias("hhi"), pl.col("s").max().alias("cuota_max"), pl.len().alias("adjudicatarios")))
    g = m.group_by("cumun").agg(
        pl.len().alias("lotes"), pl.col("importe").sum().alias("importe"),
        (100 * pl.col("importe").filter(pl.col("procedimiento") == "3").sum() / pl.col("importe").sum()).alias("pct_negociado_sin_pub"),
        (100 * (pl.col("licitadores") == 1).sum() / pl.col("licitadores").is_not_null().sum()).alias("pct_un_licitador"),
        pl.col("licitadores").mean().alias("licitadores_medios"),
    ).join(conc, on="cumun", how="left")
    pob = pl.read_parquet(SILVER / "conprel_panel.parquet").filter(pl.col("anio") == 2023).select("cumun", "poblacion_conprel")
    g = g.join(pob, on="cumun", how="left").with_columns((pl.col("importe") / pl.col("poblacion_conprel")).alias("importe_pc"))
    g.write_parquet(GOLD / "contratos_municipio_2023.parquet")
    (WEB / "contratos").mkdir(exist_ok=True)
    cols = ["lotes", "importe", "importe_pc", "pct_negociado_sin_pub", "pct_un_licitador", "licitadores_medios", "hhi", "cuota_max", "adjudicatarios"]
    (WEB / "contratos" / "municipio_2023.json").write_text(json.dumps({"ids": g["cumun"].to_list(), "cols": {k: [None if v is None or not math.isfinite(v) else round(float(v), 3 if k in ("hhi", "cuota_max") else 1) for v in g[k].to_list()] for k in cols}}, separators=(",", ":")))
    res = {
        "lotes_2023": d.height, "importe_2023": float(d["importe"].sum()),
        "por_tipo_organo": d.group_by("tipo_organo").agg(pl.len(), pl.col("importe").sum()).sort("importe", descending=True).to_dicts(),
        "por_procedimiento": d.group_by("procedimiento").agg(pl.len(), pl.col("importe").sum()).sort("importe", descending=True).to_dicts(),
        "municipios_con_contratos": g.height, "pct_lotes_un_licitador": float(100 * (d["licitadores"] == 1).sum() / d["licitadores"].is_not_null().sum()),
    }
    (WEB / "contratos" / "resumen.json").write_text(json.dumps(res, ensure_ascii=False, indent=1))
    print(json.dumps(res, ensure_ascii=False)[:1200])


if __name__ == "__main__":
    build()
