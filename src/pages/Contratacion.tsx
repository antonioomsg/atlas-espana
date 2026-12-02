import { useEffect, useMemo, useState } from 'react'
import { MapView, LeyendaView, type Leyenda } from '../components/MapView'
import { TablaOrdenable } from '../components/TablaOrdenable'
import { getJSON, getGeoMeta, type GeoMeta } from '../lib/data'
import { fmt, type Variable } from '../lib/vars'

interface Resumen { nota: string; agregadas_excluidas_lotes: number; lotes_2023: number; importe_2023: number; municipios_con_contratos: number; pct_lotes_un_licitador: number; por_tipo_organo: { tipo_organo: string; len: number; importe: number }[]; por_procedimiento: { procedimiento: string; len: number; importe: number }[] }
const ORG: Record<string, string> = { '1': 'Administración General del Estado', '2': 'Comunidad autónoma', '3': 'Entidad local', '4': 'Organismo de derecho público', '5': 'Otras entidades del sector público' }
const PROC: Record<string, string> = { '1': 'Abierto', '2': 'Restringido', '3': 'Negociado sin publicidad', '4': 'Negociado con publicidad', '9': 'Abierto simplificado' }
const F = 'Plataforma de Contratación del Sector Público · adjudicaciones de 2023 de ayuntamientos (por NIF del órgano)'

export function Contratacion() {
  const [res, setRes] = useState<Resumen | null>(null)
  const [k, setK] = useState('pct_un_licitador')
  const [ley, setLey] = useState<Leyenda | null>(null)
  const [geo, setGeo] = useState<GeoMeta | null>(null)
  const [tabla, setTabla] = useState<{ id: string; c: Record<string, number | null> }[]>([])
  useEffect(() => {
    getJSON<Resumen>('contratos/resumen.json').then(setRes).catch(() => setRes(null)); getGeoMeta().then(setGeo)
    getJSON<{ ids: string[]; cols: Record<string, (number | null)[]> }>('contratos/municipio_2023.json')
      .then((d) => setTabla(d.ids.map((id, i) => ({ id, c: Object.fromEntries(Object.keys(d.cols).map((c) => [c, d.cols[c][i]])) })))).catch(() => null)
  }, [])
  const vars: Variable[] = useMemo(() => [
    { key: 'ctr:2023:pct_un_licitador', label: 'Lotes adjudicados con un solo licitador', grupo: 'Contratación', unidad: '%', fuente: F },
    { key: 'ctr:2023:licitadores_medios', label: 'Licitadores medios por lote', grupo: 'Contratación', unidad: 'ofertas', fuente: F },
    { key: 'ctr:2023:pct_negociado_sin_pub', label: 'Importe por procedimiento negociado sin publicidad', grupo: 'Contratación', unidad: '% importe', fuente: F },
    { key: 'ctr:2023:hhi', label: 'Concentración de adjudicatarios (Herfindahl)', grupo: 'Contratación', unidad: '0-1', fuente: F, digits: 3 },
    { key: 'ctr:2023:importe_pc', label: 'Importe adjudicado', grupo: 'Contratación', unidad: '€/hab', fuente: F, digits: 0 },
  ], [])
  const variable = vars.find((v) => v.key.endsWith(':' + k)) ?? vars[0]
  if (!res) return <div className="p-3 text-sm text-zinc-500">Datos de contratación en preparación (descarga de unos 2 GB en curso).</div>
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold">Contratación pública · 2023</h1>
        <select className="sel" value={k} onChange={(e) => setK(e.target.value)}>{vars.map((v) => <option key={v.key} value={v.key.split(':')[2]}>{v.label}</option>)}</select>
      </div>
      <div className="panel p-2 text-xs text-zinc-500">
        {F}. Se toma la última versión de cada expediente y los lotes con fecha de adjudicación en 2023; los contratos menores no están incluidos. <b>Cobertura:</b> {res.nota}
        <b> Señales de revisión, no pruebas:</b> que haya un solo licitador puede deberse a un mercado pequeño o a una necesidad muy específica; el negociado sin publicidad es legal en los supuestos tasados por la Ley 9/2017. Los nombres de los adjudicatarios no se publican.
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <div className="panel p-2"><div className="kpi-label">Lotes adjudicados en 2023</div><div className="kpi-value">{fmt(res.lotes_2023, 0)}</div></div>
        <div className="panel p-2"><div className="kpi-label">Importe adjudicado (sin IVA)</div><div className="kpi-value">{fmt(res.importe_2023 / 1e9, 1)} mil M€</div></div>
        <div className="panel p-2"><div className="kpi-label">Lotes con un solo licitador</div><div className="kpi-value">{fmt(res.pct_lotes_un_licitador, 1)} %</div><div className="text-[10px] text-zinc-500">Sin derivados de acuerdo marco ni lotes con 0 ofertas</div></div>
        <div className="panel p-2 text-xs"><div className="kpi-label">Importe por procedimiento</div>{res.por_procedimiento.slice(0, 5).map((p) => <div key={p.procedimiento} className="flex justify-between"><span>{PROC[p.procedimiento] ?? `Código ${p.procedimiento}`}</span><span className="font-mono">{fmt((100 * p.importe) / res.importe_2023, 1)} %</span></div>)}</div>
      </div>
      <div className="panel relative min-h-[440px] flex-1 overflow-hidden">
        <MapView variable={variable} eid={null} onLeyenda={setLey} bloqueoNivel="municipio" />
        <div className="pointer-events-none absolute bottom-2 left-2"><LeyendaView l={ley} variable={variable} /></div>
      </div>
      <div className="panel p-3">
        <TablaOrdenable inicial="imp" filas={tabla} columnas={[
          { key: 'm', label: 'Municipio (órgano contratante)', valor: (r) => geo?.municipios[r.id] ?? r.id },
          { key: 'p', label: 'Provincia', valor: (r) => geo?.provincias[r.id.slice(0, 2)]?.nombre ?? '' },
          { key: 'l', label: 'Lotes', valor: (r) => r.c.lotes, num: true, render: (r) => fmt(r.c.lotes, 0) },
          { key: 'imp', label: 'Importe (€)', valor: (r) => r.c.importe, num: true, render: (r) => fmt(r.c.importe, 0) },
          { key: 'u', label: '% un licitador', valor: (r) => r.c.pct_un_licitador, num: true, render: (r) => fmt(r.c.pct_un_licitador, 1) },
          { key: 'lm', label: 'Licitadores medios', valor: (r) => r.c.licitadores_medios, num: true, render: (r) => fmt(r.c.licitadores_medios, 1) },
          { key: 'ng', label: '% negociado sin publ.', valor: (r) => r.c.pct_negociado_sin_pub, num: true, render: (r) => fmt(r.c.pct_negociado_sin_pub, 1) },
          { key: 'h', label: 'Herfindahl', valor: (r) => r.c.hhi, num: true, render: (r) => fmt(r.c.hhi, 3) },
        ]} />
        <div className="text-[10px] text-zinc-500">Tipos de órgano en el total: {res.por_tipo_organo.map((t) => `${ORG[t.tipo_organo] ?? t.tipo_organo}: ${fmt(t.len, 0)}`).join(' · ')}.</div>
      </div>
    </div>
  )
}
