import { useEffect, useState } from 'react'
import { Chart } from './Chart'
import { useAtlas } from '../estado'
import { getElec, getElecMeta, getSocio } from '../lib/data'
import { colorPartido } from '../lib/colores'
import { fmt } from '../lib/vars'
import { deciles, emparejar, pearson } from '../lib/stats'

// Hallazgos principales calculados en el navegador sobre los datos publicados (no son cifras fijas).
const PARTIDOS = ['PP', 'PSOE', 'VOX', 'SUMAR']

interface Res {
  n: number
  dec: { decil: number; xMax: number; part: number; p: Record<string, number> }[]
  r: Record<string, Record<string, number>>
  intra: Record<string, { mediana: number; pos: number; total: number }>
  pesoTop: { prov: string; pct: number }[]
}

export function Hallazgos({ onExplorar }: { onExplorar: (y: string, x: string) => void }) {
  const { geo } = useAtlas()
  // Los hallazgos se refieren siempre a las generales de 2023, sea cual sea la elección seleccionada.
  const eid = '02202307'
  const [meta, setMeta] = useState<import('../lib/data').EleccionMeta | null>(null)
  useEffect(() => { getElecMeta(eid).then(setMeta).catch(() => setMeta(null)) }, [])
  const [res, setRes] = useState<Res | null>(null)
  const [abierto, setAbierto] = useState(true)

  useEffect(() => {
    if (!eid || !meta) return
    let cancel = false
    ;(async () => {
      const [e, s] = await Promise.all([getElec(eid, 'seccion'), getSocio('seccion')])
      const ids = meta.partidos.filter((p) => PARTIDOS.includes(p.siglas))
      // Filas: secciones con desglose publicado (≥ 100 electores) y dato de renta.
      const rows: { id: string; w: number; v: Record<string, number> }[] = []
      e.ids.forEach((id, i) => {
        const j = s.index!.get(id)
        const c = e.cols
        if (j == null || !c.validos[i] || (c.censo[i] ?? 0) < 100 || c[ids[0].id][i] == null) return
        const v: Record<string, number | null> = {
          renta: s.cols.renta_neta_persona[j], p65: s.cols.pct_65mas[j], desempleo: s.cols.fi_desempleo[j],
          densidad: s.cols.densidad[j], espanola: s.cols.pct_espanola[j],
          propia: s.cols.pct_cuenta_propia?.[j] ?? null, superior: s.cols.pct_est_superior?.[j] ?? null, ocupalta: s.cols.pct_ocup_alta?.[j] ?? null,
          paro: s.cols.tasa_paro?.[j] ?? null, pensionistas: s.cols.pct_pensionistas?.[j] ?? null,
          part: (100 * (c.votantes[i] ?? 0)) / (c.censo[i] || 1),
        }
        for (const p of ids) v[p.siglas] = (100 * (c[p.id][i] ?? 0)) / (c.validos[i] || 1)
        if (Object.values(v).some((x) => x == null || !Number.isFinite(x))) return
        rows.push({ id, w: c.censo[i]!, v: v as Record<string, number> })
      })
      const col = (k: string) => rows.map((r) => r.v[k])
      const w = rows.map((r) => r.w)
      const renta = col('renta')
      const ys = ['part', ...PARTIDOS]
      // Deciles de renta ponderados por censo
      const d0 = deciles(renta, col('part'), w)
      const dp = Object.fromEntries(PARTIDOS.map((p) => [p, deciles(renta, col(p), w)]))
      const dec = d0.map((d, i) => ({ decil: d.decil, xMax: d.xMax, part: d.y, p: Object.fromEntries(PARTIDOS.map((p) => [p, dp[p][i].y])) }))
      // Correlaciones ponderadas
      const r: Res['r'] = {}
      for (const x of ['renta', 'p65', 'desempleo', 'densidad', 'espanola', 'propia', 'superior', 'ocupalta', 'paro', 'pensionistas']) {
        r[x] = Object.fromEntries(ys.map((y) => [y, pearson(col(x), col(y), w)]))
      }
      // Dentro de cada provincia: elimina diferencias entre territorios
      const porProv = new Map<string, typeof rows>()
      rows.forEach((row) => { const k = row.id.slice(0, 2); if (!porProv.has(k)) porProv.set(k, []); porProv.get(k)!.push(row) })
      const intra: Res['intra'] = {}
      for (const y of ys) {
        const rs: number[] = []
        for (const g of porProv.values()) {
          if (g.length <= 50) continue
          const p = emparejar(g.map((x) => x.id), g.map((x) => x.v.renta), g.map((x) => x.v[y]), g.map((x) => x.w))
          const rr = pearson(p.x, p.y, p.w)
          if (Number.isFinite(rr)) rs.push(rr)
        }
        rs.sort((a, b) => a - b)
        intra[y] = { mediana: rs[Math.floor(rs.length / 2)], pos: rs.filter((x) => x > 0).length, total: rs.length }
      }
      // ¿Dónde está el decil más rico?
      const corte = dec[8].xMax
      const top = rows.filter((x) => x.v.renta > corte)
      const tw = top.reduce((a, b) => a + b.w, 0)
      const pp = new Map<string, number>()
      top.forEach((x) => pp.set(x.id.slice(0, 2), (pp.get(x.id.slice(0, 2)) ?? 0) + x.w))
      const pesoTop = [...pp.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([prov, v]) => ({ prov, pct: (100 * v) / tw }))
      if (!cancel) setRes({ n: rows.length, dec, r, intra, pesoTop })
    })()
    return () => { cancel = true }
  }, [eid, meta])

  if (!eid || !meta) return null
  const pid = (s: string) => meta.partidos.find((p) => p.siglas === s)?.id
  const primero = res?.dec[0], ultimo = res?.dec[res.dec.length - 1]
  const pr = (n: number) => fmt(n, 2)
  const nombreProv = (c: string) => geo?.provincias[c]?.nombre ?? c

  return (
    <div className="panel p-3">
      <button className="flex w-full items-center justify-between text-left" onClick={() => setAbierto((a) => !a)}>
        <span className="font-semibold">Hallazgos principales · {meta.partidos.length ? 'generales 2023' : ''} por sección censal</span>
        <span className="text-xs text-zinc-500">{abierto ? 'Ocultar ▲' : 'Mostrar ▼'}</span>
      </button>
      {abierto && !res && <div className="mt-2 text-sm text-zinc-500">Calculando sobre ~36.000 secciones…</div>}
      {abierto && res && primero && ultimo && (
        <div className="mt-3 space-y-3 text-sm">
          <div className="grid gap-3 lg:grid-cols-2">
            <div>
            <div className="kpi-label">Voto y participación por decil de renta</div>
            <Chart height={300} option={{
              legend: { top: 4 }, tooltip: { trigger: 'axis', valueFormatter: (v) => fmt(v as number) + ' %' },
              grid: { left: 40, right: 40, top: 50, bottom: 40 },
              xAxis: { type: 'category', data: res.dec.map((d) => `D${d.decil}`), name: 'Decil de renta neta por persona (de más pobre a más rica)', nameLocation: 'middle', nameGap: 26 },
              yAxis: [{ type: 'value', name: '% válidos' }, { type: 'value', name: 'Particip. %', min: 55, max: 85 }],
              series: [
                ...PARTIDOS.map((p, i) => ({ name: p, type: 'line' as const, smooth: true, itemStyle: { color: colorPartido(p, i) }, data: res.dec.map((d) => +d.p[p].toFixed(1)) })),
                { name: 'Participación', type: 'bar' as const, yAxisIndex: 1, itemStyle: { color: '#94a3b8', opacity: 0.35 }, data: res.dec.map((d) => +d.part.toFixed(1)) },
              ],
            }} />
            </div>
            <div className="overflow-auto">
              <table className="tabla w-full font-mono">
                <thead><tr><th>Asociación con… (r ponderado)</th><th className="!text-right">Particip.</th>{PARTIDOS.map((p) => <th key={p} className="!text-right">{p}</th>)}</tr></thead>
                <tbody>
                  {([['renta', 'Renta por persona'], ['p65', '% de 65 y más años'], ['desempleo', '% de ingresos por desempleo'], ['densidad', 'Densidad'], ['espanola', '% de nacionalidad española'], ['superior', '% con estudios superiores (Censo)'], ['ocupalta', '% directivos, profesionales y técnicos (Censo)'], ['propia', '% ocupados por cuenta propia (Censo)'], ['paro', 'Tasa de paro (Censo)'], ['pensionistas', '% pensionistas (Censo)']] as const).map(([k, n]) => (
                    <tr key={k}><td className="font-sans">{n}</td>
                      {['part', ...PARTIDOS].map((y) => {
                        const v = res.r[k][y]
                        return <td key={y} className="text-right" style={{ color: Math.abs(v) >= 0.25 ? (v > 0 ? '#22c55e' : '#ef4444') : undefined }}>{pr(v)}</td>
                      })}</tr>
                  ))}
                  <tr><td className="font-sans">Renta, dentro de cada provincia (mediana)</td>
                    {['part', ...PARTIDOS].map((y) => <td key={y} className="text-right" title={`${res.intra[y].pos} de ${res.intra[y].total} provincias con r > 0`}>{pr(res.intra[y].mediana)}</td>)}</tr>
                </tbody>
              </table>
              <div className="mt-1 text-[10px] text-zinc-500">n = {fmt(res.n, 0)} secciones con 100 o más electores y dato de renta. En verde y rojo, |r| ≥ 0,25. Pasa el ratón por la última fila para ver en cuántas provincias la relación es positiva.</div>
            </div>
          </div>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li><b>La renta es lo que más se asocia con la participación.</b> Pasa del {fmt(primero.part)} % en el decil más pobre al {fmt(ultimo.part)} % en el más rico (r = {pr(res.r.renta.part)}). Dentro de cada provincia la relación es positiva en {res.intra.part.pos} de {res.intra.part.total}. Donde pesan más las prestaciones por desempleo, menos se vota (r = {pr(res.r.desempleo.part)}).</li>
            <li><b>El PSOE sale más en barrios de renta baja; el PP, en los de renta alta.</b> PSOE: {fmt(primero.p.PSOE)} % en el decil 1 y {fmt(ultimo.p.PSOE)} % en el 10. PP: {fmt(primero.p.PP)} % y {fmt(ultimo.p.PP)} %. Dentro de cada provincia, la renta se asocia al alza con el PP en {res.intra.PP.pos} de {res.intra.PP.total} y a la baja con el PSOE en {res.intra.PSOE.total - res.intra.PSOE.pos} de {res.intra.PSOE.total}: no se explica por la mezcla entre provincias. El decil más rico se concentra en {res.pesoTop.map((t) => `${nombreProv(t.prov)} (${fmt(t.pct, 0)} %)`).join(' y ')}.</li>
            <li><b>VOX está menos ligado a la renta y más a la edad.</b> Su mejor resultado está en el decil más pobre ({fmt(primero.p.VOX)} %), pero apenas cambia en el resto. Pierde peso donde hay más mayores de 65 (r = {pr(res.r.p65.VOX)}).</li>
            <li><b>SUMAR es urbano, no de un nivel de renta.</b> Su relación con la renta es casi nula (r = {pr(res.r.renta.SUMAR)}) y es la candidatura más asociada a la densidad (r = {pr(res.r.densidad.SUMAR)}).</li>
            <li><b>Las zonas envejecidas votan más y algo más al PP</b> (r = {pr(res.r.p65.part)} con la participación y {pr(res.r.p65.PP)} con el PP).</li>
            <li><b>Educación, ocupación y empleo (Censo 2023).</b> % con estudios superiores frente a participación: r = {pr(res.r.superior.part)}; frente a PP: {pr(res.r.superior.PP)}; frente a PSOE: {pr(res.r.superior.PSOE)}; frente a VOX: {pr(res.r.superior.VOX)}. Tasa de paro frente a participación: r = {pr(res.r.paro.part)}; frente a PSOE: {pr(res.r.paro.PSOE)}. % por cuenta propia frente a PP: {pr(res.r.propia.PP)}; frente a VOX: {pr(res.r.propia.VOX)}. Educación, ocupación y renta están muy correlacionadas entre sí: usa la regresión multivariante de abajo para separar sus efectos.</li>
          </ol>
          <div className="flex flex-wrap gap-2">
            {PARTIDOS.map((p) => pid(p) && <button key={p} className="btn" onClick={() => onExplorar(`e:p:${pid(p)}`, 'renta_neta_persona')}>Explorar {p} ~ renta ↓</button>)}
            <button className="btn" onClick={() => onExplorar('e:participacion', 'renta_neta_persona')}>Explorar participación ~ renta ↓</button>
          </div>
          <div className="rounded-md bg-amber-500/10 p-2 text-xs text-amber-700 dark:text-amber-300">
            <b>Cómo leerlo:</b> son relaciones entre territorios, no entre personas. Que los barrios ricos voten más al PP no significa que cada persona rica vote al PP (falacia ecológica). Asociación no es causa: la renta va unida a la edad, la educación y el tipo de municipio. La renta es de 2022 y la elección de julio de 2023; el voto exterior (CERA) queda fuera. En Cataluña y el País Vasco compiten partidos propios, lo que reduce los porcentajes nacionales del PP y el PSOE en esas zonas.
          </div>
        </div>
      )}
    </div>
  )
}
