import { useEffect, useState } from 'react'
import { getSocio, type Columnar } from '../lib/data'
import { useAtlas } from '../estado'
import { Chart } from '../components/Chart'
import { fmt } from '../lib/vars'

const FUENTES = [
  ['fi_salario', 'Salarios', '#3b82f6'], ['fi_pensiones', 'Pensiones', '#a855f7'], ['fi_desempleo', 'Prest. desempleo', '#ef4444'],
  ['fi_otras_prest', 'Otras prestaciones', '#f59e0b'], ['fi_otros', 'Otros ingresos', '#10b981'],
] as const

export function Laboral() {
  const { geo } = useAtlas()
  const [prov, setProv] = useState<Columnar | null>(null)
  useEffect(() => { getSocio('provincia').then(setProv) }, [])
  const filas = prov && geo ? prov.ids.map((id, i) => ({ id, nombre: geo.provincias[id]?.nombre ?? id, v: Object.fromEntries(FUENTES.map(([k]) => [k, prov.cols[k][i] ?? 0])) }))
    .sort((a, b) => b.v.fi_salario - a.v.fi_salario) : []
  return (
    <div className="space-y-3 p-3">
      <h1 className="text-lg font-semibold">Mercado laboral</h1>
      <div className="panel p-3 text-sm">
        <p>Composición de la renta bruta de los hogares por fuente de ingreso (INE ADRH, ingresos 2022), por provincia. El denominador es la renta bruta total, por lo que los porcentajes de niveles agregados están ponderados por renta.</p>
        <p className="mt-2 text-xs text-zinc-500">
          Pendiente (fase 2): situación profesional (asalariados, autónomos, empresarios), grupos de ocupación (CNO) y sector de actividad (CNAE) por sección,
          del Censo de Población 2021 del INE. Ojo: «Administración pública» como sector CNAE no equivale al conjunto de empleados públicos; se mostrarán por separado.
        </p>
      </div>
      <div className="panel p-3">
        <Chart height={Math.max(400, filas.length * 16)} option={{
          legend: { top: 0 }, tooltip: { trigger: 'axis', valueFormatter: (v) => fmt(v as number) + ' %' },
          grid: { left: 140, right: 20, top: 30, bottom: 10 },
          xAxis: { type: 'value', max: 100 }, yAxis: { type: 'category', inverse: true, data: filas.map((f) => f.nombre), axisLabel: { fontSize: 10 } },
          series: FUENTES.map(([k, n, c]) => ({ name: n, type: 'bar', stack: 'a', itemStyle: { color: c }, data: filas.map((f) => +f.v[k].toFixed(1)) })),
        }} />
      </div>
    </div>
  )
}
