# ATLAS ESPAÑA · Dosier ejecutivo

**Observatorio Electoral, Socioeconómico y de Transparencia Pública** · https://antonioomsg.github.io/atlas-espana/

## Qué es
Plataforma abierta y reproducible que cruza los resultados electorales (por sección censal) con la estructura socioeconómica de cada territorio y con el reparto real del dinero público entre ayuntamientos. Usa solo datos oficiales (INE, Ministerio del Interior, Hacienda, SEPE, BDNS, Plataforma de Contratación, Registro Central de Personal), con código abierto y validación automática.

## Cifras de partida
- 36.462 secciones censales; 10 convocatorias (generales 2015-2023, municipales 2015-2023, europeas 2019-2024).
- El reparto de escaños calculado coincide con el oficial en las 52 circunscripciones de las cinco generales.
- Liquidaciones de unos 7.000 ayuntamientos al año (2014-2023), 652.418 subvenciones locales (2022-2024) y 164.951 lotes de contratación (2023).

## Hallazgos principales
1. **Prima de alineamiento autonómico (compatible con favoritismo, no lo prueba).** Los ayuntamientos gobernados por el mismo partido que su comunidad autónoma reciben de ella +12,0 €/hab en transferencias de capital (p < 0,001; media 47,8 €/hab) y +12,5 €/hab en transferencias corrientes (p = 0,001). En capital ocurre con comunidades de los dos grandes partidos: PP +11,0 (p = 0,079) y PSOE +12,2 (p = 0,013). En corrientes destaca el PSOE (+23,9, p < 0,001).
2. **El Estado, mucho menos.** La prima de alineamiento con el Gobierno de España (+2,45 €/hab) no resiste las pruebas de robustez (+1,25, p = 0,109) y queda en +1,02 €/hab (p = 0,066) al controlar por la comunidad. El estudio de eventos del cambio de Gobierno de 2018 no detecta efecto causal.
3. **Ciclo electoral.** La inversión municipal sube +47 €/hab en años de elecciones municipales, pero los años placebo también suben (+11): el ciclo no está limpiamente identificado. Coincide con políticas comunes como los remanentes y los fondos europeos.
4. **Señales de revisión.** 464 casos de transferencias de capital muy por encima de lo esperado (más de 3σ), con su valor observado, esperado y explicaciones alternativas. Son indicios para auditar, no acusaciones.
5. **Sociología del voto (asociaciones territoriales).** La participación sube del 62 % en las secciones más pobres al 78 % en las más ricas. Dentro de cada provincia, la renta se asocia al alza con el PP y a la baja con el PSOE. VOX está más ligado a la edad que a la renta, y SUMAR a la densidad urbana.

## Por qué es creíble
Misma metodología para todos los partidos. Se publican también los resultados que no confirman ninguna hipótesis. Cada cifra muestra su fuente, año, denominador e intervalo de confianza. No hay ningún índice que etiquete a personas o partidos. Todo es reproducible desde el repositorio.

## Límites
Gobierno municipal inferido solo con mayoría absoluta (no hay registro oficial de alcaldes). Tabla de gobiernos autonómicos elaborada a mano, pendiente de verificar fila a fila. Subvenciones solo desde 2022. Contratación sin las plataformas autonómicas. Las asociaciones territoriales no permiten inferir conductas individuales.

## Próximos pasos
Verificar la tabla autonómica contra los diarios oficiales; extender la contratación a 2018-2024; incorporar los gobiernos de las diputaciones; regresión discontinua en elecciones municipales ajustadas; panel de pensiones e IMV por provincia.
