// Reparto de escaños al Congreso: D'Hondt por provincia con barrera del 3 % de votos válidos.
export function dhondt(votos: Record<string, number>, escanos: number, blancos = 0, umbral = 0.03): Record<string, number> {
  const validos = Object.values(votos).reduce((a, b) => a + b, 0) + blancos
  const q: [number, number, string][] = []
  for (const [p, v] of Object.entries(votos)) {
    if (v > 0 && v >= umbral * validos) for (let d = 1; d <= escanos; d++) q.push([v / d, v, p])
  }
  q.sort((a, b) => b[0] - a[0] || b[1] - a[1])
  const res: Record<string, number> = {}
  for (const p of Object.keys(votos)) res[p] = 0
  for (const [, , p] of q.slice(0, escanos)) res[p]++
  return res
}
