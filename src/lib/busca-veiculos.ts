/**
 * Busca no estoque da Attra: léxica sobre o estoque vivo, com a semântica
 * (pgvector + Jina) como sinal opcional de reordenação.
 *
 * Saiu de `src/app/api/vehicles/search/route.ts` em 04/12/2026 para que o
 * endpoint público e o servidor MCP (`src/lib/mcp/ferramentas.ts`) ranqueiem
 * do mesmo jeito. Duas buscas com regras diferentes devolveriam carros
 * diferentes para a mesma pergunta, conforme a porta por onde ela entrou.
 */

import { sql } from 'kysely'
import { db } from '@/lib/db'
import { embedQuery, rerankDocuments } from '@/lib/jina'
import type { Vehicle } from '@/types'

// ---------------------------------------------------------------------------
// Busca léxica sobre o estoque vivo
// ---------------------------------------------------------------------------

/** Palavras que não carregam intenção de busca e só geram ruído no score. */
const STOPWORDS = new Set([
	'a', 'as', 'o', 'os', 'um', 'uma', 'de', 'do', 'da', 'dos', 'das', 'em',
	'no', 'na', 'nos', 'nas', 'por', 'para', 'pra', 'com', 'sem', 'e', 'ou',
	'que', 'ao', 'aos', 'quero', 'tem', 'ter', 'carro', 'carros', 'veiculo',
	'veiculos', 'attra',
])

/**
 * Intenção → atributos do estoque. É o que faz "carro esportivo para pista"
 * (a consulta de controle da auditoria) devolver os supercarros em vez de
 * lista vazia: nenhum desses termos aparece literalmente na ficha do veículo.
 */
const INTENT_MAP: Record<string, string[]> = {
	esportivo: ['sports', 'supercar'],
	esportivos: ['sports', 'supercar'],
	esporte: ['sports', 'supercar'],
	pista: ['sports', 'supercar'],
	track: ['sports', 'supercar'],
	corrida: ['sports', 'supercar'],
	superesportivo: ['supercar'],
	supercarro: ['supercar'],
	superrcarro: ['supercar'],
	luxo: ['luxury', 'premium'],
	luxuoso: ['luxury', 'premium'],
	premium: ['premium', 'luxury'],
	suv: ['suv'],
	utilitario: ['suv'],
	familia: ['suv', 'executive'],
	executivo: ['executive', 'premium'],
	sedan: ['sedan'],
	sedã: ['sedan'],
	cupe: ['coupe'],
	coupe: ['coupe'],
	conversivel: ['conversivel', 'cabriolet'],
	cabrio: ['conversivel', 'cabriolet'],
	eletrico: ['eletrico', 'elétrico'],
	hibrido: ['hibrido', 'híbrido'],
	diesel: ['diesel'],
	blindado: ['blindado'],
	blindagem: ['blindado'],
	importado: ['imported'],
	importados: ['imported'],
	novo: ['0km'],
	zero: ['0km'],
	'0km': ['0km'],
	seminovo: ['seminovo'],
}

/** Marcas escritas de formas diferentes pelo usuário e pela AutoConf. */
export const BRAND_ALIASES: Record<string, string> = {
	mercedes: 'mercedesbenz',
	benz: 'mercedesbenz',
	merc: 'mercedesbenz',
	rangerover: 'landrover',
	range: 'landrover',
	vw: 'volkswagen',
	rolls: 'rollsroyce',
	aston: 'astonmartin',
}

/** Minúsculas, sem acento e sem separadores — "G-63" e "g63" viram a mesma coisa. */
export function normalize(text: string): string {
	return text
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[-_./]/g, '')
		.trim()
}

export function tokenize(query: string): string[] {
	return normalize(query)
		.split(/\s+/)
		.filter(t => t.length >= 2 && !STOPWORDS.has(t))
}

export interface ScoredVehicle {
	vehicle: Vehicle
	lexical: number
	semantic: number
	matched: string[]
}

/**
 * Pontua um veículo contra os termos da consulta. Campos mais identificadores
 * (marca, modelo) pesam mais que descrição livre, para "porsche" não ranquear
 * um BMW cuja descrição cita Porsche.
 */
export function scoreVehicle(vehicle: Vehicle, tokens: string[]): { score: number; matched: string[] } {
	const brand = normalize(vehicle.brand || '')
	const model = normalize(vehicle.model || '')
	const version = normalize(vehicle.version || '')
	const attributes = [
		vehicle.category,
		vehicle.body_type,
		vehicle.fuel_type,
		vehicle.transmission,
		vehicle.color,
		vehicle.origin,
		vehicle.is_new ? '0km' : 'seminovo',
		...(vehicle.options || []),
	].map(v => normalize(String(v ?? ''))).filter(Boolean)
	const description = normalize(vehicle.description || '')
	const years = [String(vehicle.year_model), String(vehicle.year_manufacture)]

	let score = 0
	const matched: string[] = []

	for (const raw of tokens) {
		// O apelido é uma alternativa, não uma substituição: a AutoConf grava
		// tanto "Mercedes" quanto "Mercedes-Benz", e trocar o termo cegamente
		// fazia "mercedes" deixar de casar com a marca gravada como "Mercedes".
		const variants = BRAND_ALIASES[raw] ? [raw, BRAND_ALIASES[raw]] : [raw]
		const matchesAny = (field: string) => field !== '' && variants.some(t => field.includes(t))
		// Marca e modelo casam nos dois sentidos: o usuário escreve
		// "mercedesbenz" e a AutoConf gravou só "Mercedes" (e vice-versa).
		const matchesIdentity = (field: string) =>
			field.length >= 3 && variants.some(t => field.includes(t) || t.includes(field))
		let hit = 0

		if (matchesIdentity(brand)) hit = Math.max(hit, 5)
		if (matchesIdentity(model)) hit = Math.max(hit, 4)
		if (matchesAny(version)) hit = Math.max(hit, 3)
		if (years.includes(raw)) hit = Math.max(hit, 3)
		if (attributes.some(a => matchesAny(a))) hit = Math.max(hit, 2)

		// Intenção: "esportivo" não está na ficha, mas mapeia para a categoria.
		const intents = INTENT_MAP[raw]
		if (intents && attributes.some(a => intents.some(i => a.includes(normalize(i))))) {
			hit = Math.max(hit, 3)
		}

		if (hit === 0 && matchesAny(description)) hit = 1

		if (hit > 0) {
			score += hit
			matched.push(raw)
		}
	}

	return { score, matched }
}

// ---------------------------------------------------------------------------
// Busca semântica (pgvector + Jina) — sinal opcional
// ---------------------------------------------------------------------------

export interface SemanticHit {
	vehicle_slug: string
	rerank_score: number
}

/**
 * Retorna os slugs mais próximos da consulta no índice vetorial, ou `null`
 * quando o índice não está disponível.
 *
 * `null` é diferente de lista vazia de propósito: o índice
 * (`vehicle_embeddings`) só é populado por `POST /api/embeddings/sync`, que
 * não estava instalado em nenhum cron. Índice ausente não pode mais derrubar
 * a resposta inteira — era exatamente isso que fazia o endpoint responder
 * `results: []` para qualquer consulta.
 */
export async function semanticSearch(query: string, limit: number): Promise<SemanticHit[] | null> {
	if (!process.env.JINA_API_KEY) return null

	try {
		const queryEmbedding = await embedQuery(query)

		// Cosine distance <=> ; similarity = 1 - distância. Threshold 0.25.
		const embStr = JSON.stringify(queryEmbedding)
		const matchCount = limit * 2
		const matchThreshold = 0.25
		const { rows: matches } = await sql<{
			vehicle_id: number
			vehicle_slug: string
			passage_text: string
			similarity: number
		}>`
			SELECT ve.vehicle_id, ve.vehicle_slug, ve.passage_text,
			       1 - (ve.embedding <=> ${embStr}::vector) AS similarity
			FROM vehicle_embeddings ve
			WHERE 1 - (ve.embedding <=> ${embStr}::vector) > ${matchThreshold}
			ORDER BY ve.embedding <=> ${embStr}::vector
			LIMIT ${matchCount}
		`.execute(db)

		if (!matches || matches.length === 0) return null

		const reranked = await rerankDocuments(query, matches.map(m => m.passage_text), limit)

		return reranked.results.map(r => ({
			vehicle_slug: matches[r.index].vehicle_slug,
			rerank_score: r.relevance_score,
		}))
	} catch (err) {
		// Índice vazio, Postgres fora do ar ou Jina indisponível não podem
		// zerar a resposta — a busca léxica sobre o estoque vivo cobre.
		console.error('[vehicles/search] camada semântica indisponível:', err)
		return null
	}
}

/** Peso da semântica no ranking: o rerank vai de 0 a 1 e o léxico soma inteiros. */
const PESO_SEMANTICO = 10

export function relevanciaTotal(s: ScoredVehicle): number {
	return s.lexical + s.semantic * PESO_SEMANTICO
}

/**
 * Pontua e ordena o estoque. Só entra quem casou em ao menos um sinal.
 * `semanticHits` nulo = índice indisponível (a busca segue só com o léxico).
 */
export function rankearVeiculos(
	veiculos: Vehicle[],
	consulta: string,
	semanticHits: SemanticHit[] | null,
): ScoredVehicle[] {
	const tokens = tokenize(consulta)
	const semanticBySlug = new Map(semanticHits?.map(h => [h.vehicle_slug, h]) ?? [])
	return veiculos
		.map(vehicle => {
			const { score, matched } = scoreVehicle(vehicle, tokens)
			const hit = semanticBySlug.get(vehicle.slug)
			return { vehicle, lexical: score, semantic: hit?.rerank_score ?? 0, matched }
		})
		.filter(s => s.lexical > 0 || s.semantic > 0)
		.sort((a, b) => relevanciaTotal(b) - relevanciaTotal(a))
}
