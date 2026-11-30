/**
 * Os três pedidos do formulário da home (melhorias de 27/11/2026: "criar um
 * formulário que separe três pedidos: encontrar um carro no Brasil, cotar uma
 * importação ou vender e consignar").
 *
 * Cada pedido chega à loja com assunto e mensagem próprios. O e-mail e o aviso
 * no WhatsApp da loja mostram o tipo (formType → tipo de notificação em
 * /api/contact), e a Fykos recebe a mensagem como a primeira fala do cliente.
 *
 * Os textos só dizem o que o site já afirma em outras páginas: busca em rede
 * nacional, também fora do estoque (seleção da home e /veiculos); importação
 * sob encomenda (/comprar e /importacao-de-veiculos-de-luxo); compra e
 * consignação (/compramos-seu-carro e /servicos/consignado).
 */

export type TipoDePedido = 'encontrar' | 'importar' | 'vender'

export interface OpcaoDoPedido {
  value: string
  label: string
}

export interface ConfigDoPedido {
  titulo: string
  descricao: string
  /** formType de /api/contact. */
  formType: string
  assunto: string
  rotuloCarro: string
  exemploCarro: string
  erroCarro: string
  rotuloOpcao: string
  opcoes: OpcaoDoPedido[]
  botao: string
  /** Texto do "Falar agora pelo WhatsApp" deste pedido. */
  mensagemWhatsApp: string
  saibaMais?: { href: string; rotulo: string }
}

// Da maior para a menor: quem procura um carro de R$ 2 milhões vê a faixa
// dele primeiro. Nenhuma vem marcada (ver o placeholder do Select).
export const FAIXAS_DE_VALOR: OpcaoDoPedido[] = [
  { value: 'acima-2m', label: 'Acima de R$ 2 milhões' },
  { value: '1m-2m', label: 'R$ 1 a 2 milhões' },
  { value: '500k-1m', label: 'R$ 500 mil a 1 milhão' },
  { value: '300-500k', label: 'R$ 300 a 500 mil' },
  { value: 'ate-300k', label: 'Até R$ 300 mil' },
  { value: 'indefinida', label: 'Prefiro conversar' },
]

export const TIPOS_DE_PEDIDO: TipoDePedido[] = ['encontrar', 'importar', 'vender']

export const PEDIDOS: Record<TipoDePedido, ConfigDoPedido> = {
  encontrar: {
    titulo: 'Encontrar um carro no Brasil',
    descricao: 'A Attra procura o carro que você quer em todo o país, também fora do estoque.',
    formType: 'pedido_encontrar',
    assunto: 'Pedido pelo site: encontrar um carro no Brasil',
    rotuloCarro: 'Carro que você procura',
    exemploCarro: 'Ex.: Porsche 911, Range Rover…',
    erroCarro: 'Conte qual carro você procura',
    rotuloOpcao: 'Faixa de valor',
    opcoes: FAIXAS_DE_VALOR,
    botao: 'Pedir a busca',
    mensagemWhatsApp: 'Olá, Attra. Quero ajuda para encontrar um carro.',
  },
  importar: {
    titulo: 'Cotar uma importação',
    descricao: 'Importação sob encomenda: você diz o carro e a Attra faz a cotação.',
    formType: 'pedido_importacao',
    assunto: 'Pedido pelo site: cotar uma importação',
    rotuloCarro: 'Carro que você quer importar',
    exemploCarro: 'Ex.: Ferrari 296 GTB 2025',
    erroCarro: 'Conte qual carro você quer importar',
    rotuloOpcao: 'Faixa de valor',
    opcoes: FAIXAS_DE_VALOR,
    botao: 'Pedir a cotação',
    mensagemWhatsApp: 'Olá, Attra. Quero cotar a importação de um carro.',
    saibaMais: { href: '/importacao-de-veiculos-de-luxo', rotulo: 'Como funciona a importação' },
  },
  vender: {
    titulo: 'Vender ou consignar meu carro',
    descricao: 'A Attra avalia o seu carro para comprar ou para vender em consignação.',
    formType: 'pedido_vender',
    assunto: 'Pedido pelo site: vender ou consignar',
    rotuloCarro: 'Seu carro',
    exemploCarro: 'Marca, modelo e ano',
    erroCarro: 'Conte qual é o seu carro',
    rotuloOpcao: 'O que você prefere',
    opcoes: [
      { value: 'vender', label: 'Vender para a Attra' },
      { value: 'consignar', label: 'Deixar em consignação' },
      { value: 'entender', label: 'Quero entender as duas opções' },
    ],
    botao: 'Pedir a avaliação',
    mensagemWhatsApp: 'Olá, Attra. Quero vender ou consignar meu carro.',
    saibaMais: { href: '/servicos/consignado', rotulo: 'Como funciona a consignação' },
  },
}

export interface DadosDoPedido {
  name: string
  phone: string
  carro: string
  opcao: string
}

function rotuloDaOpcao(tipo: TipoDePedido, valor: string): string {
  return PEDIDOS[tipo].opcoes.find((opcao) => opcao.value === valor)?.label ?? valor
}

/** A primeira fala do cliente, como chega ao vendedor. */
export function mensagemDoPedido(tipo: TipoDePedido, dados: Pick<DadosDoPedido, 'carro' | 'opcao'>): string {
  const carro = dados.carro.trim()
  const opcao = rotuloDaOpcao(tipo, dados.opcao)
  switch (tipo) {
    case 'encontrar':
      return `Quero encontrar um carro no Brasil. Carro: ${carro}. Faixa de valor: ${opcao}.`
    case 'importar':
      return `Quero cotar uma importação. Carro: ${carro}. Faixa de valor: ${opcao}.`
    case 'vender':
      return `Quero vender ou consignar meu carro. Carro: ${carro}. Prefiro: ${opcao}.`
  }
}

/** O corpo do POST para /api/contact. */
export function corpoDoPedido(
  tipo: TipoDePedido,
  dados: DadosDoPedido,
  contexto: { traffic?: unknown; sessionId?: string | null },
) {
  const config = PEDIDOS[tipo]
  return {
    name: dados.name.trim(),
    phone: dados.phone.trim(),
    // No "vender", o carro é o do cliente; a mensagem deixa isso claro.
    model: dados.carro.trim(),
    ...(tipo === 'vender' ? {} : { budgetMax: rotuloDaOpcao(tipo, dados.opcao) }),
    subject: config.assunto,
    message: mensagemDoPedido(tipo, dados),
    formType: config.formType,
    sourcePage: '/',
    traffic: contexto.traffic,
    sessionId: contexto.sessionId ?? undefined,
  }
}
