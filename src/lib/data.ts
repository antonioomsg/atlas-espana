// Carga perezosa y cacheada de los datasets estáticos publicados en /data.
export type Nivel = 'nacional' | 'ccaa' | 'provincia' | 'municipio' | 'seccion'
export interface Columnar {
  ids: string[]
  cols: Record<string, (number | null)[]>
  index?: Map<string, number>
}
export interface PartidoMeta { id: string; siglas: string; familia?: string; nombre: string; votos: number; escanos: number }
export interface EleccionMeta {
  id: string
  tipo?: string
  partidos: PartidoMeta[]
  totales_con_cera: Record<string, number | null>
  totales_residentes: Record<string, number | null>
  /** Solo en avances: de dónde salen los datos y qué les falta. */
  provisional?: { etiqueta: string; nota: string; fuente: string; oficial: Record<string, { escanos: number; pct: number }> }
}
/** Participación (%): la publicada si la fuente la da directamente; si no, votantes / censo. */
export function participacion(c: Record<string, number | null | undefined>): number | null {
  if (c.participacion != null) return c.participacion
  return c.censo && c.votantes != null ? (100 * c.votantes) / c.censo : null
}
export const fila = (e: Columnar, i: number) => Object.fromEntries(Object.keys(e.cols).map((k) => [k, e.cols[k][i]]))
export interface GeoMeta {
  provincias: Record<string, { nombre: string; ccaa: string }>
  ccaa: Record<string, string>
  municipios: Record<string, string>
}
export interface SimuladorData {
  escanos: Record<string, number>
  provincias: Record<string, { blancos: number; votos: Record<string, number> }>
  oficial: Record<string, Record<string, number>>
  partidos: Record<string, string>
}

export const BASE = import.meta.env.BASE_URL + 'data/'
const cache = new Map<string, Promise<unknown>>()

export function getJSON<T>(path: string): Promise<T> {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(BASE + path).then((r) => {
        if (!r.ok) throw new Error(`${r.status} ${path}`)
        return r.json()
      }),
    )
  }
  return cache.get(path) as Promise<T>
}

export async function getColumnar(path: string): Promise<Columnar> {
  const d = await getJSON<Columnar>(path)
  if (!d.index) d.index = new Map(d.ids.map((id, i) => [id, i]))
  return d
}

// Catálogo de elecciones disponibles (generado por el pipeline).
export interface Catalogo { elecciones: { id: string; nombre: string; fecha: string }[] }
export const getCatalogo = () => getJSON<Catalogo>('catalogo.json').catch(() => ({ elecciones: [] }) as Catalogo)
// Indicadores socioeconómicos = ADRH (renta, demografía) + Censo de Población (laboral, educación), unidos por id.
const socioCache = new Map<Nivel, Promise<Columnar>>()
export function getSocio(n: Nivel): Promise<Columnar> {
  if (!socioCache.has(n)) {
    socioCache.set(n, Promise.all([getColumnar(`socio_${n}.json`), getColumnar(`censo_${n}.json`).catch(() => null)]).then(([a, b]) => {
      if (!b) return a
      const cols = { ...a.cols }
      for (const [k, v] of Object.entries(b.cols)) cols[k] = a.ids.map((id) => { const j = b.index!.get(id); return j == null ? null : v[j] })
      return { ids: a.ids, cols, index: a.index }
    }))
  }
  return socioCache.get(n)!
}
export const getElec = (eid: string, n: Nivel) => getColumnar(`elecciones/${eid}/${n}.json`)
export const getElecMeta = (eid: string) => getJSON<EleccionMeta>(`elecciones/${eid}/meta.json`)
export const getSimulador = (eid: string) => getJSON<SimuladorData>(`elecciones/${eid}/simulador.json`)
export const getGeoMeta = () => getJSON<GeoMeta>('geo_meta.json')
export type Busqueda = [string, string, string, [number, number, number, number]][]
export const getBuscador = () => getJSON<Busqueda>('buscador.json')
export const getCentroides = () =>
  getJSON<Record<'seccion' | 'municipio', { ids: string[]; x: number[]; y: number[] }>>('centroides.json')
