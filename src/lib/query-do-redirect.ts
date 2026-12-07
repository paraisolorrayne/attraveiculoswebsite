/**
 * Query string que atravessa um redirect (handoff de 20/11/2026, tarefa 1).
 *
 * O Google Ads manda `gclid` (e as UTMs) na URL do anúncio, e é ele que liga o
 * lead à palavra-chave. O `redirect()` do Next leva só o caminho que recebe:
 * sem repassar a query, um carro vendido ou um slug antigo descartava o gclid
 * no meio do caminho e a medição do anúncio quebrava sem erro nenhum.
 */

/** O `searchParams` de uma página do App Router, já resolvido, ou o da URL. */
export type QueryDaPagina = Record<string, string | string[] | undefined> | URLSearchParams

/**
 * Parâmetros internos do Next que não podem atravessar um redirect: `_rsc` é
 * a marca de cache da navegação do lado do cliente.
 */
const INTERNOS = new Set(['_rsc'])

/**
 * O destino com a query da requisição original, na mesma ordem e com os
 * valores repetidos. Parâmetro que o destino já tem não é duplicado; os de
 * `exceto` (os que o próprio redirect consumiu) ficam de fora.
 */
export function comQuery(
	destino: string,
	query: QueryDaPagina | undefined | null,
	{ exceto = [] }: { exceto?: string[] } = {},
): string {
	if (!query) return destino
	const [caminhoComBusca, ancora] = destino.split('#', 2)
	const [caminho, buscaDoDestino = ''] = caminhoComBusca.split('?', 2)
	const params = new URLSearchParams(buscaDoDestino)
	const pular = new Set([...params.keys(), ...exceto, ...INTERNOS])
	const pares: Array<[string, string | string[] | undefined]> =
		query instanceof URLSearchParams ? [...query.entries()] : Object.entries(query)
	for (const [chave, valor] of pares) {
		if (valor === undefined || pular.has(chave)) continue
		for (const v of Array.isArray(valor) ? valor : [valor]) params.append(chave, v)
	}
	const busca = params.toString()
	return `${caminho}${busca ? `?${busca}` : ''}${ancora !== undefined ? `#${ancora}` : ''}`
}
