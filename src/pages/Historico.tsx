import { useEffect, useMemo, useState } from 'react'
import { useAtlas } from '../estado'
import { getElecMeta, participacion, type EleccionMeta } from '../lib/data'
import { Chart } from '../components/Chart'
import { colorPartido } from '../lib/colores'
import { fmt } from '../lib/vars'

const MESES = ['', 'ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const TIPOS: Record<string, string> = { '02': 'Generales (Congreso)', '04': 'Municipales', '07': 'Europeas' }

export function Historico() {
  const { catalogo } = useAtlas()
  const [tipo, setTipo] = useState('02')
  const [metas, setMetas] = useState<EleccionMeta[]>([])
  const elecs = useMemo(() => catalogo.elecciones.filter((e) => e.id.startsWith(tipo)), [catalogo, tipo])
  useEffect(() => { Promise.all(elecs.map((e) => getElecMeta(e.id))).then(setMetas) }, [elecs])
  const siglas = [...new Set(metas.flatMap((m) => m.partidos.filter((p) => p.id !== 'OTROS').slice(0, 8).map((p) => p.siglas)))]
  const pct = (m: EleccionMeta, s: string) => { const p = m.partidos.find((x) => x.siglas === s); return p ? (100 * p.votos) / (m.totales_con_cera.validos || 1) : null }
  return (
    <div className="space-y-3 p-3">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold">Histórico electoral</h1>
        <select className="sel" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <div className="panel p-3 text-xs text-zinc-500">
        Las candidaturas se emparejan entre elecciones por sus siglas oficiales. Las coaliciones que cambian de nombre (Podemos → Unidas Podemos → SUMAR, por ejemplo) aparecen como series distintas: no se unen automáticamente para no inventar continuidades.
        Los porcentajes son sobre votos válidos e incluyen el CERA en generales y europeas, salvo en el avance provisional de noviembre de 2026.
      </div>
      {metas.length > 0 && (
        <>
          <div className="panel p-3">
            <div className="kpi-label mb-1">Voto por candidatura (% válidos)</div>
            <Chart height={380} option={{
              legend: { top: 0, type: 'scroll', right: 10, left: 10 }, tooltip: { trigger: 'axis', valueFormatter: (v) => fmt(v as number, 1) + ' %' }, grid: { left: 50, right: 20, top: 56, bottom: 30 },
              xAxis: { type: 'category', data: elecs.map((e) => `${MESES[+e.fecha.slice(5)]} ${e.fecha.slice(0, 4)}${e.nombre.includes('provisional') ? ' (prov.)' : ''}`), axisLabel: { interval: 0, fontSize: 11 } }, yAxis: { type: 'value', name: '% válidos' },
              series: siglas.map((s, i) => ({ name: s, type: 'line', itemStyle: { color: colorPartido(s, i) }, connectNulls: false, data: metas.map((m) => { const v = pct(m, s); return v == null ? null : +v.toFixed(2) }) })),
            }} />
          </div>
          <div className="panel overflow-auto p-3">
            <table className="tabla w-full font-mono">
              <thead><tr><th>Elección</th><th className="!text-right">Electores</th><th className="!text-right">Participación</th><th className="!text-right">Blancos</th><th className="!text-right">Nulos</th><th>Más votada</th>{tipo !== '04' && <th className="!text-right">Escaños 1.ª fuerza</th>}</tr></thead>
              <tbody>{metas.map((m, i) => {
                const t = m.totales_con_cera, r = m.totales_residentes, p = m.partidos.filter((x) => x.id !== 'OTROS').sort((a, b) => b.votos - a.votos)[0]
                return <tr key={m.id}><td className="font-sans">{elecs[i]?.nombre}</td><td className="text-right">{fmt(t.censo, 0)}</td><td className="text-right">{fmt(participacion(r))} %</td>
                  <td className="text-right">{fmt(t.blancos, 0)}</td><td className="text-right">{fmt(t.nulos, 0)}</td><td className="font-sans">{p?.siglas} ({fmt(pct(m, p.siglas))} %)</td>{tipo !== '04' && <td className="text-right">{p?.escanos}</td>}</tr>
              })}</tbody>
            </table>
            <div className="mt-1 text-[10px] text-zinc-500">Participación de residentes (sin CERA). El avance provisional de 2026 no incluye el voto exterior ni da censo y nulos («—»); sus escaños son los del escrutinio provisional. Municipales: solo municipios con datos por mesa; los de menos de 250 habitantes (listas abiertas) van en ficheros aparte.</div>
          </div>
        </>
      )}
    </div>
  )
}
