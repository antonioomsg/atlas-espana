# Fuentes de datos

Todas las fuentes son oficiales y públicas. Cada indicador de la web muestra su fuente, año y denominador.

| Fuente | Contenido usado | Granularidad | Años | Acceso | Licencia |
|---|---|---|---|---|---|
| Ministerio del Interior · Infoelectoral | Resultados por mesa (ficheros 03, 06, 08, 09, 10): Congreso, municipales, europeas | Mesa → sección censal | Generales 2015, 2016, 2019-A, 2019-N, 2023 · Municipales 2015, 2019, 2023 · Europeas 2019, 2024 | **Manual**: el servidor tiene un control anti-bots (Cloudflare). ZIP `TTYYYYMM_MESA.zip` → `scripts/ingesta_interior.sh` | Reutilización Ley 37/2007, citando la fuente |
| INE · Atlas de Distribución de Renta de los Hogares | Tablas nacionales 30824 (renta), 30832 (demografía), 30825 (fuentes de ingreso) | Sección censal | 2015-2024 (web: ingresos 2022) | Automático: `jaxiT3/files/t/es/csv_bdsc/<id>.csv` | Aviso legal INE |
| INE · Censo de Población (operación 463) | Situación profesional, rama de actividad, ocupación, relación con la actividad, nivel de estudios | Sección censal | 2021-2024 (web: 2023) | Automático: API `wstempus/js/ES/TABLAS_OPERACION/463` + CSV por tabla | Aviso legal INE |
| INE · Cartografía de secciones censales | Seccionado a 01/01/2023 (ETRS89 UTM30) | Sección censal | 2023 | Automático: `prodyser/cartografia/seccionado_2023.zip` | Aviso legal INE |

## Validaciones contra datos oficiales

* Escaños del Congreso: el D'Hondt calculado coincide con el fichero oficial 08 en las 52 circunscripciones de las cinco generales.
* Totales nacionales 2023: censo 37.469.458 (con CERA), votantes 24.952.653, reparto 137/121/33/31/7/7/6/5/1/1/1.
* Censo 2023: 19,9 millones de ocupados; tasa de paro del 12,3 %.

## Inconsistencias de origen conocidas

* Entre los ficheros 08/10 y el 09 de Interior hay pequeñas diferencias de votos: 175 votos en 2023; 43.292 en 2015, porque el CERA usa códigos de candidatura que no figuran en el fichero 03. Los totales por candidatura salen del fichero oficial 08.
* Las filas con provincia «99» son subtotales del CERA por CCAA y para toda España, y se descartan para no contar el voto tres veces.
* Interior y el INE numeran las CCAA de forma distinta. La CCAA se asigna por provincia, que usa el código INE en ambas fuentes.

## Fuentes en auditoría (fases 3-4)

Seguridad Social, SEPE, Hacienda (CONPREL), BDNS, Plataforma de Contratación y Boletín Estadístico del Personal de las AAPP: ver `docs/auditoria_fuentes.md` cuando se incorporen.

## Fases 3-4-6 (incorporadas)

| Fuente | Contenido | Granularidad | Años | Acceso |
|---|---|---|---|---|
| Hacienda · CONPREL | Liquidaciones consolidadas de los ayuntamientos (tabla `tb_economica_cons`): capítulos de gasto e ingreso y transferencias recibidas por origen (arts. 42/45/46/49 y 72/75/76/79) | Municipio | 2014-2023 | Automático (ZIP Access, se lee con `mdbtools`) |
| SEPE | Paro registrado mensual por municipio | Municipio | 2014-2024 | Automático (CSV de datos abiertos) |
| BOE (tabla manual) | Gobierno de España por periodos | Nacional | 2011-hoy | `data/manual/gobierno_nacional.csv` |

Auditadas y pendientes: afiliación por municipio (Seguridad Social; la licencia indica «todos los derechos reservados»), pensiones e IMV (solo por provincia), BDNS (solo desde 2022), PLACSP (sin código INE), BEPSAP (empleo público por CCAA y provincia) y alcaldes (no hay fuente nacional oficial; Cataluña sí la tiene).
