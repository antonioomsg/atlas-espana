import { useEffect, useState } from 'react'
import { AvisoSinElecciones, useAtlas } from '../estado'
import { fila, getElec, getSocio, getSimulador, participacion, type Columnar, type SimuladorData } from '../lib/data'
import { fmt } from '../lib/vars'
import { colorPartido } from '../lib/colores'
import { Chart } from '../components/Chart'
import { Hemiciclo } from '../components/Hemiciclo'
import { getJSON } from '../lib/data'

export function Resumen() {
  const { eid, meta, geo, catalogo } = useAtlas()
  const [socio, setSocio] = useState<Columnar | null>(null)
  const [ccaa, setCcaa] = useState<Columnar | null>(null)
  const [eccaa, setEccaa] = useState<Columnar | null>(null)
  const [sim, setSim] = useState<SimuladorData | null>(null)
  type C = { b: number; p: number; ic: [number, number] }
  const [eco, setEco] = useState<{ h1: { hipotesis: string; y: string; coef: Record<string, C>; media_y: number }[]; h1c: { hipotesis: string; y: string; coef: Record<string, C>; media_y: number }[]; anomalias_resumen: { total: number } } | null>(null)
  useEffect(() => { getJSON<typeof eco>('econometria/resultados.json').then(setEco).catch(() => setEco(null)) }, [])
  useEffect(() => { getSocio('nacional').then(setSocio); getSocio('ccaa').then(setCcaa) }, [])
  useEffect(() => { if (eid) { getElec(eid, 'ccaa').then(setEccaa); setSim(null); if (eid.startsWith('02')) getSimulador(eid).then(setSim) } }, [eid])
  const s = (k: string) => socio?.cols[k]?.[0] ?? null
  const t = meta?.totales_con_cera
  const tr = meta?.totales_residentes
  const partidos = (meta?.partidos ?? []).filter((p) => p.id !== 'OTROS')
  const escanos = Object.fromEntries(partidos.map((p) => [p.id, p.escanos]))
  const siglas = Object.fromEntries(partidos.map((p) => [p.id, p.siglas]))
  const nombreElec = catalogo.elecciones.find((e) => e.id === eid)?.nombre
  const kpis: [string, string][] = [
    ['Población residente (2022)', fmt(s('poblacion'), 0)],
    ['Renta neta media / persona', fmt(s('renta_neta_persona'), 0) + ' €'],
    ['Renta neta media / hogar', fmt(s('renta_neta_hogar'), 0) + ' €'],
    ['Población ≥ 65 años', fmt(s('pct_65mas')) + ' %'],
  ]
  if (t && tr && meta?.provisional) {
    const [a, b] = [...partidos].sort((x, y) => y.votos - x.votos)
    const pv = (n: number) => fmt((100 * n) / (t.validos || 1), 2)
    kpis.push(
      ['Participación residentes', fmt(participacion(tr)) + ' %'],
      ['Votos válidos (sin CERA)', fmt(t.validos, 0)],
      [`1.ª fuerza · ${a.siglas}`, `${pv(a.votos)} %`],
      [`2.ª fuerza · ${b.siglas}`, `${pv(b.votos)} %`],
    )
  } else if (t && tr) kpis.push(
    ['Electores (incl. CERA)', fmt(t.censo, 0)],
    ['Participación residentes', fmt(participacion(tr)) + ' %'],
    ['Votos válidos', fmt(t.validos, 0)],
    ['Mesas electorales', fmt(t.mesas, 0)],
  )
  const ccaaRows = ccaa && geo ? ccaa.ids.map((id, i) => {
    const j = eccaa?.index?.get(id)
    return { id, nombre: geo.ccaa[id], renta: ccaa.cols.renta_neta_persona[i], part: eccaa && j != null ? participacion(fila(eccaa, j)) : null }
  }).sort((a, b) => (b.renta ?? 0) - (a.renta ?? 0)) : []
  return (
    <div className="space-y-3 p-3">
      <div className="flex items-baseline justify-between">
        <h1 className="text-lg font-semibold">Resumen nacional</h1>
        <span className="text-xs text-zinc-500">{nombreElec ?? 'Sin elección cargada'} · ADRH 2022</span>
      </div>
      {!eid && <AvisoSinElecciones />}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {kpis.map(([k, v]) => <div key={k} className="panel p-3"><div className="kpi-label">{k}</div><div className="kpi-value">{v}</div></div>)}
      </div>
      {meta && (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="panel p-3">
            <div className="kpi-label mb-2">{meta.tipo === '04' ? 'Concejales electos por candidatura (municipios con datos por mesa)' : meta.tipo === '07' ? 'Escaños en el Parlamento Europeo (circunscripción única)' : meta.provisional ? 'Escaños en el Congreso (provisional, sin voto exterior)' : 'Escaños en el Congreso (D\'Hondt, igual al reparto oficial)'}</div>
            {meta.tipo !== '04' ? <Hemiciclo escanos={escanos} siglas={siglas} /> : (
              <Chart height={260} option={{ grid: { left: 90, right: 60, top: 4, bottom: 4 }, xAxis: { type: 'value', show: false }, yAxis: { type: 'category', inverse: true, data: partidos.filter((p) => p.escanos).sort((a, b) => b.escanos - a.escanos).slice(0, 10).map((p) => p.siglas) }, series: [{ type: 'bar', data: partidos.filter((p) => p.escanos).sort((a, b) => b.escanos - a.escanos).slice(0, 10).map((p, i) => ({ value: p.escanos, itemStyle: { color: colorPartido(p.siglas, i) } })), label: { show: true, position: 'right' } }] }} />
            )}
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {partidos.filter((p) => p.escanos).sort((a, b) => b.escanos - a.escanos).map((p, i) => (
                <span key={p.id} className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: colorPartido(p.siglas, i) }} />{p.siglas} <b className="font-mono">{p.escanos}</b></span>
              ))}
            </div>
            {sim && <div className="mt-1 text-[10px] text-zinc-500">Total: {Object.values(escanos).reduce((a, b) => a + b, 0)} escaños en {Object.keys(sim.escanos).length} circunscripciones.</div>}
          </div>
          <div className="panel p-3">
            <div className="kpi-label mb-2">Votos por candidatura (% válidos, {meta.provisional ? 'sin' : 'incl.'} CERA)</div>
            <Chart height={330} option={{
              grid: { left: 90, right: 60, top: 4, bottom: 4 },
              xAxis: { type: 'value', show: false }, yAxis: { type: 'category', inverse: true, data: partidos.slice(0, 14).map((p) => p.siglas) },
              tooltip: { trigger: 'axis' },
              series: [{ type: 'bar', data: partidos.slice(0, 14).map((p, i) => ({ value: +((100 * p.votos) / (t?.validos || 1)).toFixed(2), itemStyle: { color: colorPartido(p.siglas, i) } })), label: { show: true, position: 'right', formatter: (d) => `${fmt(d.value as number, 2)} %`, fontSize: 10 } }],
            }} />
          </div>
        </div>
      )}
      {eco && (() => {
        const c = eco.h1c.find((x) => x.hipotesis === 'H1c' && x.y === 'i_tk_ccaa_pc')!
        const e = eco.h1c.find((x) => x.hipotesis === 'H1-conjunto' && x.y === 'i_tk_estado_pc')!
        const p = (q: number) => (q < 0.001 ? 'p < 0,001' : `p = ${fmt(q, 3)}`)
        return (
          <a href="#/econometria" className="panel block p-3 hover:border-sky-500">
            <div className="kpi-label mb-2">KPI de transparencia · reparto de transferencias a ayuntamientos (2015-2023)</div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div><div className="text-xs text-zinc-500">Prima de alineamiento con la CCAA (transferencias de capital)</div><div className="kpi-value">+{fmt(c.coef.alineado_ccaa_f.b, 1)} €/hab</div><div className="text-[11px] text-zinc-500">IC 95 % {fmt(c.coef.alineado_ccaa_f.ic[0], 1)} a {fmt(c.coef.alineado_ccaa_f.ic[1], 1)} · {p(c.coef.alineado_ccaa_f.p)} · media {fmt(c.media_y, 1)} €/hab</div></div>
              <div><div className="text-xs text-zinc-500">Prima de alineamiento con el Estado (descontada la CCAA)</div><div className="kpi-value">{e.coef.alineado_estado_f.b >= 0 ? '+' : ''}{fmt(e.coef.alineado_estado_f.b, 1)} €/hab</div><div className="text-[11px] text-zinc-500">IC 95 % {fmt(e.coef.alineado_estado_f.ic[0], 1)} a {fmt(e.coef.alineado_estado_f.ic[1], 1)} · {p(e.coef.alineado_estado_f.p)}</div></div>
              <div><div className="text-xs text-zinc-500">Señales de revisión (transferencias &gt; 3σ de lo esperado)</div><div className="kpi-value">{fmt(eco.anomalias_resumen.total, 0)}</div><div className="text-[11px] text-zinc-500">Señales para investigar, no pruebas</div></div>
            </div>
            <div className="mt-2 text-[11px] text-zinc-500">Misma metodología para todos los partidos. Son asociaciones condicionadas, no pruebas de favoritismo. Detalle, sensibilidad y placebos en «Investigación econométrica» →</div>
          </a>
        )
      })()}
      <div className="panel p-3">
        <div className="kpi-label mb-2">Comunidades autónomas: renta neta media por persona{eccaa ? ' y participación' : ''}</div>
        <Chart height={360} option={{
          grid: { left: 150, right: 50, top: 50, bottom: 20 },
          legend: { top: 0 },
          tooltip: { trigger: 'axis' },
          xAxis: [{ type: 'value', name: '€', position: 'bottom', axisLabel: { formatter: (v: number) => fmt(v, 0) } }, ...(eccaa ? [{ type: 'value' as const, name: '%', position: 'top' as const, min: 40, max: 90 }] : [])],
          yAxis: { type: 'category', inverse: true, data: ccaaRows.map((r) => r.nombre) },
          series: [
            { name: 'Renta neta / persona (€)', type: 'bar', data: ccaaRows.map((r) => Math.round(r.renta ?? 0)), itemStyle: { color: '#3b82f6' } },
            ...(eccaa ? [{ name: 'Participación (%)', type: 'scatter' as const, xAxisIndex: 1, data: ccaaRows.map((r) => r.part == null ? null : +r.part.toFixed(1)), itemStyle: { color: '#f59e0b' } }] : []),
          ],
        }} />
      </div>
    </div>
  )
}
