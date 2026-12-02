"""dim_partido · familia normalizada de cada candidatura.

Solo se unifican (1) variantes ortográficas de las mismas siglas (P.P. = PP, EHBildu = EH Bildu,
C's = Cs) y (2) federaciones o marcas territoriales del MISMO partido (PSOE-A, PSC, PSdeG, PSE-EE,
PSN… → PSOE; PP con sufijo territorial → PP). No se unen partidos distintos ni sucesores
(CiU ≠ PDeCAT ≠ Junts; Podemos ≠ SUMAR): eso sería inventar continuidades.
"""
from __future__ import annotations

import re

REGLAS: list[tuple[str, str]] = [
    (r"^PP($|[-\s].*)|^PARTIDO POPULAR", "PP"),
    (r"^PSOE|^PSC($|[-\s])|^PSDEG|^PSE[-\s]?EE|^PSN[-\s]|^PSIB|^PSPV|^PSE$|^PSC-CP|^PSOE-", "PSOE"),
    (r"^VOX$", "VOX"),
    (r"^CS$|^C'S$|^CIUDADANOS", "Cs"),
    (r"^EH\s?BILDU", "EH Bildu"),
    (r"^EAJ-PN|^EAJ/PNV|^PNV", "EAJ-PNV"),
    (r"^JXCAT|^JUNTS|^JX CAT", "JUNTS"),
    (r"^BNG$|^B\.N\.G\.$", "BNG"),
    (r"^ERC", "ERC"),
    (r"^CUP", "CUP"),
    (r"^SUMAR$", "SUMAR"),
    (r"^UPN$|^U\.P\.N\.$", "UPN"),
    (r"^CCA$|^CC$|^CCA-|^CC-", "CCa"),
    (r"^PACMA$", "PACMA"),
    (r"^PRC$", "PRC"),
]


def limpiar(s: str) -> str:
    s = (s or "").upper().replace(".", "").strip()
    return re.sub(r"\s+", " ", s)


def familia(siglas: str) -> str:
    l = limpiar(siglas)
    for pat, fam in REGLAS:
        if re.search(pat, l):
            return fam
    return (siglas or "").strip()
