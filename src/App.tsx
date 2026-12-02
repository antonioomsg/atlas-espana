import { useEffect, useState } from 'react'
import { useTema } from './tema'
import { useAtlas } from './estado'
import { Resumen } from './pages/Resumen'
import { Explorador } from './pages/Explorador'
import { Laboral } from './pages/Laboral'
import { Correlaciones } from './pages/Correlaciones'
import { Comparador } from './pages/Comparador'
import { Historico } from './pages/Historico'
import { Simulador } from './pages/Simulador'
import { Metodologia } from './pages/Metodologia'
import { Politica } from './pages/Politica'
import { Gasto } from './pages/Gasto'
import { Prestaciones } from './pages/Prestaciones'
import { Econometria } from './pages/Econometria'
import { Anomalias } from './pages/Anomalias'
import { EmpleoPublico } from './pages/EmpleoPublico'
import { Subvenciones } from './pages/Subvenciones'
import { Contratacion } from './pages/Contratacion'
import { PerfilVoto } from './pages/PerfilVoto'
import { ErrorBoundary } from './components/ErrorBoundary'

const RUTAS = [
  ['resumen', 'Resumen nacional', '◎'], ['electoral', 'Explorador electoral', '▦'], ['socio', 'Explorador socioeconómico', '◫'],
  ['laboral', 'Mercado laboral', '⚒'], ['prestaciones', 'Prestaciones sociales', '♢'], ['empleo', 'Empleo público', '⚙'], ['gasto', 'Presupuestos y gasto', '€'], ['subvenciones', 'Subvenciones públicas', '✚'], ['contratacion', 'Contratación pública', '§'], ['perfil', 'Perfil social del voto', '☷'], ['correlaciones', 'Correlaciones', '∿'], ['comparador', 'Comparador territorial', '⇄'],
  ['historico', 'Histórico electoral', '⟲'], ['politica', 'Gobiernos municipales', '⚑'], ['econometria', 'Investigación econométrica', 'β'], ['anomalias', 'Anomalías presupuestarias', '⚠'], ['simulador', 'Simulador de escaños', '◐'], ['metodologia', 'Metodología y fuentes', 'ⓘ'],
] as const
type Ruta = (typeof RUTAS)[number][0]

function useRuta(): Ruta {
  const get = () => (location.hash.replace('#/', '') || 'resumen') as Ruta
  const [r, set] = useState(get)
  useEffect(() => { const f = () => set(get()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return RUTAS.some(([k]) => k === r) ? r : 'resumen'
}

export default function App() {
  const ruta = useRuta()
  const { oscuro, alternar } = useTema()
  const { catalogo, eid, setEid, cargando } = useAtlas()
  const [menu, setMenu] = useState(false)
  return (
    <div className="flex h-full">
      <aside className={`${menu ? 'flex' : 'hidden'} fixed inset-y-0 z-40 w-60 flex-col border-r border-zinc-200 bg-white md:static md:flex dark:border-zinc-800 dark:bg-zinc-925 dark:bg-zinc-900`}>
        <div className="border-b border-zinc-200 p-4 dark:border-zinc-800">
          <div className="font-mono text-xl font-bold tracking-[0.25em]">ATLAS ESPAÑA</div>
          <div className="text-[11px] leading-tight text-zinc-500">Observatorio Electoral, Socioeconómico y de Transparencia Pública</div>
        </div>
        <nav className="flex-1 overflow-auto p-2">
          {RUTAS.map(([k, n, i]) => (
            <a key={k} href={`#/${k}`} onClick={() => setMenu(false)}
              className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm ${ruta === k ? 'bg-sky-600 text-white' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}>
              <span className="w-4 text-center opacity-70">{i}</span>{n}
            </a>
          ))}
        </nav>
        <div className="space-y-2 border-t border-zinc-200 p-3 text-xs dark:border-zinc-800">
          {catalogo.elecciones.length > 0 && (
            <label className="block">Elección
              <select className="sel mt-1 w-full" value={eid ?? ''} onChange={(e) => setEid(e.target.value)}>
                {catalogo.elecciones.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
            </label>
          )}
          <button className="btn w-full" onClick={alternar}>{oscuro ? '☀ Modo claro' : '☾ Modo oscuro'}</button>
          <div className="text-[10px] text-zinc-500">Datos: INE · Ministerio del Interior. Código abierto (MIT).</div>
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-zinc-200 p-2 md:hidden dark:border-zinc-800">
          <button className="btn" onClick={() => setMenu((m) => !m)} aria-label="Menú">☰</button><span className="font-mono font-bold tracking-widest">ATLAS</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto">
          {cargando ? <div className="p-4 text-sm text-zinc-500">Cargando…</div> : (
            <ErrorBoundary key={ruta}>
              {ruta === 'resumen' && <Resumen />}
              {ruta === 'electoral' && <Explorador key="e" modo="electoral" />}
              {ruta === 'socio' && <Explorador key="s" modo="socio" />}
              {ruta === 'laboral' && <Laboral />}
              {ruta === 'correlaciones' && <Correlaciones />}
              {ruta === 'comparador' && <Comparador />}
              {ruta === 'historico' && <Historico />}
              {ruta === 'politica' && <Politica />}
              {ruta === 'gasto' && <Gasto />}
              {ruta === 'prestaciones' && <Prestaciones />}
              {ruta === 'econometria' && <Econometria />}
              {ruta === 'perfil' && <PerfilVoto />}
              {ruta === 'anomalias' && <Anomalias />}
              {ruta === 'empleo' && <EmpleoPublico />}
              {ruta === 'subvenciones' && <Subvenciones />}
              {ruta === 'contratacion' && <Contratacion />}
              {ruta === 'simulador' && <Simulador />}
              {ruta === 'metodologia' && <Metodologia />}
            </ErrorBoundary>
          )}
        </div>
      </main>
    </div>
  )
}
