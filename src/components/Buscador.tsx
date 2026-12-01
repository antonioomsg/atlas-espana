import { useEffect, useMemo, useState } from 'react'
import { getBuscador, type Busqueda } from '../lib/data'

const TIPOS: Record<string, string> = { c: 'CCAA', p: 'Provincia', m: 'Municipio' }
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function Buscador({ onPick, placeholder = 'Buscar municipio, provincia o CCAA…' }: {
  onPick: (r: { tipo: string; id: string; nombre: string; bbox: [number, number, number, number] }) => void
  placeholder?: string
}) {
  const [data, setData] = useState<Busqueda>([])
  const [q, setQ] = useState('')
  useEffect(() => { getBuscador().then(setData) }, [])
  const res = useMemo(() => {
    const t = norm(q.trim())
    if (t.length < 2) return []
    const out = data.filter((r) => norm(r[2]).includes(t) || r[1] === t)
    out.sort((a, b) => Number(!norm(a[2]).startsWith(t)) - Number(!norm(b[2]).startsWith(t)) || a[2].length - b[2].length)
    return out.slice(0, 12)
  }, [q, data])
  return (
    <div className="relative">
      <input className="sel w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label="Buscar territorio" />
      {res.length > 0 && (
        <ul className="panel absolute z-30 mt-1 max-h-80 w-full overflow-auto shadow-lg">
          {res.map((r) => (
            <li key={r[0] + r[1]}>
              <button className="flex w-full justify-between px-3 py-1.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                onClick={() => { onPick({ tipo: r[0], id: r[1], nombre: r[2], bbox: r[3] }); setQ('') }}>
                <span>{r[2]}</span><span className="text-xs text-zinc-500">{TIPOS[r[0]]} · {r[1]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
