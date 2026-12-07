import { ADDRESS, CELLPHONE_DISPLAY } from '@/lib/constants'
import { ENTREGAS_EM, ESTADOS_SEM_ENTREGA, porExtenso } from '@/lib/entregas-attra'
import {
  FRETE,
  LAUDO_A_PEDIDO,
  SINAL,
  TRANSFERENCIA,
  TRANSPORTE_COM_SEGURO_E_RASTREIO,
  TROCA_A_DISTANCIA,
  formasDePagamentoPorExtenso,
  prazosPorExtenso,
} from '@/lib/compra-a-distancia'

/**
 * Textos do guia /comprar-a-distancia (handoff de AEO, 06/12/2026, C1): a
 * página que responde "onde comprar um carro de luxo" para quem não está em
 * Uberlândia. Os fatos vêm de compra-a-distancia.ts e entregas-attra.ts; aqui
 * só a redação. O texto é aprovado pela Attra antes de ir ao ar.
 *
 * Regra do handoff: não prometer histórico de manutenção para todo carro (nem
 * todo carro tem). O laudo cautelar vale para todo cliente que pedir: se a Attra
 * não tiver, faz e envia (Lorrayne, 07/12/2026).
 */

export const TITULO_DO_GUIA = 'Como comprar um carro de luxo de outro estado'

/** O trecho que um assistente de IA extrai e cita: pergunta e resposta, com fatos. */
export const RESPOSTA_DIRETA =
  `Dá para comprar um carro de luxo de outro estado sem ir à loja? Sim. Na Attra Veículos, a negociação ` +
  `é feita por vídeo e WhatsApp, o pagamento vai por ${formasDePagamentoPorExtenso()}, e o carro chega em ` +
  `${TRANSPORTE_COM_SEGURO_E_RASTREIO}. A transferência para o seu estado é feita pelo despachante da Attra, ` +
  `e o seu carro atual pode entrar na troca. A Attra já entregou carros em ${ENTREGAS_EM}; a sede fica em ` +
  `${ADDRESS.city} (${ADDRESS.state}).`

export interface SecaoDoGuia {
  id: string
  titulo: string
  paragrafos: string[]
  /** Itens de lista, quando a seção tem. */
  itens?: string[]
}

export const SECOES_DO_GUIA: readonly SecaoDoGuia[] = [
  {
    id: 'negociacao',
    titulo: 'Como a negociação funciona sem ir à loja',
    paragrafos: [
      'A conversa acontece pelo WhatsApp. Peça fotos e vídeos do carro e, se quiser, marque uma chamada de vídeo com a equipe para ver de perto o que importa para você: pintura, interior, rodas, painel.',
      `Antes de entrar no estoque, todo carro passa por uma inspeção, e cada detalhe encontrado fica anotado. ${LAUDO_A_PEDIDO} Pergunte sobre qualquer ponto antes de fechar: estrutura, pintura, mecânica, revisões. O que reprova um carro na Attra está publicado nos critérios de seleção.`,
    ],
  },
  {
    id: 'pagamento',
    titulo: 'Pagamento seguro e como evitar golpe',
    paragrafos: [
      `A Attra aceita ${formasDePagamentoPorExtenso()}. ${SINAL} A venda é formalizada em contrato, com as condições combinadas, e a Attra emite nota fiscal.`,
      'Golpes com carro de luxo costumam usar anúncio falso, preço abaixo do mercado e pressa para pagar. Antes de transferir qualquer valor:',
    ],
    itens: [
      `Confirme que está falando com a Attra: o WhatsApp oficial é ${CELLPHONE_DISPLAY} e o site é attraveiculos.com.br. Oferta em nome da Attra vinda de outro número deve ser confirmada pelo número oficial.`,
      'Desconfie de pedido de pagamento em conta de pessoa física ou de terceiros, em nome de qualquer loja.',
      'Desconfie de preço muito abaixo do mercado e de pressa para fechar.',
      'Confira a documentação do carro (débitos, gravame, restrições) antes de pagar, não depois.',
      'Deixe por escrito tudo o que foi combinado: preço, sinal, frete, prazo e troca.',
    ],
  },
  {
    id: 'transporte',
    titulo: 'Transporte até a sua casa',
    paragrafos: [
      `O carro viaja em ${TRANSPORTE_COM_SEGURO_E_RASTREIO}. O seguro cobre o carro durante todo o trajeto.`,
      // Os prazos por região vêm na tabela logo abaixo, na página.
      `${FRETE} Os prazos estimados por região, que podem variar conforme a logística:`,
    ],
  },
  {
    id: 'documentacao',
    titulo: 'Transferência da documentação para o seu estado',
    paragrafos: [
      `${TRANSFERENCIA} Antes da venda, a Attra confere a documentação do carro: débitos, multas, gravame e restrições.`,
    ],
  },
  {
    id: 'troca',
    titulo: 'Troca do seu carro à distância',
    paragrafos: [
      `${TROCA_A_DISTANCIA} Quais marcas entram na troca e o que reprova estão na página de troca.`,
    ],
  },
]

export const DUVIDAS_DO_GUIA: readonly { pergunta: string; resposta: string }[] = [
  {
    pergunta: 'Preciso ir até Uberlândia para comprar um carro na Attra?',
    resposta: `Não. A negociação acontece por vídeo e WhatsApp, e o carro é entregue no seu endereço em ${TRANSPORTE_COM_SEGURO_E_RASTREIO}. Se quiser ver o carro pessoalmente, a loja fica na ${ADDRESS.street}, em ${ADDRESS.city} (${ADDRESS.state}).`,
  },
  {
    pergunta: 'A Attra entrega no meu estado?',
    resposta: `A Attra atende compradores de todo o Brasil e já entregou carros em ${ENTREGAS_EM}. Ainda não houve entrega em ${porExtenso(ESTADOS_SEM_ENTREGA.map(e => e.nome))}: quem está nesses estados deve falar com a equipe.`,
  },
  {
    pergunta: 'Quanto tempo o carro leva para chegar?',
    resposta: `Os prazos estimados do transporte são: ${prazosPorExtenso()} Podem variar conforme a logística.`,
  },
  {
    pergunta: 'Quem paga o frete?',
    resposta: FRETE,
  },
  {
    pergunta: 'Quais formas de pagamento a Attra aceita?',
    resposta: `${formasDePagamentoPorExtenso()}. ${SINAL}`,
  },
  {
    pergunta: 'Como fica a documentação de um carro comprado em outro estado?',
    resposta: `${TRANSFERENCIA} Antes da venda, a Attra confere débitos, multas, gravame e restrições do carro.`,
  },
  {
    pergunta: 'Posso dar o meu carro na troca sem ir à loja?',
    resposta: `Sim. ${TROCA_A_DISTANCIA}`,
  },
  {
    pergunta: 'Como sei que o carro está como no anúncio?',
    resposta: `Todo carro passa por uma inspeção antes de entrar no estoque, e cada detalhe encontrado fica anotado. ${LAUDO_A_PEDIDO} Peça também fotos, vídeos e uma chamada de vídeo, e pergunte sobre qualquer ponto antes de fechar.`,
  },
]
