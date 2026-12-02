import { useEffect, useMemo, useState } from 'react'
import { MapView, LeyendaView, type Leyenda } from '../components/MapView'
import { TablaOrdenable } from '../components/TablaOrdenable'
import { getJSON, getGeoMeta, type GeoMeta } from '../lib/data'
import { fmt, type Variable } from '../lib/vars'

interface Resumen { concesiones: number; importe_total: number; con_municipio: number; importe_con_municipio: number; importe_supramunicipal: number; supramunicipales: { nivel2: string; concesiones: number; importe: number }[]; por_anio: { anio: number; len: number; importe: number }[]; por_tipo: { tipo_benef: string; importe: number }[] }
const TIPOS: Record<string, string> = { sociedad: 'Sociedades', asociacion_fundacion_otras: 'Asociaciones, fundaciones y otras', ente_publico: 'Entes públicos', persona_fisica: 'Personas físicas', otro: 'Otros' }
const F = 'BDNS · concesiones de entidades locales (el ayuntamiento como concedente)'

export function Subvenciones() {
  const [res, setRes] = useState<Resumen | null>(null)
  const [anio, setAnio] = useState('2023')
  const [k, setK] = useState('importe_pc')
  const [ley, setLey] = useState<Leyenda | null>(null)
  const [geo, setGeo] = useState<GeoMeta | null>(null)
  const [tabla, setTabla] = useState<{ id: string; c: Record<string, number | null> }[]>([])
  useEffect(() => { getJSON<Resumen>('subvenciones/resumen.json').then(setRes).catch(() => setRes(null)); getGeoMeta().then(setGeo) }, [])
  const vars: Variable[] = useMemo(() => [
    { key: `sub:${anio}:importe_pc`, label: `Subvenciones concedidas por el ayuntamiento · ${anio}`, grupo: 'BDNS', unidad: '€/hab', fuente: F, digits: 0 },
    { key: `sub:${anio}:hhi`, label: `Concentración de beneficiarios (Herfindahl) · ${anio}`, grupo: 'BDNS', unidad: '0-1', fuente: F + '; personas jurídicas', digits: 3 },
    { key: `sub:${anio}:cuota_max`, label: `Cuota del mayor beneficiario · ${anio}`, grupo: 'BDNS', unidad: '0-1', fuente: F + '; personas jurídicas', digits: 3 },
    { key: `sub:${anio}:pct_asociacion_fundacion_otras`, label: `% a asociaciones y fundaciones · ${anio}`, grupo: 'BDNS', unidad: '%', fuente: F },
    { key: `sub:${anio}:pct_sociedad`, label: `% a sociedades mercantiles · ${anio}`, grupo: 'BDNS', unidad: '%', fuente: F },
    { key: `sub:${anio}:pct_persona_fisica`, label: `% a personas físicas · ${anio}`, grupo: 'BDNS', unidad: '%', fuente: F },
  ], [anio])
  const variable = vars.find((v) => v.key.endsWith(':' + k)) ?? vars[0]
  useEffect(() => {
    getJSON<{ ids: string[]; cols: Record<string, (number | null)[]> }>(`subvenciones/municipio_${anio}.json`)
      .then((d) => setTabla(d.ids.map((id, i) => ({ id, c: Object.fromEntries(Object.keys(d.cols).map((c) => [c, d.cols[c][i]])) })))).catch(() => setTabla([]))
  }, [anio])
  if (!res) return <div className="p-3 text-sm text-zinc-500">Datos de subvenciones en preparación.</div>
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold">Subvenciones públicas · entidades locales</h1>
        <select className="sel" value={anio} onChange={(e) => setAnio(e.target.value)}>{res.por_anio.map((a) => <option key={a.anio}>{a.anio}</option>)}</select>
        <select className="sel" value={k} onChange={(e) => setK(e.target.value)}>{vars.map((v) => <option key={v.key} value={v.key.split(':')[2]}>{v.label.split(' · ')[0]}</option>)}</select>
      </div>
      <div className="panel p-2 text-xs text-zinc-500">
        Fuente: Base de Datos Nacional de Subvenciones (API pública). Solo se pueden consultar las concesiones desde 2022. Aquí: concesiones de órganos locales asignadas a su municipio ({fmt((100 * res.importe_con_municipio) / res.importe_total, 0)} % del importe; diputaciones, mancomunidades y nombres ambiguos quedan fuera del mapa).
        <b> No se publica ningún nombre de beneficiario</b>: el tipo se deduce de la letra del NIF, y la concentración se calcula solo sobre personas jurídicas. Una concentración alta puede ser legítima (un único club, una única ONG local), así que es una señal para revisar, no una prueba.
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {res.por_anio.map((a) => <div key={a.anio} className="panel p-2"><div className="kpi-label">{a.anio}</div><div className="kpi-value">{fmt(a.importe / 1e6, 0)} M€</div><div className="text-[10px] text-zinc-500">{fmt(a.len, 0)} concesiones locales</div></div>)}
        <div className="panel p-2"><div className="kpi-label">Por tipo de beneficiario (2022-2024)</div>{res.por_tipo.map((t) => <div key={t.tipo_benef} className="flex justify-between text-xs"><span>{TIPOS[t.tipo_benef] ?? t.tipo_benef}</span><span className="font-mono">{fmt(t.importe / 1e6, 0)} M€</span></div>)}</div>
      </div>
      <div className="panel relative min-h-[440px] flex-1 overflow-hidden">
        <MapView variable={variable} eid={null} onLeyenda={setLey} bloqueoNivel="municipio" />
        <div className="pointer-events-none absolute bottom-2 left-2"><LeyendaView l={ley} variable={variable} /></div>
      </div>
      <div className="panel p-3">
        <div className="kpi-label mb-2">Diputaciones, cabildos, consejos insulares y mancomunidades (2022-2024): {fmt(res.importe_supramunicipal / 1e6, 0)} M€, el {fmt((100 * res.importe_supramunicipal) / res.importe_total, 0)} % del importe local</div>
        <TablaOrdenable inicial="i" max={40} filas={res.supramunicipales} columnas={[
          { key: 'n', label: 'Entidad concedente', valor: (r) => r.nivel2 },
          { key: 'c', label: 'Concesiones', valor: (r) => r.concesiones, num: true, render: (r) => fmt(r.concesiones, 0) },
          { key: 'i', label: 'Importe (M€)', valor: (r) => r.importe, num: true, render: (r) => fmt(r.importe / 1e6, 1) },
        ]} />
      </div>
      <div className="panel p-3">
        <TablaOrdenable inicial="imp" filas={tabla} columnas={[
          { key: 'm', label: 'Municipio', valor: (r) => geo?.municipios[r.id] ?? r.id },
          { key: 'p', label: 'Provincia', valor: (r) => geo?.provincias[r.id.slice(0, 2)]?.nombre ?? '' },
          { key: 'n', label: 'Concesiones', valor: (r) => r.c.n_concesiones, num: true, render: (r) => fmt(r.c.n_concesiones, 0) },
          { key: 'imp', label: 'Importe (€)', valor: (r) => r.c.importe, num: true, render: (r) => fmt(r.c.importe, 0) },
          { key: 'pc', label: '€/hab', valor: (r) => r.c.importe_pc, num: true, render: (r) => fmt(r.c.importe_pc, 1) },
          { key: 'h', label: 'Herfindahl', valor: (r) => r.c.hhi, num: true, render: (r) => fmt(r.c.hhi, 3) },
          { key: 'cm', label: 'Cuota mayor benef.', valor: (r) => r.c.cuota_max, num: true, render: (r) => fmt(r.c.cuota_max, 2) },
          { key: 'nb', label: 'Benef. jurídicos', valor: (r) => r.c.n_benef_juridicos, num: true, render: (r) => fmt(r.c.n_benef_juridicos, 0) },
        ]} />
      </div>
    </div>
  )
}
