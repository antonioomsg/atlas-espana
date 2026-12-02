import { useEffect, useState } from 'react'
import { getJSON, getGeoMeta, getSocio, type GeoMeta } from '../lib/data'
import { Chart } from '../components/Chart'
import { TablaOrdenable } from '../components/TablaOrdenable'
import { fmt } from '../lib/vars'

interface EP { ids: string[]; cols: Record<string, (number | null)[]>; sin_provincia: number }

export function EmpleoPublico() {
  const [d, setD] = useState<EP | null>(null)
  const [geo, setGeo] = useState<GeoMeta | null>(null)
  const [cnae, setCnae] = useState<Record<string, number | null>>({})
  useEffect(() => {
    getJSON<EP>('empleo_publico/provincia.json').then(setD); getGeoMeta().then(setGeo)
    getSocio('provincia').then((s) => setCnae(Object.fromEntries(s.ids.map((id, i) => [id, s.cols.pct_servicios?.[i] ?? null]))))
  }, [])
  if (!d || !geo) return <div className="p-3 text-sm text-zinc-500">Cargando…</div>
  const filas = d.ids.map((id, i) => ({ id, v: (k: string) => d.cols[k]?.[i] ?? null }))
  const tot = (k: string) => filas.reduce((s, f) => s + (f.v(k) ?? 0), 0)
  const orden = [...filas].sort((a, b) => (b.v('ep_x1000hab') ?? 0) - (a.v('ep_x1000hab') ?? 0))
  return (
    <div className="space-y-3 p-3">
      <h1 className="text-lg font-semibold">Empleo público</h1>
      <div className="panel p-2 text-xs text-zinc-500">
        Fuente: Boletín Estadístico del Personal al Servicio de las Administraciones Públicas, microdatos de enero de 2023 (Registro Central de Personal). Son efectivos por administración empleadora, incluidos sus organismos y entes.
        La provincia es la del puesto. <b>No equivale</b> al sector «Administración pública» de la CNAE (que excluye a sanitarios y docentes públicos e incluye otros colectivos). No hay desglose municipal.
        Sin provincia: {fmt(d.sin_provincia, 0)} efectivos (destinos en el extranjero).
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        {[['Efectivos totales', tot('total')], ['Sector público estatal', tot('estado')], ['Sector público autonómico', tot('ccaa')], ['Entidades locales', tot('eell')], ['Funcionarios de carrera', tot('funcionario')]].map(([k, v]) => (
          <div key={k as string} className="panel p-2"><div className="kpi-label">{k}</div><div className="kpi-value">{fmt(v as number, 0)}</div></div>
        ))}
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        <div className="panel p-3">
          <div className="kpi-label">Empleo público por 1.000 habitantes, por administración</div>
          <Chart height={760} option={{
            legend: { top: 0 }, tooltip: { trigger: 'axis' }, grid: { left: 120, right: 10, top: 30, bottom: 10 },
            xAxis: { type: 'value' }, yAxis: { type: 'category', inverse: true, data: orden.map((f) => geo.provincias[f.id]?.nombre ?? f.id), axisLabel: { fontSize: 9 } },
            series: [['estado', 'Estado', '#3b82f6'], ['ccaa', 'CCAA', '#f59e0b'], ['eell', 'Entidades locales', '#10b981']].map(([k, n, c]) => ({
              name: n, type: 'bar', stack: 'a', itemStyle: { color: c },
              data: orden.map((f) => { const p = (f.v('total') ?? 0) / (f.v('ep_x1000hab') || 1); return +(((f.v(k) ?? 0) / (p || 1))).toFixed(1) }),
            })),
          }} />
        </div>
        <div className="panel p-3">
          <div className="kpi-label mb-2">Provincias</div>
          <TablaOrdenable inicial="x" filas={filas} max={60} columnas={[
            { key: 'n', label: 'Provincia', valor: (r) => geo.provincias[r.id]?.nombre ?? r.id },
            { key: 't', label: 'Efectivos', valor: (r) => r.v('total'), num: true, render: (r) => fmt(r.v('total'), 0) },
            { key: 'x', label: 'Por 1.000 hab.', valor: (r) => r.v('ep_x1000hab'), num: true, render: (r) => fmt(r.v('ep_x1000hab'), 1) },
            { key: 'o', label: '% de los ocupados', valor: (r) => r.v('ep_pct_ocupados'), num: true, render: (r) => fmt(r.v('ep_pct_ocupados'), 1) },
            { key: 'f', label: '% funcionarios', valor: (r) => r.v('pct_funcionario'), num: true, render: (r) => fmt(r.v('pct_funcionario'), 1) },
            { key: 'i', label: '% interinos', valor: (r) => r.v('pct_interino'), num: true, render: (r) => fmt(r.v('pct_interino'), 1) },
            { key: 's', label: '% ocupados en servicios (Censo)', valor: (r) => cnae[r.id] ?? null, num: true, render: (r) => fmt(cnae[r.id], 1) },
          ]} />
          <div className="text-[10px] text-zinc-500">«% de los ocupados»: efectivos públicos (boletín, enero de 2023) / ocupados residentes (Censo 2023). Son fuentes y momentos distintos, así que es una aproximación, y en Madrid el lugar de trabajo y el de residencia no coinciden.</div>
        </div>
      </div>
    </div>
  )
}
