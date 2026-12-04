import { describe, it, expect, vi } from 'vitest'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { montarComparacao, resolverEscolha, type CarroComparavel } from '@/lib/comparar-veiculos'
import { carroGuardado } from '@/lib/comparacao-guardada'

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }))
// eslint-disable-next-line @next/next/no-img-element -- substituto do next/image no teste
vi.mock('next/image', () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }))
vi.mock('next/link', () => ({ default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => <a href={href} className={className}>{children}</a> }))

const { ComparadorDeVeiculos } = await import('../comparador-de-veiculos')

// Carros de ficção (o repositório é público).
function carro(id: string, slug: string, brand: string, model: string, price: number, extra: Partial<CarroComparavel> = {}): CarroComparavel {
	return {
		id, slug, brand, model, version: null, year_manufacture: 2023, year_model: 2024, price,
		mileage: 10000, fuel_type: 'Gasolina', transmission: 'Automático', engine: null,
		horsepower: null, torque: null, acceleration: null, top_speed: null, doors: 2,
		color: 'Preto', body_type: 'Cupê', photos: [`https://exemplo.test/${id}.jpg`], ficha: null,
		...extra,
	}
}
const A = carro('900001', 'porsche-911-carrera-2024-900001', 'Porsche', '911', 900000, { engine: '3.0 biturbo' })
const B = carro('900002', 'ferrari-roma-2024-900002', 'Ferrari', 'Roma', 1800000)
const estoque = [A, B]

/** A página: resolve o link contra o estoque e usa os próprios carros como ficha completa. */
const tela = (slugs: string[]) => {
	const escolha = resolverEscolha(estoque, slugs)
	return renderToStaticMarkup(
		<ComparadorDeVeiculos {...montarComparacao(estoque, escolha, escolha.escolhidos)} mostrados={escolha.escolhidos.map(carroGuardado)} pedidos={slugs} />,
	)
}

/** Pedaço de cada <a> até o fechamento, para conferir atributos e texto. */
const links = (html: string) => html.split('<a ').slice(1).map((s) => s.slice(0, s.indexOf('</a>')))

describe('ComparadorDeVeiculos', () => {
	it('com 2 carros: "Escolher este" em cada um e "Quero falar desses carros" embaixo', () => {
		const html = tela([A.slug, B.slug])
		const escolher = links(html).filter((l) => l.includes('Escolher este'))
		expect(escolher).toHaveLength(2)
		for (const l of escolher) {
			expect(l).toContain('href="https://wa.me/')
			expect(l).toContain('data-vehicle-id=')
		}
		// Só os dois "Escolher este" levam o carro: o botão de todos não pode cair num deles.
		expect(html.match(/data-vehicle-id=/g)).toHaveLength(2)
		const todos = links(html).filter((l) => l.includes('Quero falar desses carros'))
		expect(todos).toHaveLength(1)
		expect(todos[0]).toContain('href="https://wa.me/')
		expect(todos[0]).not.toContain('data-vehicle-id=')
	})

	it('mostra o fato e o "não informado"', () => {
		const html = tela([A.slug, B.slug])
		expect(html).toContain('menor preço')
		// Motor: o Porsche tem, a Ferrari não.
		expect(html).toContain('3.0 biturbo')
		expect(html).toContain('não informado')
	})

	it('com 1 carro, sem o botão de todos', () => {
		expect(tela([A.slug])).not.toContain('Quero falar desses carros')
	})

	it('avisa quando um carro do link já não está no estoque', () => {
		expect(tela([A.slug, 'carro-vendido-2020-900099'])).toContain('Um carro deste link já não está no estoque.')
		expect(tela(['vendido-um-2020-900098', 'vendido-dois-2020-900099'])).toContain('2 carros deste link já não estão no estoque.')
	})

	it('coluna vazia convida a escolher, com campo de busca acessível e fonte de 16 px', () => {
		const html = tela([A.slug])
		expect(html).toContain('Escolha um carro para comparar')
		const campo = html.match(/<input[^>]*role="combobox"[^>]*>/)?.[0] ?? ''
		expect(campo).toContain('aria-expanded="false"')
		expect(campo).toMatch(/class="[^"]*\btext-base\b/)
	})

	it('no celular o rótulo vem numa linha própria acima dos valores; no computador, na coluna da esquerda', () => {
		const html = tela([A.slug, B.slug])
		const cabecalhosDeLinha = html.match(/<th scope="row"/g) ?? []
		expect(cabecalhosDeLinha.length).toBeGreaterThan(0)
		expect(html.match(/<tr aria-hidden="true" class="lg:hidden">/g) ?? []).toHaveLength(cabecalhosDeLinha.length)
		// O cabeçalho de verdade continua para o leitor de tela, escondido só na tela do celular.
		expect(html).toMatch(/<th scope="row"[^>]*><span class="sr-only lg:not-sr-only">Preço<\/span><\/th>/)
	})

	it('nenhum travessão na tela', () => {
		for (const html of [tela([]), tela([A.slug, B.slug])]) {
			expect(html).not.toContain('—')
			expect(html).not.toContain(' – ')
		}
	})
})
