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

const SECCIONES = [
  { id: 'inicio', titulo: 'Inicio', icono: '◎', pregunta: 'Las cifras clave de España de un vistazo.', paginas: [['resumen', 'Resumen nacional']] },
  { id: 'elecciones', titulo: 'Elecciones', icono: '▦', pregunta: '¿Quién gana dónde, quién le vota y cómo ha cambiado?', paginas: [['electoral', 'Mapa electoral'], ['perfil', 'Perfil social del voto'], ['historico', 'Evolución histórica'], ['politica', 'Quién gobierna'], ['simulador', 'Simulador de escaños']] },
  { id: 'sociedad', titulo: 'Sociedad y empleo', icono: '◫', pregunta: '¿Cómo vive la gente en cada barrio: renta, trabajo y prestaciones?', paginas: [['socio', 'Mapa socioeconómico'], ['laboral', 'Mercado laboral'], ['prestaciones', 'Prestaciones sociales']] },
  { id: 'dinero', titulo: 'Dinero público', icono: '€', pregunta: '¿Cuánto gasta cada administración, en qué y a quién contrata?', paginas: [['gasto', 'Presupuestos municipales'], ['subvenciones', 'Subvenciones'], ['contratacion', 'Contratación'], ['empleo', 'Empleo público']] },
  { id: 'analisis', titulo: 'Análisis', icono: 'β', pregunta: 'Cruzar datos, comparar territorios e investigar patrones.', paginas: [['correlaciones', 'Correlaciones'], ['comparador', 'Comparador territorial'], ['econometria', 'Reparto de fondos y política'], ['anomalias', 'Señales de revisión']] },
  { id: 'info', titulo: 'Metodología y fuentes', icono: 'ⓘ', pregunta: 'De dónde sale cada dato y cómo se calcula.', paginas: [['metodologia', 'Metodología y fuentes']] },
] as const
const RUTAS = SECCIONES.flatMap((s) => s.paginas.map(([k]) => k))
type Ruta = (typeof RUTAS)[number]

function useRuta(): Ruta {
  const get = () => (location.hash.replace('#/', '') || 'resumen') as Ruta
  const [r, set] = useState(get)
  useEffect(() => { const f = () => set(get()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return RUTAS.includes(r) ? r : 'resumen'
}

export default function App() {
  const ruta = useRuta()
  const { oscuro, alternar } = useTema()
  const { catalogo, eid, setEid, cargando } = useAtlas()
  const [menu, setMenu] = useState(false)
  const sec = SECCIONES.find((x) => x.paginas.some(([k]) => k === ruta))!
  return (
    <div className="flex h-full">
      <aside className={`${menu ? 'flex' : 'hidden'} fixed inset-y-0 z-40 w-60 flex-col border-r border-zinc-200 bg-white md:static md:flex dark:border-zinc-800 dark:bg-zinc-925 dark:bg-zinc-900`}>
        <div className="border-b border-zinc-200 p-4 dark:border-zinc-800">
          <div className="font-mono text-xl font-bold tracking-[0.25em]">ATLAS ESPAÑA</div>
          <div className="text-[11px] leading-tight text-zinc-500">Observatorio Electoral, Socioeconómico y de Transparencia Pública</div>
        </div>
        <nav className="flex-1 overflow-auto p-2">
          {SECCIONES.map((x) => {
            const activa = x.id === sec.id
            return (
              <div key={x.id} className="mb-0.5">
                <a href={`#/${x.paginas[0][0]}`} onClick={() => setMenu(false)}
                  className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium ${activa ? 'bg-sky-600 text-white' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}>
                  <span className="w-4 text-center opacity-70">{x.icono}</span>{x.titulo}
                </a>
                {activa && x.paginas.length > 1 && (
                  <div className="ml-6 mt-0.5 border-l border-zinc-200 pl-2 dark:border-zinc-700">
                    {x.paginas.map(([k, n]) => (
                      <a key={k} href={`#/${k}`} onClick={() => setMenu(false)}
                        className={`block rounded px-2 py-1 text-[13px] ${ruta === k ? 'font-semibold text-sky-600 dark:text-sky-400' : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'}`}>{n}</a>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </nav>
        <div className="space-y-2 border-t border-zinc-200 p-3 text-xs dark:border-zinc-800">
          {catalogo.elecciones.length > 0 && ['inicio', 'elecciones', 'analisis'].includes(sec.id) && (
            <label className="block">Elección
              <select className="sel mt-1 w-full" value={eid ?? ''} onChange={(e) => setEid(e.target.value)}>
                {catalogo.elecciones.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
              </select>
            </label>
          )}
          <button className="btn w-full" onClick={alternar}>{oscuro ? '☀ Modo claro' : '☾ Modo oscuro'}</button>
          <div className="text-[10px] text-zinc-500">Datos: INE · Ministerio del Interior (2026, provisional vía RTVE). Código abierto (MIT).</div>
        </div>
      </aside>
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-zinc-200 p-2 md:hidden dark:border-zinc-800">
          <button className="btn" onClick={() => setMenu((m) => !m)} aria-label="Menú">☰</button><span className="font-mono font-bold tracking-widest">ATLAS</span>
        </div>
        {sec.paginas.length > 1 && (
          <div className="border-b border-zinc-200 px-3 pt-2 dark:border-zinc-800">
            <div className="text-[11px] text-zinc-500">{sec.titulo} · {sec.pregunta}</div>
            <div className="-mb-px flex gap-1 overflow-x-auto">
              {sec.paginas.map(([k, n]) => (
                <a key={k} href={`#/${k}`} className={`whitespace-nowrap border-b-2 px-3 py-1.5 text-sm ${ruta === k ? 'border-sky-600 font-medium text-sky-700 dark:text-sky-400' : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'}`}>{n}</a>
              ))}
            </div>
          </div>
        )}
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
