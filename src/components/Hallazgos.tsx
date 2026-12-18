import { useEffect, useState } from 'react'
import { Chart } from './Chart'
import { useAtlas } from '../estado'
import { getElec, getElecMeta, getSocio } from '../lib/data'
import { colorPartido } from '../lib/colores'
import { fmt } from '../lib/vars'
import { emparejar, pearson } from '../lib/stats'

// Hallazgos calculados en el navegador sobre los datos publicados (no son cifras fijas).
// Voto: generales de 2026 (avance provisional). Participación: 2023, porque el avance no la trae por sección.
const VOTO = '02202611'
const PREVIA = '02202307'
const PARTIDOS = ['PP', 'PSOE', 'VOX', 'FA']
const CAMBIO = ['PP', 'PSOE', 'VOX'] // FA no existía en 2023: no se compara con SUMAR
const RASGOS: [string, string, string][] = [
  ['renta', 'renta_neta_persona', 'Renta por persona'], ['p65', 'pct_65mas', '% de 65 y más años'], ['desempleo', 'fi_desempleo', '% de ingresos por desempleo'],
  ['densidad', 'densidad', 'Densidad'], ['espanola', 'pct_espanola', '% de nacionalidad española'], ['superior', 'pct_est_superior', '% con estudios superiores (Censo)'],
  ['ocupalta', 'pct_ocup_alta', '% directivos, profesionales y técnicos (Censo)'], ['propia', 'pct_cuenta_propia', '% ocupados por cuenta propia (Censo)'],
  ['paro', 'tasa_paro', 'Tasa de paro (Censo)'], ['pensionistas', 'pct_pensionistas', '% pensionistas (Censo)'],
]
const YS = ['part', ...PARTIDOS, ...CAMBIO.map((p) => 'd' + p)]

interface Fila { id: string; w: number; v: Record<string, number | null> }
interface Res {
  ids: Record<string, string>
  provisional: boolean
  n: number
  dec: Record<string, number>[]
  r: Record<string, Record<string, number>>
  intra: Record<string, { mediana: number; pos: number; total: number }>
  pesoTop: { prov: string; pct: number }[]
  sube: Record<string, number>
}

export function Hallazgos({ onExplorar }: { onExplorar: (y: string, x: string) => void }) {
  const { geo, eid, setEid } = useAtlas()
  const [res, setRes] = useState<Res | null>(null)
  const [error, setError] = useState(false)
  const [abierto, setAbierto] = useState(true)

  useEffect(() => {
    let cancel = false
    ;(async () => {
      const [e, a, me, ma, s] = await Promise.all([getElec(VOTO, 'seccion'), getElec(PREVIA, 'seccion'), getElecMeta(VOTO), getElecMeta(PREVIA), getSocio('seccion')])
      const id = Object.fromEntries(PARTIDOS.map((p) => [p, me.partidos.find((x) => x.familia === p)!.id]))
      const idPrev = Object.fromEntries(CAMBIO.map((p) => [p, ma.partidos.find((x) => x.familia === p)!.id]))
      // Provincias donde cada partido se presenta con su marca (el PP no lo hace en Navarra en 2026, por ejemplo).
      const presente = new Set<string>()
      e.ids.forEach((sec, i) => PARTIDOS.forEach((p) => { if (e.cols[id[p]][i]) presente.add(p + sec.slice(0, 2)) }))
      const rows: Fila[] = []
      e.ids.forEach((sec, i) => {
        const j = s.index!.get(sec), val = e.cols.validos[i]
        if (j == null || !val || e.cols[id.PP][i] == null) return // sin dato socioeconómico o desglose suprimido
        const v: Fila['v'] = {}
        for (const [k, col] of RASGOS) v[k] = s.cols[col]?.[j] ?? null
        if (RASGOS.some(([k]) => v[k] == null || !Number.isFinite(v[k]))) return
        const h = a.index!.get(sec)
        v.part = h != null && a.cols.censo[h] ? (100 * (a.cols.votantes[h] ?? 0)) / a.cols.censo[h]! : null
        for (const p of PARTIDOS) v[p] = presente.has(p + sec.slice(0, 2)) ? (100 * (e.cols[id[p]][i] ?? 0)) / val : null
        for (const p of CAMBIO) {
          const antes = h == null ? null : a.cols[idPrev[p]][h], vh = h == null ? null : a.cols.validos[h]
          v['d' + p] = v[p] == null || antes == null || !vh ? null : v[p]! - (100 * antes) / vh
        }
        rows.push({ id: sec, w: val, v })
      })
      const media = (g: Fila[], y: string) => { let x = 0, w = 0; for (const f of g) if (f.v[y] != null) { x += f.w * f.v[y]!; w += f.w } return w ? x / w : NaN }
      const corr = (g: Fila[], x: string, y: string) => { const p = emparejar(g.map((f) => f.id), g.map((f) => f.v[x]), g.map((f) => f.v[y]), g.map((f) => f.w)); return pearson(p.x, p.y, p.w) }
      // Deciles de renta con el mismo número de votos válidos
      const orden = [...rows].sort((p, q) => p.v.renta! - q.v.renta!)
      const total = orden.reduce((x, f) => x + f.w, 0)
      const grupos: Fila[][] = Array.from({ length: 10 }, () => [])
      let acum = 0
      for (const f of orden) { acum += f.w; grupos[Math.min(9, Math.floor((10 * acum) / total))].push(f) }
      const dec = grupos.map((g) => Object.fromEntries(YS.map((y) => [y, media(g, y)])))
      const r = Object.fromEntries(RASGOS.map(([x]) => [x, Object.fromEntries(YS.map((y) => [y, corr(rows, x, y)]))]))
      // Dentro de cada provincia: elimina diferencias entre territorios
      const porProv = new Map<string, Fila[]>()
      rows.forEach((f) => { const k = f.id.slice(0, 2); if (!porProv.has(k)) porProv.set(k, []); porProv.get(k)!.push(f) })
      const intra: Res['intra'] = {}
      for (const y of YS) {
        const rs = [...porProv.values()].map((g) => g.filter((f) => f.v[y] != null)).filter((g) => g.length > 50).map((g) => corr(g, 'renta', y)).filter(Number.isFinite).sort((p, q) => p - q)
        intra[y] = { mediana: rs[Math.floor(rs.length / 2)], pos: rs.filter((x) => x > 0).length, total: rs.length }
      }
      const tw = grupos[9].reduce((x, f) => x + f.w, 0)
      const pp = new Map<string, number>()
      grupos[9].forEach((f) => pp.set(f.id.slice(0, 2), (pp.get(f.id.slice(0, 2)) ?? 0) + f.w))
      const pesoTop = [...pp.entries()].sort((p, q) => q[1] - p[1]).slice(0, 2).map(([prov, v]) => ({ prov, pct: (100 * v) / tw }))
      const sube = Object.fromEntries(CAMBIO.map((p) => { const g = rows.filter((f) => f.v['d' + p] != null); return [p, (100 * g.filter((f) => f.v['d' + p]! > 0).reduce((x, f) => x + f.w, 0)) / g.reduce((x, f) => x + f.w, 0)] }))
      if (!cancel) setRes({ ids: id, provisional: !!me.provisional, n: rows.length, dec, r, intra, pesoTop, sube })
    })().catch(() => { if (!cancel) setError(true) })
    return () => { cancel = true }
  }, [])

  if (error) return <div className="panel p-3 text-sm text-red-500">No se han podido calcular los hallazgos. Recarga la página.</div>
  const pr = (n: number) => fmt(n, 2)
  const pt = (n: number) => `${n > 0 ? '+' : ''}${fmt(n)}`
  const nombreProv = (c: string) => geo?.provincias[c]?.nombre ?? c
  const d1 = res?.dec[0], d10 = res?.dec[9]
  const cab = (y: string) => (y === 'part' ? 'Particip. 2023' : y.startsWith('d') ? `Δ ${y.slice(1)}` : y)

  return (
    <div className="panel p-3">
      <button className="flex w-full items-center justify-between text-left" onClick={() => setAbierto((a) => !a)}>
        <span className="font-semibold">Hallazgos principales · generales de noviembre de 2026{res?.provisional ? ' (provisional)' : ''} por sección censal</span>
        <span className="text-xs text-zinc-500">{abierto ? 'Ocultar ▲' : 'Mostrar ▼'}</span>
      </button>
      {abierto && !res && <div className="mt-2 text-sm text-zinc-500">Calculando sobre unas 33.000 secciones…</div>}
      {abierto && res && d1 && d10 && (
        <div className="mt-3 space-y-3 text-sm">
          <div className="grid gap-3 lg:grid-cols-2">
            <div>
              <div className="kpi-label">Voto en 2026 por decil de renta (% válidos)</div>
              <Chart height={300} option={{
                legend: { top: 4 }, tooltip: { trigger: 'axis', valueFormatter: (v) => fmt(v as number) + ' %' },
                grid: { left: 40, right: 20, top: 40, bottom: 40 },
                xAxis: { type: 'category', data: res.dec.map((_, i) => `D${i + 1}`), name: 'Decil de renta neta por persona (de más pobre a más rica)', nameLocation: 'middle', nameGap: 26 },
                yAxis: { type: 'value' },
                series: PARTIDOS.map((p, i) => ({ name: p, type: 'line' as const, itemStyle: { color: colorPartido(p, i) }, data: res.dec.map((d) => +d[p].toFixed(1)) })),
              }} />
            </div>
            <div>
              <div className="kpi-label">Cambio 2023 → 2026 por decil de renta (puntos)</div>
              <Chart height={300} option={{
                legend: { top: 4 }, tooltip: { trigger: 'axis', valueFormatter: (v) => pt(v as number) + ' pp' },
                grid: { left: 40, right: 20, top: 40, bottom: 40 },
                xAxis: { type: 'category', data: res.dec.map((_, i) => `D${i + 1}`), name: 'Decil de renta neta por persona (de más pobre a más rica)', nameLocation: 'middle', nameGap: 26, axisLine: { onZero: false } },
                yAxis: { type: 'value', min: (v) => Math.floor(v.min) - 1, max: (v) => Math.ceil(v.max) },
                series: CAMBIO.map((p, i) => ({ name: p, type: 'bar' as const, itemStyle: { color: colorPartido(p, i) }, data: res.dec.map((d) => +d['d' + p].toFixed(1)) })),
              }} />
            </div>
          </div>
          <div className="overflow-auto">
            <table className="tabla w-full font-mono">
              <thead><tr><th>Asociación con… (r ponderado)</th>{YS.map((y) => <th key={y} className="!text-right">{cab(y)}</th>)}</tr></thead>
              <tbody>
                {RASGOS.map(([k, , n]) => (
                  <tr key={k}><td className="font-sans">{n}</td>
                    {YS.map((y) => { const v = res.r[k][y]; return <td key={y} className="text-right" style={{ color: Math.abs(v) >= 0.25 ? (v > 0 ? '#22c55e' : '#ef4444') : undefined }}>{pr(v)}</td> })}</tr>
                ))}
                <tr><td className="font-sans">Renta, dentro de cada provincia (mediana)</td>
                  {YS.map((y) => <td key={y} className="text-right" title={`${res.intra[y].pos} de ${res.intra[y].total} provincias con r > 0`}>{pr(res.intra[y].mediana)}</td>)}</tr>
              </tbody>
            </table>
            <div className="mt-1 text-[10px] text-zinc-500">n = {fmt(res.n, 0)} secciones con desglose publicado y datos del INE. Δ = cambio en puntos respecto a 2023. En verde y rojo, |r| ≥ 0,25. Cada partido se mide solo en las provincias donde se presenta con su marca. La participación es la de 2023, porque el avance de 2026 no la da por sección.</div>
          </div>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li><b>VOX crece casi en todas partes, y más en los barrios de renta baja.</b> Sube en secciones que suman el {fmt(res.sube.VOX, 0)} % de los votos: {pt(d1.dVOX)} puntos en el decil más pobre y {pt(d10.dVOX)} en el más rico. Dentro de cada provincia, el crecimiento es menor donde hay más renta en {res.intra.dVOX.total - res.intra.dVOX.pos} de {res.intra.dVOX.total}.</li>
            <li><b>El voto a VOX está ahora más ligado a la renta que en 2023.</b> Va del {fmt(d1.VOX)} % en el decil 1 al {fmt(d10.VOX)} % en el 10 (r = {pr(res.r.renta.VOX)}). Sigue siendo más bajo donde hay más mayores de 65 (r = {pr(res.r.p65.VOX)}). Ojo: si se comparan barrios de la misma provincia con iguales estudios, edad y empleo, la relación con la renta cambia de signo: lo que resta voto a VOX son los estudios superiores y la edad, no la renta en sí (ver «Perfil social del voto»).</li>
            <li><b>El PSOE sigue saliendo más en barrios de renta baja, y el PP en los de renta alta.</b> PSOE: {fmt(d1.PSOE)} % en el decil 1 y {fmt(d10.PSOE)} % en el 10. PP: {fmt(d1.PP)} % y {fmt(d10.PP)} %. Dentro de cada provincia, la renta se asocia al alza con el PP en {res.intra.PP.pos} de {res.intra.PP.total} y a la baja con el PSOE en {res.intra.PSOE.total - res.intra.PSOE.pos} de {res.intra.PSOE.total}. El decil más rico se concentra en {res.pesoTop.map((t) => `${nombreProv(t.prov)} (${fmt(t.pct, 0)} %)`).join(' y ')}.</li>
            <li><b>El PSOE baja en todos los deciles; el PP apenas se mueve.</b> PSOE: {pt(d1.dPSOE)} puntos en el decil 1 y {pt(d10.dPSOE)} en el 10. PP: {pt(d1.dPP)} y {pt(d10.dPP)}: pierde algo en los barrios pobres y gana algo en los ricos.</li>
            <li><b>Frente Amplio es sobre todo urbano.</b> Es la candidatura más asociada a la densidad (r = {pr(res.r.densidad.FA)}). No se compara con SUMAR: son candidaturas distintas y con otras alianzas territoriales.</li>
            <li><b>Participación: solo hay detalle por sección de 2023.</b> Entonces pasaba del {fmt(d1.part)} % en el decil más pobre al {fmt(d10.part)} % en el más rico. No se puede saber todavía si la subida general de 2026 ha reducido esa diferencia.</li>
          </ol>
          <div className="flex flex-wrap gap-2">
            {PARTIDOS.map((p) => <button key={p} className="btn" onClick={() => { if (eid !== VOTO) setEid(VOTO); onExplorar(`e:p:${res.ids[p]}`, 'renta_neta_persona') }}>Explorar {p} ~ renta ↓</button>)}
          </div>
          <div className="rounded-md bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
            <b>Cómo leerlo:</b> son relaciones entre territorios, no entre personas. Que VOX crezca más en barrios pobres no significa que lo voten las personas pobres (falacia ecológica), y el cambio de un barrio mezcla cambios de voto, de participación y de vecinos. Asociación no es causa. La renta es de 2022, los estudios y el empleo son del Censo, y los límites de algunas secciones han cambiado desde 2023. El voto exterior (CERA) queda fuera. Donde compiten partidos propios fuertes (Cataluña, País Vasco, Navarra, Galicia, Andalucía), bajan los porcentajes nacionales del PP y el PSOE.
          </div>
        </div>
      )}
    </div>
  )
}
