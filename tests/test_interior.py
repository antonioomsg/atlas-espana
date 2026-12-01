"""Tests del parser de ancho fijo de Interior con registros sintéticos de formato."""
import polars as pl

from pipelines.interior import SPEC_09, SPEC_10, cusec, parse_fixed


def _line(spec, values):
    width = max(b for _, b in spec.values())
    buf = [" "] * width
    for k, v in values.items():
        a, b = spec[k]
        txt = str(v).rjust(b - a + 1, "0") if isinstance(v, int) else str(v).ljust(b - a + 1)
        buf[a - 1:b] = list(txt[: b - a + 1])
    return "".join(buf)


def test_parse_mesa_and_cusec():
    vals = dict(tipo="02", anio="2023", mes="07", vuelta="1", ccaa="12", prov="28", mun="079",
                dist="05", secc="0123", mesa="A", censo_ine=812, censo_escrutinio=815, censo_cere=0,
                votantes_cere=0, votantes_av1=200, votantes_av2=400, blancos=4, nulos=3, votos_candidaturas=600)
    df = cusec(parse_fixed([_line(SPEC_09, vals)], SPEC_09))
    row = df.row(0, named=True)
    assert row["cusec"] == "2807905123"
    assert row["censo_escrutinio"] == 815
    assert row["blancos"] + row["nulos"] + row["votos_candidaturas"] == 607


def test_parse_votos():
    vals = dict(tipo="02", anio="2023", mes="07", vuelta="1", ccaa="01", prov="04", mun="013",
                dist="01", secc="0001", mesa="U", cod_cand="000123", votos=57)
    df = parse_fixed([_line(SPEC_10, vals)], SPEC_10)
    assert df["cod_cand"][0] == "000123"
    assert df["votos"].dtype == pl.Int64 and df["votos"][0] == 57


def test_subtotales_cera_descartados(tmp_path, monkeypatch):
    import zipfile
    import pipelines.interior as it
    base = dict(tipo="02", anio="2023", mes="07", vuelta="1", dist="09", secc="0000", mesa="U",
                censo_ine=0, censo_escrutinio=100, censo_cere=0, votantes_cere=0, votantes_av1=0,
                votantes_av2=0, blancos=1, nulos=1, votos_candidaturas=10)
    l09 = [_line(SPEC_09, {**base, "ccaa": "01", "prov": "04", "mun": "999"}),
           _line(SPEC_09, {**base, "ccaa": "01", "prov": "99", "mun": "999"})]
    vb = dict(tipo="02", anio="2023", mes="07", vuelta="1", dist="09", secc="0000", mesa="U", cod_cand="000001", votos=10)
    l10 = [_line(SPEC_10, {**vb, "ccaa": "01", "prov": "04", "mun": "999"}), _line(SPEC_10, {**vb, "ccaa": "01", "prov": "99", "mun": "999"})]
    z = tmp_path / "02202307_MESA.zip"
    with zipfile.ZipFile(z, "w") as zf:
        zf.writestr("03022307.DAT", "02202307000001X".ljust(232))
        zf.writestr("09022307.DAT", "\n".join(l09))
        zf.writestr("10022307.DAT", "\n".join(l10))
    monkeypatch.setattr(it, "SILVER", tmp_path)
    out = it.build(z)
    assert pl.read_parquet(out["mesas"]).height == 1
    assert pl.read_parquet(out["votos_mesa"])["votos"].sum() == 10
