# Diccionario de datos

## Ficheros web (`public/data`)
| Fichero | Clave | Contenido |
|---|---|---|
| `atlas.pmtiles` | `id` | Capas `ccaa`, `provincia`, `municipio`, `seccion` (geometría + nombre) |
| `socio_<nivel>.json` | id INE | ADRH: `renta_neta_persona`, `renta_neta_hogar`, `renta_bruta_*`, `renta_uc_media`, `renta_uc_mediana`, `fi_*` (fuentes de ingreso, % renta bruta), `poblacion`, `densidad`, `edad_media`, `pct_menor18`, `pct_65mas`, `pct_espanola`, `tam_hogar`, `pct_unipersonal` |
| `censo_<nivel>.json` | id INE | Censo 2023: `tasa_paro`, `tasa_empleo`, `pct_parados`, `pct_cuenta_propia`, `pct_cuenta_ajena`, `pct_agricultura`, `pct_industria`, `pct_construccion`, `pct_servicios`, `pct_ocup_alta/media/elemental`, `pct_pensionistas`, `pct_estudiantes`, `pct_otra_inactividad`, `pct_est_superior`, `pct_est_primaria`, `ocupados`, `pob16` |
| `elecciones/<eid>/<nivel>.json` | id INE | `censo`, `votantes`, `validos`, `blancos`, `nulos`, votos por candidatura (código de acumulación nacional) y `OTROS` |
| `elecciones/<eid>/meta.json` | — | candidaturas (siglas, nombre, votos oficiales, escaños o concejales), totales con y sin CERA |
| `elecciones/<eid>/simulador.json` | provincia | escaños por circunscripción, votos por candidatura, reparto oficial y calculado |
| `politica/plenos_<eid>.json` | municipio | concejales, primera candidatura, mayoría absoluta (0/1) |
| `catalogo.json`, `geo_meta.json`, `buscador.json`, `centroides.json` | — | catálogo de elecciones, jerarquía territorial, índice de búsqueda y centroides (km, ETRS89 UTM30) |

Identificadores: `eid` = tipo Interior (02 Congreso, 04 municipales, 07 europeas) + año + mes. Niveles: `nacional`, `ccaa` (código INE), `provincia` (2), `municipio` (5), `seccion` (10).

## Tablas Silver/Gold (`data/`, no publicadas)
`dim_seccion_censal`, `adrh_long`, `censo_secciones_long`, `interior_<eid>_{candidaturas,mesas,votos_mesa,municipio_cand,superior_cand}`, `elec_<eid>_<nivel>`, `plenos_<eid>`, `dim_gobierno_municipal_inferido`.
