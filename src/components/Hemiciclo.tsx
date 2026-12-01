import { Chart } from './Chart'
import { colorPartido } from '../lib/colores'

/** Hemiciclo de 350 escaños en filas concéntricas, ordenado por número de escaños. */
export function Hemiciclo({ escanos, siglas, height = 260 }: { escanos: Record<string, number>; siglas: Record<string, string>; height?: number }) {
  const total = Object.values(escanos).reduce((a, b) => a + b, 0)
  const filas = 10
  const radios = Array.from({ length: filas }, (_, i) => 0.45 + (0.55 * i) / (filas - 1))
  const suma = radios.reduce((a, b) => a + b, 0)
  const porFila = radios.map((r) => Math.round((r / suma) * total))
  porFila[filas - 1] += total - porFila.reduce((a, b) => a + b, 0)
  const pts: { x: number; y: number; ang: number }[] = []
  radios.forEach((r, i) => {
    const n = porFila[i]
    for (let j = 0; j < n; j++) { const a = Math.PI * (1 - j / Math.max(1, n - 1)); pts.push({ x: r * Math.cos(a), y: r * Math.sin(a), ang: a }) }
  })
  pts.sort((a, b) => b.ang - a.ang)
  const orden = Object.entries(escanos).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  const data: { value: [number, number]; itemStyle: { color: string }; name: string }[] = []
  let k = 0
  orden.forEach(([p, n], i) => { for (let j = 0; j < n; j++) { const q = pts[k++]; data.push({ value: [q.x, q.y], itemStyle: { color: colorPartido(siglas[p] ?? p, i) }, name: siglas[p] ?? p }) } })
  return (
    <Chart height={height} option={{
      grid: { left: 0, right: 0, top: 0, bottom: 0 },
      xAxis: { min: -1.05, max: 1.05, show: false }, yAxis: { min: 0, max: 1.05, show: false },
      tooltip: { formatter: (d: unknown) => { const n = (d as { name: string }).name; const e = orden.find(([p]) => (siglas[p] ?? p) === n); return `${n}: ${e?.[1]} escaños` } },
      series: [{ type: 'scatter', symbolSize: Math.max(4, 9 - total / 100), data }],
    }} />
  )
}
