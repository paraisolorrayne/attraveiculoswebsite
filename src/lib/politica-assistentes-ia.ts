import { CELLPHONE_DISPLAY, EMAIL } from '@/lib/constants'

/**
 * Seção da política de privacidade sobre os assistentes de IA (servidor MCP em
 * /api/mcp, usado pelo plugin do ChatGPT e pelo conector do Muse). A OpenAI
 * recusa plugin cujo dado do usuário não está na política (diretriz 4.1:
 * categorias, finalidade, quem recebe, prazo e direitos). Texto da Attra,
 * 08/12/2026.
 *
 * Os 180 dias são os do log `mcp_requests` (método, ferramenta, cliente, sem
 * nome nem telefone), apagado pelo cron de cleanup-tracking. Os 12 meses são o
 * prazo que a Attra declarou para o pedido: o site não guarda o pedido (só o
 * repassa por e-mail, WhatsApp e Fykos).
 */
export const TITULO_ASSISTENTES_DE_IA = 'Assistentes de IA (ChatGPT, Meta AI e outros)'

export const TEXTO_ASSISTENTES_DE_IA =
  'Você pode consultar o estoque da Attra por um assistente de IA sem informar nenhum dado pessoal. ' +
  'Quando você pede, pelo assistente, que a Attra entre em contato, agende uma videochamada ou visita, ' +
  'ou cancele um agendamento, recebemos o seu nome, o seu WhatsApp, o seu e-mail (se você informar), ' +
  'o que você procura, a data e a modalidade desejadas e a sua cidade (se você informar). ' +
  'Usamos esses dados só para atender o pedido, e eles chegam à nossa equipe de vendas pelo e-mail, ' +
  'pelo WhatsApp da loja e pelo nosso sistema de atendimento. ' +
  'Os registros técnicos das chamadas, sem nome nem telefone, ficam 180 dias. ' +
  'Os dados do pedido ficam 12 meses. ' +
  `Para corrigir ou apagar os seus dados, fale com ${EMAIL} ou pelo WhatsApp ${CELLPHONE_DISPLAY}.`
