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


def parse_entry(e, anio: str = "2023") -> list[dict]:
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
    nombre_org = txt(party, "cac:Party/cac:PartyName/cbc:Name")
    ciudad = txt(party, "cac:Party/cac:PostalAddress/cbc:CityName")
    cp = txt(party, "cac:Party/cac:PostalAddress/cbc:PostalZone")
    proc = txt(cfs, "cac:TenderingProcess/cbc:ProcedureCode")
    tipo_contrato = txt(cfs, "cac:ProcurementProject/cbc:TypeCode")
    estado = txt(cfs, "cbcx:ContractFolderStatusCode")
    actualizado = txt(e, "a:updated") or ""
    out = []
    for tr in cfs.findall("cac:TenderResult", NS):
        fecha = txt(tr, "cbc:AwardDate")
        aprox = False
        if not fecha and estado in ("ADJ", "RES"):
            # Las plataformas autonómicas agregadas no informan de la fecha de adjudicación:
            # se aproxima con la última actualización del expediente adjudicado o resuelto.
            fecha, aprox = actualizado[:10], True
        if not fecha or not fecha.startswith(anio):
            continue
        out.append({
            "id": txt(e, "a:id"), "updated": txt(e, "a:updated"), "lote": txt(tr, "cac:AwardedTenderedProject/cbc:ProcurementProjectLotID") or "0",
            "nif_organo": nif, "tipo_organo": tipo_org, "nombre_organo": nombre_org, "ciudad_organo": ciudad, "cp_organo": cp, "procedimiento": proc, "tipo_contrato": tipo_contrato, "fecha": fecha,
            "importe": (lambda v: v if v and v > 0 else None)(num(txt(tr, "cac:AwardedTenderedProject/cac:LegalMonetaryTotal/cbc:TaxExclusiveAmount"))),
            "fecha_aproximada": aprox,
            "licitadores": num(txt(tr, "cbc:ReceivedTenderQuantity")),
            "nif_adjudicatario": (txt(tr, "cac:WinningParty/cac:PartyIdentification/cbc:ID") or "").upper() or None,
        })
    return out


def leer_zip(path, anio: str = "2023") -> list[dict]:
    filas = []
    with zipfile.ZipFile(path) as zf:
        for n in sorted(x for x in zf.namelist() if x.endswith(".atom")):
            with zf.open(n) as fh:
                for _, el in ET.iterparse(fh, events=("end",)):
                    if el.tag == "{http://www.w3.org/2005/Atom}entry":
                        filas += parse_entry(el, anio)
                        el.clear()
    return filas


def build(desde_silver: bool = False, anio: int = 2023) -> None:
    if desde_silver:
        return agregar(pl.read_parquet(SILVER / f"placsp_{anio}.parquet"), anio)
    filas = []
    for z in (f"licitaciones_{anio}.zip", f"agregadas_{anio}.zip"):
        if (RAW / z).exists():
            f = leer_zip(RAW / z, str(anio))
            for r in f:
                r["fuente"] = z.split("_")[0]
            filas += f
            print(z, len(filas), flush=True)
    d = pl.DataFrame(filas, infer_schema_length=None)
    d = d.sort("updated").unique(["id", "lote"], keep="last")
    d.write_parquet(SILVER / f"placsp_{anio}.parquet")
    agregar(d, anio)


def asignar_municipio(d: pl.DataFrame) -> pl.DataFrame:
    """Municipio del ayuntamiento contratante. Los 3 dígitos del NIF (P + prov + 3 dígitos) NO son el código
    INE del municipio en todos los casos (p. ej. València). Por eso: provincia = NIF; municipio = nombre del
    órgano («Ayuntamiento de X») o, si no, ciudad de su dirección, buscado dentro de esa provincia."""
    from pipelines.bdns import norm
    geo = json.loads((WEB / "geo_meta.json").read_text())
    idx: dict[tuple[str, str], str] = {}
    for k, v in geo["municipios"].items():
        idx.setdefault((k[:2], norm(v)), k)
        for parte in re.split(r"[/]", v):  # nombres bilingües «Alacant/Alicante»
            idx.setdefault((k[:2], norm(parte)), k)
    pat = re.compile(r"(?:AYUNTAMIENTO|AJUNTAMENT|CONCELLO|UDALA|AYTO\.?)\s+(?:DE\s+|DEL\s+|D'|D’)?(.+)$", re.I)
    excluir = re.compile(r"MANCOMUNIDAD|PATRONATO|ENTIDAD LOCAL MENOR|CONSORCIO|ORGANISMO AUT|FUNDACI|SOCIEDAD|EMPRESA", re.I)

    def resolver(r: dict) -> str | None:
        m = RE_P.match(r["nif_organo"] or "")
        if not m or r["tipo_organo"] != "3":
            return None
        prov = m.group(1)
        nombre = (r["nombre_organo"] or "").strip()
        if excluir.search(nombre):
            return None  # organismos, empresas municipales, mancomunidades…: no son el ayuntamiento
        mm = pat.search(nombre)
        if not mm:
            return None
        c = idx.get((prov, norm(mm.group(1))))
        return c or idx.get((prov, norm(r["ciudad_organo"] or "")))

    d = d.with_columns(pl.struct("nif_organo", "tipo_organo", "nombre_organo", "ciudad_organo").map_elements(resolver, return_dtype=pl.String).alias("cumun"))
    nif_ine = d["nif_organo"].map_elements(lambda s: (lambda m: m.group(1) + m.group(2) if m else None)(RE_P.match(s or "")), return_dtype=pl.String)
    ok = d.filter(pl.col("cumun").is_not_null())
    coinc = (ok["cumun"] == nif_ine.filter(d["cumun"].is_not_null())).mean() if ok.height else 0.0
    print(f"Ayuntamientos asignados por nombre: {ok.height} lotes; coincidencia NIF-código INE: {coinc:.1%}")
    return d


IMPORTE_MAX = 10e9


def agregar(todo: pl.DataFrame, anio: int = 2023) -> None:
    # Las plataformas autonómicas agregadas NO se incorporan a los indicadores: no informan de la fecha de
    # adjudicación (la aproximación por fecha de actualización arrastra expedientes antiguos y daría unos
    # 162.000 M€ «en 2023», un orden de magnitud imposible) ni de un NIF de órgano utilizable.
    # Errores de grabación: ningún lote real supera los 10.000 M€ (los mayores de 2020-2024 rondan los
    # 500-1.700 M€). En 2020 un ayuntamiento registró 251.520 M€ en un lote, cinco veces el total anual.
    # Se anula el importe de esos lotes (el lote sigue contando) y se informa de cuántos son.
    todo = todo.with_columns(pl.when(pl.col("importe") > IMPORTE_MAX).then(None).otherwise(pl.col("importe")).alias("importe"))
    d = asignar_municipio(todo.filter(pl.col("fuente") == "licitaciones"))
    excluidas = todo.filter(pl.col("fuente") != "licitaciones")
    m = d.filter(pl.col("cumun").is_not_null())
    conc = (m.filter(pl.col("nif_adjudicatario").is_not_null()).group_by("cumun", "nif_adjudicatario").agg(pl.col("importe").sum().alias("imp"))
            .with_columns((pl.col("imp") / pl.col("imp").sum().over("cumun")).alias("s"))
            .group_by("cumun").agg((pl.col("s") ** 2).sum().alias("hhi"), pl.col("s").max().alias("cuota_max"), pl.len().alias("adjudicatarios")))
    g = m.group_by("cumun").agg(
        pl.len().alias("lotes"), pl.col("importe").sum().alias("importe"),
        (100 * pl.col("importe").filter(pl.col("procedimiento") == "3").sum() / pl.col("importe").sum()).alias("pct_negociado_sin_pub"),
        # Sin derivados de acuerdo marco (código 7), donde un único licitador es lo normal, ni lotes con 0 ofertas.
        (100 * ((pl.col("licitadores") == 1) & (pl.col("procedimiento") != "7")).sum()
         / ((pl.col("licitadores") >= 1) & (pl.col("procedimiento") != "7")).sum()).alias("pct_un_licitador"),
        pl.col("licitadores").filter((pl.col("licitadores") >= 1) & (pl.col("procedimiento") != "7")).mean().alias("licitadores_medios"),
    ).join(conc, on="cumun", how="left")
    pob = pl.read_parquet(SILVER / "conprel_panel.parquet").filter(pl.col("anio") == min(anio, 2023)).select("cumun", "poblacion_conprel")
    g = g.join(pob, on="cumun", how="left").with_columns((pl.col("importe") / pl.col("poblacion_conprel")).alias("importe_pc"))
    g.write_parquet(GOLD / f"contratos_municipio_{anio}.parquet")
    (WEB / "contratos").mkdir(exist_ok=True)
    cols = ["lotes", "importe", "importe_pc", "pct_negociado_sin_pub", "pct_un_licitador", "licitadores_medios", "hhi", "cuota_max", "adjudicatarios"]
    (WEB / "contratos" / f"municipio_{anio}.json").write_text(json.dumps({"ids": g["cumun"].to_list(), "cols": {k: [None if v is None or not math.isfinite(v) else round(float(v), 3 if k in ("hhi", "cuota_max") else 1) for v in g[k].to_list()] for k in cols}}, separators=(",", ":")))
    res = {
        "anio": anio, "lotes_2023": d.height, "importe_2023": float(d["importe"].sum()),
        "por_tipo_organo": d.group_by("tipo_organo").agg(pl.len(), pl.col("importe").sum()).sort("importe", descending=True).to_dicts(),
        "por_procedimiento": d.group_by("procedimiento").agg(pl.len(), pl.col("importe").sum()).sort("importe", descending=True).to_dicts(),
        "municipios_con_contratos": g.height,
        "pct_lotes_un_licitador": float(100 * ((d["licitadores"] == 1) & (d["procedimiento"] != "7")).sum() / ((d["licitadores"] >= 1) & (d["procedimiento"] != "7")).sum()),
        "agregadas_excluidas_lotes": excluidas.height,
        "nota": "Solo PLACSP con fecha de adjudicación en 2023. Las plataformas autonómicas agregadas (Cataluña, País Vasco, Andalucía, Madrid CCAA, Galicia, Navarra…) se excluyen por falta de fecha de adjudicación y de NIF del órgano fiables: sus municipios quedan infrarrepresentados.",
    }
    (WEB / "contratos" / f"resumen_{anio}.json").write_text(json.dumps(res, ensure_ascii=False, indent=1))
    if anio == 2023:
        (WEB / "contratos" / "resumen.json").write_text(json.dumps(res, ensure_ascii=False, indent=1))
    # Serie anual (años procesados)
    serie_p = WEB / "contratos" / "serie.json"
    serie = json.loads(serie_p.read_text()) if serie_p.exists() else {}
    serie[str(anio)] = {"lotes": res["lotes_2023"], "importe": res["importe_2023"], "pct_un_licitador": res["pct_lotes_un_licitador"],
                        "pct_negociado_sin_pub": float(100 * d.filter(pl.col("procedimiento") == "3")["importe"].sum() / d["importe"].sum())}
    serie_p.write_text(json.dumps(dict(sorted(serie.items())), indent=1))
    print(json.dumps(res, ensure_ascii=False)[:1200])


if __name__ == "__main__":
    import sys
    anios = [int(a) for a in sys.argv[1:] if a.isdigit()] or [2023]
    for a in anios:
        build(desde_silver="--silver" in sys.argv, anio=a)
