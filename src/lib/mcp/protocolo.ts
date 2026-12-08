/**
 * Protocolo MCP (JSON-RPC 2.0 sobre Streamable HTTP, só POST com resposta
 * JSON). Traduz e delega para `ferramentas.ts`; não sabe nada de estoque.
 *
 * Sem SDK, como a prova de conceito de 16/08 que o claude.ai conectou em 21/11:
 * o servidor só precisa de `initialize`, `ping`, `tools/list` e `tools/call`,
 * e manter isso à mão evita amarrar a rota a uma biblioteca que muda de versão
 * mais rápido que o protocolo.
 *
 * Sessão sem estado: o `Mcp-Session-Id` devolvido no `initialize` carrega o
 * slug do cliente declarado (`<uuid>.<cliente>`). As chamadas seguintes trazem
 * o cabeçalho de volta e é dele que sai a UTM, sem tabela de sessão no servidor.
 */

import {
  ErroDeFerramenta,
  MODALIDADES,
  PERIODOS_DE_VISITA,
  PRAZOS_DE_COMPRA,
  slugDoCliente,
  type ContextoDaChamada,
  type Ferramentas,
  type NomeDaFerramenta,
} from './ferramentas'
import { CELLPHONE_DISPLAY } from '@/lib/constants'

// 2024-11-05 fica de fora: o transporte daquela versão é HTTP+SSE, não o Streamable HTTP.
export const VERSOES_SUPORTADAS = ['2025-06-18', '2025-03-26'] as const
export const VERSAO_PADRAO = '2025-06-18'
export const NOME_DO_SERVIDOR = 'attra-estoque'
export const VERSAO_DO_SERVIDOR = '1.0.0'

export type TipoDeFerramenta = 'leitura' | 'escrita'

interface DefinicaoDeFerramenta {
  name: NomeDaFerramenta
  title: string
  description: string
  inputSchema: Record<string, unknown>
  annotations: Record<string, unknown>
  tipo: TipoDeFerramenta
}

/**
 * Anotações pelas regras de plugins da OpenAI (diretriz 6.3, conferida em
 * 07/12/2026); o portal importa estes valores no scan e recusa o que não bate
 * com o comportamento.
 *
 * Leitura: só consulta o estoque e os critérios da própria Attra, um catálogo
 * fechado. readOnlyHint, sem efeito destrutivo, openWorldHint false ("bounded
 * ... catalog").
 *
 * Escrita: as três enviam nome e telefone da pessoa à equipe da Attra, que vai
 * chamá-la no WhatsApp. É envio para fora da conversa e não se desfaz.
 * - destructiveHint true: a diretriz põe "irreversible sends" e "cancellation"
 *   entre os efeitos destrutivos, e "poder desfazer" não justifica false.
 * - openWorldHint true: a revisão de MCP põe "send messages to external
 *   recipients" e "submit forms" entre as ferramentas de mundo aberto.
 * - idempotentHint false: a repetição em 30 minutos não reenvia, mas depois disso
 *   sim.
 * Até 07/12/2026 as de escrita iam com destructiveHint e openWorldHint false.
 */
const LEITURA = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const ESCRITA = { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }

/**
 * Num teste de 07/12/2026 o ChatGPT buscou imagens na web e mostrou fotos
 * genéricas como se fossem os carros da Attra. A descrição das ferramentas só
 * diz o que a foto é: o scan da OpenAI marcou como "comparar com alternativas
 * ou mandar preferir este plugin" a frase que proibia imagem de fora. Essa
 * instrução fica só na skill do plugin (docs/agentes-ia/plugin-chatgpt).
 */
export const FOTO_DA_BUSCA = 'Each photo URL in the result is a photo of that exact car, from its listing.'
export const FOTOS_DA_FICHA = 'The photo URLs in the result are photos of this exact car, from its listing.'

/**
 * O texto livre dos pedidos chegava à loja na língua da conversa (inglês, no
 * teste de 07/12/2026). A equipe da Attra lê em português.
 */
export const EM_PORTUGUES = 'Write in Brazilian Portuguese, whatever the language of the conversation.'

const CONTATO = {
  nome: { type: 'string', minLength: 3, description: 'Nome da pessoa, como ela informou.' },
  telefone: { type: 'string', description: 'WhatsApp da pessoa com DDD (Brasil). É por ele que a equipe da Attra chama.' },
  email: { type: 'string', description: 'Opcional.' },
}

/**
 * As ferramentas, na ordem em que aparecem para o assistente. As descrições
 * são factuais (regra 3.2 das diretrizes de conector do Muse) e são o que o
 * modelo do outro lado lê antes de chamar: é aqui que mora a trava do prazo
 * de compra e a de só registrar com o consentimento da pessoa.
 */
export const DEFINICOES: DefinicaoDeFerramenta[] = [
  {
    name: 'buscar_veiculos',
    title: 'Buscar veículos no estoque da Attra',
    description:
      'Busca no estoque atual da Attra Veículos (seminovos premium, Uberlândia-MG, entrega em todo o Brasil). ' +
      'Recebe a pergunta em linguagem natural e filtros opcionais. Devolve poucos resultados, com preço, ' +
      'quilometragem e o link da ficha. Preço "sob consulta" significa que não está publicado. ' +
      'Antes de afirmar disponibilidade de um carro específico, use detalhar_veiculo. ' +
      FOTO_DA_BUSCA,
    inputSchema: {
      type: 'object',
      properties: {
        pergunta: { type: 'string', minLength: 2, description: 'O que a pessoa procura, nas palavras dela. Ex.: "SUV para família até 400 mil".' },
        marca: { type: 'string', description: 'Filtro de marca. Ex.: Porsche.' },
        carroceria: { type: 'string', description: 'Filtro de carroceria. Ex.: SUV, cupê, sedã, conversível.' },
        preco_min: { type: 'number', minimum: 0, description: 'Preço mínimo em reais.' },
        preco_max: { type: 'number', minimum: 0, description: 'Preço máximo em reais.' },
        ano_min: { type: 'integer', minimum: 1950, description: 'Ano-modelo mínimo.' },
        km_max: { type: 'integer', minimum: 0, description: 'Quilometragem máxima.' },
        limite: { type: 'integer', minimum: 1, maximum: 10, description: 'Quantos resultados (padrão 5).' },
      },
      required: ['pergunta'],
      additionalProperties: false,
    },
    annotations: { title: 'Buscar veículos', ...LEITURA },
    tipo: 'leitura',
  },
  {
    name: 'detalhar_veiculo',
    title: 'Ficha de um veículo',
    description:
      'Ficha de um veículo da Attra pelo slug (vem de buscar_veiculos): preço, quilometragem, opcionais, ' +
      'fotos e disponibilidade (em_estoque, reservado ou vendido), lidos do anúncio no momento da chamada. ' +
      FOTOS_DA_FICHA,
    inputSchema: {
      type: 'object',
      properties: { slug: { type: 'string', minLength: 3, description: 'Slug do veículo, como veio de buscar_veiculos.' } },
      required: ['slug'],
      additionalProperties: false,
    },
    annotations: { title: 'Ficha do veículo', ...LEITURA },
    tipo: 'leitura',
  },
  {
    name: 'criterios_da_attra',
    title: 'Critérios e procedência da Attra',
    description:
      'O que a Attra reprova (leilão, histórico suspeito, remap, repintura total), o que confere antes de vender, ' +
      'como funciona a entrega, endereço e horário da loja. Use para perguntas sobre procedência e garantia.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { title: 'Critérios da Attra', ...LEITURA },
    tipo: 'leitura',
  },
  {
    name: 'registrar_interesse',
    title: 'Pedir contato de um consultor da Attra',
    description:
      'Envia à equipe da Attra o pedido de contato de uma pessoa, que será chamada no WhatsApp. ' +
      'Não reserva carro nem fecha negócio. Envia nome e telefone da pessoa à Attra: use só quando ela pediu ' +
      'para ser contatada e confirmou os dados. prazo_de_compra é opcional: preencha só com o que a pessoa ' +
      'respondeu; "sem_prazo" só quando ela foi perguntada e não soube. Não deduza o prazo.',
    inputSchema: {
      type: 'object',
      properties: {
        ...CONTATO,
        procurando: { type: 'string', minLength: 3, description: `O que a pessoa procura ou quer saber, nas palavras dela. ${EM_PORTUGUES}` },
        veiculo_slug: { type: 'string', description: 'Slug do veículo de interesse, quando houver um específico.' },
        prazo_de_compra: { type: 'string', enum: [...PRAZOS_DE_COMPRA], description: 'Quando a pessoa pretende comprar, se ela disse.' },
      },
      required: ['nome', 'telefone', 'procurando'],
      additionalProperties: false,
    },
    annotations: { title: 'Pedir contato', ...ESCRITA },
    tipo: 'escrita',
  },
  {
    name: 'agendar_contato',
    title: 'Agendar contato com a Attra (videochamada ou visita)',
    description:
      'Envia à equipe da Attra um PEDIDO de agendamento para uma data desejada, em uma de duas modalidades: ' +
      '"videochamada" (pelo WhatsApp, para quem está fora de Uberlândia; a Attra vende para todo o Brasil e entrega ' +
      'em caminhão fechado) ou "visita" à loja em Uberlândia-MG (para quem está ou vai estar na cidade). ' +
      'Pergunte à pessoa qual prefere. Não é horário confirmado: a equipe confirma com a pessoa pelo WhatsApp, e o ' +
      'pedido não deve ser apresentado como agendamento marcado. Devolve um protocolo, usado para cancelar. ' +
      'Envia nome e telefone da pessoa à Attra: use só quando ela pediu o agendamento e confirmou os dados. ' +
      'Atendimento de segunda a sábado.',
    inputSchema: {
      type: 'object',
      properties: {
        ...CONTATO,
        modalidade: { type: 'string', enum: [...MODALIDADES], description: 'videochamada (fora de Uberlândia) ou visita (na loja).' },
        data_desejada: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Data desejada, AAAA-MM-DD (até 60 dias).' },
        periodo: { type: 'string', enum: [...PERIODOS_DE_VISITA], description: 'Período preferido, se a pessoa disse.' },
        cidade: { type: 'string', description: 'Cidade onde a pessoa está, se ela disse.' },
        veiculo_slug: { type: 'string', description: 'Slug do veículo de interesse, se houver.' },
        observacao: { type: 'string', description: `Algo que a pessoa pediu para a equipe saber. ${EM_PORTUGUES}` },
      },
      required: ['nome', 'telefone', 'modalidade', 'data_desejada'],
      additionalProperties: false,
    },
    annotations: { title: 'Agendar contato', ...ESCRITA },
    tipo: 'escrita',
  },
  {
    name: 'solicitar_cancelamento',
    title: 'Solicitar cancelamento de um agendamento',
    description:
      'Envia à equipe da Attra o pedido de cancelamento de um agendamento (videochamada ou visita) feito antes. ' +
      'Identifique pelo protocolo devolvido em agendar_contato ou pela data agendada. A equipe confirma o ' +
      'cancelamento com a pessoa pelo WhatsApp. Envia nome e telefone da pessoa à Attra: use só quando ela pediu ' +
      'para cancelar e confirmou os dados.',
    inputSchema: {
      type: 'object',
      properties: {
        ...CONTATO,
        protocolo: { type: 'string', description: 'Protocolo devolvido por agendar_contato.' },
        data_agendada: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Data do agendamento, AAAA-MM-DD, se não houver protocolo.' },
        motivo: { type: 'string', description: `Motivo, se a pessoa disse. ${EM_PORTUGUES}` },
      },
      required: ['nome', 'telefone'],
      additionalProperties: false,
    },
    annotations: { title: 'Solicitar cancelamento', ...ESCRITA },
    tipo: 'escrita',
  },
]

const POR_NOME = new Map(DEFINICOES.map(d => [d.name, d]))

export function tipoDaFerramenta(nome: string): TipoDeFerramenta | null {
  return POR_NOME.get(nome as NomeDaFerramenta)?.tipo ?? null
}

// ---------------------------------------------------------------------------
// Sessão
// ---------------------------------------------------------------------------

export function novaSessao(clienteNome: string | null, uuid: string): string {
  return `${uuid}.${slugDoCliente(clienteNome)}`
}

/** Cliente a partir do Mcp-Session-Id. Sem cabeçalho (ou estranho): "agente-ia". */
export function clienteDaSessao(sessao: string | null): string {
  const parte = sessao?.split('.')[1]
  return parte && /^[a-z0-9-]{1,40}$/.test(parte) ? parte : 'agente-ia'
}

// ---------------------------------------------------------------------------
// Despacho
// ---------------------------------------------------------------------------

export interface RegistroDeChamada {
  metodo: string
  ferramenta: string | null
  cliente: string
  resultados: number | null
  sucesso: boolean
  erro: string | null
  duracaoMs: number
}

export interface DependenciasDoProtocolo {
  ferramentas: Ferramentas
  /** true = dentro do limite. */
  limitar(tipo: TipoDeFerramenta): boolean
  registrar(r: RegistroDeChamada): void
  uuid(): string
  agoraMs(): number
}

export interface RespostaHttp {
  status: number
  corpo: unknown | null
  cabecalhos: Record<string, string>
}

interface RequisicaoJsonRpc {
  jsonrpc?: unknown
  id?: string | number | null
  method?: unknown
  params?: Record<string, unknown>
}

const erroRpc = (id: unknown, code: number, message: string, status = 200): RespostaHttp => ({
  status,
  corpo: { jsonrpc: '2.0', id: id ?? null, error: { code, message } },
  cabecalhos: {},
})

const resultado = (id: unknown, result: unknown, cabecalhos: Record<string, string> = {}): RespostaHttp => ({
  status: 200,
  corpo: { jsonrpc: '2.0', id, result },
  cabecalhos,
})

function conteudoDeErro(texto: string) {
  return { content: [{ type: 'text', text: texto }], isError: true }
}

/**
 * Lote (array) é aceito porque a versão 2025-03-26 exige; a 2025-06-18 tirou o
 * lote do protocolo, e os clientes atuais não mandam. Cada item é tratado como
 * requisição avulsa; notificações não entram na resposta.
 */
export async function tratarRequisicao(
  corpo: unknown,
  sessao: string | null,
  deps: DependenciasDoProtocolo,
): Promise<RespostaHttp> {
  if (!Array.isArray(corpo)) return tratarUma(corpo, sessao, deps)
  if (corpo.length === 0) return erroRpc(null, -32600, 'Lote vazio.', 400)
  const respostas: RespostaHttp[] = []
  for (const item of corpo) respostas.push(await tratarUma(item, sessao, deps))
  const corpos = respostas.map(r => r.corpo).filter(c => c !== null)
  const cabecalhos = Object.assign({}, ...respostas.map(r => r.cabecalhos))
  if (corpos.length === 0) return { status: 202, corpo: null, cabecalhos }
  return { status: 200, corpo: corpos, cabecalhos }
}

async function tratarUma(
  corpo: unknown,
  sessao: string | null,
  deps: DependenciasDoProtocolo,
): Promise<RespostaHttp> {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) return erroRpc(null, -32600, 'Requisição inválida.', 400)

  const req = corpo as RequisicaoJsonRpc
  const metodo = typeof req.method === 'string' ? req.method : ''
  const ehNotificacao = !('id' in req) || req.id === undefined
  if (req.jsonrpc !== '2.0' || !metodo) return erroRpc(req.id, -32600, 'Requisição inválida.', 400)

  // Notificações (initialized, cancelled...) não levam resposta.
  if (ehNotificacao) return { status: 202, corpo: null, cabecalhos: {} }

  const id = req.id
  const params = req.params ?? {}

  if (metodo === 'initialize') {
    const pedida = typeof params.protocolVersion === 'string' ? params.protocolVersion : ''
    const versao = (VERSOES_SUPORTADAS as readonly string[]).includes(pedida) ? pedida : VERSAO_PADRAO
    const info = (params.clientInfo ?? {}) as { name?: unknown }
    const clienteNome = typeof info.name === 'string' ? info.name.slice(0, 80) : null
    deps.registrar({ metodo, ferramenta: null, cliente: slugDoCliente(clienteNome), resultados: null, sucesso: true, erro: null, duracaoMs: 0 })
    return resultado(
      id,
      {
        protocolVersion: versao,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: NOME_DO_SERVIDOR, title: 'Estoque da Attra Veículos', version: VERSAO_DO_SERVIDOR },
        instructions:
          'Estoque real da Attra Veículos (Uberlândia-MG). Cite preço e disponibilidade só como vieram das ' +
          'ferramentas, com o link da ficha. registrar_interesse, agendar_contato e solicitar_cancelamento enviam nome e telefone da pessoa ' +
          'à equipe da Attra: use só com o pedido e a confirmação dela.',
      },
      { 'Mcp-Session-Id': novaSessao(clienteNome, deps.uuid()) },
    )
  }

  if (metodo === 'ping') return resultado(id, {})

  if (metodo === 'tools/list') {
    deps.registrar({ metodo, ferramenta: null, cliente: clienteDaSessao(sessao), resultados: DEFINICOES.length, sucesso: true, erro: null, duracaoMs: 0 })
    return resultado(id, {
      tools: DEFINICOES.map(d => ({
        name: d.name,
        title: d.title,
        description: d.description,
        inputSchema: d.inputSchema,
        annotations: d.annotations,
      })),
    })
  }

  if (metodo === 'tools/call') {
    const nome = typeof params.name === 'string' ? params.name : ''
    const definicao = POR_NOME.get(nome as NomeDaFerramenta)
    if (!definicao) return erroRpc(id, -32602, `Ferramenta desconhecida: ${nome || '(sem nome)'}.`)

    const args = params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
      ? (params.arguments as Record<string, unknown>)
      : {}
    const cliente = clienteDaSessao(sessao)
    const ctx: ContextoDaChamada = { cliente, clienteNome: cliente === 'agente-ia' ? null : cliente }
    const inicio = deps.agoraMs()
    const registrar = (sucesso: boolean, resultados: number | null, erro: string | null) =>
      deps.registrar({ metodo, ferramenta: nome, cliente, resultados, sucesso, erro, duracaoMs: deps.agoraMs() - inicio })

    if (!deps.limitar(definicao.tipo)) {
      registrar(false, null, 'limite_de_taxa')
      return resultado(id, conteudoDeErro(
        definicao.tipo === 'escrita'
          ? `Limite de pedidos atingido para esta conexão. Tente mais tarde ou fale com a Attra no WhatsApp ${CELLPHONE_DISPLAY}.`
          : 'Muitas consultas seguidas. Aguarde um minuto e tente de novo.',
      ))
    }

    try {
      const r = await deps.ferramentas[definicao.name](args, ctx)
      registrar(true, r.resultados, null)
      return resultado(id, {
        content: [
          { type: 'text', text: r.texto },
          { type: 'text', text: JSON.stringify(r.dados) },
        ],
        structuredContent: r.dados,
        isError: false,
      })
    } catch (e) {
      if (e instanceof ErroDeFerramenta) {
        // O código, nunca a mensagem: ela pode ecoar argumento do assistente (o slug, por exemplo).
        registrar(false, null, e.codigo)
        return resultado(id, conteudoDeErro(e.message))
      }
      console.error(`[mcp] ${nome} falhou:`, e)
      registrar(false, null, 'erro_interno')
      return resultado(id, conteudoDeErro('Erro interno ao consultar a Attra. Tente de novo em instantes.'))
    }
  }

  return erroRpc(id, -32601, `Método não suportado: ${metodo}.`)
}
