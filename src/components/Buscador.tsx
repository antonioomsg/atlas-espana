import { useEffect, useMemo, useState } from 'react'
import { getBuscador, type Busqueda } from '../lib/data'

const TIPOS: Record<string, string> = { c: 'CCAA', p: 'Provincia', m: 'Municipio', cp: 'Código postal' }
// Geocodificador oficial y gratuito de CartoCiudad (IGN/CNIG). Devuelve un punto representativo del CP:
// los recintos de código postal no son públicos (Correos), así que no se dibujan límites.
const CARTOCIUDAD = 'https://www.cartociudad.es/geocoder/api/geocoder/find'
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function Buscador({ onPick, placeholder = 'Municipio, provincia, CCAA o código postal…' }: {
  onPick: (r: { tipo: string; id: string; nombre: string; bbox: [number, number, number, number] }) => void
  placeholder?: string
}) {
  const [data, setData] = useState<Busqueda>([])
  const [q, setQ] = useState('')
  const [cpMsg, setCpMsg] = useState<string | null>(null)
  const buscarCP = async (cp: string) => {
    setCpMsg('Buscando el código postal en CartoCiudad…')
    try {
      const r = await fetch(`${CARTOCIUDAD}?q=${cp}&type=Codpost&id=${cp}`).then((x) => x.json())
      if (!r?.lat) { setCpMsg('Código postal no encontrado en CartoCiudad'); return }
      const d = 0.012
      onPick({ tipo: 'cp', id: cp, nombre: `CP ${cp}`, bbox: [r.lng - d, r.lat - d, r.lng + d, r.lat + d] })
      setCpMsg(`CP ${cp}: punto representativo según CartoCiudad (los límites de los códigos postales no son públicos). Pulsa una sección para ver sus datos.`)
      setQ('')
    } catch { setCpMsg('CartoCiudad no responde') }
  }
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
      <input className="sel w-full" value={q} onChange={(e) => { setQ(e.target.value); setCpMsg(null) }} onKeyDown={(e) => { if (e.key === 'Enter' && /^\d{5}$/.test(q.trim())) buscarCP(q.trim()) }} placeholder={placeholder} aria-label="Buscar territorio" />
      {/^\d{5}$/.test(q.trim()) && <button className="panel absolute z-30 mt-1 w-full px-3 py-1.5 text-left text-sm shadow-lg hover:bg-zinc-100 dark:hover:bg-zinc-800" onClick={() => buscarCP(q.trim())}>Buscar el código postal {q.trim()} (CartoCiudad)</button>}
      {cpMsg && <div className="absolute z-20 mt-1 w-full rounded bg-zinc-800 px-2 py-1 text-[11px] text-zinc-100">{cpMsg}</div>}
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
