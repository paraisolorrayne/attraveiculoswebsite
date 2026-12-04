import { describe, it, expect } from 'vitest'
import type { Vehicle } from '@/types'
import {
	CHAVE_DA_COMPARACAO,
	alternarGuardado,
	carroGuardado,
	escolhaParaGuardar,
	lerGuardados,
	semGuardado,
	type CarroGuardado,
} from '../comparacao-guardada'

// Carros de ficção (o repositório é público).
const veiculo = (id: string, slug: string, extra: Partial<Vehicle> = {}) =>
	({
		id, slug, brand: 'Lamborghini', model: 'Temerário', version: 'V8 Bi-Turbo',
		year_manufacture: 2026, year_model: 2026, color: 'Roxo', photos: [`https://exemplo.test/${id}.jpg`],
		...extra,
	}) as Vehicle

const guardado = (id: string, nome = `Carro ${id}`): CarroGuardado => ({
	id, slug: `marca-modelo-2024-${id}`, nome, foto: `https://exemplo.test/${id}.jpg`,
})
const A = guardado('900001')
const B = guardado('900002')
const C = guardado('900003')
const D = guardado('900004')

describe('carroGuardado', () => {
	it('guarda id, slug, o título do carro com a cor e a 1ª foto', () => {
		expect(carroGuardado(veiculo('900010', 'lamborghini-temerario-2026-900010'))).toEqual({
			id: '900010',
			slug: 'lamborghini-temerario-2026-900010',
			nome: 'Lamborghini Temerário V8 Bi-Turbo 2026 Roxo',
			foto: 'https://exemplo.test/900010.jpg',
		})
	})

	it('sem foto e sem cor: foto null e nome só com o título', () => {
		const c = carroGuardado(veiculo('900011', 'lamborghini-temerario-2026-900011', { photos: [], color: '' }))
		expect(c.foto).toBeNull()
		expect(c.nome).toBe('Lamborghini Temerário V8 Bi-Turbo 2026')
	})
})

describe('lerGuardados', () => {
	it('nada guardado, JSON quebrado ou formato errado viram lista vazia', () => {
		for (const texto of [null, undefined, '', '{', '{"a":1}', '"texto"', '42']) {
			expect(lerGuardados(texto)).toEqual([])
		}
	})

	it('lê a lista guardada', () => {
		expect(lerGuardados(JSON.stringify([A, B]))).toEqual([A, B])
	})

	it('tira item com slug fora do formato, id que não é número ou sem nome', () => {
		const ruins = [
			{ ...A, slug: '../admin' },
			{ ...A, slug: '<script>alert(1)</script>-1' },
			{ ...B, id: 'abc' },
			{ ...C, nome: '' },
			{ ...C, nome: 42 },
			null,
			'900005',
		]
		expect(lerGuardados(JSON.stringify([...ruins, D]))).toEqual([D])
	})

	it('foto só com https ou caminho do site; o resto vira null', () => {
		const lidos = lerGuardados(JSON.stringify([
			{ ...A, foto: 'javascript:alert(1)' },
			{ ...B, foto: '/placeholder.jpg' },
			{ ...C, foto: '//outro.site/x.jpg' },
		]))
		expect(lidos.map((c) => c.foto)).toEqual([null, '/placeholder.jpg', null])
	})

	it('sem repetidos pelo id e no máximo 3', () => {
		expect(lerGuardados(JSON.stringify([A, A, B, C, D])).map((c) => c.id)).toEqual(['900001', '900002', '900003'])
	})

	it('a chave do armazenamento é a da Attra', () => {
		expect(CHAVE_DA_COMPARACAO).toBe('attra:comparar')
	})
})

describe('alternarGuardado', () => {
	it('acrescenta o carro que falta', () => {
		expect(alternarGuardado([A], B)).toEqual({ lista: [A, B], cheia: false })
	})

	it('tira o carro que já está', () => {
		expect(alternarGuardado([A, B], { ...A })).toEqual({ lista: [B], cheia: false })
	})

	it('com 3 carros, o 4º não entra e nenhum é trocado', () => {
		const tres = [A, B, C]
		const r = alternarGuardado(tres, D)
		expect(r.cheia).toBe(true)
		expect(r.lista).toEqual(tres)
	})

	it('com 3 carros, desmarcar um deles funciona', () => {
		expect(alternarGuardado([A, B, C], B)).toEqual({ lista: [A, C], cheia: false })
	})
})

describe('semGuardado', () => {
	it('tira pelo id', () => {
		expect(semGuardado([A, B, C], '900002')).toEqual([A, C])
	})
})

describe('escolhaParaGuardar (tela da comparação)', () => {
	it('abrir /comparar vazio não apaga a escolha guardada', () => {
		expect(escolhaParaGuardar([], false)).toBeNull()
	})

	it('a comparação com carros é gravada', () => {
		expect(escolhaParaGuardar([A, B], false)).toEqual([A, B])
	})

	it('tirar o último carro na comparação também esvazia a barra', () => {
		expect(escolhaParaGuardar([], true)).toEqual([])
	})
})
