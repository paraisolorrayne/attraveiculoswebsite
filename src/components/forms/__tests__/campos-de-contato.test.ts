import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Campos de nome e e-mail dos formulários públicos.
 *
 * Em 04/12/2026 o Chrome apontava em 108 páginas (contato, financiamento,
 * /comprar, marcas...) "An autocomplete value was assigned to the id or name
 * attribute": campo com name="name" ou name="email" sem autoComplete. Sem ele
 * o celular também não oferece o preenchimento automático. No guia gratuito,
 * os rótulos não apontavam para os campos.
 */

const raiz = path.resolve(__dirname, '../../../..')
const FORMULARIOS = [
  'src/components/forms/contact-form.tsx',
  'src/components/forms/financing-form.tsx',
  'src/components/forms/trade-in-form.tsx',
  'src/components/forms/vehicle-request-form.tsx',
  'src/components/forms/vehicle-alert-subscription.tsx',
  'src/components/forms/newsletter-subscription.tsx',
  'src/components/home/lead-capture-section.tsx',
  'src/app/(main)/guia-supercarro-gratis/lead-magnet-form.tsx',
]

/** O elemento JSX inteiro em volta de cada `{...register('campo')}`. */
function elementos(fonte: string, campo: string): string[] {
  const achados: string[] = []
  for (const m of fonte.matchAll(new RegExp(`\\{\\.\\.\\.register\\('${campo}'\\)\\}`, 'g'))) {
    const inicio = fonte.lastIndexOf('<', m.index)
    const fim = fonte.indexOf('/>', m.index)
    achados.push(fonte.slice(inicio, fim + 2))
  }
  return achados
}

describe('campos de nome e e-mail', () => {
  it.each(FORMULARIOS)('%s: nome e e-mail com autoComplete', (arquivo) => {
    const fonte = readFileSync(path.join(raiz, arquivo), 'utf8')
    for (const el of elementos(fonte, 'name')) expect(el).toMatch(/autoComplete="name"/)
    for (const el of elementos(fonte, 'email')) expect(el).toMatch(/autoComplete="email"/)
  })

  it('o guia gratuito tem cada rótulo apontando para o seu campo', () => {
    const fonte = readFileSync(path.join(raiz, 'src/app/(main)/guia-supercarro-gratis/lead-magnet-form.tsx'), 'utf8')
    const rotulos = [...fonte.matchAll(/<label\b[^>]*>/g)].map((m) => m[0])
    expect(rotulos.length).toBeGreaterThan(0)
    for (const r of rotulos) {
      const alvo = r.match(/htmlFor="([^"]+)"/)?.[1]
      expect(alvo, r).toBeTruthy()
      expect(fonte).toContain(`id="${alvo}"`)
    }
  })
})
