/**
 * Contagem diária dos robôs de IA no log de acesso do nginx.
 *
 * Handoff de AEO, 06/12/2026, M1: "registrar no log do servidor, por dia, as
 * visitas dos crawlers de IA liberados no robots.txt, para saber se as páginas
 * novas estão sendo lidas". Este arquivo é a parte pura: recebe linhas do log
 * no formato `combined` e devolve contagens por dia, robô e caminho. Quem lê os
 * arquivos e grava no banco é scripts/robos-ia-por-dia.ts (cron diário).
 *
 * Sem I/O, sem banco, sem React: roda no script e no painel.
 *
 * O DIA é a data que está na própria linha do log, na hora da VPS (UTC+1 no
 * inverno europeu, UTC+2 no verão; Brasília + 4 h ou + 5 h). Um "dia" aqui vai,
 * portanto, das 19h/20h de Brasília da véspera até as 19h/20h do dia. Converter
 * para Brasília exigiria ler dois dias de log para fechar um; para a pergunta
 * "o robô está lendo as páginas novas?" a fronteira exata não muda a resposta.
 *
 * Não confere IP: um user agent falsificado conta como o robô. Quem precisa da
 * prova por faixa oficial de IP tem scripts/robos-openai-nos-logs.mjs.
 */

import { robosDeIaLiberados } from './seo/regras-robots'

export interface RoboIa {
	/** Nome gravado no banco e mostrado no painel. */
	nome: string
	/** Trecho do user agent que identifica o robô (sem diferenciar maiúsculas). */
	ua: string
	empresa: string
	/** Para que o robô lê o site, em uma linha. */
	papel: string
}

/**
 * Nomes do robots.txt que não aparecem no log. Google-Extended é só um controle
 * de uso: quem busca a página para o Gemini é o próprio Googlebot, e não há como
 * separar uma leitura da outra pelo user agent.
 */
export const SEM_USER_AGENT = new Set(['Google-Extended'])

/**
 * Nomes do robots.txt que chegam ao log com outro user agent. O Applebot-Extended
 * decide se a Apple pode usar o que o Applebot leu; quem lê é o Applebot.
 */
const UA_DO_ROBO: Record<string, string> = {
	'Applebot-Extended': 'Applebot',
}

const DESCRICAO: Record<string, { empresa: string; papel: string }> = {
	'OAI-SearchBot': { empresa: 'OpenAI', papel: 'busca do ChatGPT (é o que dá citação)' },
	'ChatGPT-User': { empresa: 'OpenAI', papel: 'página aberta a pedido de quem usa o ChatGPT' },
	GPTBot: { empresa: 'OpenAI', papel: 'treinamento de modelos' },
	ClaudeBot: { empresa: 'Anthropic', papel: 'treinamento de modelos' },
	'Claude-SearchBot': { empresa: 'Anthropic', papel: 'busca do Claude' },
	'Claude-User': { empresa: 'Anthropic', papel: 'página aberta a pedido de quem usa o Claude' },
	PerplexityBot: { empresa: 'Perplexity', papel: 'índice de busca' },
	'Perplexity-User': { empresa: 'Perplexity', papel: 'página aberta a pedido de quem usa o Perplexity' },
	Applebot: { empresa: 'Apple', papel: 'Siri, Spotlight e Apple Intelligence' },
	Amazonbot: { empresa: 'Amazon', papel: 'Alexa' },
	CCBot: { empresa: 'Common Crawl', papel: 'base aberta usada por vários modelos' },
	'meta-externalagent': { empresa: 'Meta', papel: 'treinamento e produtos de IA' },
	'meta-externalfetcher': { empresa: 'Meta', papel: 'link aberto a pedido do usuário (Meta AI, Muse)' },
	'meta-webindexer': { empresa: 'Meta', papel: 'índice de busca da Meta AI' },
	HatchFeed: { empresa: 'Meta', papel: 'prévia de link no Muse' },
	'FBAN/Hatch': { empresa: 'Meta', papel: 'navegador do app do Muse (pessoa abrindo o link)' },
}

/**
 * Robôs da Meta que não têm grupo no robots.txt mas aparecem nos logs desde que o
 * Muse chegou ao Brasil (03/12/2026). HatchFeed vem antes de FBAN/Hatch: é o
 * mesmo app, e a prévia de link é a leitura que interessa separar.
 */
const EXTRAS_DA_META = ['HatchFeed', 'FBAN/Hatch']

/**
 * A lista contada, na ordem em que o user agent é testado: o primeiro que casar
 * vence. A ordem do robots.txt já põe OAI-SearchBot antes dos outros da OpenAI.
 */
export function robosContados(robotsTxt: string[] = robosDeIaLiberados()): RoboIa[] {
	const lista: RoboIa[] = []
	const vistos = new Set<string>()
	for (const token of [...robotsTxt, ...EXTRAS_DA_META]) {
		if (SEM_USER_AGENT.has(token)) continue
		const ua = UA_DO_ROBO[token] ?? token
		if (vistos.has(ua.toLowerCase())) continue
		vistos.add(ua.toLowerCase())
		const d = DESCRICAO[ua] ?? DESCRICAO[token] ?? { empresa: '', papel: '' }
		lista.push({ nome: ua, ua, ...d })
	}
	return lista
}

export const ROBOS_IA: readonly RoboIa[] = robosContados()

export function acharRobo(userAgent: string, robos: readonly RoboIa[] = ROBOS_IA): RoboIa | null {
	const ua = userAgent.toLowerCase()
	return robos.find(r => ua.includes(r.ua.toLowerCase())) ?? null
}

// ─────────────────────────── Caminho ───────────────────────────

const LIMITE_CAMINHO = 300
export const CAMINHO_INVALIDO = '(inválido)'

/**
 * O caminho como ele é guardado e consultado: sem query, sem fragmento e sem
 * barra no fim. Aceita a URL inteira, para quem colar o endereço no painel.
 *
 * A query sai de propósito: `/veiculos?marca=porsche` já canonicaliza para
 * /comprar/porsche, e guardar cada variante de filtro multiplicaria a tabela
 * sem responder melhor "a página foi lida?". Os arquivos do build viram dois
 * baldes (`/_next/static/*` e `/_next/*`), como no relatório da OpenAI.
 */
export function normalizarCaminho(bruto: string | null | undefined): string | null {
	let c = (bruto ?? '').trim()
	if (!c) return null
	if (/^https?:\/\//i.test(c)) {
		try {
			c = new URL(c).pathname
		} catch {
			return null
		}
	}
	c = c.split('#')[0].split('?')[0]
	if (!c.startsWith('/')) return null
	if (c.length > 1) c = c.replace(/\/+$/, '') || '/'
	if (c.startsWith('/_next/static/')) return '/_next/static/*'
	if (c.startsWith('/_next/') && c !== '/_next/image') return '/_next/*'
	return c.slice(0, LIMITE_CAMINHO)
}

/**
 * O que NÃO é página: arquivos do build, imagens, fontes, scripts. Escrito como
 * texto para valer também no SQL do painel (`caminho ~* PADRAO_RECURSO`): uma
 * definição só, em vez de uma no Node e outra no banco. llms.txt, sitemap.xml e
 * poppy.json contam como página: são documentos que os robôs leem.
 */
export const PADRAO_RECURSO =
	'^/_next/|^\\(inválido\\)$|\\.(js|mjs|css|map|png|jpe?g|webp|avif|gif|svg|ico|bmp|woff2?|ttf|otf|eot|mp4|webm|mp3)$'

const RECURSO = new RegExp(PADRAO_RECURSO, 'i')

export function ehPagina(caminho: string): boolean {
	return !RECURSO.test(caminho)
}

// ─────────────────────────── Linha do log ───────────────────────────

/**
 * combined: IP - usuário [data] "MÉTODO caminho PROTOCOLO" status bytes "referer" "user-agent"
 * Sem âncora no fim: se o nginx acrescentar campos depois do user agent, a linha
 * continua sendo lida.
 */
const LINHA = /^\S+ \S+ \S+ \[([^\]]+)\] "([^"]*)" (\d{3}) \S+ "[^"]*" "([^"]*)"/

const MESES: Record<string, string> = {
	Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
	Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
}

/** "06/Dec/2026:00:47:45 +0100" → "2026-12-06" (a data como a VPS escreveu). */
export function diaDoLog(data: string): string | null {
	const m = /^(\d{2})\/([A-Za-z]{3})\/(\d{4}):/.exec(data)
	if (!m) return null
	const mes = MESES[m[2]]
	return mes ? `${m[3]}-${mes}-${m[1]}` : null
}

export interface LinhaLida {
	dia: string
	caminho: string
	status: number
	userAgent: string
}

/** Uma linha do log, ou null se não estiver no formato combined. */
export function lerLinha(linha: string): LinhaLida | null {
	const m = LINHA.exec(linha)
	if (!m) return null
	const dia = diaDoLog(m[1])
	if (!dia) return null
	// "GET /caminho HTTP/1.1"; pedido torto ("-", lixo de scanner) vira caminho inválido.
	const alvo = m[2].split(' ')[1]
	return {
		dia,
		caminho: normalizarCaminho(alvo) ?? CAMINHO_INVALIDO,
		status: Number(m[3]),
		userAgent: m[4],
	}
}

// ─────────────────────────── Contagem ───────────────────────────

export interface ContagemRoboIa {
	dia: string
	robo: string
	caminho: string
	pedidos: number
	s2xx: number
	s3xx: number
	s4xx: number
	s5xx: number
	/** Dentro de `s4xx`. Só para a linha de resumo; não vai para o banco. */
	s404: number
}

/**
 * Acumula linha a linha, para o script ler arquivos grandes sem guardá-los na
 * memória: o que cresce é só o número de pares robô × caminho do dia.
 */
export class ContadorRobosIa {
	private readonly mapa = new Map<string, ContagemRoboIa>()
	/** Linhas lidas, de qualquer dia e formato. */
	linhasLidas = 0
	/** Linhas no formato combined do dia pedido (de qualquer visitante, robô ou não). */
	linhasDoDia = 0

	constructor(
		private readonly opcoes: { dia?: string; robos?: readonly RoboIa[] } = {},
	) {}

	adicionar(linha: string): void {
		this.linhasLidas++
		const l = lerLinha(linha)
		if (!l) return
		if (this.opcoes.dia && l.dia !== this.opcoes.dia) return
		this.linhasDoDia++
		const robo = acharRobo(l.userAgent, this.opcoes.robos)
		if (!robo) return

		const chave = `${l.dia}\u0000${robo.nome}\u0000${l.caminho}`
		let c = this.mapa.get(chave)
		if (!c) {
			c = { dia: l.dia, robo: robo.nome, caminho: l.caminho, pedidos: 0, s2xx: 0, s3xx: 0, s4xx: 0, s5xx: 0, s404: 0 }
			this.mapa.set(chave, c)
		}
		c.pedidos++
		const classe = Math.floor(l.status / 100)
		if (classe === 2) c.s2xx++
		else if (classe === 3) c.s3xx++
		else if (classe === 4) {
			c.s4xx++
			if (l.status === 404) c.s404++
		} else if (classe === 5) c.s5xx++
	}

	/** Por dia, robô e mais pedidos primeiro. */
	contagens(): ContagemRoboIa[] {
		return [...this.mapa.values()].sort(
			(a, b) => a.dia.localeCompare(b.dia) || a.robo.localeCompare(b.robo) || b.pedidos - a.pedidos || a.caminho.localeCompare(b.caminho),
		)
	}
}

export function contarRobosIa(
	linhas: Iterable<string>,
	opcoes: { dia?: string; robos?: readonly RoboIa[] } = {},
): ContadorRobosIa {
	const contador = new ContadorRobosIa(opcoes)
	for (const linha of linhas) contador.adicionar(linha)
	return contador
}

// ─────────────────────────── Resumo por robô ───────────────────────────

export interface ResumoRoboIa {
	dia: string
	robo: string
	pedidos: number
	/** Páginas distintas (sem os arquivos do build, imagens e fontes). */
	paginas: number
	s2xx: number
	s3xx: number
	s4xx: number
	s5xx: number
	s404: number
}

export function resumirPorRobo(contagens: ContagemRoboIa[]): ResumoRoboIa[] {
	const mapa = new Map<string, ResumoRoboIa>()
	for (const c of contagens) {
		const chave = `${c.dia}\u0000${c.robo}`
		let r = mapa.get(chave)
		if (!r) {
			r = { dia: c.dia, robo: c.robo, pedidos: 0, paginas: 0, s2xx: 0, s3xx: 0, s4xx: 0, s5xx: 0, s404: 0 }
			mapa.set(chave, r)
		}
		r.pedidos += c.pedidos
		if (ehPagina(c.caminho)) r.paginas++
		r.s2xx += c.s2xx
		r.s3xx += c.s3xx
		r.s4xx += c.s4xx
		r.s5xx += c.s5xx
		r.s404 += c.s404
	}
	return [...mapa.values()].sort((a, b) => a.dia.localeCompare(b.dia) || b.pedidos - a.pedidos || a.robo.localeCompare(b.robo))
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/**
 * "2026-12-06 GPTBot 312 pedidos, 140 páginas, 12 x 404". O 404 sai sempre,
 * mesmo zerado, para o arquivo ser lido com grep sem caso especial. Os outros
 * 4xx (403 e 429 são bloqueio) e o 5xx só aparecem quando existem.
 */
export function linhaDeResumo(r: ResumoRoboIa): string {
	const partes = [plural(r.pedidos, 'pedido', 'pedidos'), plural(r.paginas, 'página', 'páginas'), `${r.s404} x 404`]
	const outros4xx = r.s4xx - r.s404
	if (outros4xx > 0) partes.push(`${outros4xx} x outros 4xx`)
	if (r.s5xx > 0) partes.push(`${r.s5xx} x 5xx`)
	return `${r.dia} ${r.robo} ${partes.join(', ')}`
}

// ─────────────────────────── Datas ───────────────────────────

/** "AAAA-MM-DD" da data local (a hora da máquina, que na VPS é a do nginx). */
export function diaLocal(data: Date): string {
	const a = data.getFullYear()
	const m = String(data.getMonth() + 1).padStart(2, '0')
	const d = String(data.getDate()).padStart(2, '0')
	return `${a}-${m}-${d}`
}

/** O dia anterior ao de `agora`, na hora local. Pelo calendário, não por 24 h: a troca de horário não pula dia. */
export function diaAnterior(agora: Date): string {
	return diaLocal(new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1, 12))
}

export function diaValido(dia: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false
	const [a, m, d] = dia.split('-').map(Number)
	const data = new Date(a, m - 1, d, 12)
	return data.getFullYear() === a && data.getMonth() === m - 1 && data.getDate() === d
}

// ─────────────────────────── Painel ───────────────────────────

/**
 * Todos os dias de `primeiro` a `ultimo`, inclusive. Em UTC de propósito: é
 * só aritmética de calendário sobre "AAAA-MM-DD", e assim a troca de horário
 * do navegador não pula nem repete dia.
 */
export function diasEntre(primeiro: string, ultimo: string): string[] {
	if (!diaValido(primeiro) || !diaValido(ultimo) || primeiro > ultimo) return []
	const dias: string[] = []
	const data = new Date(`${primeiro}T00:00:00Z`)
	const fim = new Date(`${ultimo}T00:00:00Z`).getTime()
	// Trava contra laço longo por engano: o painel guarda no máximo 400 dias.
	while (data.getTime() <= fim && dias.length < 800) {
		dias.push(data.toISOString().slice(0, 10))
		data.setUTCDate(data.getUTCDate() + 1)
	}
	return dias
}

/**
 * A série diária de cada robô, com zero nos dias em que ele não veio, para a
 * barrinha do painel não esconder buraco. Os dias vão do primeiro ao último que
 * existem nos dados: sem dado nenhum antes do deploy, a série começa no deploy.
 */
export function seriesPorRobo(
	porDia: { dia: string; robo: string; pedidos: number }[],
): { dias: string[]; series: Map<string, number[]> } {
	if (porDia.length === 0) return { dias: [], series: new Map() }
	let primeiro = porDia[0].dia
	let ultimo = porDia[0].dia
	for (const l of porDia) {
		if (l.dia < primeiro) primeiro = l.dia
		if (l.dia > ultimo) ultimo = l.dia
	}
	const dias = diasEntre(primeiro, ultimo)
	const indice = new Map(dias.map((d, i) => [d, i]))
	const series = new Map<string, number[]>()
	for (const l of porDia) {
		const serie = series.get(l.robo) ?? new Array<number>(dias.length).fill(0)
		const i = indice.get(l.dia)
		if (i !== undefined) serie[i] += l.pedidos
		series.set(l.robo, serie)
	}
	return { dias, series }
}

/** Nome da empresa e papel do robô, para o painel; robô fora da lista sai só com o nome. */
export function descricaoDoRobo(nome: string): { empresa: string; papel: string } {
	const r = ROBOS_IA.find(x => x.nome === nome)
	return r ? { empresa: r.empresa, papel: r.papel } : { empresa: '', papel: '' }
}
