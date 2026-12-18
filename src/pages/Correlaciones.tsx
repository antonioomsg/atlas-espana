import { useEffect, useMemo, useState } from 'react'
import { SelectorVariable, useAtlas } from '../estado'
import { getCentroides, type Nivel } from '../lib/data'
import { fmt, serie, type Serie } from '../lib/vars'

// Cifras significativas: los coeficientes de variables en euros son muy pequeños.
const sig = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(4)).toLocaleString('es-ES', { maximumSignificantDigits: 4 }) : '—')
import { deciles, emparejar, icPearson, knn, moran, ols, pca, pearson, pValor, spearman } from '../lib/stats'
import { Chart } from '../components/Chart'
import { Hallazgos } from '../components/Hallazgos'

type NivelC = Extract<Nivel, 'seccion' | 'municipio' | 'provincia'>

function alinear(base: Serie, otra: Serie): (number | null)[] {
  const m = new Map(otra.ids.map((id, i) => [id, otra.values[i]]))
  return base.ids.map((id) => m.get(id) ?? null)
}

export function Correlaciones() {
  const { vars, eid, meta } = useAtlas()
  const [nivel, setNivel] = useState<NivelC>('municipio')
  const [ky, setKy] = useState<string | null>(null)
  const [kx, setKx] = useState('renta_neta_persona')
  const [controles, setControles] = useState<string[]>(['pct_65mas', 'densidad'])
  const [ponderar, setPonderar] = useState(true)
  const [matriz, setMatriz] = useState<string[]>(['renta_neta_persona', 'pct_65mas', 'pct_espanola', 'fi_pensiones', 'fi_desempleo', 'densidad'])
  const [datos, setDatos] = useState<Record<string, Serie> | null>(null)
  const [moranRes, setMoran] = useState<ReturnType<typeof moran> | null>(null)
  const [error, setError] = useState<string | null>(null)
  // El avance provisional no da participación por sección: se parte del voto a la primera fuerza.
  const defecto = meta ? (meta.provisional ? `e:p:${meta.partidos[0].id}` : 'e:participacion') : 'pct_65mas'
  const yKey = ky && vars.some((v) => v.key === ky) ? ky : defecto
  const claves = useMemo(() => [...new Set([yKey, kx, ...controles, ...matriz])], [yKey, kx, controles, matriz])

  useEffect(() => {
    let c = false
    setDatos(null); setError(null)
    Promise.all(claves.map((k) => serie(k, nivel, eid).then((s) => [k, s] as const)))
      .then((r) => { if (!c) setDatos(Object.fromEntries(r)) }).catch((e) => setError(String(e)))
    return () => { c = true }
  }, [claves, nivel, eid])

  const res = useMemo(() => {
    if (!datos) return null
    const base = datos[kx]
    const y = alinear(base, datos[yKey])
    const pobl = base.pesos
    const p = emparejar(base.ids, base.values, y, ponderar ? pobl : undefined)
    if (p.n < 10) return { p, error: 'Muestra insuficiente' }
    const w = ponderar ? p.w : undefined
    const r = pearson(p.x, p.y, w), rho = spearman(p.x, p.y)
    // Regresión multivariante: y ~ x + controles
    const ctrl = controles.filter((k) => k !== kx && k !== yKey)
    const cols = [base.values, ...ctrl.map((k) => alinear(base, datos[k]))]
    const ok: number[] = []
    for (let i = 0; i < base.ids.length; i++) if (y[i] != null && cols.every((c) => c[i] != null && Number.isFinite(c[i]!)) && (!ponderar || (pobl[i] ?? 0) > 0)) ok.push(i)
    let reg: ReturnType<typeof ols> | null = null, errReg: string | null = null
    try {
      reg = ols(ok.map((i) => y[i]!), cols.map((c) => ok.map((i) => c[i]!)), [kx, ...ctrl].map((k) => vars.find((v) => v.key === k)?.label ?? k), ponderar ? ok.map((i) => pobl[i]!) : undefined)
    } catch (e) { errReg = String(e) }
    const simple = ols(p.y, [p.x], ['x'], w)
    return { p, r, rho, ic: icPearson(r, p.n), pv: pValor(r, p.n), reg, errReg, simple, dec: deciles(p.x, p.y, ponderar ? p.w : p.x.map(() => 1)) }
  }, [datos, kx, yKey, controles, ponderar, vars])

  const mat = useMemo(() => {
    if (!datos) return null
    const base = datos[matriz[0]]
    if (!base) return null
    const cols = matriz.map((k) => alinear(base, datos[k]))
    const out: [number, number, number][] = []
    for (let a = 0; a < matriz.length; a++) for (let b = 0; b < matriz.length; b++) {
      const p = emparejar(base.ids, cols[a], cols[b])
      out.push([a, b, p.n > 3 ? +pearson(p.x, p.y).toFixed(2) : 0])
    }
    return out
  }, [datos, matriz])

  const comp = useMemo(() => {
    if (!datos || matriz.length < 3) return null
    const base = datos[matriz[0]]
    if (!base) return null
    return pca(matriz.map((k) => alinear(base, datos[k])))
  }, [datos, matriz])

  const calcMoran = async () => {
    if (!datos || nivel === 'provincia') return
    const cen = (await getCentroides())[nivel]
    const s = datos[yKey]
    const m = new Map(s.ids.map((id, i) => [id, s.values[i]]))
    const xs: number[] = [], ys: number[] = [], v: number[] = []
    cen.ids.forEach((id, i) => { const val = m.get(id); if (val != null && Number.isFinite(val)) { xs.push(cen.x[i]); ys.push(cen.y[i]); v.push(val) } })
    setMoran(moran(v, knn(xs, ys, 8), 8))
  }
  useEffect(() => setMoran(null), [yKey, nivel])

  const lab = (k: string) => vars.find((v) => v.key === k)?.label ?? k
  if (!vars.length) return null
  return (
    <div className="space-y-3 p-3">
      <h1 className="text-lg font-semibold">Correlaciones estadísticas</h1>
      <Hallazgos onExplorar={(y, x) => { setKy(y); setKx(x); setNivel('seccion'); setTimeout(() => document.getElementById('explorar')?.scrollIntoView({ behavior: 'smooth' }), 50) }} />
      <h2 id="explorar" className="pt-2 font-semibold">Explora tus propias variables</h2>
      <div className="panel grid gap-2 p-3 md:grid-cols-4">
        <label className="text-xs">Variable dependiente (Y)<SelectorVariable value={yKey} onChange={setKy} vars={vars} /></label>
        <label className="text-xs">Variable explicativa (X)<SelectorVariable value={kx} onChange={setKx} vars={vars} /></label>
        <label className="text-xs">Unidad de análisis
          <select className="sel w-full" value={nivel} onChange={(e) => setNivel(e.target.value as NivelC)}>
            <option value="seccion">Sección censal (~36.000)</option><option value="municipio">Municipio (~8.100)</option><option value="provincia">Provincia (52)</option>
          </select></label>
        <label className="flex items-end gap-2 text-xs"><input type="checkbox" checked={ponderar} onChange={(e) => setPonderar(e.target.checked)} />Ponderar por población / censo</label>
      </div>
      {error && <div className="panel p-3 text-sm text-red-500">{error}</div>}
      {!datos && !error && <div className="text-sm text-zinc-500">Cargando datos…</div>}
      {res && 'r' in res && (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
            {[
              ['Pearson r' + (ponderar ? ' (pond.)' : ''), fmt(res.r, 3)], ['IC 95 % de r', `${fmt(res.ic![0], 3)} – ${fmt(res.ic![1], 3)}`],
              ['Spearman ρ', fmt(res.rho, 3)], ['R² (simple)', fmt(res.simple!.r2, 3)],
              ['n territorios', fmt(res.p.n, 0)], ['Sin dato (excluidos)', fmt(res.p.ausentes, 0)],
            ].map(([k, v]) => <div key={k} className="panel p-2"><div className="kpi-label">{k}</div><div className="font-mono text-lg">{v}</div></div>)}
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="panel p-3">
              <div className="kpi-label mb-1">Dispersión y recta de regresión</div>
              <Chart height={360} option={{
                grid: { left: 60, right: 20, top: 10, bottom: 50 },
                xAxis: { name: lab(kx), nameLocation: 'middle', nameGap: 30, scale: true }, yAxis: { name: lab(yKey), scale: true },
                tooltip: { formatter: (d: unknown) => { const q = d as { dataIndex: number; value: number[] }; return `${res.p.ids[q.dataIndex] ?? ''}<br>X ${fmt(q.value[0])} · Y ${fmt(q.value[1])}` } },
                series: [
                  { type: 'scatter', large: true, symbolSize: 3, itemStyle: { opacity: 0.45, color: '#3b82f6' }, data: res.p.x.map((x, i) => [x, res.p.y[i]]) },
                  { type: 'line', showSymbol: false, lineStyle: { color: '#f59e0b', width: 2 }, data: (() => { const mn = Math.min(...res.p.x), mx = Math.max(...res.p.x); const [a, b] = res.simple!.coef; return [[mn, a + b * mn], [mx, a + b * mx]] })() },
                ],
              }} />
            </div>
            <div className="panel p-3">
              <div className="kpi-label mb-1">Media de Y por deciles de X {ponderar ? '(deciles de población)' : '(deciles de territorios)'}</div>
              <Chart height={360} option={{
                grid: { left: 60, right: 20, top: 10, bottom: 40 }, tooltip: { trigger: 'axis' },
                xAxis: { type: 'category', data: res.dec!.map((d) => `D${d.decil}`), name: 'Decil de ' + lab(kx), nameLocation: 'middle', nameGap: 26 },
                yAxis: { type: 'value', scale: true, name: lab(yKey) },
                series: [{ type: 'bar', data: res.dec!.map((d) => +d.y.toFixed(2)), itemStyle: { color: '#6366f1' } }],
              }} />
              <div className="text-[10px] text-zinc-500">Rango de X por decil: {res.dec!.map((d) => `D${d.decil} ${fmt(d.xMin, 0)}–${fmt(d.xMax, 0)}`).join(' · ')}</div>
            </div>
          </div>
          <div className="panel p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="kpi-label">Regresión multivariante: Y ~ X + controles</span>
              <select multiple className="sel h-24 w-80" value={controles} onChange={(e) => setControles([...e.target.selectedOptions].map((o) => o.value))}>
                {vars.filter((v) => !v.categorica).map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
              </select>
              <span className="text-xs text-zinc-500">Cmd/Ctrl + clic para elegir varias variables de control.</span>
            </div>
            {res.reg ? (
              <table className="tabla w-full font-mono">
                <thead><tr><th>Término</th><th className="!text-right">Coef.</th><th className="!text-right">E. típico</th><th className="!text-right">t</th><th className="!text-right">IC 95 %</th></tr></thead>
                <tbody>{res.reg.nombres.map((n, i) => (
                  <tr key={n}><td className="font-sans">{n}</td><td className="text-right">{sig(res.reg!.coef[i])}</td><td className="text-right">{sig(res.reg!.se[i])}</td>
                    <td className="text-right">{fmt(res.reg!.t[i], 2)}</td><td className="text-right">{sig(res.reg!.ic[i][0])} – {sig(res.reg!.ic[i][1])}</td></tr>
                ))}</tbody>
                <tfoot><tr><td colSpan={5} className="font-sans text-xs text-zinc-500">R² = {fmt(res.reg.r2, 3)} · R² ajustado = {fmt(res.reg.r2adj, 3)} · n = {fmt(res.reg.n, 0)} · {ponderar ? 'MCP ponderados por población' : 'MCO'}</td></tr></tfoot>
              </table>
            ) : <div className="text-sm text-red-500">{res.errReg}</div>}
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="panel p-3">
              <div className="mb-2 flex items-center gap-2"><span className="kpi-label">Matriz de correlaciones (Pearson)</span>
                <select multiple className="sel h-20 flex-1" value={matriz} onChange={(e) => setMatriz([...e.target.selectedOptions].map((o) => o.value))}>
                  {vars.filter((v) => !v.categorica).map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
                </select></div>
              {mat && <Chart height={360} option={{
                grid: { left: 150, right: 20, top: 10, bottom: 110 }, tooltip: {},
                xAxis: { type: 'category', data: matriz.map(lab), axisLabel: { rotate: 40, fontSize: 9 } }, yAxis: { type: 'category', data: matriz.map(lab), axisLabel: { fontSize: 9 } },
                visualMap: { min: -1, max: 1, show: false, inRange: { color: ['#b2182b', '#f7f7f7', '#2166ac'] } },
                series: [{ type: 'heatmap', data: mat, label: { show: true, fontSize: 9 } }],
              }} />}
            </div>
            {comp && (
              <div className="panel p-3 lg:col-span-2">
                <div className="kpi-label mb-1">Componentes principales de las variables de la matriz (n = {fmt(comp.n, 0)}, variables estandarizadas)</div>
                <table className="tabla w-full font-mono text-xs">
                  <thead><tr><th className="font-sans">Variable</th>{comp.varianza.slice(0, 4).map((v, i) => <th key={i} className="!text-right">CP{i + 1} ({fmt(100 * v, 1)} %)</th>)}</tr></thead>
                  <tbody>{matriz.map((k, j) => <tr key={k}><td className="font-sans">{lab(k)}</td>{comp.cargas.slice(0, 4).map((c, i) => <td key={i} className="text-right" style={{ color: Math.abs(c[j]) > 0.4 ? (c[j] > 0 ? '#22c55e' : '#ef4444') : undefined }}>{fmt(c[j], 2)}</td>)}</tr>)}</tbody>
                </table>
                <div className="text-[10px] text-zinc-500">Cargas de cada variable en cada componente (en color, |carga| &gt; 0,4). El primer componente suele recoger un eje de nivel socioeconómico que combina renta, educación y ocupación: por eso conviene no meterlas a la vez en una regresión sin pensarlo.</div>
              </div>
            )}
            <div className="panel space-y-2 p-3 text-sm">
              <div className="kpi-label">Autocorrelación espacial de Y (I de Moran)</div>
              {nivel === 'provincia' ? <p className="text-zinc-500">Disponible para municipios y secciones.</p> : (
                <>
                  <button className="btn" onClick={calcMoran}>Calcular (k = 8 vecinos)</button>
                  {moranRes && <p className="font-mono">I = {fmt(moranRes.I, 4)} · E[I] = {fmt(moranRes.esperado, 5)} · z = {fmt(moranRes.z, 1)} · p {moranRes.p < 0.001 ? '< 0,001' : '= ' + fmt(moranRes.p, 3)}</p>}
                  <p className="text-xs text-zinc-500">Un I positivo y significativo indica que los territorios vecinos se parecen. Si es alto, los errores de la regresión no son independientes y los intervalos de confianza son optimistas.</p>
                </>
              )}
              <div className="kpi-label pt-2">Cómo leer estos resultados</div>
              <ul className="list-disc pl-4 text-xs text-zinc-500">
                <li>Son asociaciones ecológicas entre territorios. No indican cómo vota ninguna persona ni ningún grupo profesional (falacia ecológica).</li>
                <li>Correlación no implica causalidad. Los controles reducen la confusión observada, pero no eliminan la no observada.</li>
                <li>Los datos socioeconómicos (2022-2023) y los electorales tienen fechas distintas: más de tres años de diferencia en las generales de 2026. El CERA queda fuera del análisis por sección.</li>
                <li>El tamaño de la muestra y los datos ausentes se indican arriba. Las secciones sin dato del INE se excluyen.</li>
              </ul>
            </div>
          </div>
        </>
      )}
      {res && 'error' in res && <div className="panel p-3 text-sm">{res.error} (n = {res.p.n})</div>}
    </div>
  )
}
