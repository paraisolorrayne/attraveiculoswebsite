import { describe, expect, it } from 'vitest'
import { aberturaDoLlmsTxt } from '../llms-abertura'
import { formasDePagamentoPorExtenso, prazosPorExtenso } from '@/lib/compra-a-distancia'

/**
 * Handoff de AEO (06/12/2026), T3, critério de aceite: "as primeiras 15 linhas
 * do /llms.txt falam de entrega nacional, e Uberlândia aparece como sede".
 */
describe('abertura do llms.txt', () => {
  const texto = aberturaDoLlmsTxt('https://attraveiculos.com.br')
  const primeiras15 = texto.split('\n').slice(0, 15).join('\n')

  it('as primeiras 15 linhas falam de entrega nacional', () => {
    expect(primeiras15).toContain('vende para todo o Brasil')
    expect(primeiras15).toContain('## Comprar de outro estado')
    expect(primeiras15).toContain('20 estados e no Distrito Federal')
    expect(primeiras15).toMatch(/Transporte: caminhão fechado, segurado e próprio para o transporte de veículos/)
    expect(primeiras15).toMatch(/Prazo estimado do transporte: .*São Paulo e Rio de Janeiro, 2 a 4 dias/)
    expect(primeiras15).toContain('Pagamento: Pix, TED, carta de crédito contemplada e financiamento')
    expect(primeiras15).toContain('despachante da Attra')
  })

  it('Uberlândia aparece como sede, não como abertura', () => {
    const [titulo, , resumo] = texto.split('\n')
    expect(titulo).toBe('# Attra Veículos')
    expect(resumo.startsWith('> Loja de carros premium')).toBe(true)
    expect(resumo).toMatch(/Sede em Uberlândia \(MG\)\.$/)
    expect(resumo.indexOf('Uberlândia')).toBeGreaterThan(resumo.indexOf('todo o Brasil'))
  })

  it('linka o guia de compra à distância, a jornada e os critérios', () => {
    expect(primeiras15).toContain('https://attraveiculos.com.br/comprar-a-distancia')
    expect(primeiras15).toContain('https://attraveiculos.com.br/jornada')
    expect(primeiras15).toContain('https://attraveiculos.com.br/criterios-de-selecao')
  })

  it('não promete o que a Attra não confirmou', () => {
    expect(texto).not.toMatch(/dias úteis/)
    expect(texto).not.toMatch(/27 estados|todos os estados/)
    expect(texto).not.toMatch(/cegonha/)
    expect(texto).not.toMatch(/frete grátis|frete incluso/i)
    expect(texto).not.toMatch(/—| – /)
  })
})

describe('fatos da compra à distância', () => {
  it('prazos em dias, sem "úteis"', () => {
    expect(prazosPorExtenso()).toBe(
      'Triângulo Mineiro e Belo Horizonte: 1 a 3 dias. São Paulo e Rio de Janeiro: 2 a 4 dias. Demais capitais: 3 a 7 dias. Interior e regiões remotas: 5 a 10 dias.',
    )
  })

  it('formas de pagamento por extenso', () => {
    expect(formasDePagamentoPorExtenso()).toBe('Pix, TED, carta de crédito contemplada e financiamento')
  })
})
