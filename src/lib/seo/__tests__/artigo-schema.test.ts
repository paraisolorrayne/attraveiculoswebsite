import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { artigoDePaginaFixa } from '../artigo-schema'

/**
 * JSON-LD Article das páginas fixas (/guia e /manual-attra).
 *
 * Em 04/12/2026, 103 páginas tinham Article sem image e sem datePublished, e
 * as 5 do /guia também sem headline. O teste de resultados do Google mostra
 * esses campos recomendados como aviso amarelo.
 */
describe('artigoDePaginaFixa', () => {
  const artigo = artigoDePaginaFixa({
    titulo: 'Blindagem de Carro de Luxo',
    descricao: 'Guia sobre blindagem.',
    url: 'https://attraveiculos.com.br/guia/blindagem-carro-de-luxo',
    publicadoEm: '2026-05-03',
  })

  it('tem os campos que o Google recomenda', () => {
    expect(artigo['@type']).toBe('Article')
    expect(artigo.headline).toBe('Blindagem de Carro de Luxo')
    expect(artigo.image).toMatch(/^https:\/\/attraveiculos\.com\.br\/.+\.(jpg|png)$/)
    expect(artigo.datePublished).toBe('2026-05-03')
    expect(new Date(artigo.dateModified).getTime()).toBeGreaterThanOrEqual(new Date(artigo.datePublished).getTime())
    expect(artigo.publisher.logo.url).toMatch(/^https:\/\//)
    expect(artigo.mainEntityOfPage['@id']).toBe('https://attraveiculos.com.br/guia/blindagem-carro-de-luxo')
  })

  it('headline cabe no limite de 110 caracteres do Google', () => {
    const longo = artigoDePaginaFixa({ titulo: 'x'.repeat(140), descricao: 'd', url: 'https://attraveiculos.com.br/a', publicadoEm: '2026-01-01' })
    expect(longo.headline.length).toBeLessThanOrEqual(110)
  })
})

describe('páginas que usam o Article', () => {
  const raiz = path.resolve(__dirname, '../../../..')
  it.each(['src/app/(main)/guia/[slug]/page.tsx', 'src/app/(main)/manual-attra/[slug]/page.tsx'])('%s monta o Article pelo artigoDePaginaFixa', (arquivo) => {
    const fonte = readFileSync(path.join(raiz, arquivo), 'utf8')
    expect(fonte).toMatch(/artigoDePaginaFixa\(/)
    expect(fonte).not.toMatch(/'@type': 'Article'/)
  })
})
