/**
 * Documentação pública do servidor MCP, servida em /api/mcp/docs.
 *
 * Gerada a partir de DEFINICOES (protocolo.ts), para nunca divergir das
 * ferramentas que o servidor de fato expõe. Cobre o que as diretrizes de
 * conector do Muse (5.4) pedem: instruções de conexão, entradas e saídas,
 * classificação leitura/escrita, dado sensível, efeitos colaterais, erros e
 * limites de taxa. Também é o material das submissões à OpenAI e à Meta.
 */

import { DEFINICOES, NOME_DO_SERVIDOR, VERSAO_DO_SERVIDOR, VERSOES_SUPORTADAS } from './protocolo'
import { CELLPHONE_DISPLAY, EMAIL, SITE_URL } from '@/lib/constants'

const EFEITOS: Record<string, string> = {
  buscar_veiculos: 'Nenhum. Só leitura do estoque.',
  detalhar_veiculo: 'Nenhum. Só leitura do anúncio.',
  criterios_da_attra: 'Nenhum. Só leitura de conteúdo publicado.',
  registrar_interesse:
    'Envia nome, telefone, e-mail (opcional) e o texto do pedido à equipe da Attra (e-mail, WhatsApp da loja e CRM). ' +
    'A equipe chama a pessoa no WhatsApp. Não reserva carro, não cobra nada.',
  agendar_contato:
    'Envia o pedido de agendamento (nome, telefone, modalidade, data desejada) à equipe da Attra pelos mesmos canais, ' +
    'com um protocolo. Não confirma horário: a confirmação é feita pela equipe, com a pessoa, pelo WhatsApp. Não cobra nada.',
  solicitar_cancelamento:
    'Envia à equipe da Attra o pedido de cancelamento (nome, telefone, protocolo ou data). A equipe confirma pelo WhatsApp.',
}

const SAIDAS: Record<string, string> = {
  buscar_veiculos: '`veiculos[]` (slug, nome, ano, km, preco_brl ou null, preco_texto, disponibilidade, url), `total_que_atende`, `estoque_total`, `catalogo`.',
  detalhar_veiculo: 'Ficha do veículo: os campos da busca e mais motor, potência, opcionais, descrição e até 10 fotos. Carro vendido sai do estoque: a ficha responde `isError` "não está no estoque atual".',
  criterios_da_attra: '`reprova[]`, `confere[]`, `antes_de_vender[]`, `entrega`, `loja` (endereço, horário, WhatsApp, mapa), `paginas`.',
  registrar_interesse: '`status`: `registrado` ou `ja_registrado` (mesmo pedido nos últimos 30 minutos, nada é reenviado).',
  agendar_contato: '`status`: `pedido_enviado` ou `pedido_ja_enviado`; `confirmado`: sempre `false`; `protocolo`; na visita, endereço e mapa.',
  solicitar_cancelamento: '`status`: `cancelamento_solicitado` ou `cancelamento_ja_solicitado`; `confirmado`: sempre `false`.',
}

function esquemaEmTabela(schema: Record<string, unknown>): string {
  const props = (schema.properties ?? {}) as Record<string, { type?: string; description?: string; enum?: string[] }>
  const obrigatorios = new Set((schema.required ?? []) as string[])
  const linhas = Object.entries(props).map(([campo, p]) => {
    const tipo = p.enum ? p.enum.map(e => `\`${e}\``).join(' \\| ') : p.type ?? ''
    return `| \`${campo}\` | ${tipo} | ${obrigatorios.has(campo) ? 'sim' : 'não'} | ${p.description ?? ''} |`
  })
  if (linhas.length === 0) return 'Sem parâmetros.'
  return ['| campo | tipo | obrigatório | descrição |', '|---|---|---|---|', ...linhas].join('\n')
}

export function gerarDocumentacao(): string {
  const ferramentas = DEFINICOES.map(d => {
    const classe = d.tipo === 'leitura' ? 'Leitura' : 'Escrita (dado pessoal: nome e telefone)'
    return [
      `### \`${d.name}\`: ${d.title}`,
      '',
      d.description,
      '',
      `- **Classificação:** ${classe}`,
      `- **Anotações MCP:** ${Object.entries(d.annotations).filter(([k]) => k !== 'title').map(([k, v]) => `${k}=${v}`).join(', ')}`,
      `- **Efeito colateral:** ${EFEITOS[d.name] ?? ''}`,
      `- **Saída:** ${SAIDAS[d.name] ?? ''}`,
      '',
      esquemaEmTabela(d.inputSchema),
    ].join('\n')
  }).join('\n\n')

  return `# Servidor MCP da Attra Veículos

Estoque real da Attra Veículos (seminovos premium, Uberlândia-MG, entrega em todo o Brasil) para assistentes de IA.

## Conexão

- **Endpoint:** \`${SITE_URL}/api/mcp\`
- **Transporte:** MCP Streamable HTTP. Só \`POST\`, com resposta \`application/json\` (sem fluxo SSE; \`GET\` responde 405).
- **Versões do protocolo:** ${VERSOES_SUPORTADAS.map(v => `\`${v}\``).join(', ')}.
- **Autenticação:** nenhuma. O servidor é público; não há conta, código por SMS ou e-mail, nem MFA.
- **Sessão:** o \`initialize\` devolve \`Mcp-Session-Id\`. Reenvie o cabeçalho nas chamadas seguintes (é por ele que o limite de taxa é contado por conexão).
- **Servidor:** \`${NOME_DO_SERVIDOR}\` ${VERSAO_DO_SERVIDOR}. Métodos: \`initialize\`, \`ping\`, \`tools/list\`, \`tools/call\`.

## Ferramentas

${ferramentas}

## Permissões e confirmação

- As três ferramentas de leitura não têm efeito e não pedem dado pessoal.
- \`registrar_interesse\`, \`agendar_contato\` e \`solicitar_cancelamento\` enviam nome e telefone da pessoa à Attra. Devem ser chamadas só quando a pessoa pediu e confirmou os dados mostrados.
- Nada é cobrado e nenhum carro é reservado por estas ferramentas.

## Estados e erros

- Erro de uso (campo inválido, slug inexistente, carro vendido, data fora do horário de atendimento): resposta com \`isError: true\` e a explicação em texto, para o assistente repassar ou corrigir.
- Falha de entrega do pedido: \`isError: true\` com o WhatsApp da loja (${CELLPHONE_DISPLAY}). O pedido só é dado como registrado quando ao menos um canal da loja recebeu.
- Estoque fora do ar: \`isError: true\`; o servidor não devolve lista vazia como se não houvesse carros.
- Ferramenta desconhecida: erro JSON-RPC \`-32602\`. Método desconhecido: \`-32601\`. JSON inválido: \`-32700\`.

## Limites de taxa

- Por conexão (IP + \`Mcp-Session-Id\`): 60 leituras por minuto e 5 pedidos por hora. Conta para o cliente que reenvia o cabeçalho, como manda o protocolo.
- Teto por IP, que vale sempre: 300 leituras por minuto e 60 pedidos por hora.
- Mesmo pedido (telefone + ferramenta + carro + texto, ou + modalidade e data no agendamento) em 30 minutos não é reenviado; a repetição devolve o mesmo protocolo.
- Acima do limite, a resposta é \`isError: true\` com a orientação.

## Dados

- O servidor não guarda nome, telefone nem argumentos das chamadas. Registra só método, ferramenta, cliente declarado, quantidade de resultados, sucesso, código do erro e duração, por 180 dias, para medir o uso do canal.
- Os dados de um pedido seguem para a equipe da Attra pelos canais de atendimento da loja.
- Política de privacidade: ${SITE_URL}/politica-privacidade · Termos de uso: ${SITE_URL}/termos-uso

## Contato

Attra Veículos: ${EMAIL} · WhatsApp ${CELLPHONE_DISPLAY} · ${SITE_URL}
`
}
