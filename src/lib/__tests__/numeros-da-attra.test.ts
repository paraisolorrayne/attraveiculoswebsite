import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { TRAJETORIA_ATTRA } from '../trajetoria-attra'

/**
 * Números da história da Attra (decisão dela em 05/12/2026).
 *
 * O site dizia "mais de 500 supercarros desde 2008" (/jornada) e tinha um
 * marco de 2023 "500+ supercarros ... com clientes em todos os estados".
 * Supercarro mesmo não chega perto disso, e o total de veículos é muito maior.
 * As médias que a Attra passou: 70 veículos por mês de 2008 a 2020 e 35 por
 * mês desde 2021. O "500+ veículos por ano" (/sobre, /servicos, home) fica.
 */

/** Veículos vendidos de jan/2008 até o fim do mês dado, pelas médias da Attra. */
function vendidosAte(ano: number, mes: number): number {
  let total = 0
  for (let a = 2008; a <= ano; a++) {
    for (let m = 1; m <= 12; m++) {
      if (a === ano && m > mes) break
      total += a <= 2020 ? 70 : 35
    }
  }
  return total
}

const raiz = path.resolve(__dirname, '../../..')

describe('números da Attra', () => {
  it('a conta: mais de 13 mil veículos até nov/2026 e mais de 12 mil em 2023', () => {
    expect(vendidosAte(2020, 12)).toBe(10920)
    expect(vendidosAte(2026, 11)).toBe(13405)
    expect(vendidosAte(2023, 12)).toBeGreaterThan(12000)
    expect(vendidosAte(2022, 12)).toBeLessThan(12000)
  })

  it('nenhuma página diz "500 supercarros"', () => {
    let achados = ''
    try {
      achados = execFileSync('git', ['grep', '-n', '-i', '-E', '500\\+? ?supercarros|valor=\\{500\\}[^\\n]*supercarros', '--', 'src/app', 'src/components', 'src/lib'], { cwd: raiz, encoding: 'utf8' })
    } catch (e) {
      if ((e as { status?: number }).status !== 1) throw e
    }
    const semTeste = achados.split('\n').filter((l) => l && !l.includes('__tests__'))
    expect(semTeste).toEqual([])
  })

  it('o marco de 2023 fala em veículos, sem "todos os estados"', () => {
    const marco = TRAJETORIA_ATTRA.find((m) => m.ano === 2023)!
    expect(`${marco.titulo} ${marco.texto}`).toMatch(/12 mil veículos/)
    expect(`${marco.titulo} ${marco.texto}`).not.toMatch(/supercarros|todos os estados/i)
  })

  it('/jornada diz mais de 13 mil veículos desde 2008', () => {
    const jornada = readFileSync(path.join(raiz, 'src/app/(main)/jornada/page.tsx'), 'utf8')
    expect(jornada).toMatch(/Mais de <NumeroQueSobe valor=\{13\}[^>]*\/> mil <strong[^>]*>veículos<\/strong> já passaram pela Attra desde 2008/)
  })
})
