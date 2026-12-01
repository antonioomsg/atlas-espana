# Metodología

## Modelo de datos (Silver/Gold)

| Conjunto | Fichero | Clave |
|---|---|---|
| dim_seccion_censal | data/silver/dim_seccion_censal.parquet | CUSEC (INE, 10 dígitos) |
| dim_geografia (jerarquía) | public/data/geo_meta.json | CCA → CPRO → CUMUN → CUSEC |
| dim_eleccion | public/data/catalogo.json | id `TTYYYYMM` (tipo Interior + año + mes) |
| dim_partido | public/data/elecciones/<id>/meta.json | código de acumulación nacional |
| fact_resultados_electorales | data/silver/interior_<id>_{mesas,votos_mesa}.parquet → Gold por nivel | (eleccion, cusec, mesa, candidatura) |
| fact_renta / fact_demografia | data/silver/adrh_long.parquet → socio_<nivel> | (nivel, código, indicador, año) |

`fact_empleo`, `fact_educacion`, `dim_ocupacion`, `dim_sector_economico`, `dim_codigo_postal`,
`bridge_codigo_postal_seccion` y `bridge_secciones_historicas` están previstos para las fases 2 y 3
(Censo 2021, CartoCiudad y tabla puente de seccionados por intersección de áreas, marcada como estimación).

## Decisiones

* **ADRH 2022 con el seccionado de 2023.** Casan 36.378 de 36.462 secciones de la cartografía de 01/01/2023. Las 84 restantes no tienen dato del INE.
* **Denominadores.** Véase el docstring de `pipelines/gold_socio.py`.
* **CERA.** Solo a nivel provincial y superior.
* **D'Hondt.** LOREG art. 163, barrera del 3 % sobre votos válidos; empates a favor de la candidatura con más votos.
* **Validación.** `pipelines/calidad.py` compara los escaños calculados con la proclamación oficial de 2023.
