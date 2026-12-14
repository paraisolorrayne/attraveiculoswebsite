/**
 * O que a Attra REPROVA e o que confere antes de aceitar um veículo.
 *
 * Fonte única da página /criterios-de-selecao e da ferramenta
 * `criterios_da_attra` do servidor MCP. Saiu da página em 04/12/2026: um
 * assistente de IA que responde sobre procedência precisa repetir o mesmo
 * texto que a página publica, e não uma cópia que um dia diverge.
 *
 * Frase nova aqui é critério real informado pela Attra, nunca texto de efeito.
 */

/**
 * "cerca de 200 itens": o tamanho do laudo cautelar, para as frases do site. O
 * laudo tem "aproximadamente 200 itens" (Attra, 26/11/2026); a Lorrayne
 * confirmou "cerca de 200" em 07/12/2026. Nunca "200+" nem "mais de 200".
 */
export const ITENS_DO_LAUDO = 'cerca de 200 itens'

/**
 * Quem faz o quê na inspeção (Lorrayne, 11/12/2026): a Attra confere cada
 * carro, e uma empresa independente emite o laudo cautelar. Até então o site
 * dizia três coisas: "laudo de empresa independente" (home), "protocolo
 * proprietário da Attra" (Manual) e "não trabalhamos com uma contagem fechada
 * de itens" (FAQ de /criterios-de-selecao).
 */
export const QUEM_FAZ_A_INSPECAO = `A Attra confere cada carro antes de aceitá-lo no estoque, e uma empresa independente emite o laudo cautelar, de ${ITENS_DO_LAUDO}.`

/**
 * A procedência em uma frase, para o topo das páginas de marca. O relatório de
 * visibilidade de 11/12/2026 mostrou rivais com a promessa de perícia na
 * primeira tela, e a Attra ausente em "onde comprar Porsche com procedência".
 */
export const PROCEDENCIA_EM_UMA_FRASE = `Carro de leilão, com histórico suspeito, motor remapeado ou repintura total não entra no estoque da Attra. ${QUEM_FAZ_A_INSPECAO}`

export const REPROVA_DA_ATTRA = [
  {
    titulo: 'Veículo de leilão',
    porque:
      'Carro de leilão chega sem histórico confiável de uso e, com frequência, com dano estrutural reparado sem registro. A Attra não aceita, independentemente do estado aparente ou do preço.',
  },
  {
    titulo: 'Histórico com qualquer caráter suspeito',
    porque:
      'Documentação inconsistente, lacuna no histórico de proprietários, divergência entre o que o vendedor conta e o que os registros mostram. Na dúvida, o carro não entra: a dúvida não se resolve depois da venda.',
  },
  {
    titulo: 'Motor com remap ou preparação (stage)',
    porque:
      'Alteração eletrônica de potência muda a solicitação de motor, câmbio e embreagem sem que isso apareça na quilometragem. Anula garantia de fábrica e transfere ao comprador um desgaste que ele não tem como medir.',
  },
  {
    titulo: 'Repintura total',
    porque:
      'Pintura integral refeita esconde o histórico de reparo do veículo. Não há como distinguir retoque estético de correção de dano estrutural. Repintura de peça isolada é avaliada caso a caso; a total, não.',
  },
] as const

/** O que é conferido nos carros que passam pelo primeiro corte. */
export const VERIFICACAO_DA_ATTRA = [
  {
    titulo: 'Documentação: o primeiro filtro',
    itens: [
      'Conferência física e legal: chassi e motor contra os registros',
      'Gravame, débitos, multas e restrições',
      'Histórico de proprietários e coerência entre eles',
      'Registro de sinistro',
    ],
  },
  {
    titulo: 'Mecânica e funilaria íntegras',
    itens: [
      'Motor, câmbio e transmissão: fluidos, vazamentos e ruído anormal',
      'Freios, suspensão e direção',
      'Estrutura e pintura: originalidade dos painéis e sinais de reparo',
      'Eletrônica: módulos, sistemas de assistência e diagnóstico',
    ],
  },
] as const
