import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/veiculos',
}))

import { AdvancedFilters } from '../advanced-filters'
import { VehicleSearchBar } from '../vehicle-search-bar'

/**
 * Campos do estoque com rótulo.
 *
 * Em 04/12/2026 o Chrome apontava em /veiculos "No label associated with a
 * form field", "A form field element should have an id or name attribute" e
 * um rótulo "Marca" que não apontava para nada. Aparece no painel Issues do
 * DevTools e no Lighthouse, e o leitor de tela anuncia o campo sem nome.
 */
describe('campos do estoque', () => {
  it('todo rótulo dos filtros aponta para um campo que existe', () => {
    const html = renderToStaticMarkup(<AdvancedFilters />)
    const rotulos = [...html.matchAll(/<label\b[^>]*>/g)].map((m) => m[0])
    expect(rotulos.length).toBeGreaterThan(0)
    for (const rotulo of rotulos) {
      const alvo = rotulo.match(/\bfor="([^"]+)"/)?.[1]
      expect(alvo, rotulo).toBeTruthy()
      expect(html).toContain(`id="${alvo}"`)
    }
  })

  it('a busca do estoque tem nome e rótulo', () => {
    const html = renderToStaticMarkup(<VehicleSearchBar />)
    const campo = html.match(/<input\b[^>]*>/)?.[0] ?? ''
    expect(campo).toMatch(/\bname="q"/)
    expect(campo).toMatch(/\baria-label="[^"]+"/)
  })
})
