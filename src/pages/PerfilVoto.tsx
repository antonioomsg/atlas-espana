import { Fragment, useEffect, useMemo, useState } from 'react'
import { getJSON } from '../lib/data'
import { colorPartido } from '../lib/colores'
import { fmt } from '../lib/vars'

interface Partido { id: string; siglas: string; pct_nacional: number | null }
interface Coef { b: number; lo: number; hi: number; p: number }
interface Modelo { r2: Record<string, number>; coef: Record<string, Record<string, Coef>> }
interface Analisis {
  id: string; nombre: string; tipo: 'nivel' | 'cambio'; partidos: Partido[]; secciones: number; cobertura_pct: number
  cuantiles: Record<string, Record<string, number>>; modelo_trabajo: Modelo; modelo_completo: Modelo
}
interface Indice {
  elecciones: { id: string; nombre: string; tipo: string; secciones: number }[]
  rasgos: Record<string, { label: string; grupo: string }>; trabajo: string[]
}
const FRASE: Record<string, string> = {
  pct_cuenta_propia: 'hay más autónomos y empleadores', pct_ocup_alta: 'hay más directivos, profesionales y técnicos', pct_ocup_elemental: 'hay más ocupaciones elementales',
  pct_agricultura: 'hay más empleo agrario', pct_industria: 'hay más empleo industrial', pct_construccion: 'hay más empleo en la construcción', tasa_paro: 'hay más paro',
  pct_pensionistas: 'hay más pensionistas', pct_est_superior: 'hay más titulados superiores', renta_uc_media: 'la renta es más alta', edad_media: 'la población es mayor',
  pct_espanola: 'hay más población de nacionalidad española', densidad: 'el entorno es más urbano (densidad)',
}
type Vista = 'cuantiles' | 'modelo_trabajo' | 'modelo_completo'

const VISTAS: [Vista, string, string][] = [
  ['cuantiles', 'Comparación directa', 'Diferencia de voto (puntos) entre el 20 % de secciones con más presencia de cada rasgo y el 20 % con menos. Fácil de leer, pero mezcla efectos: los barrios con muchos directivos también son más ricos, más urbanos, etc.'],
  ['modelo_trabajo', 'Solo trabajo, misma provincia', 'Efecto de +1 desviación típica de cada rasgo laboral, manteniendo constantes los demás rasgos laborales y comparando secciones de la misma provincia.'],
  ['modelo_completo', 'Modelo completo', 'Además del trabajo, se mantienen constantes la renta, los estudios, la edad, la nacionalidad y la densidad, comparando dentro de cada provincia. Es la lectura más exigente: aísla lo que aporta cada rasgo por sí mismo.'],
]

function celda(v: number | undefined, max: number, sig: boolean) {
  if (v == null) return { background: 'transparent', color: '#a1a1aa' }
  const a = Math.min(1, Math.abs(v) / max) * (sig ? 0.85 : 0.25)
  return { background: v > 0 ? `rgba(34,197,94,${a})` : `rgba(239,68,68,${a})`, color: sig ? undefined : '#a1a1aa' }
}

export function PerfilVoto() {
  const [ind, setInd] = useState<Indice | null>(null)
  const [eid, setEid] = useState('02202611')
  const [vista, setVista] = useState<Vista>('modelo_completo')
  const [a, setA] = useState<Analisis | null>(null)
  useEffect(() => { getJSON<Indice>('perfil_voto/indice.json').then(setInd) }, [])
  useEffect(() => { setA(null); getJSON<Analisis>(`perfil_voto/${eid}.json`).then(setA) }, [eid])

  const filas = useMemo(() => {
    if (!ind || !a) return []
    const ks = vista === 'modelo_trabajo' ? ind.trabajo : Object.keys(ind.rasgos)
    return ks
  }, [ind, a, vista])

  const valor = (x: string, y: string): { v?: number; c?: Coef } => {
    if (!a) return {}
    if (vista === 'cuantiles') return { v: a.cuantiles[x]?.[y] }
    const c = a[vista].coef[x]?.[y]
    return { v: c?.b, c }
  }
  const sig = (x: string, y: string) => vista === 'cuantiles' || (valor(x, y).c?.p ?? 1) < 0.05
  const max = useMemo(() => {
    if (!a) return 1
    let m = 0
    for (const x of filas) for (const p of a.partidos) { const v = valor(x, p.id).v; if (v != null) m = Math.max(m, Math.abs(v)) }
    return m || 1
  }, [a, filas, vista])

  const conclusiones = useMemo(() => {
    if (!a || !ind || vista === 'cuantiles') return []
    return a.partidos.map((p) => {
      const cs = filas.map((x) => ({ x, c: a[vista].coef[x]?.[p.id] })).filter((r) => r.c && r.c.p < 0.05)
      const pos = cs.filter((r) => r.c!.b > 0).sort((u, w) => w.c!.b - u.c!.b).slice(0, 2)
      const neg = cs.filter((r) => r.c!.b < 0).sort((u, w) => u.c!.b - w.c!.b).slice(0, 2)
      return { p, pos, neg }
    })
  }, [a, ind, vista, filas])

  if (!ind) return <div className="p-3 text-sm text-zinc-500">Cargando…</div>
  const cambio = a?.tipo === 'cambio'
  const avance = !!a?.nombre.includes('provisional')
  const desc = VISTAS.find((v) => v[0] === vista)![2]
  const lbl = (x: string) => ind.rasgos[x]?.label ?? x
  const nom = (p: Partido) => (p.id === 'participacion' ? 'la participación' : p.siglas)
  return (
    <div className="space-y-3 p-3">
      <h1 className="text-lg font-semibold">Perfil social del voto · ¿Cómo votan los barrios según su trabajo, renta y edad?</h1>

      <div className="panel border-l-4 border-amber-500 p-3 text-sm">
        <b>Cómo leer esto.</b> El voto es secreto: no existen datos de cómo vota cada persona. Lo que sí se puede medir es cómo votan
        los <b>barrios</b> (unas 34.000 secciones censales de 1.000-2.500 habitantes) según la composición de sus vecinos.
        Que los barrios con más autónomos voten más a un partido <b>no implica</b> que cada autónomo lo vote (falacia ecológica).
        Para el voto individual hacen falta encuestas (CIS). Misma metodología para todos los partidos.
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <select className="panel px-2 py-1" value={eid} onChange={(e) => setEid(e.target.value)}>
          {ind.elecciones.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
        </select>
        {VISTAS.map(([k, t]) => (
          <button key={k} onClick={() => setVista(k)} className={`panel px-2 py-1 ${vista === k ? 'ring-2 ring-sky-500' : ''}`}>{t}</button>
        ))}
      </div>
      <div className="text-xs text-zinc-500">{desc}{cambio && ' La variable explicada es el cambio de voto (puntos) entre las dos elecciones, en las mismas secciones.'}</div>

      {avance && (
        <div className="panel p-2 text-xs text-amber-700 dark:text-amber-300">
          <b>2026 es un avance provisional</b> (Interior vía RTVE). No incluye participación por sección, y Frente Amplio queda fuera porque no llega al 5 % de los votos.
          El PP no se mide en Navarra en 2026, donde se presentó dentro de UPN-PP. Los rasgos de los barrios son de 2022-2023: en las zonas que han cambiado mucho, la relación puede estar desdibujada.
        </div>
      )}

      {!a ? <div className="text-sm text-zinc-500">Cargando…</div> : (
        <>
          {conclusiones.length > 0 && (
            <div className="panel p-3 text-sm">
              <div className="kpi-label mb-1">Lectura automática (solo efectos significativos, p &lt; 0,05)</div>
              <ul className="list-disc space-y-1 pl-5">
                {conclusiones.map(({ p, pos, neg }) => (
                  <li key={p.id}>
                    <b style={{ color: p.id === 'participacion' ? undefined : colorPartido(p.siglas) }}>{p.id === 'participacion' ? 'Participación' : p.siglas}</b>
                    {cambio ? ' evolucionó mejor' : ' es más alto'} donde {pos.length ? pos.map((r) => `${(FRASE[r.x] ?? lbl(r.x))} (${r.c!.b > 0 ? '+' : ''}${fmt(r.c!.b, 1)})`).join(', y donde ') : '— (ningún rasgo positivo significativo)'}
                    {neg.length > 0 && <>; {cambio ? 'peor' : 'más bajo'} donde {neg.map((r) => `${(FRASE[r.x] ?? lbl(r.x))} (${fmt(r.c!.b, 1)})`).join(', y donde ')}</>}.
                  </li>
                ))}
              </ul>
              <div className="mt-1 text-[11px] text-zinc-500">Cifras en puntos porcentuales por cada desviación típica del rasgo.{cambio && ' «Mejor» y «peor» son relativos al cambio medio de cada partido: un partido que baja en toda España puede haber evolucionado mejor en un tipo de barrio sin crecer en él.'} Se describen barrios, no personas.</div>
            </div>
          )}

          <div className="panel overflow-x-auto p-3">
            <table className="tabla w-full text-xs">
              <thead>
                <tr><th>Rasgo del barrio</th>{a.partidos.map((p) => (
                  <th key={p.id} className="!text-right" style={{ color: p.id === 'participacion' ? undefined : colorPartido(p.siglas) }}>
                    {p.id === 'participacion' ? 'Participación' : p.siglas}{p.pct_nacional != null && <span className="font-normal text-zinc-500"> {fmt(p.pct_nacional, 1)} %</span>}
                  </th>))}</tr>
              </thead>
              <tbody>
                {filas.map((x, i) => (
                  <Fragment key={x}>
                    {(i === 0 || ind.rasgos[filas[i - 1]]?.grupo !== ind.rasgos[x]?.grupo) && (
                      <tr><td colSpan={a.partidos.length + 1} className="pt-2 text-[11px] font-semibold uppercase text-zinc-500">{ind.rasgos[x]?.grupo}</td></tr>
                    )}
                    <tr>
                      <td>{lbl(x)}</td>
                      {a.partidos.map((p) => {
                        const { v, c } = valor(x, p.id)
                        const s = sig(x, p.id)
                        return (
                          <td key={p.id} className="text-right font-mono" style={celda(v, max, s)}
                            title={c ? `${nom(p)}: ${fmt(c.b, 2)} pp · IC 95 % ${fmt(c.lo, 2)} a ${fmt(c.hi, 2)} · p = ${c.p < 0.001 ? '<0,001' : fmt(c.p, 3)}` : undefined}>
                            {v == null ? '—' : `${v > 0 ? '+' : ''}${fmt(v, 1)}`}{vista !== 'cuantiles' && s ? '*' : ''}
                          </td>
                        )
                      })}
                    </tr>
                  </Fragment>
                ))}
                {vista !== 'cuantiles' && (
                  <tr><td className="text-zinc-500">R² del modelo</td>{a.partidos.map((p) => <td key={p.id} className="text-right font-mono text-zinc-500">{fmt(a[vista].r2[p.id], 2)}</td>)}</tr>
                )}
              </tbody>
            </table>
            <div className="mt-2 text-[11px] text-zinc-500">
              Verde: el voto {cambio ? 'evolucionó mejor' : 'es más alto'} donde el rasgo es mayor; rojo: lo contrario. {vista !== 'cuantiles' && '* = significativo (p < 0,05, errores agrupados por provincia); en gris, no distinguible de cero. Pasa el ratón para ver el intervalo de confianza.'}
              {' '}{fmt(a.secciones, 0)} secciones ({fmt(a.cobertura_pct, 1)} % de las de la elección), ponderadas por votos válidos. Partidos con al menos un 5 % de los votos en España.
            </div>
          </div>

          <div className="panel p-3 text-xs text-zinc-500">
            <b>Fuentes y método.</b> Voto: Ministerio del Interior, resultados por mesa agregados a sección (2026: datos provisionales por sección, vía RTVE). Cada partido se analiza solo en las provincias donde obtiene votos. Trabajo, paro y estudios: INE, Censo de Población 2023.
            Renta, edad, nacionalidad y densidad: INE, Atlas de Distribución de Renta de los Hogares 2022. Mínimos cuadrados ponderados por votos válidos, rasgos estandarizados,
            efectos fijos de provincia y errores agrupados por provincia. Las elecciones de 2019 se cruzan con rasgos de 2022-2023 (aproximación). Código: <code>pipelines/perfil_voto.py</code>.
          </div>
        </>
      )}
    </div>
  )
}
