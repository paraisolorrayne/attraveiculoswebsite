import { existsSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildOrganizationSchema } from '../blog-schema'
import { artigoDePaginaFixa } from '../seo/artigo-schema'

/**
 * Imagens do JSON-LD da Attra apontam para arquivo que existe.
 *
 * Em 04/12/2026 o AutoDealer de quase todas as páginas dizia
 * logo = image = /attra-openai-icon.png, e esse endereço dava 404: o arquivo
 * estava na raiz do repositório, fora de public/. O Google lê esse logo para a
 * marca da loja nos resultados.
 */
const raiz = path.resolve(__dirname, '../../..')
const arquivoDe = (url: string) => path.join(raiz, 'public', new URL(url).pathname)

describe('imagens do JSON-LD', () => {
  it('o logo e a imagem da loja existem em public/', () => {
    const org = buildOrganizationSchema() as { logo: string; image: string }
    expect(existsSync(arquivoDe(org.logo)), org.logo).toBe(true)
    expect(existsSync(arquivoDe(org.image)), org.image).toBe(true)
  })

  it('o logo e a imagem do Article das páginas fixas existem em public/', () => {
    const a = artigoDePaginaFixa({ titulo: 't', descricao: 'd', url: 'https://attraveiculos.com.br/x', publicadoEm: '2026-01-01' })
    expect(existsSync(arquivoDe(a.publisher.logo.url))).toBe(true)
    expect(existsSync(arquivoDe(a.image))).toBe(true)
  })
})
