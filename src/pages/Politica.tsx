import { useEffect, useMemo, useState } from 'react'
import { MapView, LeyendaView, type Leyenda } from '../components/MapView'
import { Chart } from '../components/Chart'
import { getJSON } from '../lib/data'
import { FAMILIAS_PLENO, fmt, PLENOS, type Variable } from '../lib/vars'
import { colorPartido } from '../lib/colores'

interface Resumen {
  legislaturas: { eleccion: string; municipios: number; concejales: number; con_mayoria_absoluta: number; mayorias_por_partido: { primera: string; len: number }[] }[]
  transiciones: { de: string; a: string; municipios_comparables: number; con_mayoria_en_ambas: number; alternancias: number; flujos: { antes: string; despues: string; len: number }[] }[]
}
const NOMBRE: Record<string, string> = { '04201505': 'Municipales 2015', '04201905': 'Municipales 2019', '04202305': 'Municipales 2023' }

export function Politica() {
  const [eid, setEid] = useState(PLENOS[PLENOS.length - 1])
  const [res, setRes] = useState<Resumen | null>(null)
  const [ley, setLey] = useState<Leyenda | null>(null)
  useEffect(() => { getJSON<Resumen>('politica/resumen.json').then(setRes) }, [])
  const variable = useMemo<Variable>(() => ({
    key: `pol:${eid}`, label: `Mayoría absoluta de concejales · ${NOMBRE[eid]}`, grupo: 'Política', unidad: '', categorica: true, categorias: FAMILIAS_PLENO,
    fuente: 'Ministerio del Interior · fichero 06 de municipales (concejales electos por candidatura)',
  }), [eid])
  const leg = res?.legislaturas.find((l) => l.eleccion === eid)
  return (
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-lg font-semibold">Gobiernos municipales y alternancia</h1>
        <select className="sel" value={eid} onChange={(e) => setEid(e.target.value)}>{PLENOS.map((p) => <option key={p} value={p}>{NOMBRE[p]}</option>)}</select>
      </div>
      <div className="panel border-amber-400/40 p-2 text-xs text-amber-700 dark:text-amber-300">
        <b>Estimación, no dato oficial de gobierno.</b> El Ministerio del Interior publica los concejales electos, no las investiduras, los pactos ni las mociones de censura.
        Aquí solo se atribuye la alcaldía cuando una candidatura obtiene la <b>mayoría absoluta</b> de concejales. Los municipios sin mayoría absoluta salen como «no determinable», sin deducir nada de la lista más votada.
        Solo municipios de más de 250 habitantes (los menores tienen listas abiertas y ficheros aparte).
      </div>
      <div className="grid min-h-[480px] flex-1 gap-3 lg:grid-cols-3">
        <div className="panel relative overflow-hidden lg:col-span-2">
          <MapView variable={variable} eid={null} onLeyenda={setLey} bloqueoNivel="municipio" />
          <div className="pointer-events-none absolute bottom-2 left-2"><LeyendaView l={ley} variable={variable} /></div>
        </div>
        <div className="panel space-y-3 overflow-auto p-3 text-sm">
          {leg && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div><div className="kpi-label">Municipios</div><div className="kpi-value">{fmt(leg.municipios, 0)}</div></div>
                <div><div className="kpi-label">Concejales</div><div className="kpi-value">{fmt(leg.concejales, 0)}</div></div>
                <div className="col-span-2"><div className="kpi-label">Con mayoría absoluta</div><div className="kpi-value">{fmt(leg.con_mayoria_absoluta, 0)} <span className="text-sm text-zinc-500">({fmt((100 * leg.con_mayoria_absoluta) / leg.municipios)} %)</span></div></div>
              </div>
              <Chart height={240} option={{
                grid: { left: 70, right: 40, top: 4, bottom: 4 }, xAxis: { type: 'value', show: false }, tooltip: {},
                yAxis: { type: 'category', inverse: true, data: leg.mayorias_por_partido.slice(0, 8).map((m) => m.primera) },
                series: [{ type: 'bar', data: leg.mayorias_por_partido.slice(0, 8).map((m, i) => ({ value: m.len, itemStyle: { color: colorPartido(m.primera, i) } })), label: { show: true, position: 'right' } }],
              }} />
              <div className="text-[10px] text-zinc-500">Municipios con mayoría absoluta por candidatura (siglas normalizadas por familia).</div>
            </>
          )}
        </div>
      </div>
      {res && (
        <div className="grid gap-3 lg:grid-cols-2">
          {res.transiciones.map((t) => (
            <div key={t.de} className="panel p-3 text-sm">
              <div className="kpi-label mb-1">{NOMBRE[t.de]} → {NOMBRE[t.a]}</div>
              <p className="mb-2 text-xs text-zinc-500">{fmt(t.con_mayoria_en_ambas, 0)} municipios con mayoría absoluta en ambas legislaturas; en {fmt(t.alternancias, 0)} cambia la candidatura mayoritaria. Muchos cambios son de candidaturas locales que cambian de nombre, o de marcas sucesoras (CiU → Junts), que aquí no se unen.</p>
              <table className="tabla w-full">
                <thead><tr><th>Antes</th><th>Después</th><th className="!text-right">Municipios</th></tr></thead>
                <tbody>{t.flujos.slice(0, 10).map((f, i) => <tr key={i}><td>{f.antes}</td><td>{f.despues}</td><td className="text-right font-mono">{f.len}</td></tr>)}</tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
