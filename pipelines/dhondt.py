"""Reparto de escaños al Congreso (LOREG arts. 162-163).

* Circunscripción = provincia; Ceuta y Melilla eligen 1 diputado (mayoría simple,
  que es lo que produce D'Hondt con un escaño).
* Barrera: 3 % de los votos válidos de la circunscripción (candidaturas + blancos).
* Empates en cocientes: se resuelven a favor de la candidatura con más votos totales.
"""
from __future__ import annotations

# Real Decreto 400/2023, de 29 de mayo (convocatoria 23-J): diputados por provincia (código INE).
ESCANOS_2023 = {
    "01": 4, "02": 4, "03": 12, "04": 6, "05": 3, "06": 5, "07": 8, "08": 32, "09": 4, "10": 4,
    "11": 9, "12": 5, "13": 5, "14": 6, "15": 8, "16": 3, "17": 6, "18": 7, "19": 3, "20": 6,
    "21": 5, "22": 3, "23": 5, "24": 4, "25": 4, "26": 4, "27": 4, "28": 37, "29": 11, "30": 10,
    "31": 5, "32": 4, "33": 7, "34": 3, "35": 8, "36": 7, "37": 4, "38": 7, "39": 5, "40": 3,
    "41": 12, "42": 2, "43": 6, "44": 3, "45": 6, "46": 16, "47": 5, "48": 8, "49": 3, "50": 7,
    "51": 1, "52": 1,
}
assert sum(ESCANOS_2023.values()) == 350


def dhondt(votos: dict[str, int], escanos: int, blancos: int = 0, umbral: float = 0.03) -> dict[str, int]:
    validos = sum(votos.values()) + blancos
    elegibles = {p: v for p, v in votos.items() if v > 0 and v >= umbral * validos}
    cocientes = sorted(
        ((v / d, v, p) for p, v in elegibles.items() for d in range(1, escanos + 1)),
        key=lambda t: (t[0], t[1]), reverse=True,
    )
    res = {p: 0 for p in votos}
    for _, _, p in cocientes[:escanos]:
        res[p] += 1
    return res
