import { describe, it, expect } from 'vitest'
import { comQuery } from '@/lib/query-do-redirect'

describe('comQuery', () => {
	it('leva gclid e utm_* para o destino, intactos', () => {
		expect(comQuery('/comprar/audi/r8', { gclid: 'teste', utm_source: 'google' }))
			.toBe('/comprar/audi/r8?gclid=teste&utm_source=google')
	})

	it('mantém valores repetidos e caracteres especiais', () => {
		const url = comQuery('/comprar/porsche/911', { utm_term: 'porsche 911 à venda', tag: ['a', 'b'] })
		const params = new URL(url, 'https://x').searchParams
		expect(params.get('utm_term')).toBe('porsche 911 à venda')
		expect(params.getAll('tag')).toEqual(['a', 'b'])
	})

	it('sem query, o destino fica como está', () => {
		expect(comQuery('/comprar/ferrari', {})).toBe('/comprar/ferrari')
		expect(comQuery('/comprar/ferrari', undefined)).toBe('/comprar/ferrari')
	})

	it('não duplica o que o destino já tem e preserva a âncora', () => {
		expect(comQuery('/veiculos?marca=ferrari#lista', { marca: 'porsche', gclid: 'x' }))
			.toBe('/veiculos?marca=ferrari&gclid=x#lista')
	})

	it('ignora parâmetro sem valor definido', () => {
		expect(comQuery('/comprar', { gclid: 'abc', vazio: undefined })).toBe('/comprar?gclid=abc')
	})

	it('aceita a query da URL (o middleware) e larga o _rsc do Next', () => {
		const q = new URLSearchParams('gclid=teste123&utm_source=google&_rsc=abc&fbclid=f1')
		expect(comQuery('/comprar/porsche/macan', q)).toBe('/comprar/porsche/macan?gclid=teste123&utm_source=google&fbclid=f1')
	})

	it('deixa de fora o que o redirect consumiu', () => {
		expect(comQuery('/blog/reviews', { tipo: 'reviews', pagina: '2', utm_campaign: 'x' }, { exceto: ['tipo', 'pagina'] }))
			.toBe('/blog/reviews?utm_campaign=x')
	})
})
