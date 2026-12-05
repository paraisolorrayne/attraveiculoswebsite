import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

/**
 * Datas sempre no fuso de Brasília.
 *
 * O servidor do site fica num fuso 4 h à frente de Brasília. formatDate não
 * dizia o fuso: um post publicado às 22h de Brasília saía com a data do dia
 * seguinte no HTML do servidor e com a data certa no navegador. O React via a
 * diferença e acusava "Minified React error #418" (texto do servidor diferente
 * do navegador) em 107 posts do blog, no console de quem abrisse a página
 * (auditoria de 04/12/2026).
 */

const fusoOriginal = process.env.TZ

beforeEach(() => {
  // Como o servidor: fuso da Alemanha.
  process.env.TZ = 'Europe/Berlin'
})
afterEach(() => {
  process.env.TZ = fusoOriginal
})

describe('formatDate', () => {
  it('post das 22h30 de Brasília sai com o dia de Brasília, não o do servidor', async () => {
    const { formatDate } = await import('../utils')
    // 20/11/2026 01:30 UTC = 19/11 22:30 em Brasília = 20/11 02:30 em Berlim.
    expect(formatDate('2026-11-20T01:30:00Z')).toBe('19 de novembro de 2026')
  })
})

describe('formatDate com data sem hora', () => {
  it('"2025-03-25" (posts importados) sai 25 de março, no servidor e no navegador', async () => {
    const { formatDate } = await import('../utils')
    // new Date('2025-03-25') é meia-noite UTC = 24/03 21h em Brasília: com o
    // fuso de Brasília a data sem hora voltaria um dia (revisão de 04/12/2026).
    expect(formatDate('2025-03-25')).toBe('25 de março de 2025')
    process.env.TZ = 'America/Sao_Paulo'
    expect(formatDate('2025-03-25')).toBe('25 de março de 2025')
  })
})

describe('outras datas públicas', () => {
  const raiz = path.resolve(__dirname, '../../..')
  it('/universe (datas sem hora) usa o formatDate', () => {
    const fonte = readFileSync(path.join(raiz, 'src/app/(main)/universe/page.tsx'), 'utf8')
    expect(fonte).toMatch(/formatDate\(featuredPost\.date\)/)
    expect(fonte).not.toMatch(/toLocaleDateString/)
  })

  it.each(['src/app/(main)/news/[slug]/page.tsx'])('%s formata no fuso de Brasília', (arquivo) => {
    const fonte = readFileSync(path.join(raiz, arquivo), 'utf8')
    const chamadas = [...fonte.matchAll(/toLocaleDateString\(\s*'pt-BR'\s*,\s*\{([^}]*)\}/g)]
    expect(chamadas.length).toBeGreaterThan(0)
    for (const [, opcoes] of chamadas) expect(opcoes).toMatch(/timeZone:\s*'America\/Sao_Paulo'/)
  })
})
