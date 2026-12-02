import { useEffect, useState } from 'react'
import { getSocio, type Columnar } from '../lib/data'
import { useAtlas } from '../estado'
import { Chart } from '../components/Chart'
import { fmt } from '../lib/vars'

type Bloque = { titulo: string; nota: string; series: [string, string, string][] }
const BLOQUES: Bloque[] = [
  { titulo: 'Relación con la actividad (población de 16 y más años)', nota: 'Censo de Población 2023. Denominador: población de 16 y más años.',
    series: [['tasa_empleo', 'Ocupados', '#3b82f6'], ['pct_pensionistas', 'Pensionistas', '#a855f7'], ['pct_estudiantes', 'Estudiantes', '#10b981'], ['pct_otra_inactividad', 'Otra inactividad', '#94a3b8']] },
  { titulo: 'Sector de actividad de los ocupados', nota: 'Censo de Población 2023 (CNAE agregada). Denominador: ocupados. «Administración pública» no figura como sector a este nivel; además, no equivale al conjunto de empleados públicos.',
    series: [['pct_agricultura', 'Agricultura, ganadería y pesca', '#65a30d'], ['pct_industria', 'Industria', '#f59e0b'], ['pct_construccion', 'Construcción', '#ef4444'], ['pct_servicios', 'Servicios', '#3b82f6']] },
  { titulo: 'Ocupación de los ocupados', nota: 'Censo de Población 2023 (CNO agregada en 3 grupos). Denominador: ocupados.',
    series: [['pct_ocup_alta', 'Directivos, profesionales y técnicos', '#6366f1'], ['pct_ocup_media', 'Cualificados y operarios', '#0ea5e9'], ['pct_ocup_elemental', 'Ocupaciones elementales', '#f97316']] },
  { titulo: 'Situación profesional de los ocupados', nota: 'Censo de Población 2023. Cuenta propia = autónomos, empleadores y miembros de cooperativas: el Censo no los separa a este nivel.',
    series: [['pct_cuenta_ajena', 'Cuenta ajena', '#3b82f6'], ['pct_cuenta_propia', 'Cuenta propia', '#f59e0b']] },
  { titulo: 'Composición de la renta bruta por fuente de ingreso', nota: 'INE ADRH (ingresos 2022). Denominador: renta bruta total, por lo que los niveles agregados se ponderan por renta.',
    series: [['fi_salario', 'Salarios', '#3b82f6'], ['fi_pensiones', 'Pensiones', '#a855f7'], ['fi_desempleo', 'Prest. desempleo', '#ef4444'], ['fi_otras_prest', 'Otras prestaciones', '#f59e0b'], ['fi_otros', 'Otros ingresos', '#10b981']] },
]

export function Laboral() {
  const { geo } = useAtlas()
  const [prov, setProv] = useState<Columnar | null>(null)
  const [nac, setNac] = useState<Columnar | null>(null)
  const [orden, setOrden] = useState('tasa_paro')
  useEffect(() => { getSocio('provincia').then(setProv); getSocio('nacional').then(setNac) }, [])
  if (!prov || !geo) return <div className="p-3 text-sm text-zinc-500">Cargando…</div>
  const n = (k: string) => nac?.cols[k]?.[0] ?? null
  const filas = prov.ids.map((id, i) => ({ id, nombre: geo.provincias[id]?.nombre ?? id, v: (k: string) => prov.cols[k]?.[i] ?? null }))
    .sort((a, b) => (b.v(orden) ?? 0) - (a.v(orden) ?? 0))
  const kpis: [string, string][] = [
    ['Tasa de paro', fmt(n('tasa_paro')) + ' %'], ['Tasa de empleo', fmt(n('tasa_empleo')) + ' %'],
    ['Ocupados por cuenta propia', fmt(n('pct_cuenta_propia')) + ' %'], ['Directivos, profesionales y técnicos', fmt(n('pct_ocup_alta')) + ' %'],
    ['Ocupados en servicios', fmt(n('pct_servicios')) + ' %'], ['Población con estudios superiores', fmt(n('pct_est_superior')) + ' %'],
  ]
  return (
    <div className="space-y-3 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold">Mercado laboral y ocupaciones</h1>
        <label className="text-xs">Ordenar provincias por
          <select className="sel ml-2" value={orden} onChange={(e) => setOrden(e.target.value)}>
            {[['tasa_paro', 'Tasa de paro'], ['pct_cuenta_propia', 'Cuenta propia'], ['pct_ocup_alta', 'Ocupación alta'], ['pct_agricultura', 'Agricultura'], ['pct_industria', 'Industria'], ['pct_pensionistas', 'Pensionistas'], ['fi_pensiones', 'Renta por pensiones']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></label>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
        {kpis.map(([k, v]) => <div key={k} className="panel p-2"><div className="kpi-label">{k}</div><div className="kpi-value">{v}</div><div className="text-[10px] text-zinc-500">España · Censo 2023</div></div>)}
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        {BLOQUES.map((b) => (
          <div key={b.titulo} className="panel p-3">
            <div className="kpi-label">{b.titulo}</div>
            <Chart height={Math.max(420, filas.length * 13)} option={{
              legend: { top: 0, textStyle: { fontSize: 10 } }, tooltip: { trigger: 'axis', valueFormatter: (v) => fmt(v as number) + ' %' },
              grid: { left: 120, right: 10, top: 40, bottom: 10 },
              xAxis: { type: 'value', max: b.series.length > 2 && b.titulo.startsWith('Relación') ? 100 : undefined }, yAxis: { type: 'category', inverse: true, data: filas.map((f) => f.nombre), axisLabel: { fontSize: 9 } },
              series: b.series.map(([k, nm, c]) => ({ name: nm, type: 'bar', stack: 'a', itemStyle: { color: c }, data: filas.map((f) => { const v = f.v(k); return v == null ? null : +v.toFixed(1) }) })),
            }} />
            <div className="text-[10px] text-zinc-500">{b.nota}</div>
          </div>
        ))}
      </div>
      <div className="panel p-3 text-xs text-zinc-500">
        Todos estos indicadores están disponibles por sección censal en el Explorador socioeconómico y en Correlaciones.
        A nivel de sección, el Censo no separa empresarios de autónomos ni da el empleo público: el empleo público por administración se trata en su propia página, con fuentes administrativas.
      </div>
    </div>
  )
}
