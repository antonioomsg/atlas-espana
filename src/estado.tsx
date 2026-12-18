import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getCatalogo, getElecMeta, getGeoMeta, type Catalogo, type EleccionMeta, type GeoMeta } from './lib/data'
import { elecVars, SOCIO_VARS, type Variable } from './lib/vars'

interface Estado {
  catalogo: Catalogo; eid: string | null; setEid: (e: string) => void
  meta: EleccionMeta | null; geo: GeoMeta | null; vars: Variable[]; cargando: boolean
}
const Ctx = createContext<Estado>(null as never)

export function EstadoProvider({ children }: { children: ReactNode }) {
  const [catalogo, setCat] = useState<Catalogo>({ elecciones: [] })
  const [eid, setEid] = useState<string | null>(null)
  const [meta, setMeta] = useState<EleccionMeta | null>(null)
  const [geo, setGeo] = useState<GeoMeta | null>(null)
  const [cargando, setCargando] = useState(true)
  useEffect(() => {
    Promise.all([getCatalogo(), getGeoMeta()]).then(([c, g]) => {
      setCat(c); setGeo(g)
      const gen = c.elecciones.filter((e) => e.id.startsWith('02'))
      if (c.elecciones.length) setEid((gen.length ? gen : c.elecciones)[(gen.length ? gen : c.elecciones).length - 1].id)
      setCargando(false)
    })
  }, [])
  useEffect(() => { if (eid) getElecMeta(eid).then(setMeta).catch(() => setMeta(null)) }, [eid])
  const anterior = useMemo(() => {
    if (!eid) return null
    const mismos = catalogo.elecciones.filter((e) => e.id.slice(0, 2) === eid.slice(0, 2))
    const i = mismos.findIndex((e) => e.id === eid)
    return i > 0 ? mismos[i - 1] : null
  }, [catalogo, eid])
  const [metaAnt, setMetaAnt] = useState<EleccionMeta | null>(null)
  useEffect(() => {
    let c = false
    setMetaAnt(null)
    if (anterior) getElecMeta(anterior.id).then((m) => { if (!c) setMetaAnt(m) }).catch(() => null)
    return () => { c = true }
  }, [anterior])
  const vars = useMemo(() => [...(meta ? elecVars(meta, anterior, metaAnt) : []), ...SOCIO_VARS], [meta, anterior, metaAnt])
  return <Ctx.Provider value={{ catalogo, eid, setEid, meta, geo, vars, cargando }}>{children}</Ctx.Provider>
}
export const useAtlas = () => useContext(Ctx)

export function SelectorVariable({ value, onChange, vars, filtro }: { value: string; onChange: (k: string) => void; vars: Variable[]; filtro?: (v: Variable) => boolean }) {
  const vs = filtro ? vars.filter(filtro) : vars
  const grupos = [...new Set(vs.map((v) => v.grupo))]
  return (
    <select className="sel w-full" value={value} onChange={(e) => onChange(e.target.value)}>
      {grupos.map((g) => (
        <optgroup key={g} label={g}>
          {vs.filter((v) => v.grupo === g).map((v) => <option key={v.key} value={v.key}>{v.label}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

export function AvisoSinElecciones() {
  return (
    <div className="panel border-amber-400/50 p-3 text-sm text-amber-700 dark:text-amber-300">
      Datos electorales pendientes de ingesta. El Ministerio del Interior sirve sus ficheros tras un control anti-bots,
      así que se descargan a mano y se procesan con <code>scripts/ingesta_interior.sh</code> (ver «Metodología y fuentes»).
    </div>
  )
}
