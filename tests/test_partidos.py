from pipelines.partidos import familia


def test_variantes_mismo_partido():
    assert familia("P.P.") == familia("PP") == "PP"
    assert familia("P.S.O.E.-A") == familia("PSC-CP") == familia("PSdeG-PSOE") == "PSOE"
    assert familia("C's") == familia("Cs") == "Cs"
    assert familia("EHBildu") == familia("EH Bildu") == "EH Bildu"


def test_no_une_partidos_distintos():
    assert familia("CiU") != familia("JUNTS")
    assert familia("PODEMOS") != familia("SUMAR")
    assert familia("PP") != familia("PSOE")
