/**
 * Os carros marcados para comparar na lista do estoque (04/12/2026).
 *
 * O link "Comparar carros" na linha da contagem foi reprovado na avaliação de
 * UX: era lido como dado, sumia antes de a dúvida aparecer e abria a
 * comparação vazia. No lugar, cada card de /veiculos tem a caixa "Comparar", e
 * uma barra no pé da tela junta os escolhidos (até 3) e abre /comparar com
 * eles.
 *
 * A escolha fica no sessionStorage para valer entre páginas e filtros: as duas
 * Range Rover Sport do mesmo preço caem em páginas diferentes. O que vem de lá
 * é tratado como entrada de fora e limpo na leitura.
 */

import type { Vehicle } from '@/types'
import { tituloDoVeiculo } from '@/lib/identidade-do-veiculo'
import { MAX_CARROS, ehSlugDeCarro } from '@/lib/comparar-veiculos'

export const CHAVE_DA_COMPARACAO = 'attra:comparar'

export interface CarroGuardado {
	id: string
	slug: string
	/** Título do carro com a cor: separa as duas Temerário 2026 para o leitor de tela. */
	nome: string
	foto: string | null
}

type CarroDoEstoque = Pick<Vehicle, 'id' | 'slug' | 'brand' | 'model' | 'version' | 'year_manufacture' | 'year_model' | 'color' | 'photos'>

const TAMANHO_MAXIMO_DO_NOME = 200

export function carroGuardado(v: CarroDoEstoque): CarroGuardado {
	const cor = (v.color ?? '').trim()
	return {
		id: String(v.id),
		slug: v.slug,
		nome: [tituloDoVeiculo(v), cor].filter(Boolean).join(' '),
		foto: v.photos?.[0] || null,
	}
}

/** Foto só por https ou caminho do próprio site (nunca `javascript:` nem `//outro.site`). */
function fotoSegura(foto: unknown): string | null {
	if (typeof foto !== 'string') return null
	return /^https:\/\//i.test(foto) || /^\/(?!\/)/.test(foto) ? foto : null
}

function lerItem(item: unknown): CarroGuardado | null {
	if (!item || typeof item !== 'object') return null
	const { id, slug, nome, foto } = item as Record<string, unknown>
	if (typeof id !== 'string' || !/^\d+$/.test(id)) return null
	if (typeof slug !== 'string' || !ehSlugDeCarro(slug)) return null
	if (typeof nome !== 'string' || !nome.trim()) return null
	return { id, slug, nome: nome.trim().slice(0, TAMANHO_MAXIMO_DO_NOME), foto: fotoSegura(foto) }
}

export function lerGuardados(texto: string | null | undefined): CarroGuardado[] {
	if (!texto) return []
	let dados: unknown
	try {
		dados = JSON.parse(texto)
	} catch {
		return []
	}
	if (!Array.isArray(dados)) return []
	const lista: CarroGuardado[] = []
	for (const item of dados) {
		const carro = lerItem(item)
		if (carro && !lista.some((c) => c.id === carro.id)) lista.push(carro)
		if (lista.length === MAX_CARROS) break
	}
	return lista
}

/**
 * Marcar ou desmarcar. Com 3 carros, um 4º não entra e nenhum é trocado
 * sozinho: a barra pede para tirar um.
 */
export function alternarGuardado(lista: CarroGuardado[], carro: CarroGuardado): { lista: CarroGuardado[]; cheia: boolean } {
	if (lista.some((c) => c.id === carro.id)) return { lista: semGuardado(lista, carro.id), cheia: false }
	if (lista.length >= MAX_CARROS) return { lista, cheia: true }
	return { lista: [...lista, carro], cheia: false }
}

export function semGuardado(lista: CarroGuardado[], id: string): CarroGuardado[] {
	return lista.filter((c) => c.id !== id)
}

interface TelaDaComparacao {
	/** Os carros que a tela mostra (os do link que estão no estoque). */
	mostrados: CarroGuardado[]
	/** Os slugs do link. */
	pedidos: string[]
	/** A escolha guardada agora, a da barra do estoque. */
	naBarra: CarroGuardado[]
	/** Os slugs da última escolha feita na própria tela (escolher ou tirar), ou null. */
	pedidoDaTela: string | null
}

/**
 * O que a tela de /comparar grava na escolha do estoque (null: não mexe).
 *
 * - Escolher ou tirar um carro na tela grava o resultado, até vazio: tirar um
 *   carro lá também o tira da barra.
 * - Chegar pela barra (o link pede exatamente os carros dela) grava o que a
 *   tela mostra, e assim sai da barra o carro que já foi vendido.
 * - Chegar por outra entrada não mexe: o "Comparar com outro carro" da ficha
 *   trocava os 3 carros marcados por 1, e o link do rodapé (`/comparar`
 *   vazio) apagava a barra (revisão de 04/12/2026).
 */
export function escolhaParaGuardar({ mostrados, pedidos, naBarra, pedidoDaTela }: TelaDaComparacao): CarroGuardado[] | null {
	const chave = pedidos.join(',')
	if (pedidoDaTela !== null && chave === pedidoDaTela) return mostrados
	if (pedidos.length > 0 && chave === naBarra.map((c) => c.slug).join(',')) return mostrados
	return null
}
