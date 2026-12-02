# ATLAS ESPAÑA · Observatorio Electoral, Socioeconómico y de Transparencia Pública

Aplicación web estática (GitHub Pages) para explorar y cruzar resultados electorales con indicadores
socioeconómicos oficiales, hasta el nivel de **sección censal** (~36.500 secciones).

**Web:** https://antonioomsg.github.io/atlas-espana/

## Qué incluye (versión 1)

| Módulo | Estado |
|---|---|
| Mapa coroplético por CCAA → provincia → municipio → sección (PMTiles, carga por zoom) | ✅ |
| Buscador de municipios, provincias y CCAA · comparación de dos mapas sincronizados · ficha territorial | ✅ |
| Renta (media, mediana, por hogar, por unidad de consumo), fuentes de ingreso, demografía, hogares, densidad (INE ADRH 2022) | ✅ |
| Resultados por mesa → sección (Interior), participación, todas las candidaturas | ✅ pipeline listo · requiere descarga manual del ZIP |
| Correlaciones de Pearson y Spearman, IC 95 %, MCO/MCP multivariante, deciles, matriz, I de Moran | ✅ |
| Simulador D'Hondt (barrera del 3 %, Ceuta y Melilla) validado contra el resultado oficial | ✅ (con datos de Interior) |
| Ocupación/CNAE/situación profesional (Censo 2021), códigos postales (CartoCiudad), histórico 2015-2019 | Fase 2-3 |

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
```

**Ministerio del Interior.** `infoelectoral.interior.gob.es` tiene un control anti-bots de Cloudflare que
impide la descarga automática, y el proyecto no intenta saltárselo. Para añadir una elección:

1. Descarga el ZIP «por mesa» desde el [área de descargas](https://infoelectoral.interior.gob.es/es/elecciones-celebradas/area-de-descargas/)
   (p. ej. `02202307_MESA.zip`, generales de julio de 2023).
2. `scripts/ingesta_interior.sh ~/Downloads/02202307_MESA.zip`
3. `git add public/data && git commit -m "datos: generales 2023" && git push`. El despliegue es automático.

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
