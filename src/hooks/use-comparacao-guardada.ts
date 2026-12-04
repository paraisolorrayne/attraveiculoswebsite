'use client'

/**
 * A escolha de carros para comparar, compartilhada entre as caixas dos cards
 * e a barra de /veiculos (ver `comparacao-guardada.ts`).
 *
 * Guarda no sessionStorage e avisa quem está ouvindo. Se o navegador barra o
 * armazenamento (aba anônima do Safari, dados do site bloqueados), a escolha
 * vale na memória enquanto a página está aberta. No servidor a lista é vazia:
 * a caixa nasce desmarcada e marca depois da hidratação.
 */

import { useSyncExternalStore } from 'react'
import { CHAVE_DA_COMPARACAO, lerGuardados, type CarroGuardado } from '@/lib/comparacao-guardada'

const VAZIA: CarroGuardado[] = []
const ouvintes = new Set<() => void>()

let memoria: string | null = null
let textoLido: string | null | undefined
let listaLida: CarroGuardado[] = VAZIA
let limite = false

function lerTexto(): string | null {
	try {
		return window.sessionStorage.getItem(CHAVE_DA_COMPARACAO) ?? memoria
	} catch {
		return memoria
	}
}

function avisar() {
	for (const ouvinte of ouvintes) ouvinte()
}

export function inscreverNaComparacao(ouvinte: () => void): () => void {
	ouvintes.add(ouvinte)
	return () => {
		ouvintes.delete(ouvinte)
	}
}

/** A mesma lista (mesma referência) enquanto o texto guardado não muda. */
export function lerComparacaoGuardada(): CarroGuardado[] {
	const texto = lerTexto()
	if (texto !== textoLido) {
		textoLido = texto
		listaLida = lerGuardados(texto)
	}
	return listaLida
}

export function lerAvisoDeLimite(): boolean {
	return limite
}

export function guardarComparacao(lista: CarroGuardado[]): void {
	const texto = JSON.stringify(lista)
	memoria = texto
	try {
		window.sessionStorage.setItem(CHAVE_DA_COMPARACAO, texto)
	} catch {
		// Armazenamento barrado: fica a memória.
	}
	limite = false
	avisar()
}

/** A pessoa tentou um 4º carro: a barra mostra o aviso até a escolha mudar. */
export function avisarLimite(): void {
	limite = true
	avisar()
}

export function useComparacaoGuardada(): CarroGuardado[] {
	return useSyncExternalStore(inscreverNaComparacao, lerComparacaoGuardada, () => VAZIA)
}

export function useAvisoDeLimite(): boolean {
	return useSyncExternalStore(inscreverNaComparacao, lerAvisoDeLimite, () => false)
}
