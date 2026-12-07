import { describe, expect, it } from 'vitest'
import { DUVIDAS_DO_GUIA, RESPOSTA_DIRETA, SECOES_DO_GUIA } from '../guia-a-distancia'
import { LAUDO_A_PEDIDO } from '@/lib/compra-a-distancia'

/**
 * Guia /comprar-a-distancia (handoff de AEO, 06/12/2026, C1): as seções do
 * handoff, perguntas frequentes para o FAQPage e as regras de texto.
 */
const todoTexto = [
  RESPOSTA_DIRETA,
  ...SECOES_DO_GUIA.flatMap(s => [s.titulo, ...s.paragrafos, ...(s.itens ?? [])]),
  ...DUVIDAS_DO_GUIA.flatMap(d => [d.pergunta, d.resposta]),
].join('\n')

describe('guia da compra à distância', () => {
  it('tem as cinco seções do handoff, na ordem', () => {
    expect(SECOES_DO_GUIA.map(s => s.id)).toEqual(['negociacao', 'pagamento', 'transporte', 'documentacao', 'troca'])
  })

  it('a resposta direta abre com a pergunta e traz os fatos, com Uberlândia como sede', () => {
    expect(RESPOSTA_DIRETA).toMatch(/^Dá para comprar um carro de luxo de outro estado sem ir à loja\? Sim\./)
    expect(RESPOSTA_DIRETA).toContain('20 estados e no Distrito Federal')
    expect(RESPOSTA_DIRETA).toContain('despachante da Attra')
    expect(RESPOSTA_DIRETA).toMatch(/a sede fica em Uberlândia \(MG\)\.$/)
  })

  it('perguntas frequentes suficientes para o FAQPage, sem repetir', () => {
    expect(DUVIDAS_DO_GUIA.length).toBeGreaterThanOrEqual(6)
    expect(new Set(DUVIDAS_DO_GUIA.map(d => d.pergunta)).size).toBe(DUVIDAS_DO_GUIA.length)
    for (const d of DUVIDAS_DO_GUIA) expect(d.pergunta.endsWith('?')).toBe(true)
  })

  it('não promete histórico de manutenção para todo carro; laudo cautelar a quem pedir', () => {
    expect(todoTexto).not.toMatch(/histórico de manutenção completo|todo carro tem/i)
    expect(todoTexto).toContain('cada detalhe encontrado fica anotado')
    // Lorrayne, 07/12/2026: quem pede recebe o laudo; se a Attra não tiver, faz e envia.
    expect(todoTexto).toContain(LAUDO_A_PEDIDO)
    expect(todoTexto.match(/laudo cautelar/g)?.length).toBe(2)
  })

  it('só os fatos confirmados: sem "dias úteis", "27 estados", cegonha nem frete grátis', () => {
    expect(todoTexto).not.toMatch(/dias úteis|27 estados|todos os estados|cegonha|frete grátis|frete incluso/i)
    expect(todoTexto).toContain('O frete é combinado na negociação de cada carro.')
    expect(todoTexto).toContain('Pix, TED, carta de crédito contemplada e financiamento')
  })

  it('sem travessão', () => {
    expect(todoTexto).not.toMatch(/—| – /)
  })
})
