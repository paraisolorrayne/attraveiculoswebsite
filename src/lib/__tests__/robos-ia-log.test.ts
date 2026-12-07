import { describe, expect, it } from 'vitest'
import { montarRobots, robosDeIaLiberados } from '@/lib/seo/regras-robots'
import {
	CAMINHO_INVALIDO,
	PADRAO_RECURSO,
	ROBOS_IA,
	SEM_USER_AGENT,
	acharRobo,
	contarRobosIa,
	descricaoDoRobo,
	diaAnterior,
	diaDoLog,
	diaLocal,
	diaValido,
	diasEntre,
	ehPagina,
	lerLinha,
	linhaDeResumo,
	normalizarCaminho,
	resumirPorRobo,
	robosContados,
	seriesPorRobo,
} from '@/lib/robos-ia-log'

/** Handoff de AEO, 06/12/2026, M1: robôs de IA por dia, pelo log do nginx. */

const UA = {
	gptbot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
	searchbot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot',
	chatgptUser: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot',
	claudebot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
	claudeUser: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)',
	perplexity: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)',
	perplexityUser: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)',
	applebot: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)',
	metaAgent: 'meta-externalagent/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
	metaIndexer: 'meta-webindexer/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
	metaFetcher: 'meta-externalfetcher/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler)',
	hatchFeed: 'Mozilla/5.0 (compatible; HatchFeed/1.0; +https://www.meta.com)',
	hatchApp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/Hatch;FBAV/1.0]',
	googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
	chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
}

function linha(ua: string, caminho: string, status = 200, data = '06/Dec/2026:00:47:45 +0100') {
	return `203.0.113.9 - - [${data}] "GET ${caminho} HTTP/1.1" ${status} 5123 "-" "${ua}"`
}

describe('lista de robôs contados', () => {
	it('vem do robots.txt: todo robô liberado é contado ou está na lista sem user agent', () => {
		const nomes = new Set(ROBOS_IA.map(r => r.ua))
		for (const token of robosDeIaLiberados()) {
			if (SEM_USER_AGENT.has(token)) continue
			const ua = token === 'Applebot-Extended' ? 'Applebot' : token
			expect(nomes, `${token} liberado no robots.txt e fora da contagem`).toContain(ua)
		}
	})

	it('os nomes exportados são os grupos que o robots.txt publica liberados', () => {
		const grupos = montarRobots({ siteUrl: 'https://attraveiculos.com.br' }).rules
		const regras = Array.isArray(grupos) ? grupos : [grupos]
		for (const token of robosDeIaLiberados()) {
			const grupo = regras.find(g => (Array.isArray(g.userAgent) ? g.userAgent : [g.userAgent]).includes(token))
			expect(grupo, token).toBeDefined()
			expect([grupo!.allow].flat()).toContain('/')
		}
	})

	it('Google-Extended não é contado (o Gemini lê pelo Googlebot) e Applebot-Extended vira Applebot', () => {
		expect(ROBOS_IA.some(r => r.nome === 'Google-Extended')).toBe(false)
		expect(ROBOS_IA.some(r => r.nome === 'Applebot-Extended')).toBe(false)
		expect(ROBOS_IA.some(r => r.nome === 'Applebot')).toBe(true)
	})

	it('inclui os da Meta que leem para o Muse e segue a política do GPTBot', () => {
		expect(ROBOS_IA.map(r => r.nome)).toEqual(expect.arrayContaining(['HatchFeed', 'FBAN/Hatch', 'meta-webindexer']))
		expect(robosContados(robosDeIaLiberados('bloqueado')).some(r => r.nome === 'GPTBot')).toBe(false)
	})

	it('todo robô tem empresa e papel para o painel', () => {
		for (const r of ROBOS_IA) {
			expect(r.empresa, r.nome).not.toBe('')
			expect(r.papel, r.nome).not.toBe('')
		}
		expect(descricaoDoRobo('GPTBot').empresa).toBe('OpenAI')
		expect(descricaoDoRobo('desconhecido')).toEqual({ empresa: '', papel: '' })
	})
})

describe('acharRobo', () => {
	it.each([
		[UA.gptbot, 'GPTBot'],
		[UA.searchbot, 'OAI-SearchBot'],
		[UA.chatgptUser, 'ChatGPT-User'],
		[UA.claudebot, 'ClaudeBot'],
		[UA.claudeUser, 'Claude-User'],
		[UA.perplexity, 'PerplexityBot'],
		[UA.perplexityUser, 'Perplexity-User'],
		[UA.applebot, 'Applebot'],
		[UA.metaAgent, 'meta-externalagent'],
		[UA.metaIndexer, 'meta-webindexer'],
		[UA.metaFetcher, 'meta-externalfetcher'],
		[UA.hatchFeed, 'HatchFeed'],
		[UA.hatchApp, 'FBAN/Hatch'],
	])('%s → %s', (ua, nome) => {
		expect(acharRobo(ua)?.nome).toBe(nome)
	})

	it('Googlebot e navegador comum não são robô de IA', () => {
		expect(acharRobo(UA.googlebot)).toBeNull()
		expect(acharRobo(UA.chrome)).toBeNull()
	})

	it('não diferencia maiúsculas', () => {
		expect(acharRobo('mozilla/5.0 (compatible; gptbot/1.2)')?.nome).toBe('GPTBot')
	})
})

describe('normalizarCaminho e ehPagina', () => {
	it.each([
		['/llms.txt', '/llms.txt'],
		['/veiculos?marca=porsche', '/veiculos'],
		['/comprar-a-distancia/', '/comprar-a-distancia'],
		['/blog#topo', '/blog'],
		['/', '/'],
		['https://attraveiculos.com.br/comprar-a-distancia?utm_source=x', '/comprar-a-distancia'],
		['/_next/static/chunks/app-123.js', '/_next/static/*'],
		['/_next/image?url=%2Ffoto.jpg&w=640', '/_next/image'],
		['/_next/data/abc/page.json', '/_next/*'],
		['  /sobre  ', '/sobre'],
	])('%s → %s', (bruto, esperado) => {
		expect(normalizarCaminho(bruto)).toBe(esperado)
	})

	it('o que não é caminho volta null', () => {
		expect(normalizarCaminho('')).toBeNull()
		expect(normalizarCaminho(null)).toBeNull()
		expect(normalizarCaminho('llms.txt')).toBeNull()
		expect(normalizarCaminho('*')).toBeNull()
	})

	it('caminho gigante é cortado', () => {
		expect(normalizarCaminho(`/${'a'.repeat(1000)}`)!.length).toBe(300)
	})

	it.each([
		['/llms.txt', true],
		['/sitemap.xml', true],
		['/.well-known/poppy.json', true],
		['/veiculo/porsche-911-2024-1', true],
		['/_next/image', false],
		['/_next/static/*', false],
		['/images/hero.webp', false],
		['/favicon.ico', false],
		['/fonts/montserrat.woff2', false],
		[CAMINHO_INVALIDO, false],
	])('ehPagina(%s) = %s', (caminho, esperado) => {
		expect(ehPagina(caminho)).toBe(esperado)
	})

	it('o padrão compila como regex (o mesmo texto vai para o SQL do painel)', () => {
		expect(() => new RegExp(PADRAO_RECURSO, 'i')).not.toThrow()
	})
})

describe('lerLinha e diaDoLog', () => {
	it('lê a data da linha como a VPS escreveu', () => {
		expect(diaDoLog('06/Dec/2026:00:47:45 +0100')).toBe('2026-12-06')
		expect(diaDoLog('21/Oct/2026:23:59:59 +0200')).toBe('2026-10-21')
		expect(diaDoLog('lixo')).toBeNull()
		expect(diaDoLog('06/Xyz/2026:00:00:00 +0100')).toBeNull()
	})

	it('lê o formato combined', () => {
		expect(lerLinha(linha(UA.gptbot, '/llms.txt?x=1', 404))).toEqual({
			dia: '2026-12-06',
			caminho: '/llms.txt',
			status: 404,
			userAgent: UA.gptbot,
		})
	})

	it('aceita campos a mais depois do user agent', () => {
		expect(lerLinha(`${linha(UA.gptbot, '/')} "198.51.100.7" rt=0.012`)?.caminho).toBe('/')
	})

	it('pedido torto vira caminho inválido; linha fora do formato é ignorada', () => {
		expect(lerLinha('203.0.113.9 - - [06/Dec/2026:00:47:45 +0100] "-" 400 0 "-" "-"')?.caminho).toBe(CAMINHO_INVALIDO)
		expect(lerLinha('qualquer coisa')).toBeNull()
		expect(lerLinha('')).toBeNull()
	})
})

describe('ContadorRobosIa', () => {
	const log = [
		linha(UA.gptbot, '/llms.txt'),
		linha(UA.gptbot, '/llms.txt?ref=1', 304),
		linha(UA.gptbot, '/comprar-a-distancia', 404),
		linha(UA.gptbot, '/_next/static/chunks/a.js'),
		linha(UA.gptbot, '/sumiu', 403),
		linha(UA.searchbot, '/comprar-a-distancia', 500),
		linha(UA.chrome, '/comprar-a-distancia'),
		linha(UA.googlebot, '/llms.txt'),
		// Outro dia: fica de fora quando o dia é pedido.
		linha(UA.gptbot, '/llms.txt', 200, '05/Dec/2026:23:59:59 +0100'),
		'linha estragada',
	]

	it('conta por dia, robô e caminho, com a classe do status', () => {
		const c = contarRobosIa(log, { dia: '2026-12-06' })
		expect(c.linhasLidas).toBe(10)
		// Gente e Googlebot contam como linha do dia (o log existe), não como robô de IA.
		expect(c.linhasDoDia).toBe(8)
		const llms = c.contagens().find(x => x.robo === 'GPTBot' && x.caminho === '/llms.txt')
		expect(llms).toMatchObject({ dia: '2026-12-06', pedidos: 2, s2xx: 1, s3xx: 1, s4xx: 0, s5xx: 0 })
		const comprar = c.contagens().filter(x => x.caminho === '/comprar-a-distancia')
		expect(comprar.map(x => [x.robo, x.pedidos, x.s4xx, x.s404, x.s5xx])).toEqual([
			['GPTBot', 1, 1, 1, 0],
			['OAI-SearchBot', 1, 0, 0, 1],
		])
	})

	it('sem dia pedido, conta todos os dias', () => {
		const dias = new Set(contarRobosIa(log).contagens().map(x => x.dia))
		expect([...dias].sort()).toEqual(['2026-12-05', '2026-12-06'])
	})

	it('resume por robô e escreve a linha do log', () => {
		const resumos = resumirPorRobo(contarRobosIa(log, { dia: '2026-12-06' }).contagens())
		expect(resumos.map(linhaDeResumo)).toEqual([
			'2026-12-06 GPTBot 5 pedidos, 3 páginas, 1 x 404, 1 x outros 4xx',
			'2026-12-06 OAI-SearchBot 1 pedido, 1 página, 0 x 404, 1 x 5xx',
		])
	})

	it('linha no formato do handoff', () => {
		expect(
			linhaDeResumo({ dia: '2026-12-06', robo: 'GPTBot', pedidos: 312, paginas: 140, s2xx: 300, s3xx: 0, s4xx: 12, s5xx: 0, s404: 12 }),
		).toBe('2026-12-06 GPTBot 312 pedidos, 140 páginas, 12 x 404')
	})
})

describe('datas', () => {
	it('diaAnterior vai pelo calendário local', () => {
		expect(diaAnterior(new Date(2026, 11, 7, 4, 20))).toBe('2026-12-06')
		expect(diaAnterior(new Date(2027, 0, 1, 0, 5))).toBe('2026-12-31')
		expect(diaAnterior(new Date(2026, 2, 1, 23, 59))).toBe('2026-02-28')
	})

	it('diaLocal e diaValido', () => {
		expect(diaLocal(new Date(2026, 0, 9, 15))).toBe('2026-01-09')
		expect(diaValido('2026-12-06')).toBe(true)
		expect(diaValido('2026-02-30')).toBe(false)
		expect(diaValido('06/12/2026')).toBe(false)
	})

	it('diasEntre preenche o intervalo, inclusive na virada de mês e de ano', () => {
		expect(diasEntre('2026-11-29', '2026-12-02')).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02'])
		expect(diasEntre('2026-12-31', '2027-01-01')).toEqual(['2026-12-31', '2027-01-01'])
		expect(diasEntre('2026-12-06', '2026-12-06')).toEqual(['2026-12-06'])
		expect(diasEntre('2026-12-06', '2026-12-01')).toEqual([])
		expect(diasEntre('lixo', '2026-12-01')).toEqual([])
	})

	it('seriesPorRobo põe zero nos dias sem pedido', () => {
		const { dias, series } = seriesPorRobo([
			{ dia: '2026-12-01', robo: 'GPTBot', pedidos: 5 },
			{ dia: '2026-12-03', robo: 'GPTBot', pedidos: 2 },
			{ dia: '2026-12-03', robo: 'ClaudeBot', pedidos: 7 },
		])
		expect(dias).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
		expect(series.get('GPTBot')).toEqual([5, 0, 2])
		expect(series.get('ClaudeBot')).toEqual([0, 0, 7])
		expect(seriesPorRobo([])).toEqual({ dias: [], series: new Map() })
	})
})
