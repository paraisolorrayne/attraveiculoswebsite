import { describe, expect, it } from 'vitest'
import { MODELOS } from '../modelos'
import { SEO_BRANDS } from '../../seo-brands'
import { pageTitle } from '../page-metadata'

/**
 * Página de modelo (/comprar/modelo/...) com título diferente da página do
 * modelo dentro da marca (/comprar/<marca>/<modelo>).
 *
 * Em 04/12/2026 a auditoria achou três pares com o mesmo título: o da página
 * de modelo passava de 60 caracteres, o corte tirava o "| Preço e Estoque" do
 * meio e sobrava exatamente o título da outra ("Porsche 911 à Venda no
 * Brasil"). Título repetido é o primeiro item de qualquer relatório de SEO.
 */
const final = (t: string) => {
  const r = pageTitle(t)
  return typeof r === 'string' ? r : r.absolute
}

describe('títulos das páginas de modelo', () => {
  const daMarca = new Set(SEO_BRANDS.flatMap((b) => b.models.map((m) => final(m.metaTitle))))

  it.each(MODELOS.map((m) => [m.slug, m.metaTitle]))('%s não repete o título de uma página de marca', (_, titulo) => {
    expect(daMarca.has(final(titulo))).toBe(false)
  })
})
