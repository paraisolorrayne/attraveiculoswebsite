/**
 * Como a Attra vende para quem está em outro estado: a fonte única dos fatos.
 *
 * Confirmados pela Lorrayne em 06/12/2026, respondendo às perguntas do handoff
 * de AEO (a Attra ser citada pelas IAs sem "Uberlândia" na pergunta). O guia
 * /comprar-a-distancia, o llms.txt e as páginas de entrega leem daqui. O que não
 * está aqui (valor do frete, prazo da transferência, custo do despachante) não
 * foi confirmado e não se escreve no site.
 *
 * O alcance por estado fica em entregas-attra.ts (lista da Cris, 24/11/2026).
 */

/** Nas palavras da Attra. Até 06/12/2026 uma página dizia "caminhão-cegonha". */
export const TRANSPORTE = 'caminhão fechado, segurado e próprio para o transporte de veículos'

/** O seguro cobre o carro durante o trajeto, e o trajeto é acompanhado em tempo real. */
export const TRANSPORTE_COM_SEGURO_E_RASTREIO = `${TRANSPORTE}, com rastreamento em tempo real`

export interface PrazoDaRegiao {
  regiao: string
  /** Em dias corridos: a Attra pediu para não escrever "dias úteis". */
  dias: string
}

/**
 * Prazos estimados de transporte, mantidos "por enquanto" (06/12/2026). Antes
 * diziam "dias úteis"; a Attra pediu só "dias".
 */
export const PRAZOS_DE_ENTREGA: readonly PrazoDaRegiao[] = [
  { regiao: 'Triângulo Mineiro e Belo Horizonte', dias: '1 a 3 dias' },
  { regiao: 'São Paulo e Rio de Janeiro', dias: '2 a 4 dias' },
  { regiao: 'demais capitais', dias: '3 a 7 dias' },
  { regiao: 'interior e regiões remotas', dias: '5 a 10 dias' },
]

/** "Triângulo Mineiro e Belo Horizonte: 1 a 3 dias. São Paulo e …" */
export function prazosPorExtenso(): string {
  return PRAZOS_DE_ENTREGA.map(p => `${p.regiao.charAt(0).toUpperCase()}${p.regiao.slice(1)}: ${p.dias}.`).join(' ')
}

/** Depende do que foi negociado; não há valor nem regra fixa. */
export const FRETE_CURTO = 'combinado na negociação de cada carro'
export const FRETE = `O frete é ${FRETE_CURTO}.`

export const FORMAS_DE_PAGAMENTO = ['Pix', 'TED', 'carta de crédito contemplada', 'financiamento'] as const

/** O sinal também depende da negociação: pode ser pedido ou não. */
export const SINAL = 'Conforme a negociação, pode haver sinal ou não.'

/**
 * Laudo cautelar: confirmado pela Lorrayne em 07/12/2026. Todo cliente que pede
 * recebe; se a Attra ainda não tem o laudo daquele carro, faz e envia.
 */
export const LAUDO_A_PEDIDO =
  'Quem pedir recebe o laudo cautelar do carro: se a Attra ainda não tiver o laudo, faz e envia.'

export const TRANSFERENCIA = 'A transferência para o estado do comprador é feita pelo despachante da Attra.'

export const TROCA_A_DISTANCIA =
  'O carro da troca é avaliado pelas fotos e pelos dados do veículo, e pode voltar no mesmo caminhão que leva o carro novo, conforme a negociação.'

/** "Pix, TED, carta de crédito contemplada e financiamento" */
export function formasDePagamentoPorExtenso(): string {
  const formas = [...FORMAS_DE_PAGAMENTO]
  const ultima = formas.pop()
  return `${formas.join(', ')} e ${ultima}`
}
