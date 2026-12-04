import { afterEach, describe, it, expect, vi } from 'vitest'
import {
	avisarLimite,
	guardarComparacao,
	inscreverNaComparacao,
	lerAvisoDeLimite,
	lerComparacaoGuardada,
} from '../use-comparacao-guardada'
import type { CarroGuardado } from '@/lib/comparacao-guardada'

// Carros de ficção (o repositório é público).
const A: CarroGuardado = { id: '900001', slug: 'marca-modelo-2024-900001', nome: 'Carro A', foto: null }
const B: CarroGuardado = { id: '900002', slug: 'marca-modelo-2024-900002', nome: 'Carro B', foto: null }

function armazenamento() {
	const dados = new Map<string, string>()
	return {
		dados,
		getItem: (k: string) => dados.get(k) ?? null,
		setItem: (k: string, v: string) => void dados.set(k, v),
		removeItem: (k: string) => void dados.delete(k),
	}
}

afterEach(() => {
	guardarComparacao([])
	vi.unstubAllGlobals()
})

describe('escolha guardada para comparar', () => {
	it('grava no sessionStorage, em attra:comparar, e lê de volta', () => {
		const sessionStorage = armazenamento()
		vi.stubGlobal('window', { sessionStorage })
		guardarComparacao([A, B])
		expect(JSON.parse(sessionStorage.dados.get('attra:comparar') ?? 'null')).toEqual([A, B])
		expect(lerComparacaoGuardada()).toEqual([A, B])
	})

	it('a leitura repete a mesma lista enquanto nada muda', () => {
		vi.stubGlobal('window', { sessionStorage: armazenamento() })
		guardarComparacao([A])
		expect(lerComparacaoGuardada()).toBe(lerComparacaoGuardada())
	})

	it('avisa quem se inscreveu quando a escolha muda e quando o limite é atingido', () => {
		vi.stubGlobal('window', { sessionStorage: armazenamento() })
		const ouvinte = vi.fn()
		const sair = inscreverNaComparacao(ouvinte)
		guardarComparacao([A])
		avisarLimite()
		sair()
		guardarComparacao([B])
		expect(ouvinte).toHaveBeenCalledTimes(2)
	})

	it('o aviso de limite liga com avisarLimite e desliga quando a escolha muda', () => {
		vi.stubGlobal('window', { sessionStorage: armazenamento() })
		avisarLimite()
		expect(lerAvisoDeLimite()).toBe(true)
		guardarComparacao([A])
		expect(lerAvisoDeLimite()).toBe(false)
	})

	it('com o armazenamento barrado (aba anônima, dados bloqueados), a escolha vale na memória', () => {
		const barrado = () => { throw new Error('SecurityError') }
		vi.stubGlobal('window', { sessionStorage: { getItem: barrado, setItem: barrado, removeItem: barrado } })
		guardarComparacao([A, B])
		expect(lerComparacaoGuardada()).toEqual([A, B])
	})

	it('lixo no armazenamento sai limpo', () => {
		const sessionStorage = armazenamento()
		sessionStorage.dados.set('attra:comparar', '[{"id":"x"}, 1, "{"]')
		vi.stubGlobal('window', { sessionStorage })
		expect(lerComparacaoGuardada()).toEqual([])
	})
})
