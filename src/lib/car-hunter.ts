/**
 * Car Hunter: a busca sob encomenda da Attra (handoff de 20/11/2026, v2,
 * tarefa 3). A página é a /solicitar-veiculo; não existe /car-hunter.
 *
 * O CTA abre o WhatsApp com "Car Hunter: procuro {modelo}". O agente de IA do
 * WhatsApp lê o nome do carro na mensagem para identificar o pedido, por isso o
 * texto é fixo. Quando o clique sai de uma página de modelo, o modelo vai na URL
 * (?marca=Audi&modelo=R8) e entra sozinho na mensagem.
 */

import { findSEOBrand } from '@/lib/seo-brands'
import { normalizarMarca } from '@/lib/marca-normalizacao'
import type { QueryDaPagina } from '@/lib/query-do-redirect'

export const CAMINHO_DO_CAR_HUNTER = '/solicitar-veiculo'

/** Sem carro definido, a mensagem termina em "procuro " para a pessoa completar. */
export function mensagemDoCarHunter(alvo?: string | null): string {
	const carro = (alvo ?? '').trim()
	return carro ? `Car Hunter: procuro ${carro}` : 'Car Hunter: procuro '
}

/** O endereço da página do Car Hunter já com o carro de onde veio o clique. */
export function enderecoDoCarHunter({ marca, modelo }: { marca?: string | null; modelo?: string | null } = {}): string {
	const params = new URLSearchParams()
	if (marca?.trim()) params.set('marca', marca.trim())
	if (modelo?.trim()) params.set('modelo', modelo.trim())
	const busca = params.toString()
	return busca ? `${CAMINHO_DO_CAR_HUNTER}?${busca}` : CAMINHO_DO_CAR_HUNTER
}

const TAMANHO_MAXIMO = 60

/** Texto que veio na URL: uma linha, sem caractere de controle e curto. */
function limpar(valor: string | string[] | undefined | null): string {
	const texto = Array.isArray(valor) ? valor[0] : valor
	return (texto ?? '')
		.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028\u2029]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, TAMANHO_MAXIMO)
		.trim()
}

/**
 * O carro pedido a partir da query da página. A marca pode vir como slug
 * (`?marca=land-rover`, dos links antigos das páginas de marca) e vira o nome
 * de exibição; o modelo vem como texto.
 */
export function alvoDoCarHunter(query: QueryDaPagina | undefined | null): { marca: string; modelo: string; alvo: string } {
	const ler = (chave: string) => (query instanceof URLSearchParams ? query.get(chave) : query?.[chave])
	const marcaBruta = limpar(ler('marca'))
	const marca = marcaBruta ? findSEOBrand(normalizarMarca(marcaBruta) ?? '')?.displayName ?? marcaBruta : ''
	const modelo = limpar(ler('modelo'))
	return { marca, modelo, alvo: [marca, modelo].filter(Boolean).join(' ') }
}
