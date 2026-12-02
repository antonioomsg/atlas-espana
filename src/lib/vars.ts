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

export function elecVars(meta: EleccionMeta): Variable[] {
  const f = 'Ministerio del Interior · resultados por mesa'
  const v: Variable[] = [
    { key: 'e:participacion', label: 'Participación', grupo: 'Electoral', unidad: '%', fuente: f, denominador: 'Censo de escrutinio (residentes)' },
    { key: 'e:abstencion', label: 'Abstención', grupo: 'Electoral', unidad: '%', fuente: f, denominador: 'Censo de escrutinio (residentes)' },
    { key: 'e:blancos', label: 'Voto en blanco', grupo: 'Electoral', unidad: '% válidos', fuente: f, denominador: 'Votos válidos' },
    { key: 'e:nulos', label: 'Voto nulo', grupo: 'Electoral', unidad: '% votantes', fuente: f, denominador: 'Votantes' },
    { key: 'e:censo', label: 'Electores (censo)', grupo: 'Electoral', unidad: 'electores', fuente: f, digits: 0 },
    { key: 'e:ganador', label: 'Candidatura más votada', grupo: 'Electoral', unidad: '', fuente: f, categorica: true },
  ]
  for (const p of meta.partidos) {
    v.push({ key: `e:p:${p.id}`, label: `Voto a ${p.siglas}`, grupo: 'Voto por candidatura', unidad: '% válidos', fuente: f, denominador: 'Votos válidos (candidaturas + blancos)' })
  }
  return v
}

export interface Serie { ids: string[]; values: (number | null)[]; pesos: (number | null)[] }

/** Devuelve la serie de una variable para un nivel, alineada con `ids`. */
export const PLENOS = ['04201505', '04201905', '04202305']
export const FAMILIAS_PLENO = ['PP', 'PSOE', 'JUNTS', 'CiU', 'CM', 'ERC', 'EH Bildu', 'EAJ-PNV', 'BNG', 'Cs', 'CCa', 'Otra candidatura', 'Sin mayoría absoluta']

export async function serie(key: string, nivel: Nivel, eid: string | null): Promise<Serie> {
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
  const e = await getElec(eid, nivel)
  return { ids: e.ids, values: elecValues(e, key, await getElecMeta(eid)), pesos: e.cols.censo }
}

export function elecValues(e: Columnar, key: string, meta: EleccionMeta): (number | null)[] {
  const c = e.cols
  const n = e.ids.length
  const out: (number | null)[] = new Array(n)
  const pct = (a: number | null, b: number | null) => (a == null || !b ? null : (100 * a) / b)
  for (let i = 0; i < n; i++) {
    switch (key) {
      case 'e:participacion': out[i] = pct(c.votantes[i], c.censo[i]); break
      case 'e:abstencion': { const p = pct(c.votantes[i], c.censo[i]); out[i] = p == null ? null : 100 - p; break }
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
        out[i] = pct(c[pid]?.[i] ?? 0, c.validos[i])
      }
    }
  }
  return out
}

export function fmt(v: number | null | undefined, digits = 1): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return v.toLocaleString('es-ES', { maximumFractionDigits: digits, minimumFractionDigits: digits })
}
