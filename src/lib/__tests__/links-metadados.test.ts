import { describe, expect, it } from 'vitest'
import { metadata } from '../../app/links/layout'

/**
 * /links, a página do link da bio do Instagram.
 *
 * Em 04/12/2026 ela saía sem foto na prévia de link (o openGraph da página
 * substitui o do layout raiz inteiro, imagem inclusive), com travessão no
 * og:title e com "nofollow", que não deixa o Google seguir os links para o
 * próprio site. Continua fora do índice (index: false): é um atalho, não uma
 * página para aparecer na busca.
 */
describe('metadados de /links', () => {
  it('a prévia de link tem foto', () => {
    const imagens = [metadata.openGraph?.images].flat().filter(Boolean)
    expect(imagens.length).toBeGreaterThan(0)
  })

  it('fora do índice, mas com os links seguidos', () => {
    expect(metadata.robots).toMatchObject({ index: false, follow: true })
  })

  it('tem link canônico', () => {
    expect(metadata.alternates?.canonical).toMatch(/\/links$/)
  })

  it('sem travessão nos títulos e descrições', () => {
    const textos = [metadata.title, metadata.description, metadata.openGraph?.title, metadata.openGraph?.description].map(String)
    for (const t of textos) expect(t).not.toMatch(/—| – /)
  })
})
