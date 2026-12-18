import { useEffect, useState } from 'react'
import { getElec, getSocio, participacion, type Nivel } from '../lib/data'
import { fmt, SOCIO_VARS } from '../lib/vars'
import { colorPartido } from '../lib/colores'
import { useAtlas } from '../estado'
import { Chart } from './Chart'
import { FichaMunicipal } from './FichaMunicipal'

export function padres(nivel: Nivel, id: string, prov2ccaa: (p: string) => string): [Nivel, string][] {
  const out: [Nivel, string][] = [[nivel, id]]
  if (nivel === 'seccion') out.push(['municipio', id.slice(0, 5)])
  if (nivel === 'seccion' || nivel === 'municipio') out.push(['provincia', id.slice(0, 2)])
  if (nivel !== 'ccaa' && nivel !== 'nacional') out.push(['ccaa', prov2ccaa(id.slice(0, 2))])
  if (nivel !== 'nacional') out.push(['nacional', 'ES'])
  return out
}

const ETQ: Record<Nivel, string> = { seccion: 'Sección', municipio: 'Municipio', provincia: 'Provincia', ccaa: 'CCAA', nacional: 'España' }

export function Ficha({ sel, onClose }: { sel: { nivel: Nivel; id: string; nombre: string }; onClose: () => void }) {
  const { eid, meta, geo } = useAtlas()
  const [filas, setFilas] = useState<{ nivel: Nivel; id: string; socio: Record<string, number | null>; elec: Record<string, number | null> | null }[]>([])
  useEffect(() => {
    if (!geo) return
    const cadena = padres(sel.nivel, sel.id, (p) => geo.provincias[p]?.ccaa)
    Promise.all(cadena.map(async ([n, id]) => {
      const s = await getSocio(n)
      const i = s.index!.get(id)
      const socio: Record<string, number | null> = {}
      for (const k of Object.keys(s.cols)) socio[k] = i == null ? null : s.cols[k][i]
      let elec: Record<string, number | null> | null = null
      if (eid) {
        const e = await getElec(eid, n).catch(() => null)
        const j = e?.index!.get(id)
        if (e && j != null) { elec = {}; for (const k of Object.keys(e.cols)) elec[k] = e.cols[k][j] }
      }
      return { nivel: n, id, socio, elec }
    })).then(setFilas)
  }, [sel, eid, geo])
  const yo = filas[0]
  const partidos = (meta?.partidos ?? []).filter((p) => p.id !== 'OTROS')
  const pct = (e: Record<string, number | null> | null, k: string) => (e && e.validos ? (100 * (e[k] ?? 0)) / e.validos : null)
  const top = yo?.elec ? [...partidos].sort((a, b) => (yo.elec![b.id] ?? 0) - (yo.elec![a.id] ?? 0)).slice(0, 10) : []
  const nac = filas.find((f) => f.nivel === 'nacional')
  return (
    <div className="panel flex h-full flex-col overflow-hidden">
      <div className="flex items-start justify-between border-b border-zinc-200 p-3 dark:border-zinc-800">
        <div>
          <div className="kpi-label">{ETQ[sel.nivel]} · {sel.id}</div>
          <div className="font-semibold">{sel.nombre}</div>
        </div>
        <button className="btn" onClick={onClose} aria-label="Cerrar ficha">✕</button>
      </div>
      <div className="flex-1 space-y-4 overflow-auto p-3">
        {yo?.elec && (
          <div>
            <div className="mb-1 grid grid-cols-3 gap-2">
              {yo.elec.censo != null ? <div><div className="kpi-label">Electores</div><div className="font-mono">{fmt(yo.elec.censo, 0)}</div></div>
                : <div><div className="kpi-label">Votos válidos</div><div className="font-mono">{fmt(yo.elec.validos, 0)}</div></div>}
              <div><div className="kpi-label">Participación</div><div className="font-mono">{participacion(yo.elec) == null ? '—' : `${fmt(participacion(yo.elec))} %`}</div></div>
              <div><div className="kpi-label">Blancos/nulos</div><div className="font-mono">{fmt(yo.elec.blancos, 0)}/{fmt(yo.elec.nulos, 0)}</div></div>
            </div>
            <Chart height={Math.max(160, top.length * 24)} option={{
              grid: { left: 70, right: 70, top: 4, bottom: 4 },
              xAxis: { type: 'value', show: false }, yAxis: { type: 'category', inverse: true, data: top.map((p) => p.siglas), axisLabel: { fontSize: 11 } },
              tooltip: { trigger: 'axis', valueFormatter: (v) => fmt(v as number) + ' %' },
              series: [{ type: 'bar', data: top.map((p, i) => ({ value: pct(yo.elec, p.id), itemStyle: { color: colorPartido(p.siglas, i) } })),
                label: { show: true, position: 'right', formatter: (d) => `${fmt(d.value as number)} %  (${(((d.value as number) - (pct(nac?.elec ?? null, top[d.dataIndex].id) ?? 0)) >= 0 ? '+' : '')}${fmt((d.value as number) - (pct(nac?.elec ?? null, top[d.dataIndex].id) ?? 0))})`, fontSize: 10 } }],
            }} />
            <div className="text-[10px] text-zinc-500">% sobre votos válidos. Entre paréntesis, diferencia en puntos con España.{meta?.provisional && ` ${meta.provisional.etiqueta}. «—»: la fuente provisional no da ese dato.`}</div>
          </div>
        )}
        {sel.nivel === 'municipio' && <FichaMunicipal id={sel.id} />}
        <table className="tabla w-full">
          <thead><tr><th>Indicador</th>{filas.map((f) => <th key={f.nivel} className="!text-right">{ETQ[f.nivel]}</th>)}</tr></thead>
          <tbody>
            {yo?.elec && (
              <tr><td>Participación (%)</td>{filas.map((f) => <td key={f.nivel} className="text-right font-mono">{f.elec ? fmt(participacion(f.elec)) : '—'}</td>)}</tr>
            )}
            {SOCIO_VARS.map((v) => (
              <tr key={v.key}><td title={v.fuente}>{v.label} <span className="text-zinc-500">({v.unidad})</span></td>
                {filas.map((f) => <td key={f.nivel} className="text-right font-mono">{fmt(f.socio[v.key], v.digits ?? 1)}</td>)}</tr>
            ))}
          </tbody>
        </table>
        <p className="text-[10px] text-zinc-500">Datos agregados de residentes (INE ADRH, ingresos 2022) y resultados por mesa (Interior). Asociaciones territoriales, no individuales.</p>
      </div>
    </div>
  )
}
