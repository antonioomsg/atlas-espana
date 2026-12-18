import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// El worker de MapLibre 6 es un módulo ESM: Vite lo empaqueta aparte con sus dependencias.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { Protocol } from 'pmtiles'
import { BASE, getElecMeta, type Nivel } from '../lib/data'
import { fmt, serie, type Variable } from '../lib/vars'
import { cuantiles } from '../lib/stats'
import { colorPartido, DIVERGENTE, SECUENCIAL, SIN_DATO } from '../lib/colores'
import { useTema } from '../tema'

let protocolo = false
export const NIVELES_MAPA: { nivel: Exclude<Nivel, 'nacional'>; min: number; max: number; label: string }[] = [
  { nivel: 'ccaa', min: 0, max: 4.6, label: 'Comunidad autónoma' },
  { nivel: 'provincia', min: 4.6, max: 6.6, label: 'Provincia' },
  { nivel: 'municipio', min: 6.6, max: 9.6, label: 'Municipio' },
  { nivel: 'seccion', min: 9.6, max: 24, label: 'Sección censal' },
]
export const nivelPorZoom = (z: number) => NIVELES_MAPA.find((n) => z >= n.min && z < n.max)!.nivel

export interface Leyenda { tipo: 'cont' | 'cat'; breaks: number[]; colores: string[]; etiquetas?: string[]; nivel: Nivel }
export interface Camara { center: [number, number]; zoom: number }

interface Props {
  variable: Variable
  eid: string | null
  diverge?: boolean
  onSelect?: (s: { nivel: Nivel; id: string; nombre: string }) => void
  onLeyenda?: (l: Leyenda | null) => void
  onCamara?: (c: Camara) => void
  camara?: Camara | null
  fitBbox?: [number, number, number, number] | null
  bloqueoNivel?: Exclude<Nivel, 'nacional'> | null
}

export function MapView({ variable, eid, diverge, onSelect, onLeyenda, onCamara, camara, fitBbox, bloqueoNivel }: Props) {
  const div = useRef<HTMLDivElement>(null)
  const map = useRef<maplibregl.Map | null>(null)
  const [listo, setListo] = useState(false)
  const [nivel, setNivel] = useState<Exclude<Nivel, 'nacional'>>('ccaa')
  const aplicado = useRef(new Map<string, { breaks: number[]; colores: string[]; etiquetas?: string[]; valores: Map<string, number | null> }>())
  const moviendo = useRef(false)
  const { oscuro } = useTema()

  useEffect(() => {
    if (!protocolo) { maplibregl.setWorkerUrl(workerUrl); maplibregl.addProtocol('pmtiles', new Protocol().tile); protocolo = true }
    const url = 'pmtiles://' + new URL(BASE + 'atlas.pmtiles', location.href).href
    const m = new maplibregl.Map({
      container: div.current!,
      style: {
        version: 8,
        sources: { atlas: { type: 'vector', url, promoteId: 'id', attribution: 'INE · Ministerio del Interior' } },
        layers: [{ id: 'fondo', type: 'background', paint: { 'background-color': oscuro ? '#0b0d10' : '#eef1f4' } }],
      },
      center: [-3.7, 40.0], zoom: 4.4, minZoom: 3, maxZoom: 14, attributionControl: { compact: true },
    })
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    m.on('load', () => {
      for (const n of NIVELES_MAPA) {
        m.addLayer({
          id: `fill-${n.nivel}`, type: 'fill', source: 'atlas', 'source-layer': n.nivel,
          minzoom: n.min, maxzoom: n.max, paint: { 'fill-color': SIN_DATO, 'fill-opacity': 0.88 },
        })
        m.addLayer({
          id: `line-${n.nivel}`, type: 'line', source: 'atlas', 'source-layer': n.nivel, minzoom: n.min, maxzoom: n.max,
          paint: { 'line-color': oscuro ? '#0b0d10' : '#ffffff', 'line-width': n.nivel === 'seccion' ? 0.3 : 0.5, 'line-opacity': 0.8 },
        })
      }
      m.addLayer({ id: 'prov-borde', type: 'line', source: 'atlas', 'source-layer': 'provincia', minzoom: 4.6,
        paint: { 'line-color': oscuro ? '#e5e7eb' : '#111827', 'line-width': 0.8, 'line-opacity': 0.6 } })
      for (const n of NIVELES_MAPA) {
        m.addLayer({ id: `hover-${n.nivel}`, type: 'line', source: 'atlas', 'source-layer': n.nivel, filter: ['==', ['get', 'id'], ''],
          paint: { 'line-color': '#f59e0b', 'line-width': 2 } })
      }
      setListo(true)
    })
    const zoomFn = () => setNivel(nivelPorZoom(m.getZoom()))
    m.on('zoomend', zoomFn)
    m.on('moveend', () => { if (!moviendo.current) onCamaraRef.current?.({ center: m.getCenter().toArray() as [number, number], zoom: m.getZoom() }) })
    const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8 })
    const capaActiva = () => `fill-${nivelBloqueadoRef.current ?? nivelPorZoom(m.getZoom())}`
    m.on('mousemove', (e: maplibregl.MapMouseEvent) => {
      const f = m.queryRenderedFeatures(e.point, { layers: [capaActiva()] })[0]
      if (!f) { popup.remove(); m.getCanvas().style.cursor = ''; for (const n of NIVELES_MAPA) m.setFilter(`hover-${n.nivel}`, ['==', ['get', 'id'], '']); return }
      m.getCanvas().style.cursor = 'pointer'
      const lvl = f.layer.id.slice(5)
      const st = aplicado.current.get(lvl)
      const v = st?.valores.get(String(f.properties.id))
      const vr = varRef.current
      const txt = vr.categorica ? (v == null ? '—' : st?.etiquetas?.[v] ?? '—') : `${fmt(v, vr.digits ?? 1)} ${vr.unidad}`
      popup.setLngLat(e.lngLat).setHTML(`<div style="font-weight:600">${f.properties.nombre}</div><div>${vr.label}: <b>${txt}</b></div>`).addTo(m)
      for (const n of NIVELES_MAPA) m.setFilter(`hover-${n.nivel}`, ['==', ['get', 'id'], n.nivel === lvl ? String(f.properties.id) : ''])
    })
    m.on('mouseout', () => popup.remove())
    m.on('click', (e: maplibregl.MapMouseEvent) => {
      const f = m.queryRenderedFeatures(e.point, { layers: [capaActiva()] })[0]
      if (f) onSelectRef.current?.({ nivel: f.layer.id.slice(5) as Nivel, id: String(f.properties.id), nombre: String(f.properties.nombre) })
    })
    map.current = m
    return () => { m.remove(); map.current = null; aplicado.current.clear(); setListo(false) }
  }, [oscuro]) // eslint-disable-line react-hooks/exhaustive-deps

  const varRef = useRef(variable); varRef.current = variable
  const onSelectRef = useRef(onSelect); onSelectRef.current = onSelect
  const onCamaraRef = useRef(onCamara); onCamaraRef.current = onCamara
  const nivelBloqueadoRef = useRef(bloqueoNivel); nivelBloqueadoRef.current = bloqueoNivel

  // Bloqueo de nivel: muestra un único nivel a cualquier zoom.
  useEffect(() => {
    const m = map.current; if (!m || !listo) return
    for (const n of NIVELES_MAPA) {
      const on = bloqueoNivel ? n.nivel === bloqueoNivel : true
      for (const p of ['fill', 'line']) {
        m.setLayerZoomRange(`${p}-${n.nivel}`, bloqueoNivel ? 0 : n.min, bloqueoNivel ? 24 : n.max)
        m.setLayoutProperty(`${p}-${n.nivel}`, 'visibility', on ? 'visible' : 'none')
      }
    }
  }, [bloqueoNivel, listo])

  // Reset de estados al cambiar de variable
  useEffect(() => { aplicado.current.clear() }, [variable.key, eid, diverge])

  const nivelVisible = bloqueoNivel ?? nivel
  useEffect(() => {
    const m = map.current; if (!m || !listo) return
    let cancel = false
    const lvl = nivelVisible
    ;(async () => {
      if (!aplicado.current.has(lvl)) {
        const s = await serie(variable.key, lvl, eid)
        if (cancel) return
        let breaks: number[] = [], colores: string[] = [], etiquetas: string[] | undefined
        if (variable.categorias) {
          etiquetas = variable.categorias
          colores = variable.categorias.map((c, i) => (c.startsWith('Sin mayor') ? '#3f3f46' : c.startsWith('Otra') ? '#a1a1aa' : colorPartido(c, i)))
        } else if (variable.categorica && eid) {
          const meta = await getElecMeta(eid)
          etiquetas = meta.partidos.map((p) => p.siglas)
          colores = meta.partidos.map((p, i) => colorPartido(p.siglas, i))
        } else {
          if (variable.divergente) {
            // Escala simétrica alrededor de 0 (p95 del valor absoluto)
            const abs = s.values.filter((x): x is number => x != null && Number.isFinite(x)).map(Math.abs).sort((p, q) => p - q)
            const a = abs.length ? Math.max(0.5, abs[Math.floor(abs.length * 0.95)]) : 1
            breaks = [-a, (-2 * a) / 3, -a / 3, a / 3, (2 * a) / 3, a].map((x) => Math.round(x * 10) / 10)
            colores = DIVERGENTE
          } else {
            breaks = cuantiles(s.values, 7)
            colores = diverge ? DIVERGENTE : SECUENCIAL
          }
        }
        const valores = new Map<string, number | null>()
        s.ids.forEach((id, i) => {
          const v = s.values[i]
          valores.set(id, v)
          m.setFeatureState({ source: 'atlas', sourceLayer: lvl, id }, { v: v ?? null })
        })
        aplicado.current.set(lvl, { breaks, colores, etiquetas, valores })
        const exprV: maplibregl.ExpressionSpecification = ['feature-state', 'v']
        let color: maplibregl.ExpressionSpecification
        if (variable.categorica) {
          const pares: (number | string)[] = []
          colores.forEach((c, i) => pares.push(i, c))
          color = ['match', ['to-number', ['coalesce', exprV, -1]], ...pares, SIN_DATO] as unknown as maplibregl.ExpressionSpecification
        } else if (breaks.length) {
          const st: (number | string)[] = [colores[0]]
          const uniq = [...new Set(breaks)]
          uniq.forEach((b, i) => st.push(b, colores[Math.min(colores.length - 1, i + 1)]))
          color = ['step', ['to-number', exprV], ...st] as unknown as maplibregl.ExpressionSpecification
        } else color = ['literal', SIN_DATO] as unknown as maplibregl.ExpressionSpecification
        m.setPaintProperty(`fill-${lvl}`, 'fill-color', ['case', ['==', ['typeof', exprV], 'number'], color, SIN_DATO])
      }
      const st = aplicado.current.get(lvl)!
      onLeyenda?.({ tipo: variable.categorica ? 'cat' : 'cont', breaks: st.breaks, colores: st.colores, etiquetas: st.etiquetas, nivel: lvl })
    })().catch((e) => { console.error(e); onLeyenda?.(null) })
    return () => { cancel = true }
  }, [variable, eid, listo, nivelVisible, diverge]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current; if (!m || !camara) return
    const c = m.getCenter()
    if (Math.abs(c.lng - camara.center[0]) < 1e-6 && Math.abs(c.lat - camara.center[1]) < 1e-6 && Math.abs(m.getZoom() - camara.zoom) < 1e-3) return
    moviendo.current = true
    m.jumpTo({ center: camara.center, zoom: camara.zoom })
    moviendo.current = false
    setNivel(nivelPorZoom(camara.zoom))
  }, [camara])

  useEffect(() => { if (fitBbox && map.current) map.current.fitBounds(fitBbox, { padding: 40, maxZoom: 12 }) }, [fitBbox])

  return <div ref={div} className="h-full w-full" />
}

export function LeyendaView({ l, variable }: { l: Leyenda | null; variable: Variable }) {
  if (!l) return null
  const nombreNivel = NIVELES_MAPA.find((n) => n.nivel === l.nivel)?.label
  return (
    <div className="panel pointer-events-auto max-w-xs p-2 text-xs shadow">
      <div className="mb-1 font-medium">{variable.label} <span className="text-zinc-500">· {nombreNivel}</span></div>
      {l.tipo === 'cat' ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {l.etiquetas?.slice(0, 14).map((e, i) => (
            <div key={e} className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: l.colores[i] }} />{e}</div>
          ))}
        </div>
      ) : (
        <div>
          <div className="flex">{l.colores.map((c) => <span key={c} className="h-2.5 flex-1" style={{ background: c }} />)}</div>
          <div className="mt-0.5 flex justify-between font-mono text-[10px] text-zinc-500">
            {variable.divergente && l.breaks.length === 6
              ? [`< ${fmt(l.breaks[0])}`, '0', `> +${fmt(l.breaks[5])}`].map((t) => <span key={t}>{t}</span>)
              : l.breaks.filter((_, i) => i % 2 === 0).map((b, i) => <span key={i}>{fmt(b, b > 100 ? 0 : 1)}</span>)}
          </div>
          <div className="mt-0.5 text-[10px] text-zinc-500">{variable.divergente ? 'Escala simétrica en torno a 0' : 'Septiles'} · {variable.unidad}</div>
        </div>
      )}
      <div className="mt-1 flex items-center gap-1 text-[10px] text-zinc-500"><span className="inline-block h-2.5 w-2.5" style={{ background: SIN_DATO }} />Sin dato</div>
    </div>
  )
}
