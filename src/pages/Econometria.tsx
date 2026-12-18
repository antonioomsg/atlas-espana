import { useEffect, useState } from 'react'
import { getJSON } from '../lib/data'
import { Chart } from '../components/Chart'
import { fmt } from '../lib/vars'

interface Coef { b: number; se: number; p: number; ic: [number, number]; p_holm?: number }
interface Res { y: string; n: number; municipios: number; nota: string; coef: Record<string, Coef>; media_y: number; hipotesis?: string; pretendencia_ok?: boolean }
interface Resultados {
  variables: Record<string, string>; h1: Res[]; h1c: Res[]; h2: Res[]; h3: Res[]
  h1b: { descripcion: string; grupos: Record<string, number>; series: Record<string, Res> }
  anomalias_resumen: { total: number; observaciones_analizadas: number; por_alineamiento: { alineado: number; no_alineado: number; base_alineado_pct: number } }
}

const ETQ: Record<string, string> = {
  alineado: 'Alineado con el Gobierno de España', alineado_gob_pp: 'Alineado · Gobierno PP (2015-2017)', alineado_gob_psoe: 'Alineado · Gobierno PSOE (2018-2023)',
  electoral: 'Año de elecciones municipales', preelectoral: 'Año previo a las elecciones', placebo: 'Placebo (2017 y 2021)', cambia_post: 'Tras cambiar de partido mayoritario',
  alineado_ccaa_f: 'Alineado con el gobierno de la CCAA', alineado_estado_f: 'Alineado con el Gobierno de España', al_ccaa_pp: 'Alineado · CCAA gobernada por PP', al_ccaa_psoe: 'Alineado · CCAA gobernada por PSOE', al_ccaa_otros: 'Alineado · CCAA gobernada por otros (CC, PRC, PNV)',
  paro_x1000: 'Paro registrado ‰', log_pob: 'log(población)', t: 'Tendencia', t2: 'Tendencia²',
}

function veredicto(c: Coef, media: number): { txt: string; color: string } {
  const rel = media ? (100 * c.b) / media : 0
  if (c.p >= 0.05) return { txt: `No significativo (p = ${fmt(c.p, 2)})`, color: '#a1a1aa' }
  const tam = Math.abs(rel) < 5 ? 'pequeño' : Math.abs(rel) < 20 ? 'moderado' : 'grande'
  return { txt: `Significativo, efecto ${tam} (${c.b > 0 ? '+' : ''}${fmt(rel, 0)} % sobre la media)`, color: c.b > 0 ? '#22c55e' : '#ef4444' }
}

function TablaRes({ r, vars }: { r: Res; vars: Record<string, string> }) {
  return (
    <div className="panel p-3">
      <div className="text-sm font-medium">{vars[r.y] ?? r.y}</div>
      <div className="mb-1 text-[11px] text-zinc-500">{r.nota} · n = {fmt(r.n, 0)} observaciones, {fmt(r.municipios, 0)} municipios · media de la variable = {fmt(r.media_y, 1)} €/hab</div>
      <table className="tabla w-full font-mono text-xs">
        <thead><tr><th>Término</th><th className="!text-right">Coef. (€/hab)</th><th className="!text-right">IC 95 %</th><th className="!text-right">p</th><th>Lectura</th></tr></thead>
        <tbody>{Object.entries(r.coef).filter(([k]) => !['paro_x1000', 'log_pob', 't', 't2'].includes(k)).map(([k, c]) => {
          const v = veredicto(c, r.media_y)
          return <tr key={k}><td className="font-sans">{ETQ[k] ?? k}</td><td className="text-right">{fmt(c.b, 2)}</td><td className="text-right">{fmt(c.ic[0], 2)} – {fmt(c.ic[1], 2)}</td><td className="text-right">{c.p < 0.001 ? '<0,001' : fmt(c.p, 3)}</td><td className="font-sans" style={{ color: v.color }}>{v.txt}</td></tr>
        })}</tbody>
      </table>
    </div>
  )
}

export function Econometria() {
  const [r, setR] = useState<Resultados | null>(null)
  useEffect(() => { getJSON<Resultados>('econometria/resultados.json').then(setR) }, [])
  if (!r) return <div className="p-3 text-sm text-zinc-500">Cargando…</div>
  const ev = r.h1b.series.i_tk_estado_pc
  const evc = r.h1b.series.i_tc_estado_pc
  const anios = [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022]
  const punto = (s: Res, a: number) => (a === 2017 ? { b: 0, ic: [0, 0] } : s.coef[`psoe_x_${a}`])
  const tk = r.h1.find((x) => x.hipotesis === 'H1' && x.y === 'i_tk_estado_pc')!
  const tkSim = r.h1.find((x) => x.hipotesis === 'H1-simetría' && x.y === 'i_tk_estado_pc')!
  const tkSen = r.h1.find((x) => x.hipotesis === 'H1-sensibilidad' && x.y === 'i_tk_estado_pc')!
  const evPost = Object.entries(ev.coef).filter(([k]) => /psoe_x_20(1[89]|2\d)/.test(k))
  const evSig = evPost.filter(([, c]) => (c.p_holm ?? c.p) < 0.05).length
  const an = r.anomalias_resumen
  const cK = r.h1c.find((x) => x.hipotesis === 'H1c' && x.y === 'i_tk_ccaa_pc')!
  const cC = r.h1c.find((x) => x.hipotesis === 'H1c' && x.y === 'i_tc_ccaa_pc')!
  const cKs = r.h1c.find((x) => x.hipotesis === 'H1c-simetría' && x.y === 'i_tk_ccaa_pc')!
  const cCs = r.h1c.find((x) => x.hipotesis === 'H1c-simetría' && x.y === 'i_tc_ccaa_pc')!
  const jE = r.h1c.find((x) => x.hipotesis === 'H1-conjunto' && x.y === 'i_tk_estado_pc')!
  const jC = r.h1c.find((x) => x.hipotesis === 'H1-conjunto' && x.y === 'i_tk_ccaa_pc')!
  const pv = (c: Coef) => (c.p < 0.001 ? 'p < 0,001' : `p = ${fmt(c.p, 3)}`)
  const pctAl = (100 * an.por_alineamiento.alineado) / Math.max(1, an.total)
  return (
    <div className="space-y-3 p-3">
      <h1 className="text-lg font-semibold">Investigación econométrica · Transparencia, favoritismo y ciclos políticos del gasto</h1>
      <div className="panel p-3 text-sm">
        <div className="kpi-label mb-1">Conclusiones (generadas a partir de los resultados con reglas fijas)</div>
        <ol className="list-decimal space-y-1.5 pl-5">
          <li><b>Prima de alineamiento con el Estado (H1).</b> Los ayuntamientos gobernados con mayoría absoluta por el partido del Gobierno de España reciben {fmt(tk.coef.alineado.b, 2)} €/hab más en transferencias de capital del Estado (IC 95 %: {fmt(tk.coef.alineado.ic[0], 2)} a {fmt(tk.coef.alineado.ic[1], 2)}; p {tk.coef.alineado.p < 0.001 ? '< 0,001' : '= ' + fmt(tk.coef.alineado.p, 3)}), sobre una media de {fmt(tk.media_y, 1)} €/hab.
            Por periodos: con Gobierno PP, {fmt(tkSim.coef.alineado_gob_pp.b, 2)} €/hab (p = {fmt(tkSim.coef.alineado_gob_pp.p, 3)}); con Gobierno PSOE, {fmt(tkSim.coef.alineado_gob_psoe.b, 2)} €/hab (p = {fmt(tkSim.coef.alineado_gob_psoe.p, 3)}).
            <b> Robustez:</b> sin 2018 ni los años electorales, la prima es de {fmt(tkSen.coef.alineado.b, 2)} €/hab (p = {fmt(tkSen.coef.alineado.p, 3)}){tkSen.coef.alineado.p >= 0.05 ? ', así que no es robusta' : ''}.</li>
          <li><b>Estudio de eventos del cambio de Gobierno de 2018 (H1b, el diseño más próximo a lo causal).</b> {r.h1b.grupos.PSOE} municipios con mayoría PSOE estable frente a {r.h1b.grupos.PP} con mayoría PP estable. Tras 2018, {evSig} de {evPost.length} coeficientes anuales de transferencias de capital del Estado son significativos tras la corrección de Holm.
            Tendencias previas {ev.pretendencia_ok ? 'compatibles con tendencias paralelas' : 'NO paralelas: el diseño no es fiable'}. {evSig === 0 ? 'No se detecta un efecto causal del cambio de Gobierno sobre las transferencias de capital a los municipios afines.' : 'Se detectan efectos en algunos años: revisar la tabla.'}</li>
          <li><b>Alineamiento con la comunidad autónoma (H1c), el hallazgo más claro.</b> Los ayuntamientos gobernados por el mismo partido que su CCAA reciben de ella {fmt(cK.coef.alineado_ccaa_f.b, 1)} €/hab más en transferencias de capital ({pv(cK.coef.alineado_ccaa_f)}; media {fmt(cK.media_y, 1)} €/hab) y {fmt(cC.coef.alineado_ccaa_f.b, 1)} €/hab más en corrientes ({pv(cC.coef.alineado_ccaa_f)}; media {fmt(cC.media_y, 1)} €/hab).
            <b> Por partido que gobierna la CCAA:</b> capital, PP {fmt(cKs.coef.al_ccaa_pp.b, 1)} ({pv(cKs.coef.al_ccaa_pp)}) y PSOE {fmt(cKs.coef.al_ccaa_psoe.b, 1)} ({pv(cKs.coef.al_ccaa_psoe)}); corrientes, PP {fmt(cCs.coef.al_ccaa_pp.b, 1)} ({pv(cCs.coef.al_ccaa_pp)}) y PSOE {fmt(cCs.coef.al_ccaa_psoe.b, 1)} ({pv(cCs.coef.al_ccaa_psoe)}).
            <b> Modelo conjunto:</b> con los dos alineamientos a la vez, la prima del Estado queda en {fmt(jE.coef.alineado_estado_f.b, 2)} €/hab ({pv(jE.coef.alineado_estado_f)}) y la autonómica en {fmt(jC.coef.alineado_ccaa_f.b, 1)} €/hab ({pv(jC.coef.alineado_ccaa_f)}). Es una asociación condicionada (efectos fijos de municipio y año): se identifica por los municipios y las CCAA que cambian de partido entre legislaturas, y es compatible con el favoritismo, pero no lo prueba. Tabla de gobiernos autonómicos verificada con los Reales Decretos de nombramiento del BOE; Cataluña, Navarra 2016-2018 y Melilla 2020-2022 están excluidas.</li>
          {(() => {
            const el = r.h2.find((x) => x.y === 'g_inversiones_pc' && x.coef.electoral), pl = r.h2.find((x) => x.y === 'g_inversiones_pc' && x.coef.placebo)
            if (!el || !pl) return null
            const falla = pl.coef.placebo.p < 0.05
            return <li><b>Ciclo electoral (H2){falla ? ': no queda demostrado' : ''}.</b> La inversión municipal es {fmt(el.coef.electoral.b, 1)} €/hab mayor en año de elecciones municipales, pero el placebo con años sin elecciones (2017 y 2021) también da una diferencia de {fmt(pl.coef.placebo.b, 1)} €/hab ({falla ? 'significativa' : 'no significativa'}). {falla ? 'El aumento es mayor en los años electorales, pero el método no separa el ciclo político de otras causas comunes a todos los municipios' : 'Aun así, puede haber otras causas comunes a todos los municipios'}, como el uso de remanentes desde 2018 o los fondos europeos desde 2021.</li>
          })()}
          <li><b>Señales de revisión.</b> {an.total} casos de transferencias de capital por encima de 3 desviaciones típicas de lo esperado, en {fmt(an.observaciones_analizadas, 0)} combinaciones de municipio, año e indicador. El {fmt(pctAl, 1)} % corresponde a municipios alineados con el Gobierno de España, frente a un {fmt(an.por_alineamiento.base_alineado_pct, 1)} % en la base. Son señales para investigar, no pruebas.</li>
        </ol>
      </div>
      <div className="panel p-3">
        <div className="kpi-label mb-1">Estudio de eventos 2018 · diferencia PSOE − PP (€/hab), referencia 2017, IC 95 %</div>
        <Chart height={300} option={{
          tooltip: { trigger: 'axis' }, legend: { top: 0 }, grid: { left: 50, right: 20, top: 30, bottom: 30 },
          xAxis: { type: 'category', data: anios.map(String) }, yAxis: { type: 'value', name: '€/hab' },
          series: [
            { name: 'Capital del Estado (art. 72)', type: 'line', itemStyle: { color: '#3b82f6' }, data: anios.map((a) => +punto(ev, a).b.toFixed(2)), markLine: { symbol: 'none', data: [{ xAxis: '2018', label: { formatter: 'Cambio de Gobierno' } }, { yAxis: 0 }] } },
            { name: 'IC capital', type: 'custom', renderItem: (_p: unknown, api: { value: (i: number) => number; coord: (v: number[]) => number[]; style: () => object }) => {
              const x = api.value(0), lo = api.coord([x, api.value(1)]), hi = api.coord([x, api.value(2)])
              return { type: 'line', shape: { x1: lo[0], y1: lo[1], x2: hi[0], y2: hi[1] }, style: { stroke: '#3b82f6', lineWidth: 2 } }
            }, data: anios.map((a, i) => [i, punto(ev, a).ic[0], punto(ev, a).ic[1]]) } as never,
            { name: 'Corrientes del Estado (art. 42)', type: 'line', itemStyle: { color: '#f59e0b' }, lineStyle: { type: 'dashed' }, data: anios.map((a) => +punto(evc, a).b.toFixed(2)) },
          ],
        }} />
        <div className="text-[11px] text-zinc-500">{r.h1b.descripcion}. Efectos fijos de municipio y año; errores agrupados por municipio; p-valores posteriores a 2018 corregidos por Holm. Corrientes: tendencias previas {evc.pretendencia_ok ? 'paralelas' : 'NO paralelas, no interpretable'}.</div>
      </div>
      <h2 className="pt-2 font-semibold">H1 · Alineamiento con el Gobierno de España</h2>
      <div className="grid gap-3 xl:grid-cols-2">{r.h1.map((x, i) => <TablaRes key={i} r={x} vars={r.variables} />)}</div>
      <h2 className="pt-2 font-semibold">H1c · Alineamiento con la comunidad autónoma y modelo conjunto</h2>
      <div className="grid gap-3 xl:grid-cols-2">{r.h1c.map((x, i) => <TablaRes key={i} r={x} vars={{ ...r.variables, i_tc_ccaa_pc: 'Transferencias corrientes de la CCAA (art. 45), €/hab' }} />)}</div>
      <h2 className="pt-2 font-semibold">H2 · Ciclo electoral del gasto (con placebo)</h2>
      <div className="grid gap-3 xl:grid-cols-2">{r.h2.map((x, i) => <TablaRes key={i} r={x} vars={{ ...r.variables, g_inversiones_pc: 'Inversiones reales (cap. 6), €/hab' }} />)}</div>
      <h2 className="pt-2 font-semibold">H3 · Alternancia política (municipios que cambian de partido mayoritario en 2019)</h2>
      <div className="grid gap-3 xl:grid-cols-2">{r.h3.map((x, i) => <TablaRes key={i} r={x} vars={{ ...r.variables, i_transferencias_pc: 'Transferencias recibidas totales (cap. 4+7), €/hab' }} />)}</div>
      <div className="panel space-y-1 p-3 text-xs text-zinc-500">
        <div className="kpi-label">Supuestos, límites y jerarquía de evidencia</div>
        <p><b>Gobierno municipal inferido:</b> solo municipios con mayoría absoluta de una candidatura (el resto se excluye, no se adivina). <b>Gobierno central:</b> tabla con fuentes del BOE (en el repositorio, data/manual/gobierno_nacional.csv).</p>
        <p><b>H4 (reglado frente a discrecional)</b> se lee comparando el art. 42 (fórmula legal) con el art. 72 (discrecional). Una «prima» en el art. 42 apunta a confusión, no a favoritismo, porque esos importes los fija la ley.</p>
        <p>Correlación &lt; asociación condicionada &lt; estimación causal bajo supuestos (tendencias paralelas) &lt; anomalía estadística &lt; evidencia documental &lt; prueba acreditada. Esta página llega como mucho al tercer escalón. Significación estadística no es relevancia económica: compara siempre el coeficiente con la media.</p>
        <p>Variables winsorizadas al 1 %/99 % por año. Reproducible con <code>python -m econometrics.panel && python -m econometrics.modelos</code>.</p>
      </div>
    </div>
  )
}
