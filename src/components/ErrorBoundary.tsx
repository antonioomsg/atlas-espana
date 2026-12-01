import { Component, type ReactNode } from 'react'

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (this.state.error) {
      const gl = /WebGL/i.test(this.state.error.message)
      return (
        <div className="panel m-3 p-4 text-sm">
          <div className="font-semibold">No se pudo mostrar esta sección</div>
          <p className="mt-1 text-zinc-500">{gl ? 'El mapa necesita WebGL2. Activa la aceleración por hardware del navegador o prueba con otro navegador.' : this.state.error.message}</p>
        </div>
      )
    }
    return this.props.children
  }
}
