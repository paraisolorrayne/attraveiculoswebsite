import { describe, it, expect, vi } from 'vitest'
import type { ReactNode } from 'react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Vehicle } from '@/types'
import type { CarroGuardado } from '@/lib/comparacao-guardada'

// eslint-disable-next-line @next/next/no-img-element -- substituto do next/image no teste
vi.mock('next/image', () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }))
vi.mock('next/link', () => ({ default: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => <a href={href} className={className}>{children}</a> }))

const { CinematicVehicleCard } = await import('@/components/vehicles/cinematic-vehicle-card')
const { PainelDaComparacao } = await import('../barra-de-comparacao')

// Carros de ficção (o repositório é público).
const veiculo = {
	id: '900001', slug: 'lamborghini-temerario-2026-900001', brand: 'Lamborghini', model: 'Temerário',
	version: 'V8 Bi-Turbo', year_manufacture: 2026, year_model: 2026, mileage: 0, fuel_type: 'Híbrido',
	price: 5000000, color: 'Roxo', photos: ['https://exemplo.test/900001.jpg'], status: 'available',
	is_new: true, category: null, horsepower: null,
} as unknown as Vehicle

const guardado = (id: string, nome: string): CarroGuardado => ({
	id, slug: `marca-modelo-2024-${id}`, nome, foto: `https://exemplo.test/${id}.jpg`,
})
const A = guardado('900001', 'Carro A')
const B = guardado('900002', 'Carro B')
const C = guardado('900003', 'Carro C')

const painel = (carros: CarroGuardado[], aviso = false) =>
	renderToStaticMarkup(<PainelDaComparacao carros={carros} aviso={aviso} onTirar={() => {}} />)

/** A posição `i` do HTML está dentro de um <a>? (o último <a> antes dela não fechou) */
const dentroDeLink = (html: string, i: number) => html.lastIndexOf('<a ', i) > html.lastIndexOf('</a>', i)

describe('card do estoque: caixa "Comparar"', () => {
	it('com comparavel, a caixa fica fora do link do card e diz ao leitor de tela qual carro é', () => {
		const html = renderToStaticMarkup(<CinematicVehicleCard vehicle={veiculo} layout="vertical" comparavel />)
		const caixa = html.indexOf('type="checkbox"')
		expect(caixa).toBeGreaterThan(-1)
		expect(dentroDeLink(html, caixa)).toBe(false)
		// O nome vai no aria-label da própria caixa e começa pelo texto visível
		// (WCAG 2.5.3). Num <span> escondido dentro do rótulo flex, o espaço antes
		// do nome podia sumir e o leitor de tela juntar "CompararLamborghini".
		expect(html).toMatch(/<input type="checkbox"[^>]*aria-label="Comparar Lamborghini Temerário V8 Bi-Turbo 2026 Roxo"/)
		expect(html).toMatch(/>Comparar<\/label>/)
	})

	it('sem comparavel (relacionados, blog, ficha vendida), não há caixa', () => {
		const html = renderToStaticMarkup(<CinematicVehicleCard vehicle={veiculo} layout="vertical" />)
		expect(html).not.toContain('type="checkbox"')
	})
})

describe('barra de comparação', () => {
	it('com 1 carro, pede mais um, mostra 2 vagas vazias e ainda não leva à comparação', () => {
		const html = painel([A])
		expect(html).toContain('Escolha mais um carro para comparar.')
		expect(html.match(/data-vaga-vazia/g)?.length).toBe(2)
		expect(html).not.toContain('href="/comparar')
	})

	it('com 2 carros, "2 de 3 carros" e o botão abre a comparação com os dois', () => {
		const html = painel([A, B])
		expect(html).toContain('2 de 3 carros')
		expect(html).toContain(`href="/comparar?carros=${A.slug},${B.slug}"`)
		expect(html).toMatch(/<span>Comparar<span[^>]*> 2 carros<\/span><\/span>/)
		expect(html.match(/data-vaga-vazia/g)?.length).toBe(1)
	})

	it('com 3 carros, "Comparar 3 carros" e nenhuma vaga', () => {
		const html = painel([A, B, C])
		expect(html).toMatch(/<span>Comparar<span[^>]*> 3 carros<\/span><\/span>/)
		expect(html).not.toContain('data-vaga-vazia')
	})

	it('"Comparar" e o número ficam num mesmo trecho de texto, para o espaço entre eles aparecer', () => {
		// Filhos diretos do botão (inline-flex) viram itens flex, e o navegador
		// apaga o espaço do começo de cada item: saía "Comparar3 carros" (Chrome,
		// 04/12/2026).
		const html = painel([A, B])
		const botao = html.slice(html.indexOf('href="/comparar'), html.indexOf('</a>', html.indexOf('href="/comparar')))
		expect(botao).toMatch(/^[^>]*><span>Comparar<span/)
	})

	it('no 4º carro, o aviso diz o que fazer', () => {
		expect(painel([A, B, C], true)).toContain('Já há 3 carros. Tire um para incluir este.')
		expect(painel([A, B, C], false)).not.toContain('Tire um para incluir este.')
	})

	it('no celular de 360 a 389 px a barra cabe numa linha: miniaturas menores e o texto de 1 carro encolhe', () => {
		// Revisão de 04/12/2026: a 360 e 375 px o botão caía para uma 2ª linha e,
		// com 1 carro, o texto pulava de linha até 414 px.
		const um = painel([A])
		const dois = painel([A, B])
		expect(um).toMatch(/class="[^"]*\bh-\[33px\] w-11 min-\[390px\]:h-\[39px\] min-\[390px\]:w-\[52px\]/)
		expect(um).toMatch(/<div class="min-w-0 flex-1 text-right"><p/)
		expect(dois).toMatch(/<div class="ml-auto"><a/)
	})

	it('a folga do rodapé e da rolagem segue a altura medida da barra (aviso, quebra de linha, zoom)', () => {
		// Com números fixos, a barra com o aviso cobria a linha do CNPJ no computador.
		const css = readFileSync(path.resolve(__dirname, '../../../styles/motion.css'), 'utf8')
		const regras = css.slice(css.indexOf('html[data-barra-comparar]'))
		expect(regras).toMatch(/html\[data-barra-comparar\]\s*\{\s*scroll-padding-bottom:\s*calc\(var\(--altura-barra-comparar/)
		expect(regras).toMatch(/\.rodape-do-site\s*\{\s*padding-bottom:\s*calc\(var\(--altura-barra-comparar/)
		const barra = readFileSync(path.resolve(__dirname, '../barra-de-comparacao.tsx'), 'utf8')
		expect(barra).toContain('new ResizeObserver(')
		expect(barra).toContain("setProperty('--altura-barra-comparar'")
	})

	it('cada miniatura tira o carro, com o nome dele para leitor de tela', () => {
		const html = painel([A, B])
		expect(html).toContain('aria-label="Tirar Carro A da comparação"')
		expect(html).toContain('aria-label="Tirar Carro B da comparação"')
	})

	it('é a região "Comparação" e nunca é vermelha: o vermelho é a ação de venda', () => {
		const html = painel([A, B])
		expect(html).toMatch(/<div[^>]*role="region"[^>]*aria-label="Comparação"/)
		expect(html).not.toContain('bg-primary')
	})
})

describe('/veiculos', () => {
	it('a linha da contagem perde o link; os cards das duas grades comparam e a barra está na página', () => {
		const codigo = readFileSync(path.resolve(__dirname, '../../../app/(main)/veiculos/page.tsx'), 'utf8')
		expect(codigo).not.toContain('Comparar carros')
		expect(codigo).toContain('<BarraDeComparacao')
		expect(codigo.match(/<CinematicVehicleCard[^>]*\bcomparavel\b/g)?.length).toBe(2)
	})
})
