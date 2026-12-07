import { describe, expect, it } from 'vitest'
import { classificarCanal, type SessaoAtribuicao } from '@/lib/traffic-channel'
import { classifyLeadSource, fonteLabels, fonteOrdem } from '@/lib/lead-source'
import { determineLikelyOrigin } from '@/lib/visitors/consultas/sessao-detalhe'
import {
	extrairRefSessao,
	formaDaLigacao,
	ligacaoCerta,
	ligarCardASessao,
	novoAgregado,
	somarCard,
	type AgregadoReceita,
} from '@/lib/atribuicao-receita'

/**
 * Handoff de AEO, 06/12/2026, M1: as visitas de chatgpt.com, perplexity.ai,
 * gemini.google.com, copilot.microsoft.com e claude.ai são um canal próprio, e
 * utm_source=chatgpt.com (que o ChatGPT põe nos links) é IA, não referência.
 * O painel de visitantes já classificava pelo referrer; faltavam o utm_source
 * nos testes, o lead de formulário (classifyLeadSource) e a tela da sessão.
 */

const FONTES_DE_IA = [
	'chatgpt.com',
	'chat.openai.com',
	'perplexity',
	'perplexity.ai',
	'gemini.google.com',
	'copilot.microsoft.com',
	'claude.ai',
]

describe('classificarCanal: assistente de IA pelo utm_source', () => {
	it.each(FONTES_DE_IA)('utm_source=%s é assistente de IA', fonte => {
		expect(classificarCanal({ utm_source: fonte })).toBe('assistente_ia')
	})

	it('utm_medium=referral não rebaixa o ChatGPT para referência', () => {
		expect(classificarCanal({ utm_source: 'chatgpt.com', utm_medium: 'referral' })).toBe('assistente_ia')
	})

	it('gemini.google.com e copilot.microsoft.com não viram busca do Google nem do Bing', () => {
		expect(classificarCanal({ utm_source: 'gemini.google.com' })).not.toBe('busca_organica')
		expect(classificarCanal({ utm_source: 'copilot.microsoft.com' })).not.toBe('busca_organica')
	})
})

describe('classifyLeadSource: assistente de IA', () => {
	it.each([
		['https://chatgpt.com/', 'referrer do ChatGPT'],
		['https://chat.openai.com/c/abc', 'referrer antigo do ChatGPT'],
		['https://www.perplexity.ai/search?q=x', 'referrer do Perplexity'],
		['https://gemini.google.com/app', 'referrer do Gemini'],
		['https://copilot.microsoft.com/', 'referrer do Copilot'],
		['https://claude.ai/chat/1', 'referrer do Claude'],
	])('%s (%s) é assistente de IA', referrer => {
		expect(classifyLeadSource({ referrer })).toBe('assistente_ia')
	})

	it.each(FONTES_DE_IA)('utm_source=%s é assistente de IA', fonte => {
		expect(classifyLeadSource({ utm_source: fonte })).toBe('assistente_ia')
	})

	it('utm_medium=mcp (links do servidor MCP da Attra) é assistente de IA', () => {
		expect(classifyLeadSource({ utm_source: 'muse', utm_medium: 'mcp' })).toBe('assistente_ia')
	})

	it('até 06/12 o ChatGPT caía em referral e outro', () => {
		// Os dois casos que o handoff descreve, agora no canal certo.
		expect(classifyLeadSource({ referrer: 'https://chatgpt.com/' })).not.toBe('referral')
		expect(classifyLeadSource({ utm_source: 'chatgpt.com', utm_medium: 'cpc' })).not.toBe('outro')
	})

	it('clique pago com referrer de IA e sem utm continua do anúncio, como no painel', () => {
		expect(classifyLeadSource({ gclid: 'Cj0K', referrer: 'https://chatgpt.com/' })).toBe('google_ads')
	})

	it('o resto não muda', () => {
		expect(classifyLeadSource({ referrer: 'https://www.google.com/' })).toBe('organico_busca')
		expect(classifyLeadSource({ referrer: 'https://www.webmotors.com.br/' })).toBe('referral')
		expect(classifyLeadSource({ utm_source: 'google', utm_medium: 'cpc' })).toBe('google_ads')
		expect(classifyLeadSource({ fbclid: 'IwAR' })).toBe('meta_ads')
		expect(classifyLeadSource({})).toBe('direto')
	})

	it('rótulo que vai ao CRM e lugar na ordem', () => {
		expect(fonteLabels.assistente_ia).toBe('Assistente de IA')
		expect(fonteOrdem).toContain('assistente_ia')
	})
})

describe('origem provável da sessão: assistente de IA', () => {
	it('utm_source=chatgpt.com na sessão é IA com confiança alta', () => {
		expect(determineLikelyOrigin({ utm_source: 'chatgpt.com' }, {})).toEqual({
			origin: 'Assistente de IA - ChatGPT',
			confidence: 'alta',
		})
	})

	it('utm_source só na primeira URL também conta', () => {
		expect(determineLikelyOrigin({}, { utm_source: 'perplexity' }).origin).toBe('Assistente de IA - Perplexity')
	})

	it('só pelo referrer é IA com confiança média', () => {
		expect(determineLikelyOrigin({ referrer_domain: 'claude.ai' }, {})).toEqual({
			origin: 'Assistente de IA - Claude',
			confidence: 'media',
		})
		expect(determineLikelyOrigin({ referrer_domain: 'gemini.google.com' }, {}).origin).toBe('Assistente de IA - Gemini')
	})

	it('utm_medium=mcp com cliente que a tabela não conhece', () => {
		expect(determineLikelyOrigin({ utm_source: 'muse', utm_medium: 'mcp' }, {})).toEqual({
			origin: 'Assistente de IA - muse',
			confidence: 'alta',
		})
	})

	it('clique do Google sem utm continua Google Ads', () => {
		expect(determineLikelyOrigin({ gclid: 'x', referrer_domain: 'chatgpt.com' }, {}).origin).toBe('Paid - Google Ads')
	})
})

describe('origem provável da sessão: "ig" e "fb" só como palavra', () => {
	it.each(['digital', 'indicacao-amigo', 'origem-site', 'big-banner'])(
		'utm_source=%s não é Facebook/Instagram',
		fonte => {
			expect(determineLikelyOrigin({ utm_source: fonte }, {}).origin).toBe(`Campaign - ${fonte}`)
		},
	)

	it.each(['ig', 'fb', 'IG', 'ig_stories', 'ads-fb', 'facebook', 'Facebook_Ads'])(
		'utm_source=%s continua Facebook/Instagram',
		fonte => {
			expect(determineLikelyOrigin({ utm_source: fonte }, {}).origin).toBe('Paid - Facebook/Instagram')
		},
	)
})

/**
 * O lead do WhatsApp ligado pelo código invisível conta no canal de IA no painel
 * de receita? A rota (src/app/api/admin/visitors/atribuicao-receita/route.ts)
 * faz exatamente esta cadeia: extrairRefSessao acha a sessão que o site gravou
 * no card, ligarCardsASessoes a resolve e ligarCardASessao a escolhe, e o canal
 * sai de classificarCanal(sessao), a mesma regra para Google, Meta e IA.
 */
describe('lead do WhatsApp ligado pelo código, vindo do ChatGPT', () => {
	const SESSAO_UUID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b'

	// O que ligarPorCodigo (whatsapp-correlacao-db.ts) grava no card.
	const dadosDoCard = { site_session_id: SESSAO_UUID, site_session_origem: 'codigo_whatsapp' }

	// As colunas que ligacao-cards-db.ts lê da sessão.
	const sessaoDoChatgpt: SessaoAtribuicao & { id: string; started_at: string } = {
		id: SESSAO_UUID,
		started_at: '2026-12-05T14:00:00Z',
		utm_source: 'chatgpt.com',
		utm_medium: null,
		utm_campaign: null,
		gclid: null,
		fbclid: null,
		ttclid: null,
		referrer_domain: 'chatgpt.com',
	}

	it('o card aponta para a sessão, pela ligação certa do código', () => {
		expect(extrairRefSessao(dadosDoCard)).toEqual({ valor: SESSAO_UUID, campo: 'site_session_id' })
		expect(formaDaLigacao(dadosDoCard)).toBe('codigo')
		expect(ligacaoCerta('codigo')).toBe(true)
	})

	it('a sessão resolvida entra na receita como Assistente de IA', () => {
		const { sessao, metodo } = ligarCardASessao({
			sessaoChaveForte: sessaoDoChatgpt,
			temTelefone: true,
			telefoneTemPerfil: false,
			sessoesDoTelefone: [],
			criadoEm: '2026-12-05T14:10:00Z',
		})
		expect(metodo).toBe('chave_forte')

		// O laço da rota, para um card ganho.
		const porCanal = new Map<string, AgregadoReceita>()
		const canal = classificarCanal(sessao!)
		const alvo = porCanal.get(canal) ?? novoAgregado()
		somarCard(alvo, { etapa: 'encerrado_ganho', valor: 850_000 })
		porCanal.set(canal, alvo)

		expect(canal).toBe('assistente_ia')
		expect(porCanal.get('assistente_ia')).toMatchObject({ cards: 1, ganhos: 1, receita: 850_000 })
	})

	it('só pelo referrer (sem utm) também é IA', () => {
		expect(classificarCanal({ ...sessaoDoChatgpt, utm_source: null })).toBe('assistente_ia')
	})
})
