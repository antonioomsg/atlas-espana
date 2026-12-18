import { useEffect, useMemo, useState } from 'react'
import { AvisoSinElecciones, useAtlas } from '../estado'
import { getElecMeta, getSimulador, type EleccionMeta, type SimuladorData } from '../lib/data'
import { dhondt } from '../lib/dhondt'
import { fmt } from '../lib/vars'
import { Hemiciclo } from '../components/Hemiciclo'
import { colorPartido } from '../lib/colores'

export function Simulador() {
  const { eid: eidGlobal, geo, catalogo } = useAtlas()
  const generales = catalogo.elecciones.filter((e) => e.id.startsWith('02'))
  const [eidSel, setEidSel] = useState<string | null>(null)
  const eid = eidSel ?? (eidGlobal?.startsWith('02') ? eidGlobal : generales[generales.length - 1]?.id ?? null)
  const [sim, setSim] = useState<SimuladorData | null>(null)
  const [meta, setMeta] = useState<EleccionMeta | null>(null)
  const [ajuste, setAjuste] = useState<Record<string, number>>({})
  const [umbral, setUmbral] = useState(3)
  const [prov, setProv] = useState<string>('28')
  useEffect(() => { if (eid) { setSim(null); setMeta(null); getSimulador(eid).then(setSim); getElecMeta(eid).then(setMeta) } }, [eid])
  const principales = useMemo(() => {
    if (!sim) return []
    const tot: Record<string, number> = {}
    for (const p of Object.values(sim.provincias)) for (const [k, v] of Object.entries(p.votos)) tot[k] = (tot[k] ?? 0) + v
    return Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 14)
  }, [sim])
  const resultado = useMemo(() => {
    if (!sim) return null
    const total: Record<string, number> = {}, porProv: Record<string, Record<string, number>> = {}
    for (const [pv, n] of Object.entries(sim.escanos)) {
      const d = sim.provincias[pv]; if (!d) continue
      const votos = Object.fromEntries(Object.entries(d.votos).map(([k, v]) => [k, Math.max(0, Math.round(v * (1 + (ajuste[k] ?? 0) / 100)))]))
      const r = dhondt(votos, n, d.blancos, umbral / 100)
      porProv[pv] = r
      for (const [k, x] of Object.entries(r)) total[k] = (total[k] ?? 0) + x
    }
    const oficial: Record<string, number> = {}
    for (const r of Object.values(sim.oficial)) for (const [k, x] of Object.entries(r)) oficial[k] = (oficial[k] ?? 0) + x
    return { total, porProv, oficial }
  }, [sim, ajuste, umbral])
  if (!eid) return <div className="p-3"><AvisoSinElecciones /></div>
  if (!sim || !resultado) return <div className="p-3 text-sm text-zinc-500">Cargando…</div>
  const filas = Object.keys({ ...resultado.total, ...resultado.oficial }).filter((k) => resultado.total[k] || resultado.oficial[k]).sort((a, b) => (resultado.total[b] ?? 0) - (resultado.total[a] ?? 0))
  const sumSim = Object.values(resultado.total).reduce((a, b) => a + b, 0)
  return (
    <div className="space-y-3 p-3">
      <div className="flex items-center gap-3"><h1 className="text-lg font-semibold">Simulador de escaños · Congreso</h1>
        <select className="sel" value={eid ?? ''} onChange={(e) => { setEidSel(e.target.value); setAjuste({}) }}>{generales.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}</select>
        <span className="text-xs text-zinc-500">Simulación matemática sobre resultados {meta?.provisional ? 'provisionales' : 'oficiales'}. No es una predicción electoral.</span></div>
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="panel space-y-2 p-3">
          <div className="kpi-label">Variación de votos por candidatura (en todas las provincias)</div>
          {principales.map(([k], i) => (
            <label key={k} className="flex items-center gap-2 text-xs">
              <span className="w-24 truncate" style={{ color: colorPartido(sim.partidos[k] ?? k, i) }}>{sim.partidos[k] ?? k}</span>
              <input type="range" min={-50} max={50} step={1} value={ajuste[k] ?? 0} onChange={(e) => setAjuste((a) => ({ ...a, [k]: +e.target.value }))} className="flex-1" />
              <span className="w-12 text-right font-mono">{(ajuste[k] ?? 0) > 0 ? '+' : ''}{ajuste[k] ?? 0} %</span>
            </label>
          ))}
          <label className="flex items-center gap-2 text-xs">Barrera electoral
            <input type="number" min={0} max={10} step={0.5} value={umbral} onChange={(e) => setUmbral(+e.target.value)} className="sel w-16" /> % de los votos válidos de la provincia</label>
          <button className="btn" onClick={() => { setAjuste({}); setUmbral(3) }}>Restablecer el resultado {meta?.provisional ? 'provisional' : 'oficial'}</button>
          <p className="text-[10px] text-zinc-500">D'Hondt por provincia (LOREG art. 163). Ceuta y Melilla eligen un diputado cada una, por mayoría. {meta?.provisional ? 'Datos provisionales, sin voto exterior (CERA): el reparto definitivo puede variar.' : 'Los votos incluyen el CERA.'} Las variaciones son multiplicativas: +10 % equivale a ×1,1 de los votos de esa candidatura en cada provincia.</p>
        </div>
        <div className="panel p-3 lg:col-span-2">
          <Hemiciclo escanos={resultado.total} siglas={sim.partidos} height={280} />
          <table className="tabla mt-2 w-full">
            <thead><tr><th>Candidatura</th><th className="!text-right">Simulado</th><th className="!text-right">{meta?.provisional ? 'Provisional (sin CERA)' : 'Oficial (Junta Electoral)'}</th><th className="!text-right">Diferencia</th></tr></thead>
            <tbody>{filas.map((k) => (
              <tr key={k}><td>{sim.partidos[k] ?? k}</td><td className="text-right font-mono">{resultado.total[k] ?? 0}</td><td className="text-right font-mono">{resultado.oficial[k] ?? 0}</td>
                <td className="text-right font-mono">{((resultado.total[k] ?? 0) - (resultado.oficial[k] ?? 0)) || ''}</td></tr>
            ))}</tbody>
            <tfoot><tr><td className="text-xs text-zinc-500">Total</td><td className="text-right font-mono">{sumSim}</td><td /><td /></tr></tfoot>
          </table>
        </div>
      </div>
      <div className="panel p-3">
        <div className="mb-2 flex items-center gap-2"><span className="kpi-label">Detalle por circunscripción</span>
          <select className="sel" value={prov} onChange={(e) => setProv(e.target.value)}>
            {Object.keys(sim.escanos).sort((a, b) => (geo?.provincias[a]?.nombre ?? a).localeCompare(geo?.provincias[b]?.nombre ?? b)).map((p) => <option key={p} value={p}>{geo?.provincias[p]?.nombre ?? p} ({sim.escanos[p]})</option>)}
          </select></div>
        <table className="tabla w-full">
          <thead><tr><th>Candidatura</th><th className="!text-right">Votos simulados</th><th className="!text-right">% válidos</th><th className="!text-right">Escaños</th></tr></thead>
          <tbody>{(() => {
            const d = sim.provincias[prov]
            const v = Object.fromEntries(Object.entries(d.votos).map(([k, x]) => [k, Math.round(x * (1 + (ajuste[k] ?? 0) / 100))]))
            const val = Object.values(v).reduce((a, b) => a + b, 0) + d.blancos
            return Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, x]) => (
              <tr key={k}><td>{sim.partidos[k] ?? k}</td><td className="text-right font-mono">{fmt(x, 0)}</td><td className="text-right font-mono">{fmt((100 * x) / val, 2)}</td><td className="text-right font-mono">{resultado.porProv[prov]?.[k] || ''}</td></tr>
            ))
          })()}</tbody>
        </table>
      </div>
    </div>
  )
}
