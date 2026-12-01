from pipelines.dhondt import ESCANOS_2023, dhondt


def test_total_350():
    assert sum(ESCANOS_2023.values()) == 350


def test_dhondt_clasico():
    # Ejemplo de la Wikipedia (7 escaños): A 340k, B 280k, C 160k, D 60k, E 15k
    r = dhondt({"A": 340000, "B": 280000, "C": 160000, "D": 60000, "E": 15000}, 7)
    assert r == {"A": 3, "B": 3, "C": 1, "D": 0, "E": 0}


def test_umbral_3pct():
    # D supera D'Hondt puro pero no el 3 % de válidos → 0 escaños
    r = dhondt({"A": 1000, "B": 1000, "D": 30}, 3, blancos=1000)
    assert r["D"] == 0


def test_un_escano_mayoria():
    assert dhondt({"A": 10, "B": 11}, 1) == {"A": 0, "B": 1}
