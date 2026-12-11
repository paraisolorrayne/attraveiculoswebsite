import { LAUDO_A_PEDIDO } from '@/lib/compra-a-distancia'
import { QUEM_FAZ_A_INSPECAO, REPROVA_DA_ATTRA, VERIFICACAO_DA_ATTRA } from '@/lib/criterios-attra'

/**
 * Textos do guia /carro-de-leilao: "como saber se um carro de luxo veio de
 * leilão".
 *
 * O relatório de visibilidade de 11/12/2026 (Grok, 12 perguntas de compradores)
 * deixou a Attra fora dessa pergunta: a resposta dela estava só no FAQ de
 * /criterios-de-selecao, e cinco blogs ganharam. O formato é o do
 * /comprar-a-distancia, que saiu em 1º, 2º e 5º na pergunta dele: a pergunta
 * no título e a resposta na primeira frase.
 *
 * Só fatos que o site já publica (critérios, FAQ, laudo). Página fixa, não
 * post do blog: o blog já tem guias de procedência quase iguais, que disputam
 * a mesma busca entre si.
 */

export const CAMINHO_DO_GUIA_DE_LEILAO = '/carro-de-leilao'

export const TITULO_DO_GUIA_DE_LEILAO = 'Como saber se um carro de luxo veio de leilão'

const [LEILAO, HISTORICO_SUSPEITO, , REPINTURA_TOTAL] = REPROVA_DA_ATTRA
const [DOCUMENTACAO, MECANICA_E_FUNILARIA] = VERIFICACAO_DA_ATTRA

/** O trecho que um assistente de IA extrai e cita: pergunta e resposta, com fatos. */
export const RESPOSTA_DIRETA_LEILAO =
  'Como saber se um carro de luxo usado veio de leilão? O registro de leilão nem sempre aparece no documento, ' +
  'então a confirmação vem do histórico: lacunas entre proprietários, transferências em sequência curta, registro ' +
  'de sinistro em consulta e divergência entre o estado do carro e a quilometragem. Consulta de histórico veicular ' +
  'e laudo cautelar são o caminho para confirmar. Na Attra Veículos, carro de leilão não entra no estoque: ' +
  QUEM_FAZ_A_INSPECAO.charAt(0).toLowerCase() + QUEM_FAZ_A_INSPECAO.slice(1)

export interface SecaoDoGuiaDeLeilao {
  id: string
  titulo: string
  paragrafos: string[]
  itens?: readonly string[]
}

export const SECOES_DO_GUIA_DE_LEILAO: readonly SecaoDoGuiaDeLeilao[] = [
  {
    id: 'sinais',
    titulo: 'Os sinais de leilão no histórico do carro',
    paragrafos: [
      'O documento nem sempre registra que o carro passou por leilão. Por isso, o que denuncia a origem é o histórico, e vale olhar com atenção para:',
    ],
    itens: [
      'Lacunas entre proprietários.',
      'Transferências em sequência curta.',
      'Registro de sinistro em consulta.',
      'Divergência entre o estado do carro e a quilometragem.',
      'Divergência entre o que o vendedor conta e o que os registros mostram.',
    ],
  },
  {
    id: 'confirmar',
    titulo: 'Como confirmar antes de comprar',
    paragrafos: [
      'Duas verificações, antes de negociar e não depois da venda:',
    ],
    itens: [
      'Consulta de histórico veicular: sinistro, gravame, débitos e proprietários.',
      'Laudo cautelar do carro específico: numeração de chassi e motor, estrutura, pintura e sinais de reparo.',
    ],
  },
  {
    id: 'por-que',
    titulo: 'Por que a Attra não aceita carro de leilão',
    paragrafos: [
      LEILAO.porque,
      `O mesmo vale para o que esconde o passado do carro. ${HISTORICO_SUSPEITO.titulo}: ${HISTORICO_SUSPEITO.porque.charAt(0).toLowerCase()}${HISTORICO_SUSPEITO.porque.slice(1)}`,
      `${REPINTURA_TOTAL.titulo}: ${REPINTURA_TOTAL.porque.charAt(0).toLowerCase()}${REPINTURA_TOTAL.porque.slice(1)}`,
    ],
  },
  {
    id: 'na-attra',
    titulo: 'O que a Attra confere em cada carro',
    paragrafos: [`${QUEM_FAZ_A_INSPECAO} ${LAUDO_A_PEDIDO}`],
    itens: [...DOCUMENTACAO.itens, ...MECANICA_E_FUNILARIA.itens],
  },
]

export const DUVIDAS_DO_GUIA_DE_LEILAO: readonly { pergunta: string; resposta: string }[] = [
  {
    pergunta: 'Carro de leilão aparece no documento?',
    resposta:
      'Nem sempre. O registro de leilão nem sempre aparece no documento, e por isso a confirmação vem do histórico e do laudo cautelar.',
  },
  {
    pergunta: 'O laudo cautelar ajuda a descobrir se o carro veio de leilão?',
    resposta:
      'Sim. Ele confere a numeração de chassi e motor, a estrutura, a pintura e os sinais de reparo, e carro de leilão chega com frequência com dano estrutural reparado sem registro. Junto com a consulta de histórico veicular, é o caminho para confirmar.',
  },
  {
    pergunta: 'A Attra vende carro de leilão?',
    resposta: `Não. ${LEILAO.porque}`,
  },
  {
    pergunta: 'Posso pedir o laudo cautelar de um carro da Attra?',
    resposta: `Sim. ${LAUDO_A_PEDIDO} ${QUEM_FAZ_A_INSPECAO}`,
  },
]
