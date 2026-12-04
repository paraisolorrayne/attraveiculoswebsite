/**
 * Regras da página /comparar (pedido de 03/12/2026: "igual à da Shift", com
 * até 3 carros, a pedido dela).
 *
 * Tudo aqui é puro e testado: a página só busca os carros e entrega o
 * resultado de `montarComparacao` à tela.
 *
 * - O link guarda a escolha (`/comparar?carros=slug1,slug2,slug3`), para o
 *   consultor mandar a comparação pronta ao cliente. O carro é reconhecido
 *   pelo id do fim do slug, como na página do veículo: um link antigo, de
 *   antes de a AutoConf mudar o nome do carro, não pode dizer ao cliente que
 *   um carro à venda já foi vendido.
 * - Nomes e anos saem de `identidade-do-veiculo`, como no resto do site
 *   (abreviação por extenso, ano único quando fabricação e modelo coincidem).
 *   Dois carros iguais no estoque (as duas Temerário 2026) são separados pela
 *   cor e, com a cor igual, pela quilometragem, na busca e nas mensagens.
 * - As linhas da tabela saem dos mesmos campos da Ficha técnica da página do
 *   carro: a ficha do molde da AutoConf vence o cadastro. Dado que o anúncio
 *   não traz é null, e a tela escreve "não informado".
 * - No lugar das setas verdes e vermelhas da Shift (que pintam de verde o carro
 *   com mais km), a tela escreve o fato: "menor preço", "mais novo". O número
 *   da conta sai do mesmo texto que aparece na tela; texto sem unidade que
 *   permita comparar (torque "900") fica sem destaque.
 * - As mensagens do WhatsApp começam com "Olá!" porque o código invisível de
 *   atribuição entra logo depois da saudação (codigo-whatsapp.ts). Nenhum
 *   código visível: ela mandou tirar duas vezes.
 */

import { SITE_URL } from '@/lib/constants'
import { potenciaEmCv, type FichaDoAnuncio } from '@/lib/ficha-do-anuncio'
import { anoDoVeiculo, nomeDoVeiculo, tituloDistintoDoVeiculo, tituloDoVeiculo } from '@/lib/identidade-do-veiculo'
import { formatMileage, formatPrice } from '@/lib/utils'
import type { Vehicle } from '@/types'

export const MAX_CARROS = 3

export type CarroComparavel = Pick<
	Vehicle,
	| 'id' | 'slug' | 'brand' | 'model' | 'version' | 'year_manufacture' | 'year_model' | 'price'
	| 'mileage' | 'fuel_type' | 'transmission' | 'engine' | 'horsepower' | 'torque' | 'acceleration'
	| 'top_speed' | 'doors' | 'color' | 'body_type' | 'photos'
> & { ficha?: FichaDoAnuncio | null }

export interface LinhaDaComparacao {
	chave: string
	rotulo: string
	valores: (string | null)[]
	destaques: (string | null)[]
}

export interface OpcaoDoEstoque {
	slug: string
	nome: string
	detalhe: string
	busca: string
}

export interface CarroNaTela {
	id: string
	slug: string
	nome: string
	ano: string
	foto: string | null
	mensagem: string
}

export interface Comparacao {
	opcoes: OpcaoDoEstoque[]
	carros: CarroNaTela[]
	linhas: LinhaDaComparacao[]
	mensagemDosCarros: string | null
	foraDoEstoque: number
}

/** Os carros do link que estão no estoque, já com o slug atual, e quantos não estão. */
export interface Escolha {
	escolhidos: CarroComparavel[]
	foraDoEstoque: number
}

/** Formato do slug de carro do site: marca-modelo-...-ano-ID, com o id da AutoConf no fim. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*-\d+$/

export function ehSlugDeCarro(s: string): boolean {
	return SLUG.test(s)
}

export function lerCarrosDoLink(valor: string | string[] | undefined): string[] {
	const partes = (Array.isArray(valor) ? valor : [valor ?? '']).flatMap((v) => v.split(','))
	const slugs: string[] = []
	for (const parte of partes) {
		const slug = parte.trim().toLowerCase()
		if (SLUG.test(slug) && !slugs.includes(slug)) slugs.push(slug)
		if (slugs.length === MAX_CARROS) break
	}
	return slugs
}

export function linkDaComparacao(slugs: string[]): string {
	return slugs.length ? `/comparar?carros=${slugs.join(',')}` : '/comparar'
}

/** Escolher na posição: troca o carro dela ou acrescenta no fim. Carro já escolhido não se repete. */
export function comEscolha(slugs: string[], posicao: number, slug: string): string[] {
	if (slugs.includes(slug)) return slugs
	const novos = [...slugs]
	if (posicao < novos.length) novos[posicao] = slug
	else novos.push(slug)
	return novos.slice(0, MAX_CARROS)
}

export function semCarro(slugs: string[], slug: string): string[] {
	return slugs.filter((s) => s !== slug)
}

const idDoSlug = (slug: string) => slug.match(/-(\d+)$/)?.[1] ?? null

export function resolverEscolha(estoque: CarroComparavel[], slugs: string[]): Escolha {
	const porId = new Map(estoque.map((c) => [String(c.id), c]))
	const escolhidos: CarroComparavel[] = []
	const fora = new Set<string>()
	for (const slug of slugs) {
		const id = idDoSlug(slug)
		const naLista = id ? porId.get(id) : undefined
		if (!naLista) fora.add(id ?? slug)
		else if (!escolhidos.includes(naLista)) escolhidos.push(naLista)
	}
	return { escolhidos: escolhidos.slice(0, MAX_CARROS), foraDoEstoque: fora.size }
}

/** O estoque inteiro: a AutoConf entrega no máximo 100 por página. */
export async function todasAsPaginas<T>(buscar: (pagina: number) => Promise<{ vehicles: T[]; totalPages: number }>): Promise<T[]> {
	const primeira = await buscar(1)
	if (primeira.totalPages <= 1) return primeira.vehicles
	const resto = await Promise.all(Array.from({ length: primeira.totalPages - 1 }, (_, i) => buscar(i + 2)))
	return [...primeira.vehicles, ...resto.flatMap((p) => p.vehicles)]
}

function texto(valor: string | null | undefined): string | null {
	const limpo = valor?.trim()
	return limpo ? limpo : null
}

export function nomeDoCarro(c: CarroComparavel): string {
	return nomeDoVeiculo(c)
}

export function anoDoCarro(c: CarroComparavel): string {
	return anoDoVeiculo(c)
}

/** O que separa o carro de um igual no estoque: "Roxo", ou "Roxo, 1.200 km"; vazio sem igual. */
function distincaoNoEstoque(c: CarroComparavel, estoque: CarroComparavel[]): string {
	return tituloDistintoDoVeiculo(c, estoque).slice(tituloDoVeiculo(c).length).trim()
}

/**
 * Primeiro número do texto da ficha, no jeito brasileiro: "2,9 s" → 2.9,
 * "1.084 Nm" → 1084 (ponto com três dígitos depois é milhar), "3.5" → 3.5.
 */
function numeroDoTexto(valor: string): number | null {
	const achado = valor.match(/\d+(?:[.,]\d+)*/)
	if (!achado) return null
	const bruto = achado[0]
	const normal = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(bruto)
		? bruto.replace(/\./g, '').replace(',', '.')
		: bruto.replace(',', '.')
	const n = Number(normal)
	return Number.isFinite(n) ? n : null
}

/** Torque em Nm para a conta: kgfm × 9,80665; sem unidade conhecida não entra. */
function torqueEmNm(valor: string): number | null {
	const n = numeroDoTexto(valor)
	if (n === null) return null
	if (/kgf/i.test(valor)) return n * 9.80665
	if (/n\s?m/i.test(valor)) return n
	return null
}

interface Medida {
	valor: string | null
	numero?: number | null
}

interface DefinicaoDaLinha {
	chave: string
	rotulo: string
	medir: (c: CarroComparavel) => Medida
	destaque?: { sentido: 'menor' | 'maior'; texto: string }
}

const LINHAS: DefinicaoDaLinha[] = [
	{
		chave: 'preco', rotulo: 'Preço',
		medir: (c) => (c.price > 0 ? { valor: formatPrice(c.price), numero: c.price } : { valor: null }),
		destaque: { sentido: 'menor', texto: 'menor preço' },
	},
	{
		// Como na Ficha técnica: fabricação/modelo sempre que os dois existem.
		chave: 'ano', rotulo: 'Ano',
		medir: (c) => ({
			valor: c.year_manufacture && c.year_model ? `${c.year_manufacture}/${c.year_model}` : texto(anoDoVeiculo(c)),
			numero: c.year_model || c.year_manufacture || null,
		}),
		destaque: { sentido: 'maior', texto: 'mais novo' },
	},
	{
		chave: 'km', rotulo: 'Quilometragem',
		medir: (c) =>
			typeof c.mileage === 'number'
				? { valor: c.mileage === 0 ? '0 km' : formatMileage(c.mileage), numero: c.mileage }
				: { valor: null },
		destaque: { sentido: 'menor', texto: 'menor km' },
	},
	{ chave: 'combustivel', rotulo: 'Combustível', medir: (c) => ({ valor: texto(c.fuel_type) }) },
	{ chave: 'cambio', rotulo: 'Câmbio', medir: (c) => ({ valor: texto(c.ficha?.cambio) ?? texto(c.transmission) }) },
	{ chave: 'motor', rotulo: 'Motor', medir: (c) => ({ valor: texto(c.ficha?.motor) ?? texto(c.engine) }) },
	{
		chave: 'potencia', rotulo: 'Potência',
		medir: (c) => {
			const daFicha = texto(c.ficha?.potencia)
			if (daFicha) return { valor: daFicha, numero: potenciaEmCv(c.ficha) }
			return c.horsepower ? { valor: `${c.horsepower} cv`, numero: c.horsepower } : { valor: null }
		},
		destaque: { sentido: 'maior', texto: 'mais potente' },
	},
	{
		chave: 'torque', rotulo: 'Torque',
		medir: (c) => {
			const daFicha = texto(c.ficha?.torque)
			if (daFicha) return { valor: daFicha, numero: torqueEmNm(daFicha) }
			return c.torque ? { valor: `${c.torque} Nm`, numero: c.torque } : { valor: null }
		},
		destaque: { sentido: 'maior', texto: 'maior torque' },
	},
	{
		chave: 'aceleracao', rotulo: '0–100 km/h',
		medir: (c) => {
			const daFicha = texto(c.ficha?.aceleracao_0_100)
			if (daFicha) return { valor: daFicha, numero: numeroDoTexto(daFicha) }
			return c.acceleration ? { valor: `${c.acceleration} s`, numero: c.acceleration } : { valor: null }
		},
		destaque: { sentido: 'menor', texto: 'mais rápido no 0–100' },
	},
	{
		chave: 'velocidade', rotulo: 'Velocidade máxima',
		medir: (c) => {
			const daFicha = texto(c.ficha?.velocidade_maxima)
			if (daFicha) return { valor: daFicha, numero: numeroDoTexto(daFicha) }
			return c.top_speed ? { valor: `${c.top_speed} km/h`, numero: c.top_speed } : { valor: null }
		},
		destaque: { sentido: 'maior', texto: 'maior velocidade máxima' },
	},
	{ chave: 'tracao', rotulo: 'Tração', medir: (c) => ({ valor: texto(c.ficha?.tracao) }) },
	{ chave: 'portas', rotulo: 'Portas', medir: (c) => ({ valor: c.doors ? String(c.doors) : null }) },
	{ chave: 'cor', rotulo: 'Cor', medir: (c) => ({ valor: texto(c.ficha?.cor) ?? texto(c.color) }) },
	{ chave: 'interior', rotulo: 'Interior', medir: (c) => ({ valor: texto(c.ficha?.interior) }) },
	{ chave: 'carroceria', rotulo: 'Carroceria', medir: (c) => ({ valor: texto(c.body_type) }) },
]

/** Fato no extremo da linha: só com 2+ números, todos os empatados, nada se forem todos iguais. */
function destaquesDaLinha(numeros: (number | null)[], sentido: 'menor' | 'maior', rotulo: string): (string | null)[] {
	const validos = numeros.filter((n): n is number => n !== null && Number.isFinite(n))
	if (validos.length < 2) return numeros.map(() => null)
	const alvo = sentido === 'menor' ? Math.min(...validos) : Math.max(...validos)
	if (validos.every((n) => n === alvo)) return numeros.map(() => null)
	return numeros.map((n) => (n === alvo ? rotulo : null))
}

export function linhasDaComparacao(carros: CarroComparavel[]): LinhaDaComparacao[] {
	return LINHAS.flatMap((def) => {
		const medidas = carros.map(def.medir)
		const valores = medidas.map((m) => m.valor)
		if (valores.every((v) => v === null)) return []
		const destaques = def.destaque
			? destaquesDaLinha(medidas.map((m) => (m.valor === null ? null : m.numero ?? null)), def.destaque.sentido, def.destaque.texto)
			: valores.map(() => null)
		return [{ chave: def.chave, rotulo: def.rotulo, valores, destaques }]
	})
}

/** Minúsculas, sem acento, hífen vira espaço: "Mercedes-Benz" acha "mercedes benz". */
function normalizar(valor: string): string {
	return valor.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
}

export function opcaoDoEstoque(c: CarroComparavel, estoque: CarroComparavel[]): OpcaoDoEstoque {
	const nome = nomeDoCarro(c)
	const ano = anoDoCarro(c)
	const distincao = distincaoNoEstoque(c, estoque)
	return {
		slug: c.slug,
		nome,
		detalhe: [ano, distincao, c.price > 0 ? formatPrice(c.price) : null].filter(Boolean).join(' · '),
		busca: normalizar([nome, ano, distincao].join(' ')),
	}
}

export function opcoesDoEstoque(estoque: CarroComparavel[]): OpcaoDoEstoque[] {
	return estoque.map((c) => opcaoDoEstoque(c, estoque))
}

export function filtrarOpcoes(opcoes: OpcaoDoEstoque[], termo: string, excluir: string[] = []): OpcaoDoEstoque[] {
	const palavras = normalizar(termo).split(' ').filter(Boolean)
	return opcoes.filter((o) => !excluir.includes(o.slug) && palavras.every((p) => o.busca.includes(p)))
}

function linhaDoCarro(c: CarroComparavel, comPreco: boolean, estoque: CarroComparavel[]): string {
	const base = tituloDistintoDoVeiculo(c, estoque)
	return comPreco && c.price > 0 ? `${base}, ${formatPrice(c.price)}` : base
}

export function mensagemDoEscolhido(escolhido: CarroComparavel, outros: CarroComparavel[], estoque: CarroComparavel[]): string {
	const partes = [
		'Olá! Comparei carros no site da Attra e escolhi este:',
		'',
		linhaDoCarro(escolhido, true, estoque),
		`${SITE_URL}/veiculo/${escolhido.slug}`,
	]
	if (outros.length) partes.push('', 'Também comparei com:', ...outros.map((c) => `• ${linhaDoCarro(c, false, estoque)}`))
	partes.push('', 'Podem me enviar mais detalhes?')
	return partes.join('\n')
}

export function mensagemDosCarros(carros: CarroComparavel[], estoque: CarroComparavel[]): string {
	return [
		'Olá! Comparei estes carros no site da Attra e quero falar sobre eles:',
		'',
		...carros.map((c) => `• ${linhaDoCarro(c, true, estoque)}`),
		'',
		`Comparação: ${SITE_URL}${linkDaComparacao(carros.map((c) => c.slug))}`,
	].join('\n')
}

/**
 * Junta o que a página buscou. A escolha já vem resolvida contra a lista do
 * estoque (`resolverEscolha`), então carro vendido nem chega aqui; a ficha
 * completa só substitui o carro da lista quando é do mesmo carro.
 */
export function montarComparacao(
	estoque: CarroComparavel[],
	escolha: Escolha,
	detalhes: (CarroComparavel | null)[],
): Comparacao {
	const presentes = escolha.escolhidos.map((c, i) => {
		const detalhe = detalhes[i]
		return detalhe && String(detalhe.id) === String(c.id) ? detalhe : c
	})
	return {
		opcoes: opcoesDoEstoque(estoque),
		carros: presentes.map((c) => ({
			id: c.id,
			slug: c.slug,
			nome: nomeDoCarro(c),
			ano: anoDoCarro(c),
			foto: c.photos?.[0] ?? null,
			mensagem: mensagemDoEscolhido(c, presentes.filter((outro) => outro !== c), estoque),
		})),
		linhas: linhasDaComparacao(presentes),
		mensagemDosCarros: presentes.length >= 2 ? mensagemDosCarros(presentes, estoque) : null,
		foraDoEstoque: escolha.foraDoEstoque,
	}
}
