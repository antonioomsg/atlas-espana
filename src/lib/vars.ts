import type { Columnar, EleccionMeta, Nivel } from './data'
import { getElec, getElecMeta, getJSON, getSocio } from './data'

export interface Variable {
  key: string
  label: string
  grupo: string
  unidad: string
  fuente: string
  denominador?: string
  digits?: number
  categorica?: boolean
  categorias?: string[]
  divergente?: boolean
}

const ADRH = 'INE · Atlas de Distribución de Renta de los Hogares (ingresos 2022)'
const CENSO = 'INE · Censo de Población 2023 (operación 463), recuentos por sección'
const CENSO_VARS: Variable[] = [
  { key: 'tasa_paro', label: 'Tasa de paro', grupo: 'Mercado laboral (Censo)', unidad: '%', fuente: CENSO, denominador: 'Activos (ocupados + parados) de 16 y más años' },
  { key: 'tasa_empleo', label: 'Tasa de empleo', grupo: 'Mercado laboral (Censo)', unidad: '%', fuente: CENSO, denominador: 'Población de 16 y más años' },
  { key: 'pct_cuenta_propia', label: 'Ocupados por cuenta propia (autónomos y empleadores)', grupo: 'Mercado laboral (Censo)', unidad: '% ocupados', fuente: CENSO, denominador: 'Ocupados' },
  { key: 'pct_cuenta_ajena', label: 'Ocupados por cuenta ajena (asalariados y otros)', grupo: 'Mercado laboral (Censo)', unidad: '% ocupados', fuente: CENSO, denominador: 'Ocupados' },
  { key: 'pct_pensionistas', label: 'Perceptores de pensión (jubilación, incapacidad…)', grupo: 'Mercado laboral (Censo)', unidad: '% pob. ≥16', fuente: CENSO, denominador: 'Población de 16 y más años' },
  { key: 'pct_estudiantes', label: 'Estudiantes', grupo: 'Mercado laboral (Censo)', unidad: '% pob. ≥16', fuente: CENSO, denominador: 'Población de 16 y más años' },
  { key: 'pct_otra_inactividad', label: 'Otra inactividad (labores del hogar, etc.)', grupo: 'Mercado laboral (Censo)', unidad: '% pob. ≥16', fuente: CENSO, denominador: 'Población de 16 y más años' },
  { key: 'pct_agricultura', label: 'Ocupados en agricultura, ganadería y pesca', grupo: 'Sector de actividad (Censo)', unidad: '% ocupados', fuente: CENSO, denominador: 'Ocupados' },
  { key: 'pct_industria', label: 'Ocupados en industria', grupo: 'Sector de actividad (Censo)', unidad: '% ocupados', fuente: CENSO, denominador: 'Ocupados' },
  { key: 'pct_construccion', label: 'Ocupados en construcción', grupo: 'Sector de actividad (Censo)', unidad: '% ocupados', fuente: CENSO, denominador: 'Ocupados' },
  { key: 'pct_servicios', label: 'Ocupados en servicios', grupo: 'Sector de actividad (Censo)', unidad: '% ocupados', fuente: CENSO, denominador: 'Ocupados' },
  { key: 'pct_ocup_alta', label: 'Directivos, profesionales y técnicos', grupo: 'Ocupación (Censo)', unidad: '% ocupados', fuente: CENSO, denominador: 'Ocupados' },
  { key: 'pct_ocup_media', label: 'Trabajadores cualificados y operarios', grupo: 'Ocupación (Censo)', unidad: '% ocupados', fuente: CENSO, denominador: 'Ocupados' },
  { key: 'pct_ocup_elemental', label: 'Ocupaciones elementales', grupo: 'Ocupación (Censo)', unidad: '% ocupados', fuente: CENSO, denominador: 'Ocupados' },
  { key: 'pct_est_superior', label: 'Población con estudios superiores', grupo: 'Educación (Censo)', unidad: '% pob. ≥15', fuente: CENSO, denominador: 'Población de 15 y más años' },
  { key: 'pct_est_primaria', label: 'Población con estudios primarios o inferiores', grupo: 'Educación (Censo)', unidad: '% pob. ≥15', fuente: CENSO, denominador: 'Población de 15 y más años' },
]
export const SOCIO_VARS: Variable[] = [
  { key: 'renta_neta_persona', label: 'Renta neta media por persona', grupo: 'Renta', unidad: '€', fuente: ADRH, denominador: 'Población', digits: 0 },
  { key: 'renta_neta_hogar', label: 'Renta neta media por hogar', grupo: 'Renta', unidad: '€', fuente: ADRH, denominador: 'Hogares', digits: 0 },
  { key: 'renta_bruta_persona', label: 'Renta bruta media por persona', grupo: 'Renta', unidad: '€', fuente: ADRH, denominador: 'Población', digits: 0 },
  { key: 'renta_bruta_hogar', label: 'Renta bruta media por hogar', grupo: 'Renta', unidad: '€', fuente: ADRH, denominador: 'Hogares', digits: 0 },
  { key: 'renta_uc_media', label: 'Renta media por unidad de consumo', grupo: 'Renta', unidad: '€', fuente: ADRH, denominador: 'Unidades de consumo', digits: 0 },
  { key: 'renta_uc_mediana', label: 'Mediana de renta por unidad de consumo', grupo: 'Renta', unidad: '€', fuente: ADRH + ' · no agregable: solo sección y municipio', digits: 0 },
  { key: 'fi_salario', label: 'Ingresos por salarios', grupo: 'Fuentes de ingreso', unidad: '% renta', fuente: ADRH, denominador: 'Renta bruta total' },
  { key: 'fi_pensiones', label: 'Ingresos por pensiones', grupo: 'Fuentes de ingreso', unidad: '% renta', fuente: ADRH, denominador: 'Renta bruta total' },
  { key: 'fi_desempleo', label: 'Ingresos por prestaciones por desempleo', grupo: 'Fuentes de ingreso', unidad: '% renta', fuente: ADRH, denominador: 'Renta bruta total' },
  { key: 'fi_otras_prest', label: 'Ingresos por otras prestaciones', grupo: 'Fuentes de ingreso', unidad: '% renta', fuente: ADRH, denominador: 'Renta bruta total' },
  { key: 'fi_otros', label: 'Otros ingresos (capital, actividades…)', grupo: 'Fuentes de ingreso', unidad: '% renta', fuente: ADRH, denominador: 'Renta bruta total' },
  { key: 'poblacion', label: 'Población residente', grupo: 'Demografía', unidad: 'hab.', fuente: ADRH + ' (indicadores demográficos)', digits: 0 },
  { key: 'densidad', label: 'Densidad de población', grupo: 'Demografía', unidad: 'hab./km²', fuente: 'Población ADRH / superficie de la cartografía INE 2023', digits: 0 },
  { key: 'edad_media', label: 'Edad media', grupo: 'Demografía', unidad: 'años', fuente: ADRH, denominador: 'Población' },
  { key: 'pct_menor18', label: 'Población menor de 18 años', grupo: 'Demografía', unidad: '%', fuente: ADRH, denominador: 'Población' },
  { key: 'pct_65mas', label: 'Población de 65 y más años', grupo: 'Demografía', unidad: '%', fuente: ADRH, denominador: 'Población' },
  { key: 'pct_espanola', label: 'Población de nacionalidad española', grupo: 'Demografía', unidad: '%', fuente: ADRH, denominador: 'Población' },
  ...CENSO_VARS,
  { key: 'tam_hogar', label: 'Tamaño medio del hogar', grupo: 'Hogares', unidad: 'personas', fuente: ADRH, digits: 2 },
  { key: 'pct_unipersonal', label: 'Hogares unipersonales', grupo: 'Hogares', unidad: '%', fuente: ADRH, denominador: 'Hogares' },
]

export function elecVars(meta: EleccionMeta, anterior?: { id: string; nombre: string } | null, metaAnt?: EleccionMeta | null): Variable[] {
  const prov = !!meta.provisional
  const f = prov ? 'Ministerio del Interior · datos provisionales vía RTVE' : 'Ministerio del Interior · resultados por mesa'
  const v: Variable[] = [
    { key: 'e:participacion', label: 'Participación', grupo: 'Electoral', unidad: '%', fuente: f, denominador: 'Censo de escrutinio (residentes)' },
    { key: 'e:abstencion', label: 'Abstención', grupo: 'Electoral', unidad: '%', fuente: f, denominador: 'Censo de escrutinio (residentes)' },
    { key: 'e:blancos', label: 'Voto en blanco', grupo: 'Electoral', unidad: '% válidos', fuente: f, denominador: 'Votos válidos' },
    // El avance provisional no trae votos nulos ni censo: no se ofrecen como variables vacías.
    ...(prov ? [] : [
      { key: 'e:nulos', label: 'Voto nulo', grupo: 'Electoral', unidad: '% votantes', fuente: f, denominador: 'Votantes' },
      { key: 'e:censo', label: 'Electores (censo)', grupo: 'Electoral', unidad: 'electores', fuente: f, digits: 0 },
    ] as Variable[]),
    { key: 'e:ganador', label: 'Candidatura más votada', grupo: 'Electoral', unidad: '', fuente: f, categorica: true },
  ]
  if (anterior) {
    // Solo partidos que también existían en la elección anterior: sin pareja no hay variación que medir.
    const previas = new Set(metaAnt?.partidos.map((p) => p.familia))
    v.push({ key: `e:dpart:${anterior.id}`, label: `Variación de la participación vs ${anterior.nombre}`, grupo: 'Variación vs elección anterior', unidad: 'pp', fuente: f, divergente: true, denominador: 'Censo de escrutinio en cada elección' })
    for (const p of meta.partidos) if (p.id !== 'OTROS' && previas.has(p.familia)) v.push({ key: `e:dp:${anterior.id}:${p.id}`, label: `Variación de ${p.siglas} vs ${anterior.nombre}`, grupo: 'Variación vs elección anterior', unidad: 'pp', fuente: f + ' · emparejado por familia de partido', divergente: true, denominador: 'Votos válidos en cada elección' })
  }
  for (const p of meta.partidos) {
    v.push({ key: `e:p:${p.id}`, label: `Voto a ${p.siglas}`, grupo: 'Voto por candidatura', unidad: '% válidos', fuente: f, denominador: 'Votos válidos (candidaturas + blancos)' })
  }
  return v
}

export interface Serie { ids: string[]; values: (number | null)[]; pesos: (number | null)[] }

/** Devuelve la serie de una variable para un nivel, alineada con `ids`. */
export const HACIENDA = 'Ministerio de Hacienda · CONPREL, liquidación consolidada del ayuntamiento (obligaciones/derechos reconocidos)'
export const GASTO_VARS: [string, string, string][] = [
  ['g_total_pc', 'Gasto total ejecutado', 'Gasto'], ['g_personal_pc', 'Gastos de personal (cap. 1)', 'Gasto'], ['g_inversiones_pc', 'Inversiones reales (cap. 6)', 'Gasto'],
  ['g_transf_corrientes_pc', 'Transferencias corrientes concedidas (cap. 4)', 'Gasto'], ['i_tributarios_pc', 'Ingresos tributarios propios (cap. 1-3)', 'Ingresos propios'],
  ['i_transferencias_pc', 'Transferencias recibidas (cap. 4+7)', 'Transferencias recibidas'], ['i_tc_estado_pc', 'Del Estado, corrientes (art. 42, sobre todo por fórmula)', 'Transferencias recibidas'],
  ['i_tk_estado_pc', 'Del Estado, de capital (art. 72)', 'Transferencias recibidas'], ['i_tc_ccaa_pc', 'De la CCAA, corrientes (art. 45)', 'Transferencias recibidas'],
  ['i_tk_ccaa_pc', 'De la CCAA, de capital (art. 75)', 'Transferencias recibidas'], ['i_tc_eell_pc', 'De diputaciones y otras EELL, corrientes (art. 46)', 'Transferencias recibidas'],
  ['i_tk_eell_pc', 'De diputaciones y otras EELL, de capital (art. 76)', 'Transferencias recibidas'], ['i_tk_exterior_pc', 'Del exterior (UE), de capital (art. 79)', 'Transferencias recibidas'],
]
export function gastoVars(anio: string): Variable[] {
  return [
    ...GASTO_VARS.map(([k, l, g]) => ({ key: `g:${anio}:${k}`, label: `${l} · ${anio}`, grupo: g, unidad: '€/hab', fuente: HACIENDA, denominador: 'Población oficial del padrón usada por Hacienda', digits: 0 })),
    { key: `g:${anio}:dependencia`, label: `Dependencia de transferencias · ${anio}`, grupo: 'Ingresos propios', unidad: '% ingresos no financieros', fuente: HACIENDA, denominador: 'Tributos + transferencias + ingresos patrimoniales' },
  ]
}
export function sepeVars(anio: string): Variable[] {
  const f = 'SEPE · Paro registrado por municipio (media anual de los 12 meses; «<5» suprimido)'
  return [
    { key: `sepe:${anio}:paro_x1000`, label: `Paro registrado por 1.000 habitantes · ${anio}`, grupo: 'Paro registrado (SEPE)', unidad: '‰ hab.', fuente: f, denominador: 'Población total del padrón (Hacienda). No es una tasa de paro EPA' },
    { key: `sepe:${anio}:paro_total`, label: `Paro registrado (personas) · ${anio}`, grupo: 'Paro registrado (SEPE)', unidad: 'personas', fuente: f, digits: 0 },
  ]
}

export const PLENOS = ['04201505', '04201905', '04202305']
export const FAMILIAS_PLENO = ['PP', 'PSOE', 'JUNTS', 'CiU', 'CM', 'ERC', 'EH Bildu', 'EAJ-PNV', 'BNG', 'Cs', 'CCa', 'Otra candidatura', 'Sin mayoría absoluta']

export async function serie(key: string, nivel: Nivel, eid: string | null): Promise<Serie> {
  if (key.startsWith('g:') || key.startsWith('sepe:') || key.startsWith('sub:') || key.startsWith('ctr:')) {
    // Gasto municipal (Hacienda/CONPREL) y paro registrado (SEPE): solo nivel municipio, por año.
    const [fuente, anio, col] = key.split(':')
    if (nivel !== 'municipio') return { ids: [], values: [], pesos: [] }
    const dir = { g: 'gasto', sepe: 'sepe', sub: 'subvenciones', ctr: 'contratos' }[fuente as 'g' | 'sepe' | 'sub' | 'ctr']
    const d = await getJSON<{ ids: string[]; cols: Record<string, (number | null)[]> }>(`${dir}/municipio_${anio}.json`)
    return { ids: d.ids, values: d.cols[col] ?? [], pesos: (d.cols.poblacion as (number | null)[]) ?? d.ids.map(() => 1) }
  }
  if (key.startsWith('pol:')) {
    // Partido con mayoría absoluta de concejales (estimación del gobierno municipal). Solo nivel municipio.
    const e = key.slice(4)
    const d = await getJSON<{ ids: string[]; cols: Record<string, number[]>; primera: string[] }>(`politica/plenos_${e}.json`)
    if (nivel !== 'municipio') return { ids: [], values: [], pesos: [] }
    const values = d.ids.map((_, i) => {
      if (!d.cols.mayoria_absoluta[i]) return FAMILIAS_PLENO.length - 1
      const k = FAMILIAS_PLENO.indexOf(d.primera[i])
      return k >= 0 && k < FAMILIAS_PLENO.length - 2 ? k : FAMILIAS_PLENO.length - 2
    })
    return { ids: d.ids, values, pesos: d.cols.concejales }
  }
  const socio = await getSocio(nivel)
  if (!key.startsWith('e:')) {
    return { ids: socio.ids, values: socio.cols[key] ?? socio.ids.map(() => null), pesos: socio.cols.poblacion }
  }
  if (!eid) throw new Error('Sin elección cargada')
  if (key.startsWith('e:dp:') || key.startsWith('e:dpart:')) {
    // Variación en puntos porcentuales respecto a otra elección, en el mismo territorio (ids iguales).
    const partes = key.split(':'), prev = partes[2], pid = partes[3]
    const [a, b, ma, mb] = await Promise.all([getElec(eid, nivel), getElec(prev, nivel), getElecMeta(eid), getElecMeta(prev)])
    const fam = ma.partidos.find((p) => p.id === pid)?.familia
    const pidPrev = pid ? mb.partidos.find((p) => p.familia === fam)?.id : undefined
    const va = elecValues(a, pid ? `e:p:${pid}` : 'e:participacion', ma)
    const vb = pid && !pidPrev ? null : elecValues(b, pid ? `e:p:${pidPrev}` : 'e:participacion', mb)
    // Donde el partido no se presenta en una de las dos (p. ej. el PP en Navarra en 2026, dentro de UPN-PP) no hay variación.
    const zonas = (e: Columnar, p?: string) => new Set(e.ids.filter((_, i) => p && e.cols[p]?.[i]).map((id) => id.slice(0, 2)))
    const za = zonas(a, pid), zb = zonas(b, pidPrev)
    const comparable = (id: string) => !pid || (za.has(id.slice(0, 2)) && zb.has(id.slice(0, 2)))
    const mapB = new Map(b.ids.map((id, i) => [id, vb ? vb[i] : null]))
    return { ids: a.ids, values: a.ids.map((id, i) => { const x = va[i], y = mapB.get(id); return x == null || y == null || !comparable(id) ? null : x - y }), pesos: pesosElec(a) }
  }
  const e = await getElec(eid, nivel)
  return { ids: e.ids, values: elecValues(e, key, await getElecMeta(eid)), pesos: pesosElec(e) }
}

// Sin censo (avance provisional) se pondera por votos válidos.
const pesosElec = (e: Columnar) => (e.cols.censo.some((v) => v != null) ? e.cols.censo : e.cols.validos)

export function elecValues(e: Columnar, key: string, meta: EleccionMeta): (number | null)[] {
  const c = e.cols
  const n = e.ids.length
  const out: (number | null)[] = new Array(n)
  const pct = (a: number | null, b: number | null) => (a == null || !b ? null : (100 * a) / b)
  for (let i = 0; i < n; i++) {
    switch (key) {
      case 'e:participacion': out[i] = c.participacion?.[i] ?? pct(c.votantes[i], c.censo[i]); break
      case 'e:abstencion': { const p = c.participacion?.[i] ?? pct(c.votantes[i], c.censo[i]); out[i] = p == null ? null : 100 - p; break }
      case 'e:blancos': out[i] = pct(c.blancos[i], c.validos[i]); break
      case 'e:nulos': out[i] = pct(c.nulos[i], c.votantes[i]); break
      case 'e:censo': out[i] = c.censo[i]; break
      case 'e:ganador': {
        let best = -1, bi = -1
        meta.partidos.forEach((p, j) => { if (p.id !== 'OTROS') { const v = c[p.id]?.[i] ?? 0; if (v > best) { best = v; bi = j } } })
        out[i] = best > 0 ? bi : null
        break
      }
      default: {
        const pid = key.slice(4)
        // Columna ausente = no se presentó (0); celda vacía = dato suprimido.
        out[i] = pct(c[pid] ? c[pid][i] : 0, c.validos[i])
      }
    }
  }
  return out
}

export function fmt(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return v.toLocaleString('es-ES', { maximumFractionDigits: digits, minimumFractionDigits: digits })
}
