import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { TemaProvider } from './tema'
import { EstadoProvider } from './estado'

createRoot(document.getElementById('root')!).render(
  <StrictMode><TemaProvider><EstadoProvider><App /></EstadoProvider></TemaProvider></StrictMode>,
)
