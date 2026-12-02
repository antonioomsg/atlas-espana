import { useEffect, useState } from 'react'
import { Buscador } from '../components/Buscador'
import { Chart } from '../components/Chart'
import { useAtlas } from '../estado'
import { getElec, getSocio, type Nivel } from '../lib/data'
import { fmt, SOCIO_VARS } from '../lib/vars'
import { colorPartido } from '../lib/colores'

interface T { nivel: Nivel; id: string; nombre: string }
interface Fila extends T { socio: Record<string, number | null>; elec: Record<string, number | null> | null }
const NIV: Record<string, Nivel> = { c: 'ccaa', p: 'provincia', m: 'municipio' }

export function Comparador() {
  const { eid, meta } = useAtlas()
  const [ts, setTs] = useState<T[]>([{ nivel: 'nacional', id: 'ES', nombre: 'España' }])
  const [filas, setFilas] = useState<Fila[]>([])
  useEffect(() => {
    Promise.all(ts.map(async (t) => {
      const s = await getSocio(t.nivel); const i = s.index!.get(t.id)
      const socio = Object.fromEntries(Object.keys(s.cols).map((k) => [k, i == null ? null : s.cols[k][i]]))
      let elec = null
      if (eid) { const e = await getElec(eid, t.nivel); const j = e.index!.get(t.id); if (j != null) elec = Object.fromEntries(Object.keys(e.cols).map((k) => [k, e.cols[k][j]])) }
      return { ...t, socio, elec }
    })).then(setFilas)
  }, [ts, eid])
  const partidos = (meta?.partidos ?? []).filter((p) => p.id !== 'OTROS').slice(0, 10)
  return (
    <div className="space-y-3 p-3">
      <h1 className="text-lg font-semibold">Comparador territorial</h1>
      <div className="panel flex flex-wrap items-center gap-2 p-2">
        <div className="w-96"><Buscador placeholder="Añadir territorio…" onPick={(r) => r.tipo !== 'cp' && setTs((x) => x.length >= 6 || x.some((t) => t.id === r.id && t.nivel === NIV[r.tipo]) ? x : [...x, { nivel: NIV[r.tipo], id: r.id, nombre: r.nombre }])} /></div>
        {ts.map((t) => (
          <span key={t.nivel + t.id} className="flex items-center gap-1 rounded-full bg-zinc-200 px-2 py-0.5 text-xs dark:bg-zinc-800">
            {t.nombre}<button aria-label={`Quitar ${t.nombre}`} onClick={() => setTs((x) => x.filter((y) => y !== t))}>✕</button>
          </span>
        ))}
        <span className="text-xs text-zinc-500">Hasta 6 territorios</span>
      </div>
      {eid && filas.some((f) => f.elec) && (
        <div className="panel p-3">
          <div className="kpi-label mb-1">Voto por candidatura (% válidos)</div>
          <Chart height={320} option={{
            legend: { top: 0 }, tooltip: { trigger: 'axis' }, grid: { left: 50, right: 10, top: 30, bottom: 30 },
            xAxis: { type: 'category', data: partidos.map((p) => p.siglas) }, yAxis: { type: 'value', name: '%' },
            series: filas.map((f) => ({ name: f.nombre, type: 'bar', data: partidos.map((p) => f.elec && f.elec.validos ? +((100 * (f.elec[p.id] ?? 0)) / f.elec.validos).toFixed(2) : null) })),
          }} />
          <div className="flex flex-wrap gap-2 text-[10px] text-zinc-500">{partidos.map((p, i) => <span key={p.id} style={{ color: colorPartido(p.siglas, i) }}>■ {p.siglas}</span>)}</div>
        </div>
      )}
      <div className="panel overflow-auto p-3">
        <table className="tabla w-full">
          <thead><tr><th>Indicador</th>{filas.map((f) => <th key={f.nivel + f.id} className="!text-right">{f.nombre}</th>)}</tr></thead>
          <tbody>
            {eid && <tr><td>Participación (%)</td>{filas.map((f) => <td key={f.id} className="text-right font-mono">{f.elec ? fmt(100 * (f.elec.votantes ?? 0) / (f.elec.censo || 1)) : '—'}</td>)}</tr>}
            {SOCIO_VARS.map((v) => <tr key={v.key}><td>{v.label} <span className="text-zinc-500">({v.unidad})</span></td>{filas.map((f) => <td key={f.id} className="text-right font-mono">{fmt(f.socio[v.key], v.digits ?? 1)}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </div>
  )
}
