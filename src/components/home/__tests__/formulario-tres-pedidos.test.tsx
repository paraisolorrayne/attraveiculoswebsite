import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('@/components/analytics', () => ({ medirLeadOpenAI: () => {} }))
vi.mock('@/hooks/use-analytics', () => ({ useAnalytics: () => ({ trackFormSubmission: () => {} }) }))
vi.mock('@/components/providers/visitor-tracking-provider', () => ({
	useVisitorTracking: () => ({ getVisitorContext: () => ({}), identifyVisitor: () => {} }),
}))

const { LeadCaptureSection } = await import('../lead-capture-section')

describe('formulário da home com três pedidos', () => {
	const html = renderToStaticMarkup(<LeadCaptureSection />)
	const radios = [...html.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((m) => m[0])

	it('mostra os três pedidos como opções de rádio', () => {
		expect(radios).toHaveLength(3)
		expect(html).toContain('Encontrar um carro no Brasil')
		expect(html).toContain('Cotar uma importação')
		expect(html).toContain('Vender ou consignar meu carro')
	})

	it('começa em "encontrar", com a faixa de valor e o botão da busca', () => {
		expect(radios.filter((r) => r.includes('checked'))).toEqual([expect.stringContaining('value="encontrar"')])
		expect(html).toContain('Carro que você procura')
		expect(html).toContain('Faixa de valor')
		expect(html).toContain('Pedir a busca')
	})

	it('o WhatsApp abre o teclado de números', () => {
		const whatsapp = html.match(/<input[^>]*id="consultoria-whatsapp"[^>]*>/)?.[0] ?? ''
		expect(whatsapp).toContain('type="tel"')
		expect(whatsapp).toMatch(/autocomplete="tel"/i)
	})
})
