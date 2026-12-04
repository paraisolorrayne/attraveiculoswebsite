import { NextRequest, NextResponse } from 'next/server'
import { rankearVeiculos, relevanciaTotal, semanticSearch, type ScoredVehicle } from '@/lib/busca-veiculos'
import { SITE_URL } from '@/lib/constants'
import {
	formatMileage,
	formatPrice,
	loadListedInventory,
	vehicleName,
} from '@/app/api/llm/_inventory'

// Migrado de supabase-js (rpc match_vehicles) → Kysely + SQL cru pgvector
// (ver docs/MIGRACAO_POSTGRES_PURO.md).

export const dynamic = 'force-dynamic'

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? SITE_URL

const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_MAX = 10
const ipRequestMap = new Map<string, { count: number; resetAt: number }>()
let cleanupCounter = 0

function checkRateLimit(ip: string): boolean {
	const now = Date.now()

	if (++cleanupCounter % 100 === 0) {
		for (const [key, val] of ipRequestMap) {
			if (now > val.resetAt) ipRequestMap.delete(key)
		}
	}

	const entry = ipRequestMap.get(ip)
	if (!entry || now > entry.resetAt) {
		ipRequestMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS })
		return true
	}
	entry.count++
	return entry.count <= RATE_LIMIT_MAX
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

function toCitableResult(scored: ScoredVehicle, position: number) {
	const v = scored.vehicle
	return {
		position,
		name: vehicleName(v),
		url: `${BASE}/veiculo/${v.slug}`,
		slug: v.slug,
		brand: v.brand || null,
		model: v.model || null,
		version: v.version || null,
		year: v.year_model || null,
		mileage_km: v.mileage,
		mileage_formatted: formatMileage(v.mileage),
		price_brl: v.price > 0 ? v.price : null,
		price_formatted: formatPrice(v.price),
		color: v.color || null,
		fuel_type: v.fuel_type || null,
		transmission: v.transmission || null,
		body_type: v.body_type || null,
		category: v.category || null,
		image: v.photos?.[0] ?? null,
		matched_terms: scored.matched,
		relevance: Math.round(relevanciaTotal(scored) * 100) / 100,
		signals: {
			lexical_score: scored.lexical,
			semantic_score: scored.semantic > 0 ? Math.round(scored.semantic * 1000) / 1000 : null,
		},
	}
}

/**
 * GET /api/vehicles/search?q=<query>&limit=<n>
 *
 * Busca de veículos no estoque da Attra, exposta para consumo por LLM
 * (liberada no robots.txt e divulgada no llms.txt).
 *
 * Combina dois sinais:
 *   1. Busca léxica/por atributo sobre o estoque vivo — sempre disponível,
 *      é a fonte de verdade da resposta.
 *   2. Busca semântica (Jina embeddings + pgvector + reranker) — reordena
 *      quando o índice `vehicle_embeddings` está populado.
 *
 * A resposta nunca é uma lista vazia sem contexto: mesmo sem casar nada,
 * devolve o tamanho do estoque e o link do catálogo, porque `results: []`
 * puro é lido por um modelo como "esta loja não tem carros".
 */
export async function GET(request: NextRequest) {
	const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
	if (!checkRateLimit(ip)) {
		return NextResponse.json(
			{ error: 'Rate limit exceeded. Max 10 requests per minute.' },
			{ status: 429, headers: { 'Retry-After': '60' } },
		)
	}

	const query = request.nextUrl.searchParams.get('q')
	const limit = Math.min(Number(request.nextUrl.searchParams.get('limit')) || 10, 50)

	if (!query || query.trim().length < 2) {
		return NextResponse.json({ error: 'Query parameter "q" is required (min 2 chars)' }, { status: 400 })
	}

	let inventory
	try {
		inventory = await loadListedInventory()
	} catch (err) {
		console.error('[vehicles/search] falha ao carregar o estoque:', err)
		// 503 em vez de lista vazia: um erro explícito é melhor que uma
		// resposta que afirma, em silêncio, que não há estoque.
		return NextResponse.json(
			{
				error: 'Inventory temporarily unavailable',
				detail: 'Não foi possível carregar o estoque agora. Consulte ' +
					`${BASE}/veiculos ou tente novamente em alguns minutos.`,
				inventory_url: `${BASE}/veiculos`,
			},
			{ status: 503, headers: { 'Retry-After': '300' } },
		)
	}

	if (inventory.vehicles.length === 0) {
		return NextResponse.json(
			{
				error: 'Inventory temporarily unavailable',
				detail: 'A fonte de estoque respondeu sem nenhum veículo. ' +
					`Consulte ${BASE}/veiculos.`,
				inventory_url: `${BASE}/veiculos`,
			},
			{ status: 503, headers: { 'Retry-After': '300' } },
		)
	}

	const semanticHits = await semanticSearch(query, limit)
	const relevant = rankearVeiculos(inventory.vehicles, query, semanticHits)

	const results = relevant.slice(0, limit).map((s, i) => toCitableResult(s, i + 1))

	const mode = semanticHits === null
		? 'lexical'
		: relevant.some(s => s.semantic > 0)
			? 'semantic+lexical'
			: 'lexical'

	return NextResponse.json(
		{
			query,
			mode,
			count: results.length,
			total_matches: relevant.length,
			// Sempre presente: mesmo com zero resultados o consumidor sabe que
			// existe estoque e para onde ir.
			inventory_size: inventory.vehicles.length,
			inventory_url: `${BASE}/veiculos`,
			results,
			...(results.length === 0
				? {
					note: `Nenhum veículo do estoque atual casa com "${query}". ` +
						`A Attra tem ${inventory.vehicles.length} veículos disponíveis: ` +
						`veja o catálogo completo em ${BASE}/veiculos ou use ` +
						`${BASE}/api/llm/vehicles.`,
				}
				: {}),
			...(semanticHits === null
				? {
					semantic_index: 'unavailable',
					semantic_index_note: 'Ranking semântico indisponível nesta ' +
						'resposta; os resultados vieram da busca por atributo ' +
						'sobre o estoque vivo.',
				}
				: { semantic_index: 'available' }),
		},
		{ headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } },
	)
}
