import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from '@/app/.well-known/openai-apps-challenge/route'

// O portal de plugins da OpenAI confirma que o domínio é da Attra lendo
// /.well-known/openai-apps-challenge: só o token, em texto puro (ver
// docs/agentes-ia/plugin-chatgpt/README.md). O import prende o caminho.
describe('verificação de domínio do plugin no ChatGPT', () => {
	afterEach(() => vi.unstubAllEnvs())

	it('com o token configurado, responde 200 em text/plain com exatamente o token', async () => {
		vi.stubEnv('OPENAI_APPS_CHALLENGE', '  token-de-exemplo-123\n')
		const resposta = GET()
		expect(resposta.status).toBe(200)
		expect(resposta.headers.get('content-type')).toMatch(/^text\/plain(;|$)/)
		expect(await resposta.text()).toBe('token-de-exemplo-123')
	})

	it('sem o token, 404: não há nada para verificar', async () => {
		vi.stubEnv('OPENAI_APPS_CHALLENGE', '')
		const resposta = GET()
		expect(resposta.status).toBe(404)
	})
})
