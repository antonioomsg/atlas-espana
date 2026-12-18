# ATLAS ESPAÑA · Observatorio Electoral, Socioeconómico y de Transparencia Pública

Aplicación web estática (GitHub Pages) para explorar y cruzar resultados electorales con indicadores
socioeconómicos oficiales, hasta el nivel de **sección censal** (~36.500 secciones).

**Web:** https://antonioomsg.github.io/atlas-espana/

## Estado por fases

| Fase | Estado | Contenido |
|---|---|---|
| 1 · Atlas electoral | ✅ | Generales 2023 por sección; mapa de 4 niveles; buscador; D'Hondt validado contra el reparto oficial |
| 2 · Atlas socioeconómico | ✅ | ADRH (renta, fuentes de ingreso, demografía) y Censo 2023 por sección: paro, cuenta propia/ajena, sector, ocupación, actividad, estudios |
| 3 · Prestaciones y empleo | 🟡 | Peso de pensiones, desempleo y otras prestaciones en la renta (sección); pensionistas (Censo); paro registrado SEPE por municipio 2014-2024; empleo público BEPSAP por provincia y administración. Pendiente: pensiones e IMV (solo por provincia, enlaces cambiantes) |
| — · Perfil social del voto | ✅ | Voto por sección 2019-2024 según trabajo, renta, estudios y edad (Censo 2023 + ADRH 2022), comparación por quintiles y regresión con efectos fijos de provincia; cambios 2019→2023 y 2023→2026 (provisional). Análisis ecológico: describe barrios, no personas |
| 4 · Transparencia presupuestaria | ✅ | CONPREL 2014-2023 (gasto y transferencias por origen); BDNS 2022-2024 (652.418 concesiones locales, concentración, tipo de beneficiario, sin nombres); PLACSP 2018-2024 (licitador único, negociado sin publicidad, concentración; filtro de errores de grabación). Límite: plataformas autonómicas de contratación excluidas |
| 5 · Histórico político | 🟡 | Plenos municipales 2015-2023 (concejales), mayorías absolutas y alternancias (estimación); Gobierno de España (BOE); gobiernos autonómicos (tabla verificada con el BOE) |
| 6 · Econometría | ✅ (v1) | Panel con efectos fijos: alineamiento con el Estado y con la CCAA, estudio de eventos de 2018, ciclo electoral con placebo, alternancia, reglado frente a discrecional, señales de revisión |
| 7 · Consolidación | 🟡 | Histórico de generales 2015-2023, municipales y europeas; simulador; exportación CSV; búsqueda por código postal (CartoCiudad); PCA; documentación. Pendiente: recintos de código postal (no son públicos) y comarcas (no hay delimitación oficial común) |

**KPI de transparencia** (página «Investigación econométrica» y resumen): prima de alineamiento con la CCAA y con el Estado (€/hab, IC 95 %), ciclo electoral con placebo y señales de revisión. No hay ningún índice que etiquete municipios o partidos como «clientelares».

## Arquitectura

```
INE (ADRH, cartografía) ─┐                      ┌─ public/data/*.json   (agregados columnares)
Interior (ZIP por mesa) ─┼─ Bronze → Silver → Gold ─┤
                         │  Python · Polars · GeoPandas · tippecanoe  └─ public/data/atlas.pmtiles (4 capas)
                         └─ GitHub Actions: pruebas, validación, build Vite y despliegue en Pages
Frontend: React + TypeScript + Vite + Tailwind + MapLibre GL + ECharts. Sin backend.
```

Las teselas solo contienen geometría, id y nombre. Los indicadores se unen en el navegador con
`feature-state`, de modo que añadir una elección o una variable no obliga a regenerar el mapa.
GitHub Pages admite peticiones HTTP Range, que es lo que necesita PMTiles.

## Actualizar los datos

```bash
uv venv --python 3.11 .venv && uv pip install -r requirements.txt   # una vez
brew install tippecanoe                                               # una vez

scripts/pipeline_ine.sh            # INE: descarga, Silver, Gold y validación
scripts/descargar_fase34.sh                 # Hacienda (CONPREL) y SEPE
.venv/bin/python -m pipelines.conprel && .venv/bin/python -m pipelines.sepe   # requiere brew install mdbtools
.venv/bin/python -m econometrics.panel && .venv/bin/python -m econometrics.modelos
```

**Ministerio del Interior.** `infoelectoral.interior.gob.es` tiene un control anti-bots de Cloudflare que
impide la descarga automática, y el proyecto no intenta saltárselo. Para añadir una elección:

1. Descarga el ZIP «por mesa» desde el [área de descargas](https://infoelectoral.interior.gob.es/es/elecciones-celebradas/area-de-descargas/)
   (p. ej. `02202307_MESA.zip`, generales de julio de 2023).
2. `scripts/ingesta_interior.sh ~/Downloads/02202307_MESA.zip`
3. `git add public/data && git commit -m "datos: generales 2023" && git push`. El despliegue es automático.

**Avance provisional de noviembre de 2026.** Mientras Interior no publique `02202611_MESA.zip`, la elección `02202611` sale de los
datos provisionales de Interior que recoge el [mapa de RTVE](https://www.rtve.es/noticias/20261130/resultados-elecciones-2026-mapa-calle/17321482.shtml),
guardados a mano en `data/bronze/rtve/` y procesados con `python -m pipelines.avance_2026` (ahí se explica qué se deduce y qué falta). Cuando salga el
fichero oficial, `scripts/ingesta_interior.sh` lo sustituye.

Cada lunes, el workflow `actualizar-ine.yml` comprueba si el INE ha publicado tablas nuevas y, si es así, regenera los datos.

## Pruebas

```bash
.venv/bin/python -m pytest -q tests      # parser de ancho fijo, D'Hondt
.venv/bin/python -m pipelines.calidad    # duplicados, rangos, denominadores, totales, integridad, escaños
npx vitest run                           # estadística y D'Hondt en el navegador
node scripts/smoke.mjs                   # prueba de humo en Chromium con capturas (requiere `npx vite preview`)
```

## Metodología y límites

Ver la sección «Metodología y fuentes» de la web y [docs/metodologia.md](docs/metodologia.md). Resumen:
análisis **territorial y agregado**. Las asociaciones ecológicas no permiten inferir el voto de personas ni de grupos profesionales.
No se construyen perfiles individuales y se suprime el desglose por candidatura en secciones con menos de 100 electores.

## Licencias

Código: MIT. Datos: © INE y Ministerio del Interior, reutilización conforme a la Ley 37/2007 citando la fuente.

## Automatización (GitHub Actions)

| Workflow | Cuándo | Qué hace |
|---|---|---|
| `deploy.yml` | Cada push a `main` | Tests (Python y TypeScript), validación de datasets (`pipelines.calidad`), build y publicación en Pages |
| `actualizar-ine.yml` | Lunes | Comprueba si el INE ha publicado versiones nuevas y, si las hay, regenera los datos y los publica |
| `actualizar-gasto-econometria.yml` | Día 15 de cada mes o manual | Descarga CONPREL y SEPE, ejecuta los pipelines y guarda un informe de errores como artefacto |

Interior (control anti-bots) y la tabla de gobiernos autonómicos (manual) se actualizan a mano, como se describe arriba.
