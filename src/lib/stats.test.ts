import { describe, expect, it } from 'vitest'
import { deciles, emparejar, icPearson, ols, pearson, rangos, spearman } from './stats'
import { dhondt } from './dhondt'

describe('estadística', () => {
  it('pearson perfecto y negativo', () => {
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1)
    expect(pearson([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1)
  })
  it('rangos con empates', () => expect(rangos([10, 20, 20, 30])).toEqual([1, 2.5, 2.5, 4]))
  it('spearman monótono no lineal = 1', () => expect(spearman([1, 2, 3, 4, 5], [1, 4, 9, 16, 25])).toBeCloseTo(1))
  it('OLS recupera coeficientes', () => {
    const x1 = [1, 2, 3, 4, 5, 6, 7, 8], x2 = [3, 1, 4, 1, 5, 9, 2, 6]
    const y = x1.map((v, i) => 2 + 3 * v - 0.5 * x2[i])
    const r = ols(y, [x1, x2], ['x1', 'x2'])
    expect(r.coef[0]).toBeCloseTo(2); expect(r.coef[1]).toBeCloseTo(3); expect(r.coef[2]).toBeCloseTo(-0.5)
    expect(r.r2).toBeCloseTo(1)
  })
  it('IC de r contiene r', () => { const [a, b] = icPearson(0.5, 100); expect(a).toBeLessThan(0.5); expect(b).toBeGreaterThan(0.5) })
  it('emparejar descarta ausentes', () => {
    const p = emparejar(['a', 'b', 'c'], [1, null, 3], [1, 2, null])
    expect(p.n).toBe(1); expect(p.ausentes).toBe(2)
  })
  it('deciles cubren todo el peso', () => {
    const x = Array.from({ length: 100 }, (_, i) => i), w = x.map(() => 1)
    const d = deciles(x, x, w)
    expect(d.length).toBe(10); expect(d.reduce((s, r) => s + r.peso, 0)).toBe(100)
  })
})

describe("D'Hondt", () => {
  it('ejemplo clásico', () => expect(dhondt({ A: 340000, B: 280000, C: 160000, D: 60000, E: 15000 }, 7)).toEqual({ A: 3, B: 3, C: 1, D: 0, E: 0 }))
  it('barrera 3 %', () => expect(dhondt({ A: 1000, B: 1000, D: 30 }, 3, 1000).D).toBe(0))
})

describe('cuantiles', () => {
  it('con muchos ceros separa el cero del resto', async () => {
    const { cuantiles } = await import('./stats')
    const v = [...Array(900).fill(0), ...Array.from({ length: 100 }, (_, i) => i + 1)]
    const b = cuantiles(v, 7)
    expect(b[0]).toBeGreaterThan(0); expect(b[0]).toBeLessThan(1e-6); expect(new Set(b).size).toBeGreaterThan(4)
  })
})

describe('PCA', () => {
  it('dos variables perfectamente correlacionadas → 1 componente explica ~100 %', async () => {
    const { pca } = await import('./stats')
    const a = Array.from({ length: 50 }, (_, i) => i), b = a.map((x) => 2 * x + 1), c = a.map((x) => (x * 7919) % 13)
    const r = pca([a, b, c])
    expect(r.varianza[0]).toBeGreaterThan(0.6); expect(r.varianza.reduce((s, x) => s + x, 0)).toBeCloseTo(1)
  })
})
