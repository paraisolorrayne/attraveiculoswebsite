import { describe, expect, it } from 'vitest'
import { GET } from '@/app/.well-known/muse-challenge/6df92e18fae966ebd6e1e7ab614075aeb28b6822dcd53677be065fd766fd7346/route'

// O Muse confirma que o domínio é da Attra lendo este caminho: 200, texto puro
// e só a linha do desafio, sem HTML nem JSON (ver docs/agentes-ia/pacote-muse.md).
// O import já prende o caminho: renomear a pasta quebra este teste.
describe('verificação de domínio do Muse', () => {
	it('responde 200, em text/plain, com exatamente a linha do desafio', async () => {
		const resposta = GET()

		expect(resposta.status).toBe(200)
		expect(resposta.headers.get('content-type')).toMatch(/^text\/plain(;|$)/)
		expect(await resposta.text()).toBe(
			'muse-challenge=6df92e18fae966ebd6e1e7ab614075aeb28b6822dcd53677be065fd766fd7346',
		)
	})
})
