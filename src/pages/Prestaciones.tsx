import { useEffect, useMemo, useState } from 'react'
import { MapView, LeyendaView, type Leyenda } from '../components/MapView'
import { getJSON } from '../lib/data'
import { SOCIO_VARS, sepeVars, type Variable } from '../lib/vars'

const CATALOGO: [string, string, string, string][] = [
  ['Pensiones (peso en la renta)', 'Prestación contributiva y no contributiva, sin distinguir', 'Sección censal', 'INE ADRH: % de la renta bruta procedente de pensiones (2022)'],
  ['Prestaciones por desempleo (peso en la renta)', 'Contributiva y asistencial, sin distinguir', 'Sección censal', 'INE ADRH: % de la renta bruta (2022)'],
  ['Otras prestaciones (peso en la renta)', 'IMV, rentas mínimas, ayudas familiares, dependencia…', 'Sección censal', 'INE ADRH: % de la renta bruta (2022)'],
  ['Perceptores de pensión', 'Personas (jubilación, incapacidad, prejubilación)', 'Sección censal', 'INE Censo 2023: % de la población ≥16'],
  ['Paro registrado', 'Demandantes parados inscritos (no es la tasa EPA)', 'Municipio, mensual', 'SEPE datos abiertos, 2014-2024'],
  ['Pensiones contributivas (importe y número)', 'Derecho legal contributivo', 'Provincia', 'INSS: pendiente (enlaces mensuales cambiantes)'],
  ['Pensiones no contributivas', 'Derecho legal asistencial', 'Provincia', 'IMSERSO: solo en PDF, pendiente'],
  ['Ingreso Mínimo Vital', 'Derecho legal asistencial', 'Provincia', 'INSS: pendiente'],
  ['Beneficiarios de prestación por desempleo', 'Contributiva, subsidio, subsidio agrario, renta agraria', 'Provincia (solo gasto)', 'SEPE: sin desglose municipal de beneficiarios'],
  ['Subvenciones (BDNS)', 'Discrecionales o en concurrencia; no son prestaciones', 'Beneficiario (se agregará)', 'BDNS: solo desde 2022; pendiente'],
]

export function Prestaciones() {
  const [anios, setAnios] = useState<number[]>([])
  const [k, setK] = useState('fi_pensiones')
  const [anio, setAnio] = useState('2023')
  const [ley, setLey] = useState<Leyenda | null>(null)
  useEffect(() => { getJSON<number[]>('sepe/anios.json').then((a) => setAnios(a)) }, [])
  const opciones: Variable[] = useMemo(() => [
    ...SOCIO_VARS.filter((v) => ['fi_pensiones', 'fi_desempleo', 'fi_otras_prest', 'fi_salario', 'pct_pensionistas'].includes(v.key)),
    ...sepeVars(anio),
  ], [anio])
  const variable = opciones.find((v) => v.key === k || v.key.endsWith(':' + k)) ?? opciones[0]
  const esSepe = variable.key.startsWith('sepe:')
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-lg font-semibold">Prestaciones sociales y composición de la renta</h1>
        <select className="sel" value={k} onChange={(e) => setK(e.target.value)}>
          {opciones.map((v) => <option key={v.key} value={v.key.startsWith('sepe:') ? v.key.split(':')[2] : v.key}>{v.label.split(' · ')[0]}</option>)}
        </select>
        {esSepe && <select className="sel" value={anio} onChange={(e) => setAnio(e.target.value)}>{anios.map((a) => <option key={a}>{a}</option>)}</select>}
      </div>
      <div className="panel p-2 text-xs text-amber-700 dark:text-amber-300">
        Percibir una prestación es un derecho reconocido por ley o el resultado de haber cotizado: <b>no es clientelismo</b>. Esta página describe la composición de las rentas de cada territorio; la discrecionalidad en el reparto de fondos se estudia aparte, en «Investigación econométrica».
        Los beneficiarios de distintas prestaciones no se suman, porque una misma persona puede cobrar varias.
      </div>
      <div className="panel relative min-h-[460px] flex-1 overflow-hidden">
        <MapView variable={variable} eid={null} onLeyenda={setLey} bloqueoNivel={esSepe ? 'municipio' : null} />
        <div className="pointer-events-none absolute bottom-2 left-2"><LeyendaView l={ley} variable={variable} /></div>
      </div>
      <div className="panel overflow-auto p-3">
        <div className="kpi-label mb-2">Qué datos existen y a qué nivel (auditoría de fuentes)</div>
        <table className="tabla w-full text-xs">
          <thead><tr><th>Indicador</th><th>Naturaleza</th><th>Granularidad</th><th>Fuente y estado</th></tr></thead>
          <tbody>{CATALOGO.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i} className={c.includes('pendiente') || c.includes('Pendiente') ? 'text-amber-600' : ''}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  )
}
