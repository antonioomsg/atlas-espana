# Metodología

## Principios
1. Solo datos oficiales. Nada se rellena con datos sintéticos ni inventados.
2. Cada cifra se etiqueta como **observada** (dato directo de la fuente), **agregada** (suma exacta de observados), **estimada** (inferida con supuestos explícitos) o **no disponible**.
3. Análisis exclusivamente **territorial y agregado**. No se infiere el voto de personas ni de colectivos (falacia ecológica).
4. La misma metodología se aplica a todos los partidos y administraciones. Se publican también los resultados que no confirman ninguna hipótesis.

## Electoral
* Mesas → sección: el código INE de sección se construye como provincia(2) + municipio(3) + distrito(2) + sección(3). Es un dato agregado exacto.
* % de voto sobre votos válidos (candidaturas + blancos). Participación = votantes / censo de escrutinio de residentes.
* CERA: solo cuenta en provincia y niveles superiores.
* Escaños: D'Hondt por provincia con barrera del 3 % (LOREG art. 163); validado contra el reparto oficial.
* Se suprime el desglose por candidatura en secciones con menos de 100 electores.

## Socioeconómico
* ADRH (ingresos de 2022 sobre el seccionado de 2023). Agregación por el denominador correcto: población, hogares o renta bruta total. Las medianas no se agregan.
* Censo 2023: se guardan recuentos y los porcentajes se calculan en cada nivel sumando recuentos. Las celdas suprimidas por secreto estadístico quedan nulas.

## Partidos (`pipelines/partidos.py`)
Familia normalizada: solo se unen variantes de escritura (P.P. = PP) y federaciones del mismo partido (PSC, PSdeG… = PSOE). No se unen partidos distintos ni sucesores (CiU ≠ Junts; Podemos ≠ SUMAR).

## Gobiernos municipales (estimación)
Interior no publica investiduras. La alcaldía se atribuye **solo** cuando una candidatura tiene mayoría absoluta de concejales; si no, queda como «no determinable». Las alternancias se calculan solo entre municipios con mayoría absoluta en ambas legislaturas.

## Estadística
Pearson (ponderado o no) con IC de Fisher, Spearman, MCO y MCP multivariante con errores típicos e IC del 95 %, deciles ponderados, matriz de correlaciones e I de Moran (k = 8 vecinos). Comparación dentro de cada provincia para separar el efecto territorial.
Jerarquía de evidencia que muestra la web: correlación < asociación condicionada < estimación causal bajo supuestos < anomalía estadística < evidencia documental < prueba acreditada. **Ninguna página de ATLAS presenta una anomalía como prueba de irregularidad.**
