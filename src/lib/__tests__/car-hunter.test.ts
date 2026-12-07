import { describe, it, expect } from 'vitest'
import { alvoDoCarHunter, enderecoDoCarHunter, mensagemDoCarHunter } from '@/lib/car-hunter'

describe('Car Hunter (handoff de 20/11/2026, v2, tarefa 3)', () => {
	it('mensagem fixa com o carro, que o agente do WhatsApp lê', () => {
		expect(mensagemDoCarHunter('Audi R8')).toBe('Car Hunter: procuro Audi R8')
	})

	it('sem carro, a mensagem fica aberta para a pessoa completar', () => {
		expect(mensagemDoCarHunter('')).toBe('Car Hunter: procuro ')
		expect(mensagemDoCarHunter(undefined)).toBe('Car Hunter: procuro ')
	})

	it('o link da página de modelo leva o carro', () => {
		expect(enderecoDoCarHunter({ marca: 'Audi', modelo: 'R8' })).toBe('/solicitar-veiculo?marca=Audi&modelo=R8')
		expect(enderecoDoCarHunter({ marca: 'Land Rover' })).toBe('/solicitar-veiculo?marca=Land+Rover')
		expect(enderecoDoCarHunter()).toBe('/solicitar-veiculo')
	})

	it('a página lê o carro da URL: de /comprar/audi/r8 chega "Audi R8"', () => {
		const { alvo } = alvoDoCarHunter({ marca: 'Audi', modelo: 'R8' })
		expect(alvo).toBe('Audi R8')
		expect(mensagemDoCarHunter(alvo)).toBe('Car Hunter: procuro Audi R8')
	})

	it('marca em slug (links antigos das páginas de marca) vira o nome de exibição', () => {
		expect(alvoDoCarHunter({ marca: 'land-rover' }).alvo).toBe('Land Rover')
		expect(alvoDoCarHunter(new URLSearchParams('marca=mercedes&modelo=G%2063%20AMG')).alvo).toBe('Mercedes-Benz G 63 AMG')
	})

	it('texto da URL vira uma linha curta, sem caractere invisível', () => {
		const { modelo } = alvoDoCarHunter({ modelo: 'R8\n\u200d\u200cV10 ' + 'x'.repeat(200) })
		expect(modelo).not.toMatch(/[\n\u200c\u200d]/)
		expect(modelo.length).toBeLessThanOrEqual(60)
		expect(modelo.startsWith('R8 V10')).toBe(true)
	})
})
