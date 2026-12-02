import { useMemo, useState } from 'react'
import { MapView, LeyendaView, NIVELES_MAPA, type Camara, type Leyenda } from '../components/MapView'
import { Buscador } from '../components/Buscador'
import { Ficha } from '../components/Ficha'
import { AvisoSinElecciones, SelectorVariable, useAtlas } from '../estado'
import type { Nivel } from '../lib/data'
import { exportarCSV } from '../lib/exportar'

export function Explorador({ modo }: { modo: 'electoral' | 'socio' }) {
  const { vars, eid, meta } = useAtlas()
  const def = modo === 'electoral' && meta ? 'e:ganador' : 'renta_neta_persona'
  const [k1, setK1] = useState<string | null>(null)
  const [k2, setK2] = useState<string | null>(null)
  const [comparar, setComparar] = useState(false)
  const [cam, setCam] = useState<Camara | null>(null)
  const [bbox, setBbox] = useState<[number, number, number, number] | null>(null)
  const [sel, setSel] = useState<{ nivel: Nivel; id: string; nombre: string } | null>(null)
  const [ley1, setLey1] = useState<Leyenda | null>(null)
  const [ley2, setLey2] = useState<Leyenda | null>(null)
  const [bloqueo, setBloqueo] = useState<Exclude<Nivel, 'nacional'> | null>(null)
  const filtro = modo === 'electoral' ? undefined : (v: { key: string }) => !v.key.startsWith('e:')
  const v1 = useMemo(() => vars.find((v) => v.key === (k1 ?? def)) ?? vars.find((v) => v.key === 'renta_neta_persona')!, [vars, k1, def])
  const def2 = modo === 'electoral' ? 'renta_neta_persona' : meta ? 'e:participacion' : 'pct_65mas'
  const v2 = useMemo(() => vars.find((v) => v.key === (k2 ?? def2)) ?? vars.find((v) => v.key === 'pct_65mas')!, [vars, k2, def2])
  if (!vars.length) return null
  return (
    <div className="flex h-full flex-col gap-2 p-3">
      {modo === 'electoral' && !eid && <AvisoSinElecciones />}
      <div className="panel flex flex-wrap items-center gap-2 p-2">
        <div className="w-72"><SelectorVariable value={v1.key} onChange={setK1} vars={vars} filtro={filtro} /></div>
        <button className={`btn ${comparar ? 'btn-on' : ''}`} onClick={() => setComparar((c) => !c)}>Comparar dos mapas</button>
        {comparar && <div className="w-72"><SelectorVariable value={v2.key} onChange={setK2} vars={vars} /></div>}
        <select className="sel" value={bloqueo ?? ''} onChange={(e) => setBloqueo((e.target.value || null) as never)} aria-label="Nivel territorial">
          <option value="">Nivel según zoom</option>
          {NIVELES_MAPA.map((n) => <option key={n.nivel} value={n.nivel}>Solo {n.label.toLowerCase()}</option>)}
        </select>
        <select className="sel" defaultValue="" aria-label="Exportar CSV" onChange={(e) => { const n = e.target.value as Nivel; if (n) { exportarCSV(comparar ? [v1, v2] : [v1], n, eid); e.target.value = '' } }}>
          <option value="">⇩ Exportar CSV…</option>
          {(['ccaa', 'provincia', 'municipio', 'seccion'] as Nivel[]).map((n) => <option key={n} value={n}>{NIVELES_MAPA.find((x) => x.nivel === n)?.label}</option>)}
        </select>
        <div className="ml-auto w-80"><Buscador onPick={(r) => { setBbox(r.bbox); if (r.tipo !== 'cp') setSel({ nivel: r.tipo === 'c' ? 'ccaa' : r.tipo === 'p' ? 'provincia' : 'municipio', id: r.id, nombre: r.nombre }) }} /></div>
      </div>
      <div className="flex min-h-0 flex-1 gap-2">
        <div className={`grid min-h-0 flex-1 gap-2 ${comparar ? 'grid-cols-2' : 'grid-cols-1'}`}>
          <div className="panel relative overflow-hidden">
            <MapView variable={v1} eid={eid} onSelect={setSel} onLeyenda={setLey1} onCamara={setCam} camara={comparar ? cam : null} fitBbox={bbox} bloqueoNivel={bloqueo} />
            <div className="pointer-events-none absolute bottom-2 left-2"><LeyendaView l={ley1} variable={v1} /></div>
          </div>
          {comparar && (
            <div className="panel relative overflow-hidden">
              <MapView variable={v2} eid={eid} onSelect={setSel} onLeyenda={setLey2} onCamara={setCam} camara={cam} fitBbox={bbox} bloqueoNivel={bloqueo} />
              <div className="pointer-events-none absolute bottom-2 left-2"><LeyendaView l={ley2} variable={v2} /></div>
            </div>
          )}
        </div>
        {sel && <div className="w-[420px] shrink-0"><Ficha sel={sel} onClose={() => setSel(null)} /></div>}
      </div>
      <div className="text-[11px] text-zinc-500">Fuente: {v1.fuente}{v1.denominador ? ` · Denominador: ${v1.denominador}` : ''}. Las secciones censales se cargan al acercar el zoom.</div>
    </div>
  )
}
