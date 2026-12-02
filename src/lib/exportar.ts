// Exportación de agregados (CSV con separador «;» y coma decimal, compatible con Excel en español).
import type { Nivel } from './data'
import { getGeoMeta } from './data'
import { serie, type Variable } from './vars'

export async function exportarCSV(vars: Variable[], nivel: Nivel, eid: string | null) {
  const geo = await getGeoMeta()
  const series = await Promise.all(vars.map((v) => serie(v.key, nivel, eid)))
  const base = series[0]
  const mapas = series.map((s) => new Map(s.ids.map((id, i) => [id, s.values[i]])))
  const nombre = (id: string) =>
    nivel === 'municipio' ? geo.municipios[id] : nivel === 'provincia' ? geo.provincias[id]?.nombre : nivel === 'ccaa' ? geo.ccaa[id] : nivel === 'seccion' ? `${geo.municipios[id.slice(0, 5)]} · ${id.slice(5)}` : 'España'
  const fmt = (v: number | null | undefined, v2: Variable) =>
    v == null ? '' : v2.categorias ? v2.categorias[v] ?? '' : String(Math.round(v * 1000) / 1000).replace('.', ',')
  const filas = [
    ['codigo_ine', 'territorio', ...vars.map((v) => `${v.label} (${v.unidad})`)].join(';'),
    ...base.ids.map((id) => [id, `"${(nombre(id) ?? '').replace(/"/g, '""')}"`, ...vars.map((v, k) => fmt(mapas[k].get(id), v))].join(';')),
    '',
    `"Fuentes: ${[...new Set(vars.map((v) => v.fuente))].join(' | ')}. Exportado de ATLAS ESPAÑA."`,
  ]
  const blob = new Blob(['﻿' + filas.join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `atlas_${nivel}_${vars.map((v) => v.key.replace(/[^a-z0-9]+/gi, '_')).join('-').slice(0, 60)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
