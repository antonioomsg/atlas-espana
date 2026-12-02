import { useEffect, useMemo, useState } from 'react'
import { MapView, LeyendaView, type Leyenda } from '../components/MapView'
import { Chart } from '../components/Chart'
import { TablaOrdenable } from '../components/TablaOrdenable'
import { getJSON, getGeoMeta, type GeoMeta, type Nivel } from '../lib/data'
import { fmt, gastoVars, serie } from '../lib/vars'
import { Ficha } from '../components/Ficha'

type Serie = Record<string, number>

export function Gasto() {
  const [anios, setAnios] = useState<string[]>([])
  const [anio, setAnio] = useState('2023')
  const [k, setK] = useState('i_tk_estado_pc')
  const [ley, setLey] = useState<Leyenda | null>(null)
  const [nac, setNac] = useState<Serie[]>([])
  const [geo, setGeo] = useState<GeoMeta | null>(null)
  const [tabla, setTabla] = useState<{ id: string; v: number | null; pob: number | null }[]>([])
  const [sel, setSel] = useState<{ nivel: Nivel; id: string; nombre: string } | null>(null)
  useEffect(() => { getJSON<string[]>('gasto/anios.json').then(setAnios); getJSON<Serie[]>('gasto/serie_nacional.json').then(setNac); getGeoMeta().then(setGeo) }, [])
  const vars = useMemo(() => gastoVars(anio), [anio])
  const variable = vars.find((v) => v.key.endsWith(':' + k)) ?? vars[0]
  useEffect(() => { serie(variable.key, 'municipio', null).then((s) => setTabla(s.ids.map((id, i) => ({ id, v: s.values[i], pob: s.pesos[i] })))) }, [variable.key])
  const mill = (x: number) => fmt(x, 0) + ' M€'
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold">Presupuestos y gasto público municipal</h1>
        <select className="sel" value={anio} onChange={(e) => setAnio(e.target.value)}>{anios.map((a) => <option key={a}>{a}</option>)}</select>
        <select className="sel" value={k} onChange={(e) => setK(e.target.value)}>
          {[...new Set(vars.map((v) => v.grupo))].map((g) => <optgroup key={g} label={g}>{vars.filter((v) => v.grupo === g).map((v) => <option key={v.key} value={v.key.split(':')[2]}>{v.label.split(' · ')[0]}</option>)}</optgroup>)}
        </select>
      </div>
      <div className="panel p-2 text-xs text-zinc-500">
        Ejecución presupuestaria (obligaciones y derechos reconocidos), consolidada por ayuntamiento (incluye sus organismos y elimina las transferencias internas). Las transferencias se miden en el ayuntamiento que las recibe, por su origen, para no contarlas dos veces.
        La participación en los tributos del Estado (art. 42) se reparte sobre todo por fórmula legal; las transferencias de capital (arts. 72, 75, 76) admiten más discrecionalidad, pero también incluyen convocatorias regladas y fondos europeos.
      </div>
      <div className="grid min-h-[460px] flex-1 gap-3 lg:grid-cols-3">
        <div className="panel relative overflow-hidden lg:col-span-2">
          <MapView variable={variable} eid={null} onLeyenda={setLey} bloqueoNivel="municipio" onSelect={setSel} />
          <div className="pointer-events-none absolute bottom-2 left-2"><LeyendaView l={ley} variable={variable} /></div>
        </div>
        {sel ? <Ficha sel={sel} onClose={() => setSel(null)} /> : (
          <div className="panel p-3">
            <div className="kpi-label mb-1">Total de ayuntamientos (millones de euros)</div>
            <Chart height={380} option={{
              legend: { top: 0, textStyle: { fontSize: 10 } }, tooltip: { trigger: 'axis', valueFormatter: (v) => mill(v as number) }, grid: { left: 60, right: 10, top: 60, bottom: 24 },
              xAxis: { type: 'category', data: nac.map((r) => String(r.anio)) }, yAxis: { type: 'value' },
              series: [['i_tk_estado', 'Capital del Estado', '#3b82f6'], ['i_tk_ccaa', 'Capital de la CCAA', '#f59e0b'], ['i_tk_eell', 'Capital de diputaciones', '#10b981'], ['i_tk_exterior', 'Capital de la UE', '#a855f7'], ['g_inversiones', 'Inversiones (gasto)', '#ef4444']]
                .map(([c, n, col]) => ({ name: n, type: 'line', itemStyle: { color: col }, data: nac.map((r) => r[c]) })),
            }} />
            <div className="text-[10px] text-zinc-500">El salto de 2022-2023 coincide con los fondos europeos Next Generation (MRR), canalizados en buena parte a través del Estado y las CCAA.</div>
          </div>
        )}
      </div>
      <div className="panel p-3">
        <div className="kpi-label mb-2">{variable.label} · municipios (€/hab)</div>
        <TablaOrdenable inicial="v" filas={tabla} columnas={[
          { key: 'id', label: 'Código INE', valor: (r) => r.id },
          { key: 'n', label: 'Municipio', valor: (r) => geo?.municipios[r.id] ?? r.id },
          { key: 'p', label: 'Provincia', valor: (r) => geo?.provincias[r.id.slice(0, 2)]?.nombre ?? '' },
          { key: 'pob', label: 'Población', valor: (r) => r.pob, num: true, render: (r) => fmt(r.pob, 0) },
          { key: 'v', label: variable.unidad, valor: (r) => r.v, num: true, render: (r) => fmt(r.v, 0) },
        ]} />
        <div className="text-[10px] text-zinc-500">Fuente: {variable.fuente}. Los municipios muy pequeños tienen valores por habitante extremos: filtra o compara con municipios de tamaño parecido.</div>
      </div>
    </div>
  )
}
