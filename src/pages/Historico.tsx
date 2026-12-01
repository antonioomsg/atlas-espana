import { useEffect, useState } from 'react'
import { useAtlas } from '../estado'
import { getElecMeta, type EleccionMeta } from '../lib/data'
import { Chart } from '../components/Chart'
import { colorPartido } from '../lib/colores'

export function Historico() {
  const { catalogo } = useAtlas()
  const [metas, setMetas] = useState<EleccionMeta[]>([])
  useEffect(() => { Promise.all(catalogo.elecciones.map((e) => getElecMeta(e.id))).then(setMetas) }, [catalogo])
  const siglas = [...new Set(metas.flatMap((m) => m.partidos.filter((p) => p.id !== 'OTROS').slice(0, 8).map((p) => p.siglas)))]
  return (
    <div className="space-y-3 p-3">
      <h1 className="text-lg font-semibold">Histórico electoral</h1>
      <div className="panel p-3 text-sm">
        Elecciones cargadas: {catalogo.elecciones.length ? catalogo.elecciones.map((e) => e.nombre).join(' · ') : 'ninguna'}.
        {catalogo.elecciones.length < 2 && <span className="text-zinc-500"> La evolución aparece al cargar al menos dos elecciones (2015, 2016, 2019-A, 2019-N y 2023 previstas). Cada una se añade descargando su ZIP de mesas del Ministerio del Interior.</span>}
        <div className="mt-1 text-xs text-zinc-500">Las candidaturas se emparejan entre elecciones por siglas. Las coaliciones que cambian de nombre (por ejemplo, Unidas Podemos → SUMAR) no se unen automáticamente para no inventar continuidades.</div>
      </div>
      {metas.length > 0 && (
        <div className="panel p-3">
          <Chart height={380} option={{
            legend: { top: 0, type: 'scroll' }, tooltip: { trigger: 'axis' }, grid: { left: 50, right: 20, top: 40, bottom: 30 },
            xAxis: { type: 'category', data: catalogo.elecciones.map((e) => e.nombre) }, yAxis: { type: 'value', name: '% válidos' },
            series: siglas.map((s, i) => ({
              name: s, type: 'line', itemStyle: { color: colorPartido(s, i) }, connectNulls: false,
              data: metas.map((m) => { const p = m.partidos.find((x) => x.siglas === s); return p ? +((100 * p.votos) / m.totales_con_cera.validos).toFixed(2) : null }),
            })),
          }} />
        </div>
      )}
    </div>
  )
}
