/**
 * Ferramentas do servidor MCP da Attra: o DOMÍNIO, sem nada de protocolo.
 *
 * Desenho: docs/superpowers/specs/2026-08-16-mcp-estoque-para-agentes-design.md
 * (passos 3 e 4) e docs/superpowers/plans/2026-12-04-integracao-agentes-ia-muse-chatgpt-grok.md.
 *
 * Regras que valem para todas:
 * - Dado seco e sempre com a URL da ficha, para o humano conferir na fonte. O
 *   assistente do outro lado pode enfeitar; a URL é o que permite desmentir.
 * - Estoque, preço e disponibilidade vêm da mesma fonte do site
 *   (`loadListedInventory` / `getVehicleBySlug`). Nunca de memória ou cópia.
 * - As duas ferramentas de escrita só criam LEAD. Não reservam carro, não
 *   confirmam visita, não cobram. O texto devolvido diz isso com todas as letras.
 * - Todo link devolvido leva `utm_source=<cliente>&utm_medium=mcp`, para o
 *   clique virar sessão classificada como "Assistente de IA" no painel.
 *
 * As dependências entram por parâmetro (`criarFerramentas(deps)`) para os
 * testes rodarem com estoque falso, sem banco e sem rede.
 */

import type { Vehicle } from '@/types'
import { BRAND_ALIASES, rankearVeiculos, normalize, type SemanticHit } from '@/lib/busca-veiculos'
import { REPROVA_DA_ATTRA, VERIFICACAO_DA_ATTRA } from '@/lib/criterios-attra'
import { VERIFICACOES_DA_ATTRA } from '@/lib/procedencia-attra'
import type { LeadParaEntregar, ResultadoDaEntrega } from '@/lib/entrega-de-lead'
import {
  ADDRESS,
  CELLPHONE_DISPLAY,
  HORARIO_RESUMIDO,
  MAPA_URL,
  OPENING_HOURS,
  SITE_URL,
} from '@/lib/constants'
import { ENTREGAS_EM } from '@/lib/entregas-attra'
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

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export interface DependenciasDasFerramentas {
  /** Estoque à venda, ao vivo (a mesma fonte do site, do feed e do sitemap). */
  carregarEstoque(): Promise<Vehicle[]>
  /** Um carro pelo slug, lido ao vivo da AutoConf. null = não existe. */
  buscarPorSlug(slug: string): Promise<Vehicle | null>
  /** Sinal semântico opcional. null = índice indisponível. */
  buscaSemantica(pergunta: string, limite: number): Promise<SemanticHit[] | null>
  entregarLead(lead: LeadParaEntregar): Promise<ResultadoDaEntrega>
  agora(): Date
  /** Código curto do agendamento, que a pessoa usa para cancelar. */
  novoProtocolo(): string
}

/** Quem está chamando, segundo o próprio cliente MCP (autodeclarado: pista, não prova). */
export interface ContextoDaChamada {
  /** Slug para UTM: "chatgpt", "claude-ai", "muse"... "agente-ia" quando não declarou. */
  cliente: string
  /** Nome como o cliente declarou no handshake, para o card do CRM. */
  clienteNome: string | null
}

/** Erro que o assistente deve ler e repassar: vira `isError: true` no protocolo. */
export class ErroDeFerramenta extends Error {
  /** Categoria sem dado nenhum do pedido: é o que vai para `mcp_requests`. */
  readonly codigo: string
  constructor(mensagem: string, codigo = 'erro_de_uso') {
    super(mensagem)
    this.name = 'ErroDeFerramenta'
    this.codigo = codigo
  }
}

export interface ResultadoDeFerramenta {
  /** Resumo em texto corrido, o que o assistente lê primeiro. */
  texto: string
  /** O mesmo conteúdo estruturado. */
  dados: Record<string, unknown>
  /** Quantos itens a resposta trouxe (vai para `mcp_requests`, sem dado pessoal). */
  resultados: number
}

// ---------------------------------------------------------------------------
// Utilidades puras
// ---------------------------------------------------------------------------

const CATALOGO = `${SITE_URL}/veiculos`

/** Marca/carroceria comparável: sem acento, sem espaço nem separador, apelidos resolvidos. */
function chaveDeMarca(t: string): string {
  const n = normalize(t).replace(/\s+/g, '')
  return BRAND_ALIASES[n] ?? n
}

/** Como a pessoa escreve × como o estoque grava ("Sedã", "Cupê", "Picape", "Conversível"). */
const SINONIMOS_DE_CARROCERIA: Record<string, string[]> = {
  sedan: ['seda', 'sedan'], seda: ['seda', 'sedan'],
  coupe: ['cupe', 'coupe'], cupe: ['cupe', 'coupe'],
  pickup: ['picape', 'pickup'], picape: ['picape', 'pickup'], caminhonete: ['picape', 'pickup'],
  conversivel: ['conversivel', 'cabriolet', 'cabrio', 'roadster'], cabriolet: ['conversivel', 'cabriolet', 'cabrio', 'roadster'],
  cabrio: ['conversivel', 'cabriolet', 'cabrio', 'roadster'], roadster: ['roadster', 'conversivel', 'cabriolet'],
  suv: ['suv'], hatch: ['hatch'], perua: ['perua', 'wagon', 'avant', 'touring'], wagon: ['perua', 'wagon', 'avant', 'touring'],
}

function variantesDeCarroceria(t: string): string[] {
  const n = chaveDeMarca(t)
  return SINONIMOS_DE_CARROCERIA[n] ?? [n]
}
const LIMITE_PADRAO = 5
const LIMITE_MAXIMO = 10

/** Prazo de compra, em caixas ordenáveis (ver o spec: nunca por dedução). */
export const PRAZOS_DE_COMPRA = ['ate_1_mes', 'ate_3_meses', 'ate_6_meses', 'sem_prazo'] as const
export type PrazoDeCompra = (typeof PRAZOS_DE_COMPRA)[number]

const ROTULO_DO_PRAZO: Record<PrazoDeCompra, string> = {
  ate_1_mes: 'até 1 mês',
  ate_3_meses: 'até 3 meses',
  ate_6_meses: 'até 6 meses',
  sem_prazo: 'sem prazo definido (a pessoa foi perguntada e não soube)',
}

export const PERIODOS_DE_VISITA = ['manha', 'tarde'] as const
export type PeriodoDeVisita = (typeof PERIODOS_DE_VISITA)[number]

/**
 * Como o contato acontece. A maior parte do público da Attra está fora de
 * Uberlândia (muito em SP) e compra à distância, com entrega em todo o Brasil:
 * videochamada é o caso comum; visita é para quem está ou vai estar na cidade.
 */
export const MODALIDADES = ['videochamada', 'visita'] as const
export type Modalidade = (typeof MODALIDADES)[number]

const ROTULO_DA_MODALIDADE: Record<Modalidade, string> = {
  videochamada: 'videochamada',
  visita: 'visita à loja',
}

/** Slug do cliente para UTM: minúsculo, sem acento, só [a-z0-9-]. */
export function slugDoCliente(nome: string | null | undefined): string {
  const s = normalizarTexto(nome ?? '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return s || 'agente-ia'
}

function normalizarTexto(t: string): string {
  return t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
}

/** Link com a marca do canal. Só mexe em URL do próprio site. */
export function marcarLink(url: string, cliente: string, campanha: string): string {
  if (!url.startsWith(SITE_URL)) return url
  const u = new URL(url)
  u.searchParams.set('utm_source', cliente)
  u.searchParams.set('utm_medium', 'mcp')
  u.searchParams.set('utm_campaign', campanha)
  return u.toString()
}

export function disponibilidade(v: Vehicle): 'em_estoque' | 'reservado' | 'vendido' {
  if (v.status === 'sold') return 'vendido'
  if (v.status === 'reserved') return 'reservado'
  return 'em_estoque'
}

function precoTexto(preco: number): string {
  return preco > 0 ? `R$ ${preco.toLocaleString('pt-BR')}` : 'sob consulta'
}

function nomeDoVeiculo(v: Vehicle): string {
  return [v.brand, v.model, v.version, v.year_model].filter(Boolean).join(' ')
}

/**
 * Telefone brasileiro plausível, devolvido só com dígitos e DDD (sem o 55).
 * null quando não é plausível. Não prova que o número existe: impede lixo óbvio.
 */
const DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
])

export function telefoneValido(entrada: string): string | null {
  let d = (entrada || '').replace(/\D/g, '')
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
  // "034 99999-0000": o zero de tronco da discagem interurbana.
  else if (d.startsWith('0') && (d.length === 11 || d.length === 12)) d = d.slice(1)
  if (d.length !== 10 && d.length !== 11) return null
  if (!DDDS.has(Number(d.slice(0, 2)))) return null
  if (d.length === 11 && d[2] !== '9') return null
  if (/^(\d)\1+$/.test(d.slice(2))) return null
  return d
}

/** Tira chave vazia: o aviso por e-mail/WhatsApp imprime tudo que vier, inclusive "null". */
function semNulos(o: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''))
}

function emailValido(e: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)
}

/** "AAAA-MM-DD" de hoje no fuso da loja. */
function hojeNaLoja(agora: Date): string {
  return agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
}

/** "HH:MM" agora no fuso da loja. */
function horaNaLoja(agora: Date): string {
  return agora.toLocaleTimeString('sv-SE', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hour12: false })
}

const DIAS_EM_INGLES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** Horário da loja no dia (OPENING_HOURS, a fonte única). null = não abre. */
function horarioDoDia(dataIso: string): { opens: string; closes: string } | null {
  const dia = DIAS_EM_INGLES[new Date(`${dataIso}T12:00:00Z`).getUTCDay()]
  return OPENING_HOURS.find(h => (h.days as readonly string[]).includes(dia)) ?? null
}

/** Data de calendário que existe: o V8 transforma 31/02 em 03/03 sem reclamar. */
function dataExiste(dataIso: string): boolean {
  const d = new Date(`${dataIso}T12:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === dataIso
}

function lerTexto(args: Record<string, unknown>, campo: string, { obrigatorio = false, min = 0, max = 2000 } = {}): string | undefined {
  const v = args[campo]
  if (v === undefined || v === null || v === '') {
    if (obrigatorio) throw new ErroDeFerramenta(`O campo "${campo}" é obrigatório.`)
    return undefined
  }
  if (typeof v !== 'string') throw new ErroDeFerramenta(`O campo "${campo}" deve ser texto.`)
  const t = v.trim()
  if (t.length < min) throw new ErroDeFerramenta(`O campo "${campo}" precisa ter ao menos ${min} caracteres.`)
  return t.slice(0, max)
}

function lerNumero(args: Record<string, unknown>, campo: string): number | undefined {
  const v = args[campo]
  if (v === undefined || v === null || v === '') return undefined
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n) || n < 0) throw new ErroDeFerramenta(`O campo "${campo}" deve ser um número positivo.`)
  return n
}

function lerOpcao<T extends string>(args: Record<string, unknown>, campo: string, opcoes: readonly T[]): T | undefined {
  const v = args[campo]
  if (v === undefined || v === null || v === '') return undefined
  if (typeof v !== 'string' || !(opcoes as readonly string[]).includes(v)) {
    throw new ErroDeFerramenta(`O campo "${campo}" aceita só: ${opcoes.join(', ')}.`)
  }
  return v as T
}

// ---------------------------------------------------------------------------
// Ferramentas
// ---------------------------------------------------------------------------

/** Janela em que o mesmo pedido (telefone + ferramenta + carro) não é reenviado. */
const JANELA_DE_REPETICAO_MS = 30 * 60 * 1000

export function criarFerramentas(deps: DependenciasDasFerramentas) {
  /** chave → instante do envio (e protocolo). Repetição colapsa em vez de multiplicar card. */
  const enviados = new Map<string, { t: number; protocolo?: string }>()

  function jaEnviado(chave: string): boolean {
    const agora = deps.agora().getTime()
    for (const [k, e] of enviados) if (agora - e.t > JANELA_DE_REPETICAO_MS) enviados.delete(k)
    return enviados.has(chave)
  }

  /** Protocolo do mesmo pedido feito há pouco: a repetição devolve o mesmo código. */
  function protocoloJaEnviado(chave: string): string | undefined {
    return jaEnviado(chave) ? enviados.get(chave)?.protocolo : undefined
  }

  function resumoDoVeiculo(v: Vehicle, ctx: ContextoDaChamada, campanha: string) {
    return {
      slug: v.slug,
      nome: nomeDoVeiculo(v),
      marca: v.brand || null,
      modelo: v.model || null,
      versao: v.version || null,
      ano_modelo: v.year_model || null,
      ano_fabricacao: v.year_manufacture || null,
      km: v.mileage,
      preco_brl: v.price > 0 ? v.price : null,
      preco_texto: precoTexto(v.price),
      cor: v.color || null,
      combustivel: v.fuel_type || null,
      cambio: v.transmission || null,
      carroceria: v.body_type || null,
      foto: v.photos?.[0] ?? null,
      disponibilidade: disponibilidade(v),
      url: marcarLink(`${SITE_URL}/veiculo/${v.slug}`, ctx.cliente, campanha),
    }
  }

  async function veiculoDoEstoque(slug: string): Promise<Vehicle> {
    const v = await deps.buscarPorSlug(slug)
    // A AutoConf tira o carro vendido do estoque: "não encontrado" cobre os dois casos.
    if (!v) {
      throw new ErroDeFerramenta(
        `Esse veículo não está no estoque atual da Attra: pode ter sido vendido, ou o slug "${slug}" está errado. ` +
        'Não o ofereça como disponível; use buscar_veiculos para ver o que há.',
        'veiculo_nao_encontrado',
      )
    }
    return v
  }

  async function buscarVeiculos(args: Record<string, unknown>, ctx: ContextoDaChamada): Promise<ResultadoDeFerramenta> {
    const pergunta = lerTexto(args, 'pergunta', { obrigatorio: true, min: 2, max: 300 })!
    const marca = lerTexto(args, 'marca', { max: 60 })
    const carroceria = lerTexto(args, 'carroceria', { max: 40 })
    const precoMin = lerNumero(args, 'preco_min')
    const precoMax = lerNumero(args, 'preco_max')
    const anoMin = lerNumero(args, 'ano_min')
    const kmMax = lerNumero(args, 'km_max')
    const limite = Math.min(Math.max(Math.round(lerNumero(args, 'limite') ?? LIMITE_PADRAO), 1), LIMITE_MAXIMO)

    const estoque = await deps.carregarEstoque()
    if (estoque.length === 0) {
      throw new ErroDeFerramenta(`O estoque da Attra não respondeu agora. Consulte ${CATALOGO} ou tente de novo em alguns minutos.`, 'estoque_indisponivel')
    }

    const consulta = [pergunta, marca, carroceria].filter(Boolean).join(' ')
    const semantica = await deps.buscaSemantica(consulta, LIMITE_MAXIMO * 2)
    const ranqueados = rankearVeiculos(estoque, consulta, semantica).map(s => s.vehicle)

    const temFiltro = [marca, carroceria, precoMin, precoMax, anoMin, kmMax].some(v => v !== undefined)

    const marcaN = marca ? chaveDeMarca(marca) : null
    const carroceriasAceitas = carroceria ? variantesDeCarroceria(carroceria) : null
    const atende = (v: Vehicle) => {
      // Nos dois sentidos: "mercedes" casa "Mercedes-Benz" e vice-versa.
      const marcaDoCarro = chaveDeMarca(v.brand || '')
      if (marcaN && !(marcaDoCarro && (marcaDoCarro.includes(marcaN) || marcaN.includes(marcaDoCarro)))) return false
      if (carroceriasAceitas && ![v.body_type, v.category].some(c => {
        const n = chaveDeMarca(c || '')
        return n !== '' && carroceriasAceitas.some(a => n.includes(a))
      })) return false
      // Preço zero = não publicado. Com filtro de preço, não dá para afirmar
      // que o carro cabe na faixa, então ele sai.
      if ((precoMin !== undefined || precoMax !== undefined) && !(v.price > 0)) return false
      if (precoMin !== undefined && v.price < precoMin) return false
      if (precoMax !== undefined && v.price > precoMax) return false
      if (anoMin !== undefined && (v.year_model || 0) < anoMin) return false
      if (kmMax !== undefined && v.mileage > kmMax) return false
      return true
    }

    // Os filtros valem sobre o que casou com a pergunta. Se nada que casou
    // passa nos filtros, eles respondem sozinhos sobre o estoque inteiro:
    // "algo até 300 mil" casa "300" na versão de um carro de 350 mil, e o
    // resultado não pode ser "nenhum veículo" com carros abaixo de 300 mil à venda.
    const casaramEAtendem = ranqueados.filter(atende)
    const filtrados = casaramEAtendem.length > 0 || !temFiltro ? casaramEAtendem : estoque.filter(atende)

    const veiculos = filtrados.slice(0, limite).map(v => resumoDoVeiculo(v, ctx, 'buscar_veiculos'))
    const catalogo = marcarLink(CATALOGO, ctx.cliente, 'buscar_veiculos')

    const texto = veiculos.length > 0
      ? `${veiculos.length} de ${filtrados.length} veículo(s) do estoque da Attra para "${pergunta}". ` +
        'Preço e disponibilidade podem mudar: confira na ficha (url) antes de afirmar.'
      : `Nenhum veículo do estoque atual atende "${pergunta}" com esses filtros. ` +
        `A Attra tem ${estoque.length} veículos à venda: catálogo completo em ${catalogo}. ` +
        'Se a pessoa quiser que a Attra procure um carro, use registrar_interesse.'

    return {
      texto,
      resultados: veiculos.length,
      dados: {
        pergunta,
        total_que_atende: filtrados.length,
        estoque_total: estoque.length,
        catalogo,
        busca_semantica: semantica === null ? 'indisponivel' : 'disponivel',
        veiculos,
      },
    }
  }

  async function detalharVeiculo(args: Record<string, unknown>, ctx: ContextoDaChamada): Promise<ResultadoDeFerramenta> {
    const slug = lerTexto(args, 'slug', { obrigatorio: true, min: 3, max: 200 })!
    const v = await veiculoDoEstoque(slug)
    const resumo = resumoDoVeiculo(v, ctx, 'detalhar_veiculo')
    const situacao = disponibilidade(v)

    const texto = situacao === 'em_estoque'
      ? `${resumo.nome}, ${resumo.km.toLocaleString('pt-BR')} km, ${resumo.preco_texto}. À venda. Ficha: ${resumo.url}`
      : `${resumo.nome} está ${situacao === 'vendido' ? 'VENDIDO' : 'RESERVADO'}. Não ofereça como disponível; use buscar_veiculos para alternativas.`

    return {
      texto,
      resultados: 1,
      dados: {
        ...resumo,
        motor: v.engine || null,
        potencia_cv: v.horsepower || null,
        portas: v.doors || null,
        origem: v.origin === 'imported' ? 'importado' : v.origin === 'national' ? 'nacional' : null,
        opcionais: (v.options || []).slice(0, 60),
        descricao: v.description ? v.description.slice(0, 2000) : null,
        fotos: (v.photos || []).slice(0, 10),
        observacao: 'Dados do anúncio da Attra. Preço sujeito a atualização; a ficha (url) é a fonte.',
      },
    }
  }

  async function criteriosDaAttra(_args: Record<string, unknown>, ctx: ContextoDaChamada): Promise<ResultadoDeFerramenta> {
    const pagina = (caminho: string) => marcarLink(`${SITE_URL}${caminho}`, ctx.cliente, 'criterios_da_attra')
    return {
      texto: 'Critérios publicados pela Attra: o que reprova um veículo, o que é conferido antes da venda e como funciona a entrega. Cite as páginas (links) como fonte.',
      resultados: REPROVA_DA_ATTRA.length,
      dados: {
        reprova: REPROVA_DA_ATTRA,
        confere: VERIFICACAO_DA_ATTRA,
        antes_de_vender: VERIFICACOES_DA_ATTRA,
        // Fonte: src/lib/compra-a-distancia.ts e entregas-attra.ts (fatos
        // confirmados pela Attra em 24/11 e 06/12/2026).
        entrega: `Vendemos para todo o Brasil e já entregamos em ${ENTREGAS_EM}. Transporte em ${TRANSPORTE_COM_SEGURO_E_RASTREIO}.`,
        compra_a_distancia: {
          prazos_estimados: prazosPorExtenso(),
          frete: FRETE,
          pagamento: `${formasDePagamentoPorExtenso()}. ${SINAL}`,
          documentacao: TRANSFERENCIA,
          troca: TROCA_A_DISTANCIA,
          laudo_cautelar: LAUDO_A_PEDIDO,
        },
        loja: {
          endereco: `${ADDRESS.street}, ${ADDRESS.neighborhood}, ${ADDRESS.city}-${ADDRESS.state}, ${ADDRESS.postalCode}`,
          horario: HORARIO_RESUMIDO,
          whatsapp: CELLPHONE_DISPLAY,
          mapa: MAPA_URL,
        },
        paginas: {
          criterios: pagina('/criterios-de-selecao'),
          garantia_e_procedencia: pagina('/garantia-e-procedencia'),
          entrega: pagina('/como-funciona-entrega-brasil'),
          comprar_a_distancia: pagina('/comprar-a-distancia'),
          carro_de_leilao: pagina('/carro-de-leilao'),
        },
      },
    }
  }

  function lerContato(args: Record<string, unknown>) {
    const nome = lerTexto(args, 'nome', { obrigatorio: true, min: 3, max: 120 })!
    const telefoneBruto = lerTexto(args, 'telefone', { obrigatorio: true, max: 30 })!
    const telefone = telefoneValido(telefoneBruto)
    if (!telefone) throw new ErroDeFerramenta('Telefone inválido. Peça o WhatsApp com DDD (ex.: 34 99999-0000).', 'telefone_invalido')
    const email = lerTexto(args, 'email', { max: 160 })
    if (email && !emailValido(email)) throw new ErroDeFerramenta('E-mail inválido. Ele é opcional: pode omitir.', 'email_invalido')
    return { nome, telefone, email }
  }

  async function veiculoParaLead(slug: string | undefined): Promise<Vehicle | null> {
    if (!slug) return null
    const v = await veiculoDoEstoque(slug)
    if (disponibilidade(v) === 'vendido') {
      throw new ErroDeFerramenta(`${nomeDoVeiculo(v)} já foi vendido. Registre sem o slug, descrevendo o que a pessoa procura.`)
    }
    return v
  }

  async function entregar(
    chave: string,
    lead: LeadParaEntregar,
    protocolo?: string,
  ): Promise<{ jaRegistrado: boolean }> {
    if (jaEnviado(chave)) return { jaRegistrado: true }
    // Reserva a chave ANTES do envio: duas chamadas simultâneas não duplicam o card.
    enviados.set(chave, { t: deps.agora().getTime(), protocolo })
    let r: ResultadoDaEntrega
    try {
      r = await deps.entregarLead(lead)
    } catch (e) {
      enviados.delete(chave)
      throw e
    }
    if (!r.entregue) {
      enviados.delete(chave)
      throw new ErroDeFerramenta(
        `Não foi possível registrar agora. Peça para a pessoa falar direto com a Attra no WhatsApp ${CELLPHONE_DISPLAY}.`,
        'entrega_falhou',
      )
    }
    return { jaRegistrado: false }
  }

  function camposDoVeiculo(v: Vehicle | null) {
    return v
      ? { marca: v.brand, modelo: [v.model, v.version].filter(Boolean).join(' '), ano: String(v.year_model || ''), km: String(v.mileage ?? ''), valor: v.price > 0 ? String(v.price) : undefined }
      : {}
  }

  function origem(ctx: ContextoDaChamada) {
    return `Assistente de IA (${ctx.clienteNome || ctx.cliente})`
  }

  async function registrarInteresse(args: Record<string, unknown>, ctx: ContextoDaChamada): Promise<ResultadoDeFerramenta> {
    const { nome, telefone, email } = lerContato(args)
    const procurando = lerTexto(args, 'procurando', { obrigatorio: true, min: 3, max: 1000 })!
    const prazo = lerOpcao(args, 'prazo_de_compra', PRAZOS_DE_COMPRA)
    const v = await veiculoParaLead(lerTexto(args, 'veiculo_slug', { max: 200 }))

    const linhas = [
      `Veio de um assistente de IA (${ctx.clienteNome || ctx.cliente}).`,
      `Procura: ${procurando}`,
      v ? `Veículo: ${nomeDoVeiculo(v)} (${SITE_URL}/veiculo/${v.slug})` : null,
      prazo ? `Prazo de compra: ${ROTULO_DO_PRAZO[prazo]}` : null,
    ].filter(Boolean)

    const { jaRegistrado } = await entregar(`interesse:${telefone}:${v?.slug ?? '-'}:${normalize(procurando).slice(0, 120)}`, {
      tipo: v ? 'vehicle_inquiry' : 'car_search_request',
      nome,
      telefone,
      email,
      assunto: `Interesse via assistente de IA (${ctx.clienteNome || ctx.cliente})`,
      mensagem: linhas.join('\n'),
      paginaDeOrigem: 'mcp',
      metadata: semNulos({ canal: 'mcp', cliente: ctx.cliente, ferramenta: 'registrar_interesse', prazo_de_compra: prazo, veiculo_slug: v?.slug }),
      ...camposDoVeiculo(v),
      traffic: { utmSource: ctx.cliente, utmMedium: 'mcp', utmCampaign: 'registrar_interesse' },
      rotuloDeOrigem: origem(ctx),
    })

    return {
      texto: jaRegistrado
        ? 'Este interesse já tinha sido registrado há pouco. Nada foi enviado de novo; a equipe da Attra vai chamar no WhatsApp informado.'
        : `Interesse registrado. A equipe da Attra vai chamar ${nome} no WhatsApp informado. Não há prazo garantido de retorno; para falar agora: WhatsApp ${CELLPHONE_DISPLAY}.`,
      resultados: 1,
      dados: {
        status: jaRegistrado ? 'ja_registrado' : 'registrado',
        veiculo: v ? nomeDoVeiculo(v) : null,
        prazo_de_compra: prazo ?? null,
        whatsapp_da_loja: CELLPHONE_DISPLAY,
      },
    }
  }

  /** Data desejada validada contra o calendário e o horário da loja (a equipe atende no mesmo horário). */
  function lerDataDeAgendamento(args: Record<string, unknown>, modalidade: Modalidade) {
    const data = lerTexto(args, 'data_desejada', { obrigatorio: true, max: 10 })!
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !dataExiste(data)) {
      throw new ErroDeFerramenta('data_desejada deve ser uma data válida no formato AAAA-MM-DD.', 'data_invalida')
    }
    const hoje = hojeNaLoja(deps.agora())
    if (data < hoje) throw new ErroDeFerramenta('A data desejada já passou. Peça outra data à pessoa.', 'data_passada')
    const limite = new Date(`${hoje}T12:00:00Z`)
    limite.setUTCDate(limite.getUTCDate() + 60)
    if (data > limite.toISOString().slice(0, 10)) throw new ErroDeFerramenta('Aceitamos agendamentos para os próximos 60 dias.', 'data_distante')
    const quem = modalidade === 'visita' ? 'A loja' : 'A equipe'
    const horario = horarioDoDia(data)
    if (!horario) throw new ErroDeFerramenta(`${quem} não atende nesse dia. Horário: ${HORARIO_RESUMIDO}.`, 'fora_do_horario')
    if (data === hoje && horaNaLoja(deps.agora()) >= horario.closes) {
      throw new ErroDeFerramenta(`${quem} já encerrou o atendimento hoje. Horário: ${HORARIO_RESUMIDO}.`, 'fora_do_horario')
    }
    const periodo = lerOpcao(args, 'periodo', PERIODOS_DE_VISITA)
    if (periodo === 'tarde' && horario.closes <= '12:30') {
      throw new ErroDeFerramenta(`Nesse dia o atendimento vai até ${horario.closes.replace(':', 'h')}: só dá de manhã.`, 'fora_do_horario')
    }
    return { data, periodo }
  }

  async function agendarContato(args: Record<string, unknown>, ctx: ContextoDaChamada): Promise<ResultadoDeFerramenta> {
    const { nome, telefone, email } = lerContato(args)
    const modalidade = lerOpcao(args, 'modalidade', MODALIDADES)
    if (!modalidade) throw new ErroDeFerramenta('O campo "modalidade" é obrigatório: videochamada ou visita.', 'erro_de_uso')
    const { data, periodo } = lerDataDeAgendamento(args, modalidade)
    const cidade = lerTexto(args, 'cidade', { max: 80 })
    const observacao = lerTexto(args, 'observacao', { max: 500 })
    const v = await veiculoParaLead(lerTexto(args, 'veiculo_slug', { max: 200 }))

    const dataBr = data.split('-').reverse().join('/')
    const rotulo = ROTULO_DA_MODALIDADE[modalidade]
    const chave = `agenda:${telefone}:${modalidade}:${v?.slug ?? '-'}:${data}`
    const protocolo = protocoloJaEnviado(chave) ?? deps.novoProtocolo()
    const linhas = [
      `PEDIDO DE ${rotulo.toUpperCase()} vindo de um assistente de IA (${ctx.clienteNome || ctx.cliente}). Ainda NÃO confirmado: confirmar o horário com a pessoa pelo WhatsApp.`,
      `Protocolo: ${protocolo}`,
      `Data desejada: ${dataBr}${periodo ? ` (${periodo === 'manha' ? 'manhã' : 'tarde'})` : ''}`,
      cidade ? `Cidade da pessoa: ${cidade}` : null,
      v ? `Veículo: ${nomeDoVeiculo(v)} (${SITE_URL}/veiculo/${v.slug})` : modalidade === 'visita' ? 'Veículo: não informado (quer conhecer a loja)' : 'Veículo: não informado',
      observacao ? `Observação: ${observacao}` : null,
    ].filter(Boolean)

    const { jaRegistrado } = await entregar(chave, {
      tipo: 'vehicle_inquiry',
      nome,
      telefone,
      email,
      assunto: `Pedido de ${rotulo} via assistente de IA (${ctx.clienteNome || ctx.cliente})`,
      mensagem: linhas.join('\n'),
      paginaDeOrigem: 'mcp',
      metadata: semNulos({ canal: 'mcp', cliente: ctx.cliente, ferramenta: 'agendar_contato', modalidade, protocolo, data_desejada: data, periodo, cidade, veiculo_slug: v?.slug }),
      ...camposDoVeiculo(v),
      traffic: { utmSource: ctx.cliente, utmMedium: 'mcp', utmCampaign: 'agendar_contato' },
      rotuloDeOrigem: origem(ctx),
    }, protocolo)

    const ondeEComo = modalidade === 'visita'
      ? `Endereço: ${ADDRESS.street}, ${ADDRESS.city}-${ADDRESS.state}. Horário da loja: ${HORARIO_RESUMIDO}.`
      : `A videochamada é feita pelo WhatsApp informado. Horário de atendimento: ${HORARIO_RESUMIDO}.`

    return {
      texto:
        (jaRegistrado ? `Este pedido já tinha sido enviado há pouco (protocolo ${protocolo}); nada foi reenviado. ` : `Pedido de ${rotulo} enviado à equipe da Attra (protocolo ${protocolo}). `) +
        `IMPORTANTE: é um PEDIDO, não um horário confirmado. A equipe confirma com ${nome} pelo WhatsApp. ${ondeEComo} ` +
        'Para desistir ou remarcar, use solicitar_cancelamento com o protocolo.',
      resultados: 1,
      dados: semNulos({
        status: jaRegistrado ? 'pedido_ja_enviado' : 'pedido_enviado',
        confirmado: false,
        protocolo,
        modalidade,
        data_desejada: data,
        periodo,
        veiculo: v ? nomeDoVeiculo(v) : null,
        ...(modalidade === 'visita'
          ? { endereco: `${ADDRESS.street}, ${ADDRESS.neighborhood}, ${ADDRESS.city}-${ADDRESS.state}, ${ADDRESS.postalCode}`, mapa: MAPA_URL }
          : {}),
        horario: HORARIO_RESUMIDO,
        whatsapp_da_loja: CELLPHONE_DISPLAY,
      }),
    }
  }

  async function solicitarCancelamento(args: Record<string, unknown>, ctx: ContextoDaChamada): Promise<ResultadoDeFerramenta> {
    const { nome, telefone, email } = lerContato(args)
    const protocolo = lerTexto(args, 'protocolo', { max: 20 })?.toUpperCase()
    const dataAgendada = lerTexto(args, 'data_agendada', { max: 10 })
    if (dataAgendada && (!/^\d{4}-\d{2}-\d{2}$/.test(dataAgendada) || !dataExiste(dataAgendada))) {
      throw new ErroDeFerramenta('data_agendada deve ser uma data válida no formato AAAA-MM-DD.', 'data_invalida')
    }
    if (!protocolo && !dataAgendada) {
      throw new ErroDeFerramenta('Informe o protocolo do agendamento ou a data agendada, para a equipe achar o pedido.', 'erro_de_uso')
    }
    const motivo = lerTexto(args, 'motivo', { max: 500 })

    const linhas = [
      `SOLICITAÇÃO DE CANCELAMENTO vinda de um assistente de IA (${ctx.clienteNome || ctx.cliente}). A pessoa pediu para cancelar o agendamento: confirmar com ela pelo WhatsApp.`,
      protocolo ? `Protocolo: ${protocolo}` : null,
      dataAgendada ? `Data agendada: ${dataAgendada.split('-').reverse().join('/')}` : null,
      motivo ? `Motivo: ${motivo}` : null,
    ].filter(Boolean)

    const { jaRegistrado } = await entregar(`cancelamento:${telefone}:${protocolo ?? dataAgendada}`, {
      tipo: 'vehicle_inquiry',
      nome,
      telefone,
      email,
      assunto: `Cancelamento de agendamento via assistente de IA (${ctx.clienteNome || ctx.cliente})`,
      mensagem: linhas.join('\n'),
      paginaDeOrigem: 'mcp',
      metadata: semNulos({ canal: 'mcp', cliente: ctx.cliente, ferramenta: 'solicitar_cancelamento', protocolo, data_agendada: dataAgendada }),
      traffic: { utmSource: ctx.cliente, utmMedium: 'mcp', utmCampaign: 'solicitar_cancelamento' },
      rotuloDeOrigem: origem(ctx),
    })

    return {
      texto:
        (jaRegistrado ? 'Este cancelamento já tinha sido solicitado há pouco; nada foi reenviado. ' : 'Pedido de cancelamento enviado à equipe da Attra. ') +
        `A equipe confirma o cancelamento com ${nome} pelo WhatsApp. Para falar agora: WhatsApp ${CELLPHONE_DISPLAY}.`,
      resultados: 1,
      dados: semNulos({
        status: jaRegistrado ? 'cancelamento_ja_solicitado' : 'cancelamento_solicitado',
        confirmado: false,
        protocolo,
        data_agendada: dataAgendada,
        whatsapp_da_loja: CELLPHONE_DISPLAY,
      }),
    }
  }

  return {
    buscar_veiculos: buscarVeiculos,
    detalhar_veiculo: detalharVeiculo,
    criterios_da_attra: criteriosDaAttra,
    registrar_interesse: registrarInteresse,
    agendar_contato: agendarContato,
    solicitar_cancelamento: solicitarCancelamento,
  }
}

export type Ferramentas = ReturnType<typeof criarFerramentas>
export type NomeDaFerramenta = keyof Ferramentas
