from pipelines.bdns import norm, tipo_benef
from pipelines.placsp import RE_P


def test_tipo_beneficiario_por_nif():
    assert tipo_benef("***7089** NOMBRE OCULTO") == "persona_fisica"
    assert tipo_benef("B12345678 EMPRESA SL") == "sociedad"
    assert tipo_benef("G11536687 ASOCIACION") == "asociacion_fundacion_otras"
    assert tipo_benef("P2807900B AYUNTAMIENTO") == "ente_publico"


def test_normalizacion_nombres_municipio():
    assert norm("Coruña, A") == norm("A CORUÑA")
    assert norm("Palmas de Gran Canaria, Las") == norm("LAS PALMAS DE GRAN CANARIA")


def test_nif_ayuntamiento_a_ine():
    m = RE_P.match("P2807900B")
    assert m and m.group(1) + m.group(2) == "28079"
    assert RE_P.match("P2800000J").group(2) == "000"   # diputación / entidad supramunicipal
    assert RE_P.match("B12345678") is None


def test_nif_no_es_codigo_ine():
    """Los 3 dígitos del NIF de un ayuntamiento no siempre son su código INE (València: NIF P46252…, INE 46250)."""
    import polars as pl
    from pipelines import placsp
    d = pl.DataFrame({"nif_organo": ["P4625200E"], "tipo_organo": ["3"], "nombre_organo": ["Junta de Gobierno Local del Ayuntamiento de València"], "ciudad_organo": ["València"]})
    assert placsp.asignar_municipio(d)["cumun"][0] == "46250"
