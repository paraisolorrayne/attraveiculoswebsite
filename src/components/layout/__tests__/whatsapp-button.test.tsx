import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('next/navigation', () => ({ usePathname: () => '/' }))
vi.mock('@/contexts/vehicle-context', () => ({ useVehicleContext: () => ({ vehicle: null }) }))
vi.mock('@/hooks/use-analytics', () => ({ useAnalytics: () => ({ trackWhatsAppClick: () => {} }) }))
vi.mock('@/components/providers/visitor-tracking-provider', () => ({
	useVisitorTracking: () => ({ getVisitorContext: () => ({}), sessionId: null }),
}))
vi.mock('@/lib/webhook', () => ({ getGeoLocation: async () => null, generateVehicleMessage: () => 'Olá' }))

const { WhatsAppButton } = await import('../whatsapp-button')

// Melhorias de 27/11/2026: "Tirar o popup de WhatsApp que abre sozinho. O
// botão flutuante já cumpre esse papel." O balão abria sozinho no computador
// (40 s ou metade da página) e só existia para isso.
describe('botão flutuante do WhatsApp', () => {
	it('é só o botão, sem balão', () => {
		const html = renderToStaticMarkup(<WhatsAppButton />)
		expect(html).toContain('aria-label="Falar pelo WhatsApp"')
		expect(html).toContain('href="https://wa.me/')
		expect(html).not.toContain('role="dialog"')
	})
})
