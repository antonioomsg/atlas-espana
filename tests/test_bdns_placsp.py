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
