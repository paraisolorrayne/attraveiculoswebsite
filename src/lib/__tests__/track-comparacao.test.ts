import { describe, it, expect, afterEach } from 'vitest'
import { trackComparacao } from '../analytics-tracking'

// Em produção o site carrega só o GTM: não existe window.gtag, e evento que
// depende dele não chega a lugar nenhum (revisão de 04/12/2026). O caminho é o
// dataLayer, como os outros eventos do site (pushAnalyticsEvent).
describe('trackComparacao', () => {
	const global = globalThis as { window?: unknown }
	afterEach(() => {
		delete global.window
	})

	it('vai para o dataLayer do GTM mesmo sem window.gtag', () => {
		const janela = { dataLayer: [] as unknown[], location: { pathname: '/comparar' } }
		global.window = janela
		trackComparacao(2)
		expect(janela.dataLayer).toContainEqual(expect.objectContaining({ event: 'comparar_veiculos', quantidade: 2 }))
	})
})
