// Motor estadístico territorial (todo en el navegador, sin servidor).
// Asociaciones ecológicas entre territorios: no son relaciones individuales ni causales.

export interface Par { x: number[]; y: number[]; w: number[]; ids: string[]; n: number; ausentes: number }

export function emparejar(ids: string[], x: (number | null)[], y: (number | null)[], w?: (number | null)[]): Par {
  const out: Par = { x: [], y: [], w: [], ids: [], n: 0, ausentes: 0 }
  for (let i = 0; i < ids.length; i++) {
    const a = x[i], b = y[i], c = w ? w[i] : 1
    if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || c == null || !(c > 0)) { out.ausentes++; continue }
    out.x.push(a); out.y.push(b); out.w.push(c); out.ids.push(ids[i])
  }
  out.n = out.x.length
  return out
}

export function media(v: number[], w?: number[]): number {
  let s = 0, sw = 0
  for (let i = 0; i < v.length; i++) { const k = w ? w[i] : 1; s += v[i] * k; sw += k }
  return s / sw
}

export function pearson(x: number[], y: number[], w?: number[]): number {
  const mx = media(x, w), my = media(y, w)
  let sxy = 0, sxx = 0, syy = 0
  for (let i = 0; i < x.length; i++) {
    const k = w ? w[i] : 1, dx = x[i] - mx, dy = y[i] - my
    sxy += k * dx * dy; sxx += k * dx * dx; syy += k * dy * dy
  }
  return sxy / Math.sqrt(sxx * syy)
}

export function rangos(v: number[]): number[] {
  const idx = v.map((_, i) => i).sort((a, b) => v[a] - v[b])
  const r = new Array(v.length)
  for (let i = 0; i < idx.length; ) {
    let j = i
    while (j + 1 < idx.length && v[idx[j + 1]] === v[idx[i]]) j++
    const rk = (i + j) / 2 + 1
    for (let k = i; k <= j; k++) r[idx[k]] = rk
    i = j + 1
  }
  return r
}

export const spearman = (x: number[], y: number[]) => pearson(rangos(x), rangos(y))

/** IC 95 % de r por la transformación z de Fisher. */
export function icPearson(r: number, n: number): [number, number] {
  if (n < 4) return [NaN, NaN]
  const z = Math.atanh(r), se = 1 / Math.sqrt(n - 3)
  return [Math.tanh(z - 1.96 * se), Math.tanh(z + 1.96 * se)]
}

/** Valor p bilateral aproximado de r (t de Student → normal para n grande). */
export function pValor(r: number, n: number): number {
  const t = (r * Math.sqrt(n - 2)) / Math.sqrt(Math.max(1e-12, 1 - r * r))
  return 2 * (1 - normCdf(Math.abs(t)))
}

export function normCdf(z: number): number {
  // Abramowitz-Stegun 26.2.17
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const d = 0.3989423 * Math.exp((-z * z) / 2)
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))))
  return z > 0 ? 1 - p : p
}

export interface OLS {
  coef: number[]; se: number[]; t: number[]; ic: [number, number][]
  r2: number; r2adj: number; n: number; k: number; nombres: string[]
}

/** Mínimos cuadrados (ponderados opcionalmente). X sin constante: se añade. */
export function ols(y: number[], X: number[][], nombres: string[], w?: number[]): OLS {
  const n = y.length, k = X.length + 1
  const row = (i: number) => [1, ...X.map((c) => c[i])]
  const XtX = Array.from({ length: k }, () => new Array(k).fill(0))
  const Xty = new Array(k).fill(0)
  let sw = 0
  for (let i = 0; i < n; i++) {
    const r = row(i), wi = w ? w[i] : 1
    sw += wi
    for (let a = 0; a < k; a++) {
      Xty[a] += wi * r[a] * y[i]
      for (let b = 0; b < k; b++) XtX[a][b] += wi * r[a] * r[b]
    }
  }
  const inv = invertir(XtX)
  const coef = inv.map((fila) => fila.reduce((s, v, j) => s + v * Xty[j], 0))
  const ym = media(y, w)
  let sse = 0, sst = 0
  for (let i = 0; i < n; i++) {
    const r = row(i), wi = w ? w[i] : 1
    const yh = r.reduce((s, v, j) => s + v * coef[j], 0)
    sse += wi * (y[i] - yh) ** 2; sst += wi * (y[i] - ym) ** 2
  }
  // Con pesos se normalizan a suma n para que los grados de libertad sean los habituales.
  const escala = w ? n / sw : 1
  const s2 = (sse * escala) / (n - k)
  const se = inv.map((f, j) => Math.sqrt(Math.max(0, (f[j] * s2) / escala)))
  const r2 = 1 - sse / sst
  return {
    coef, se, t: coef.map((c, j) => c / se[j]),
    ic: coef.map((c, j) => [c - 1.96 * se[j], c + 1.96 * se[j]] as [number, number]),
    r2, r2adj: 1 - ((1 - r2) * (n - 1)) / (n - k), n, k, nombres: ['Constante', ...nombres],
  }
}

export function invertir(A: number[][]): number[][] {
  const n = A.length
  const M = A.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-12) throw new Error('Matriz singular: variables colineales')
    ;[M[c], M[p]] = [M[p], M[c]]
    const d = M[c][c]
    for (let j = 0; j < 2 * n; j++) M[c][j] /= d
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = M[r][c]
      if (f) for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j]
    }
  }
  return M.map((r) => r.slice(n))
}

/** Media ponderada de y por deciles (ponderados) de x. */
export function deciles(x: number[], y: number[], w: number[]): { decil: number; xMin: number; xMax: number; y: number; peso: number; n: number }[] {
  const idx = x.map((_, i) => i).sort((a, b) => x[a] - x[b])
  const total = w.reduce((a, b) => a + b, 0)
  const res = Array.from({ length: 10 }, (_, d) => ({ decil: d + 1, xMin: Infinity, xMax: -Infinity, sy: 0, peso: 0, n: 0 }))
  let acc = 0
  for (const i of idx) {
    const d = Math.min(9, Math.floor((acc / total) * 10))
    acc += w[i]
    const r = res[d]
    r.xMin = Math.min(r.xMin, x[i]); r.xMax = Math.max(r.xMax, x[i]); r.sy += y[i] * w[i]; r.peso += w[i]; r.n++
  }
  return res.filter((r) => r.n).map((r) => ({ decil: r.decil, xMin: r.xMin, xMax: r.xMax, y: r.sy / r.peso, peso: r.peso, n: r.n }))
}

/** k vecinos más próximos con rejilla espacial (coordenadas planas). */
export function knn(xs: number[], ys: number[], k = 8): Int32Array {
  const n = xs.length, cell = 10
  const grid = new Map<string, number[]>()
  for (let i = 0; i < n; i++) {
    const key = `${Math.floor(xs[i] / cell)},${Math.floor(ys[i] / cell)}`
    let a = grid.get(key); if (!a) grid.set(key, (a = [])); a.push(i)
  }
  const out = new Int32Array(n * k).fill(-1)
  for (let i = 0; i < n; i++) {
    const gx = Math.floor(xs[i] / cell), gy = Math.floor(ys[i] / cell)
    let cand: number[] = []
    for (let r = 1; r < 200 && cand.length <= k; r *= 2) {
      cand = []
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
        const a = grid.get(`${gx + dx},${gy + dy}`); if (a) for (const j of a) if (j !== i) cand.push(j)
      }
    }
    cand.sort((a, b) => (xs[a] - xs[i]) ** 2 + (ys[a] - ys[i]) ** 2 - ((xs[b] - xs[i]) ** 2 + (ys[b] - ys[i]) ** 2))
    for (let t = 0; t < k && t < cand.length; t++) out[i * k + t] = cand[t]
  }
  return out
}

/** I de Moran con pesos k-NN estandarizados por filas; z bajo aleatorización normal. */
export function moran(v: number[], vecinos: Int32Array, k: number): { I: number; esperado: number; z: number; p: number } {
  const n = v.length, m = media(v)
  let num = 0, den = 0, S0 = 0
  const z = v.map((x) => x - m)
  for (let i = 0; i < n; i++) {
    den += z[i] * z[i]
    let cnt = 0
    for (let t = 0; t < k; t++) if (vecinos[i * k + t] >= 0) cnt++
    for (let t = 0; t < k; t++) {
      const j = vecinos[i * k + t]
      if (j >= 0) { num += (z[i] * z[j]) / cnt; S0 += 1 / cnt }
    }
  }
  const I = (n / S0) * (num / den)
  const E = -1 / (n - 1)
  // Varianza bajo normalidad, aproximando S1 y S2 para pesos k-NN estandarizados.
  const S1 = 2 * S0 / k, S2 = 4 * n
  const varI = (n * n * S1 - n * S2 + 3 * S0 * S0) / ((n * n - 1) * S0 * S0) - E * E
  const zz = (I - E) / Math.sqrt(Math.max(varI, 1e-12))
  return { I, esperado: E, z: zz, p: 2 * (1 - normCdf(Math.abs(zz))) }
}

export function cuantiles(v: (number | null)[], q = 7): number[] {
  const s = v.filter((x): x is number => x != null && Number.isFinite(x)).sort((a, b) => a - b)
  if (!s.length) return []
  const corte = (arr: number[], n: number) => Array.from({ length: n - 1 }, (_, i) => arr[Math.min(arr.length - 1, Math.floor(((i + 1) / n) * arr.length))])
  const out = corte(s, q)
  // Distribuciones con muchos ceros (p. ej. transferencias): primer tramo = 0 y el resto, cuantiles de los positivos.
  if (new Set(out).size < 4) {
    const pos = s.filter((x) => x > 0)
    if (pos.length > 10) return [Number.EPSILON, ...corte(pos, q - 1)]
  }
  return out
}

/** Autovalores y autovectores de una matriz simétrica (método de Jacobi). */
export function jacobi(A: number[][], iter = 100): { valores: number[]; vectores: number[][] } {
  const n = A.length
  const a = A.map((r) => [...r])
  const v: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j): number => (i === j ? 1 : 0)))
  for (let it = 0; it < iter; it++) {
    let p: number = 0, q: number = 1, max = 0
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.abs(a[i][j]) > max) { max = Math.abs(a[i][j]); p = i; q = j }
    if (max < 1e-10) break
    const th = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p])
    const c = Math.cos(th), s = Math.sin(th)
    for (let k = 0; k < n; k++) {
      const akp = a[k][p], akq = a[k][q]
      a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq
    }
    for (let k = 0; k < n; k++) {
      const apk = a[p][k], aqk = a[q][k]
      a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk
    }
    for (let k = 0; k < n; k++) {
      const vkp = v[k][p], vkq = v[k][q]
      v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq
    }
  }
  const idx = a.map((_, i) => i).sort((i, j) => a[j][j] - a[i][i])
  return { valores: idx.map((i) => a[i][i]), vectores: idx.map((i) => v.map((r) => r[i])) }
}

/** PCA sobre la matriz de correlaciones (variables estandarizadas), con filas completas. */
export function pca(cols: (number | null)[][]): { varianza: number[]; cargas: number[][]; n: number } {
  const n0 = cols[0].length
  const ok: number[] = []
  for (let i = 0; i < n0; i++) if (cols.every((c) => c[i] != null && Number.isFinite(c[i]!))) ok.push(i)
  const X = cols.map((c) => ok.map((i) => c[i]!))
  const R = X.map((a) => X.map((b) => pearson(a, b)))
  const { valores, vectores } = jacobi(R)
  const tot = valores.reduce((s, x) => s + x, 0)
  return { varianza: valores.map((x) => x / tot), cargas: vectores, n: ok.length }
}
