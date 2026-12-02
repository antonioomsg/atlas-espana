import { useEffect, useState } from 'react'
import { getJSON } from '../lib/data'
import { fmt } from '../lib/vars'

type Col = { ids: string[]; cols: Record<string, (number | null)[]>; primera?: string[] }
interface Anom { indicador: string; cumun: string; anio: number; observado: number; esperado: number; z: number }

const fila = (d: Col | null, id: string, k: string) => { const i = d?.ids.indexOf(id) ?? -1; return i >= 0 ? d!.cols[k]?.[i] ?? null : null }

/** Bloque municipal de la ficha: gasto (Hacienda), paro registrado (SEPE), pleno (Interior) y señales de revisión. */
export function FichaMunicipal({ id }: { id: string }) {
  const [g, setG] = useState<Col | null>(null)
  const [s, setS] = useState<Col | null>(null)
  const [p, setP] = useState<Col | null>(null)
  const [a, setA] = useState<Anom[]>([])
  useEffect(() => {
    getJSON<Col>('gasto/municipio_2023.json').then(setG).catch(() => null)
    getJSON<Col>('sepe/municipio_2023.json').then(setS).catch(() => null)
    getJSON<Col>('politica/plenos_04202305.json').then(setP).catch(() => null)
    getJSON<Anom[]>('econometria/anomalias.json').then((x) => setA(x.filter((r) => r.cumun === id))).catch(() => null)
  }, [id])
  const ip = p?.ids.indexOf(id) ?? -1
  const filas: [string, number | null, string][] = [
    ['Gasto total ejecutado', fila(g, id, 'g_total_pc'), '€/hab'], ['Inversiones reales', fila(g, id, 'g_inversiones_pc'), '€/hab'],
    ['Personal', fila(g, id, 'g_personal_pc'), '€/hab'], ['Ingresos tributarios propios', fila(g, id, 'i_tributarios_pc'), '€/hab'],
    ['Transferencias del Estado (corrientes + capital)', (fila(g, id, 'i_tc_estado_pc') ?? 0) + (fila(g, id, 'i_tk_estado_pc') ?? 0) || null, '€/hab'],
    ['Transferencias de la CCAA (corrientes + capital)', (fila(g, id, 'i_tc_ccaa_pc') ?? 0) + (fila(g, id, 'i_tk_ccaa_pc') ?? 0) || null, '€/hab'],
    ['Dependencia de transferencias', fila(g, id, 'dependencia'), '%'], ['Paro registrado (media anual)', fila(s, id, 'paro_x1000'), '‰ hab.'],
  ]
  return (
    <div className="space-y-2">
      <div className="kpi-label">Gestión municipal · 2023</div>
      <table className="tabla w-full text-xs">
        <tbody>{filas.map(([k, v, u]) => <tr key={k}><td>{k}</td><td className="text-right font-mono">{fmt(v, u === '%' ? 1 : 0)} <span className="text-zinc-500">{u}</span></td></tr>)}</tbody>
      </table>
      <div className="text-xs">
        <b>Pleno 2023:</b>{' '}
        {ip >= 0 ? <>{p!.cols.concejales[ip]} concejales; primera fuerza {p!.primera![ip]} ({p!.cols.esc_primera[ip]}). {p!.cols.mayoria_absoluta[ip] ? <span className="text-emerald-600">Mayoría absoluta (gobierno inferido).</span> : <span className="text-zinc-500">Sin mayoría absoluta: gobierno no determinable con esta fuente.</span>}</> : <span className="text-zinc-500">Sin datos (municipio de menos de 250 habitantes o sin mesas).</span>}
      </div>
      {a.length > 0 && (
        <div className="rounded-md bg-amber-500/10 p-2 text-xs">
          <b>Señales de revisión ({a.length}):</b> {a.map((r) => `${r.indicador} ${r.anio}: ${fmt(r.observado, 0)} €/hab observado frente a ${fmt(r.esperado, 0)} esperado (${fmt(r.z, 1)} σ)`).join(' · ')}. Son indicios para revisar, no pruebas de irregularidad.
        </div>
      )}
      <div className="text-[10px] text-zinc-500">Fuentes: Hacienda (CONPREL, liquidación consolidada 2023), SEPE (paro registrado), Interior (concejales electos 2023).</div>
    </div>
  )
}
