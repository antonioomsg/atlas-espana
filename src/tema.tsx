import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

const Ctx = createContext({ oscuro: true, alternar: () => {} })
export function TemaProvider({ children }: { children: ReactNode }) {
  const [oscuro, set] = useState(() => localStorage.getItem('atlas-tema') !== 'claro')
  useEffect(() => {
    document.documentElement.classList.toggle('dark', oscuro)
    localStorage.setItem('atlas-tema', oscuro ? 'oscuro' : 'claro')
  }, [oscuro])
  return <Ctx.Provider value={{ oscuro, alternar: () => set((v) => !v) }}>{children}</Ctx.Provider>
}
export const useTema = () => useContext(Ctx)
