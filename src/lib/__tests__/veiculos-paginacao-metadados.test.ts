import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ notFound: vi.fn(), redirect: vi.fn(), permanentRedirect: vi.fn() }))

import { generateMetadata } from '../../app/(main)/veiculos/page'

/**
 * Páginas 2 a 6 do estoque com descrição própria.
 *
 * O título já mudava por página; a descrição era a mesma da 1ª, e a auditoria
 * de 04/12/2026 apontou /veiculos e /veiculos?pagina=2 como descrição
 * repetida (relatórios de SEO tratam como cópia).
 */
describe('metadados da listagem paginada', () => {
  it('a descrição da página 2 é diferente da 1ª e diz a página', async () => {
    const primeira = await generateMetadata({ searchParams: Promise.resolve({}) })
    const segunda = await generateMetadata({ searchParams: Promise.resolve({ pagina: '2' }) })
    expect(segunda.description).not.toBe(primeira.description)
    expect(segunda.description).toMatch(/página 2/i)
    expect(String(segunda.description).length).toBeLessThanOrEqual(160)
  })
})
