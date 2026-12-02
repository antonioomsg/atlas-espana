import { useMemo, useState, type ReactNode } from 'react'

export interface Columna<T> { key: string; label: string; valor: (r: T) => number | string | null; render?: (r: T) => ReactNode; num?: boolean }

export function TablaOrdenable<T>({ filas, columnas, max = 200, inicial }: { filas: T[]; columnas: Columna<T>[]; max?: number; inicial?: string }) {
  const [orden, setOrden] = useState<{ k: string; asc: boolean }>({ k: inicial ?? columnas[0].key, asc: false })
  const [filtro, setFiltro] = useState('')
  const ordenadas = useMemo(() => {
    const c = columnas.find((x) => x.key === orden.k)!
    const f = filtro.trim().toLowerCase()
    const base = f ? filas.filter((r) => columnas.some((col) => String(col.valor(r) ?? '').toLowerCase().includes(f))) : filas
    return [...base].sort((a, b) => {
      const x = c.valor(a), y = c.valor(b)
      if (x == null) return 1
      if (y == null) return -1
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es')
      return orden.asc ? r : -r
    })
  }, [filas, columnas, orden, filtro])
  return (
    <div>
      <input className="sel mb-2 w-64" placeholder="Filtrar…" value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label="Filtrar tabla" />
      <div className="overflow-auto">
        <table className="tabla w-full">
          <thead><tr>{columnas.map((c) => (
            <th key={c.key} className={`cursor-pointer select-none ${c.num ? '!text-right' : ''}`} onClick={() => setOrden((o) => ({ k: c.key, asc: o.k === c.key ? !o.asc : false }))}>
              {c.label}{orden.k === c.key ? (orden.asc ? ' ▲' : ' ▼') : ''}
            </th>))}</tr></thead>
          <tbody>{ordenadas.slice(0, max).map((r, i) => (
            <tr key={i}>{columnas.map((c) => <td key={c.key} className={c.num ? 'text-right font-mono' : ''}>{c.render ? c.render(r) : String(c.valor(r) ?? '—')}</td>)}</tr>
          ))}</tbody>
        </table>
      </div>
      <div className="mt-1 text-[10px] text-zinc-500">{ordenadas.length > max ? `Mostrando ${max} de ${ordenadas.length}. ` : `${ordenadas.length} filas. `}Pulsa una cabecera para ordenar.</div>
    </div>
  )
}
