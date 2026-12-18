import { useAtlas } from '../estado'

const FUENTES = [
  ['Ministerio del Interior · Infoelectoral', 'Resultados por mesa electoral (ficheros de ancho fijo 03, 09 y 10). Congreso de los Diputados.', 'https://infoelectoral.interior.gob.es/', 'Reutilización libre citando la fuente (Ley 37/2007)'],
  ['RTVE · mapa de resultados del 29-N (datos del Ministerio del Interior)', 'Solo generales de noviembre de 2026: votos provisionales por municipio y sección, recogidos por RTVE. Se sustituirán por el fichero oficial por mesa.', 'https://www.rtve.es/noticias/20261130/resultados-elecciones-2026-mapa-calle/17321482.shtml', 'Datos de Interior; recopilación de RTVE, citada como fuente'],
  ['INE · Atlas de Distribución de Renta de los Hogares', 'Tablas 30824 (renta), 30832 (demografía) y 30825 (fuentes de ingreso). Sección censal, ingresos de 2022.', 'https://www.ine.es/dynt3/inebase/es/index.htm?padre=7132', 'Aviso legal del INE: reutilización citando la fuente'],
  ['INE · Censo de Población (operación 463)', 'Situación profesional, rama de actividad, ocupación, relación con la actividad y nivel de estudios por sección censal (2021-2024; la web usa 2023). Tablas provinciales y la nacional 70004.', 'https://www.ine.es/dyngs/INEbase/es/operacion.htm?c=Estadistica_C&cid=1254736177092&menu=ultiDatos&idp=1254735572981', 'Aviso legal del INE'],
  ['Ministerio de Hacienda · CONPREL', 'Liquidaciones de presupuestos de los ayuntamientos 2014-2023 (tabla consolidada; obligaciones y derechos reconocidos), por capítulos y artículos de origen de las transferencias.', 'https://serviciostelematicosext.hacienda.gob.es/SGFAL/CONPREL', 'Información pública del Ministerio de Hacienda'],
  ['SEPE · Paro registrado por municipio', 'Media anual de los datos mensuales, 2014-2024; «<5» suprimido.', 'https://sede.sepe.gob.es/es/portaltrabaja/resources/sede/datos_abiertos/', 'Datos abiertos del SEPE'],
  ['BDNS · Base de Datos Nacional de Subvenciones', 'Concesiones de entidades locales 2022-2024 (API pública). Sin nombres de beneficiarios: el tipo se saca de la letra del NIF y la concentración se calcula sobre personas jurídicas.', 'https://www.infosubvenciones.es/', 'Aviso legal de la BDNS (protección de datos de personas físicas)'],
  ['Plataforma de Contratación del Sector Público', 'Adjudicaciones de 2023 (PLACSP más plataformas autonómicas agregadas), sin contratos menores. Municipio deducido del NIF del órgano.', 'https://contrataciondelsectorpublico.gob.es/', 'Ley 37/2007 · aviso legal de Hacienda'],
  ['Boletín Estadístico del Personal de las AAPP', 'Efectivos del sector público en enero de 2023 por provincia, administración y tipo de personal.', 'https://digital.gob.es/funcion-publica/dgfp/registro-central-personal/boletin.html', 'Portal ministerial'],
  ['CartoCiudad (IGN/CNIG) · geocodificador', 'Búsqueda por código postal: devuelve un punto representativo (los recintos de los CP no son públicos).', 'https://www.cartociudad.es/', 'CC BY 4.0 (IGN)'],
  ['Gobiernos autonómicos (tabla verificada con el BOE)', 'Partido de la presidencia en las legislaturas completas 2016-2018 y 2020-2022, verificada fila a fila contra los Reales Decretos de nombramiento del BOE (referencias en data/manual/gobiernos_autonomicos.csv).', 'https://www.boe.es/', 'Diarios oficiales'],
  ['Gobierno de España (tabla manual)', 'Presidente y partido por periodo, con referencias del BOE.', 'https://www.boe.es/', 'BOE'],
  ['INE · Cartografía de secciones censales', 'Seccionado a 01/01/2023, ETRS89 UTM 30N, generalizado a teselas vectoriales PMTiles.', 'https://www.ine.es/ss/Satellite?L=es_ES&c=Page&cid=1259952026632&p=1259952026632&pagename=ProductosYServicios%2FPYSLayout', 'Aviso legal del INE'],
]

export function Metodologia() {
  const { catalogo } = useAtlas()
  return (
    <div className="prose-sm max-w-4xl space-y-4 p-4 text-sm leading-relaxed">
      <h1 className="text-lg font-semibold">Metodología y fuentes</h1>
      <section className="panel p-3">
        <h2 className="mb-2 font-semibold">Fuentes oficiales usadas</h2>
        <table className="tabla w-full">
          <thead><tr><th>Fuente</th><th>Contenido</th><th>Licencia</th></tr></thead>
          <tbody>{FUENTES.map(([n, c, u, l]) => <tr key={n}><td><a className="text-sky-600 underline" href={u} target="_blank" rel="noreferrer">{n}</a></td><td>{c}</td><td>{l}</td></tr>)}</tbody>
        </table>
        <p className="mt-2 text-xs text-zinc-500">Elecciones cargadas: {catalogo.elecciones.map((e) => e.nombre).join(', ') || 'ninguna'}.</p>
      </section>
      <section className="panel space-y-2 p-3">
        <h2 className="font-semibold">Tratamiento de los datos</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Arquitectura Bronze → Silver → Gold.</b> Los originales (Bronze, más de 1 GB) no se publican. La web solo descarga agregados Gold en JSON y teselas PMTiles servidas con peticiones HTTP Range, que GitHub Pages admite.</li>
          <li><b>Mesas → sección.</b> El código de sección del INE se construye como provincia(2) + municipio(3) + distrito(2) + sección(3). Se suman todas las mesas de cada sección. Es un resultado exacto, no una estimación.</li>
          <li><b>CERA.</b> El voto de los residentes ausentes no tiene sección. Cuenta en los totales provinciales, nacionales y en los escaños, pero no en la participación de residentes ni en los mapas por sección o municipio.</li>
          <li><b>Avance provisional de 2026.</b> La fuente da votos y porcentajes, no el censo ni los nulos. Los votos válidos se deducen del cruce de votos y porcentajes de cada sección (exactos en casi todas). La participación es la publicada por municipio; para provincias y superiores se agrega ponderando, con un error inferior a 0,01 puntos al probarlo con 2023. Con estos datos, el D'Hondt propio da los mismos escaños que el escrutinio de Interior en las seis primeras fuerzas (132, 116, 52, 11, 9 y 7). En Málaga se descarta por sección la candidatura «29», con votos incoherentes en la fuente.</li>
          <li><b>Porcentajes de voto</b> sobre votos válidos (candidaturas + blancos). <b>Participación</b> = votantes / censo de escrutinio residente.</li>
          <li><b>Candidaturas.</b> Se unifican con el código de acumulación nacional del Ministerio. Aparecen todas las candidaturas: las 24 con más votos con su nombre y el resto como «Otros».</li>
          <li><b>Desfase temporal.</b> El ADRH usa ingresos de 2022 sobre el seccionado de 01/01/2023, el mismo que rige las generales del 23-J de 2023. Ese año casan 36.378 de 36.462 secciones; las 84 restantes no tienen dato del INE (secreto estadístico o secciones nuevas).</li>
          <li><b>Agregación socioeconómica</b> con el denominador correcto: renta por persona ponderada por población, renta por hogar y hogares unipersonales por número de hogares, y fuentes de ingreso por renta bruta total. Las medianas no se agregan. En los municipios se usa el dato oficial del INE.</li>
          <li><b>Cambios de seccionado.</b> En esta versión cada elección usa su propio seccionado. Para comparar entre años con límites distintos se usará una tabla puente por intersección de áreas, marcada como <i>estimación</i>.</li>
        </ul>
      </section>
      <section className="panel space-y-2 p-3">
        <h2 className="font-semibold">Interpretación estadística y privacidad</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Todos los análisis son <b>territoriales y agregados</b>. Una correlación entre la renta de una sección y su voto no dice cómo vota ninguna persona ni ningún grupo profesional (falacia ecológica), ni establece causalidad.</li>
          <li>La aplicación no construye perfiles individuales, ni microsegmentación, ni inferencias sobre personas concretas. Las secciones censales agrupan de media unos 1.300 habitantes y el INE ya suprime las celdas con riesgo de revelación. Además, se ocultan los resultados por candidatura de las secciones con menos de 100 electores.</li>
          <li>El motor estadístico informa del tamaño de la muestra, de los datos ausentes y de los intervalos de confianza, y permite ponderar por población y medir la autocorrelación espacial (I de Moran con k = 8 vecinos).</li>
          <li>La aplicación es políticamente neutral: los colores son los habituales de cada candidatura y no se hacen valoraciones.</li>
        </ul>
      </section>
      <section className="panel space-y-2 p-3">
        <h2 className="font-semibold">Transparencia, favoritismo y ciclos políticos del gasto</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Unidad:</b> ayuntamiento-año, 2015-2023 (liquidación consolidada de CONPREL). Euros por habitante, winsorizados al 1 %/99 % por año.</li>
          <li><b>Gobierno municipal:</b> solo se infiere con mayoría absoluta de concejales. Los municipios sin mayoría se excluyen de los modelos de alineamiento; no se deduce el gobierno de la lista más votada.</li>
          <li><b>Modelos:</b> efectos fijos de municipio y año, errores agrupados por municipio, estudio de eventos del cambio de Gobierno de 2018 con contraste de tendencias previas y corrección de Holm, ciclo electoral con años placebo y sensibilidad excluyendo años de transición.</li>
          <li><b>Simetría:</b> todas las primas se estiman por separado según el partido que gobierna (PP, PSOE, otros). No se publica ningún índice que etiquete a partidos, municipios o personas como clientelares.</li>
          <li><b>Señales de revisión:</b> residuos de más de 3σ sobre un modelo con provincia × año, tamaño y paro. Cada señal muestra el valor observado, el esperado, el límite del 95 % y explicaciones alternativas. Una señal no es una acusación.</li>
          <li><b>Escalera de evidencia:</b> correlación → asociación condicionada → estimación causal bajo supuestos → anomalía estadística → evidencia documental → prueba acreditada. ATLAS llega, como mucho, al tercer peldaño.</li>
        </ul>
      </section>
      <section className="panel space-y-2 p-3">
        <h2 className="font-semibold">Limitaciones conocidas</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Infoelectoral tiene un control anti-bots que impide la descarga automática. Por eso los ficheros electorales se descargan a mano y la actualización automática cubre solo las fuentes del INE.</li>
          <li>A nivel de sección, el Censo agrupa autónomos y empleadores en «cuenta propia», resume el sector en 4 ramas y la ocupación en 3 grupos. Hay 273 códigos de sección del Censo que no existen en el seccionado de 2023: cuentan en su municipio, pero no se dibujan en el mapa por sección.</li>
          <li>El simulador redistribuye votos de forma multiplicativa y uniforme entre provincias: es un modelo hipotético, no una proyección.</li>
          <li>Pensiones, IMV y beneficiarios de prestaciones por desempleo solo se publican por provincia; aquí se usa el peso de cada fuente en la renta (ADRH) por sección.</li>
          <li>La BDNS solo permite consultar concesiones desde 2022. No hay histórico oficial de alcaldes ni de investiduras para toda España.</li>
          <li>Las comarcas no tienen una delimitación oficial común a toda España y no se incluyen.</li>
        </ul>
      </section>
    </div>
  )
}
