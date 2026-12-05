import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { enderecoDoModelo, paginaDaMarcaDoModelo } from '../pagina-do-modelo'

/**
 * /comprar/modelo/<modelo> × /comprar/<marca>/<modelo>.
 *
 * As duas disputavam a mesma busca (Porsche 911, Cayenne, Macan, BMW M3, X5 e
 * X6). Decisão dela em 05/12/2026: ficam as da marca (/comprar/porsche/911).
 * A de modelo que tem equivalente redireciona (301), sai do sitemap, e os
 * links internos vão direto para a da marca.
 */
const raiz = path.resolve(__dirname, '../../../..')

describe('página da marca equivalente', () => {
  it.each([
    ['porsche-911', '/comprar/porsche/911'],
    ['porsche-cayenne', '/comprar/porsche/cayenne'],
    ['porsche-macan', '/comprar/porsche/macan'],
    ['bmw-m3', '/comprar/bmw/m3'],
    ['bmw-x5', '/comprar/bmw/x5'],
    ['bmw-x6', '/comprar/bmw/x6'],
  ])('%s → %s', (slug, destino) => {
    expect(paginaDaMarcaDoModelo(slug)).toBe(destino)
    expect(enderecoDoModelo(slug)).toBe(destino)
  })

  it.each(['mercedes-c63-amg', 'audi-rs6', 'range-rover-sport', 'land-rover-defender', 'mercedes-gle'])('%s continua na própria página', (slug) => {
    expect(paginaDaMarcaDoModelo(slug)).toBeNull()
    expect(enderecoDoModelo(slug)).toBe(`/comprar/modelo/${slug}`)
  })
})

describe('uso no site', () => {
  it('a página de modelo redireciona quando há página da marca', () => {
    const pagina = readFileSync(path.join(raiz, 'src/app/(main)/comprar/modelo/[slug]/page.tsx'), 'utf8')
    expect(pagina).toMatch(/permanentRedirect\(/)
    expect(pagina).toMatch(/paginaDaMarcaDoModelo\(/)
  })

  it('o sitemap pula as páginas de modelo que redirecionam', () => {
    const sitemap = readFileSync(path.join(raiz, 'src/app/sitemap-pages.xml/route.ts'), 'utf8')
    expect(sitemap).toMatch(/paginaDaMarcaDoModelo\(/)
  })

  it('nenhum link interno aponta para uma página de modelo que redireciona', () => {
    let saida = ''
    try {
      saida = execFileSync('git', ['grep', '-n', '-E', '/comprar/modelo/(porsche-911|porsche-cayenne|porsche-macan|bmw-m3|bmw-x5|bmw-x6)([^a-z0-9-]|$)', '--', 'src'], { cwd: raiz, encoding: 'utf8' })
    } catch (e) {
      if ((e as { status?: number }).status !== 1) throw e
    }
    expect(saida.split('\n').filter((l) => l && !l.includes('__tests__'))).toEqual([])
  })
})
