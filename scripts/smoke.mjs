// Prueba de humo: abre cada sección, captura errores de consola y hace capturas.
import { chromium } from 'playwright'
const base = process.argv[2] ?? 'http://localhost:4173/atlas-espana/'
const out = process.argv[3] ?? '.'
const rutas = ['perfil', 'subvenciones', 'contratacion', 'empleo', 'politica', 'gasto', 'prestaciones', 'econometria', 'anomalias', 'resumen', 'electoral', 'socio', 'laboral', 'correlaciones', 'comparador', 'historico', 'simulador', 'metodologia']
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errores = []
page.on('pageerror', (e) => errores.push('pageerror: ' + e.message))
page.on('console', (m) => { if (m.type() === 'error') errores.push('console: ' + m.text()) })
for (const r of rutas) {
  await page.goto(base + '#/' + r, { waitUntil: 'networkidle' })
  await page.waitForTimeout(r === 'electoral' || r === 'socio' || r === 'correlaciones' ? 6000 : 1500)
  await page.screenshot({ path: `${out}/smoke_${r}.png` })
}
// Zoom a Madrid en el explorador para forzar secciones censales
await page.goto(base + '#/socio', { waitUntil: 'networkidle' })
await page.waitForTimeout(2000)
await page.fill('input[aria-label="Buscar territorio"]', 'Madrid')
await page.waitForTimeout(500)
await page.locator('ul button').first().click()
await page.waitForTimeout(8000)
await page.screenshot({ path: `${out}/smoke_madrid.png` })
console.log(JSON.stringify({ errores }, null, 1))
await browser.close()
process.exit(errores.length ? 1 : 0)
