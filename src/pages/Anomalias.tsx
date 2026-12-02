import { useEffect, useState } from 'react'
import { getJSON, getGeoMeta, type GeoMeta } from '../lib/data'
import { TablaOrdenable } from '../components/TablaOrdenable'
import { fmt } from '../lib/vars'

interface Anom { indicador: string; cumun: string; anio: number; observado: number; esperado: number; limite_95: number; z: number; poblacion: number; partido_mayoria: string | null; alineado_estado: boolean }

const ALTERNATIVAS = [
  'Proyecto de inversión concreto cofinanciado (obra, equipamiento) de un solo año.',
  'Fondos europeos (MRR/Next Generation, FEDER) canalizados por el Estado o la CCAA.',
  'Catástrofe o emergencia (DANA, incendio, temporal) con ayudas extraordinarias.',
  'Convocatoria competitiva ganada (concurrencia), no concesión directa.',
  'Error o reclasificación contable en la liquidación remitida a Hacienda.',
  'Municipio pequeño: un único proyecto dispara el valor por habitante.',
]

export function Anomalias() {
  const [a, setA] = useState<Anom[]>([])
  const [geo, setGeo] = useState<GeoMeta | null>(null)
  const [ind, setInd] = useState('')
  useEffect(() => { getJSON<Anom[]>('econometria/anomalias.json').then(setA); getGeoMeta().then(setGeo) }, [])
  const filas = ind ? a.filter((x) => x.indicador === ind) : a
  return (
    <div className="space-y-3 p-3">
      <h1 className="text-lg font-semibold">Anomalías presupuestarias · señales de revisión</h1>
      <div className="panel border-amber-400/40 p-3 text-sm">
        <p><b>Esto no es una lista de casos de clientelismo ni de irregularidades.</b> Son municipios y años en que una transferencia de capital recibida queda por encima de 3 desviaciones típicas de lo que predice un modelo con la provincia, el año, el tamaño del municipio y el paro.
          Cada señal justifica mirar el expediente; ninguna lo prueba.</p>
        <p className="mt-1 text-xs text-zinc-500">Modelo: log(1 + €/hab) ~ provincia × año + log(población) + log(población)² + paro registrado ‰ (municipios de 1.000 habitantes o más). El límite del 95 % es el valor esperado más 1,96 σ.
          Fuente: Hacienda (CONPREL, liquidaciones) y SEPE. «Partido mayoritario»: solo si tiene mayoría absoluta de concejales (estimación).</p>
      </div>
      <div className="panel p-3 text-xs">
        <div className="kpi-label mb-1">Explicaciones alternativas a revisar en cada caso</div>
        <ul className="list-disc pl-5 text-zinc-500">{ALTERNATIVAS.map((x) => <li key={x}>{x}</li>)}</ul>
      </div>
      <div className="panel p-3">
        <div className="mb-2 flex items-center gap-2">
          <select className="sel" value={ind} onChange={(e) => setInd(e.target.value)}>
            <option value="">Todos los indicadores</option>{[...new Set(a.map((x) => x.indicador))].map((x) => <option key={x}>{x}</option>)}
          </select>
          <span className="text-xs text-zinc-500">{filas.length} señales</span>
        </div>
        <TablaOrdenable inicial="z" filas={filas} max={300} columnas={[
          { key: 'm', label: 'Municipio', valor: (r) => geo?.municipios[r.cumun] ?? r.cumun },
          { key: 'p', label: 'Provincia', valor: (r) => geo?.provincias[r.cumun.slice(0, 2)]?.nombre ?? '' },
          { key: 'anio', label: 'Año', valor: (r) => r.anio, num: true },
          { key: 'i', label: 'Indicador', valor: (r) => r.indicador },
          { key: 'obs', label: 'Observado €/hab', valor: (r) => r.observado, num: true, render: (r) => fmt(r.observado, 0) },
          { key: 'esp', label: 'Esperado €/hab', valor: (r) => r.esperado, num: true, render: (r) => fmt(r.esperado, 0) },
          { key: 'lim', label: 'Límite 95 %', valor: (r) => r.limite_95, num: true, render: (r) => fmt(r.limite_95, 0) },
          { key: 'z', label: 'Desviación (σ)', valor: (r) => r.z, num: true, render: (r) => fmt(r.z, 1) },
          { key: 'pob', label: 'Población', valor: (r) => r.poblacion, num: true, render: (r) => fmt(r.poblacion, 0) },
          { key: 'pm', label: 'Mayoría absoluta', valor: (r) => r.partido_mayoria ?? 'No determinable' },
        ]} />
      </div>
    </div>
  )
}
