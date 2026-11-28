/**
 * Nota e avaliações da Attra no Google, pela Places API (New) — melhorias de
 * 27/11/2026: "mostrar a nota do Google e depoimentos de clientes".
 *
 * Por que a API e não raspagem da página do Google Maps: os termos do Google
 * proíbem raspar ("Don't export, extract, or scrape Google Maps Content"), o
 * Google barra acesso automático vindo de servidor de datacenter, e a página
 * muda sem aviso. A API dá nota, total e até cinco avaliações, com licença
 * para mostrar.
 *
 * Regras do Google que moldam este arquivo
 * (developers.google.com/maps/documentation/places/web-service/policies):
 * - Avaliação não pode ser guardada. Só o place ID pode. Então não há cache:
 *   cada exibição é uma consulta, feita quando a seção chega na tela.
 * - O SKU com avaliações tem 1.000 consultas grátis por mês, depois US$ 25 por
 *   mil (tabela de preços da Maps Platform, conferida em 27/11/2026). O teto
 *   diário (GOOGLE_PLACES_LIMITE_DIA, 30 por padrão) mantém o site no grátis.
 *   Passou do teto, a seção mostra só o link para o Google.
 * - Cada avaliação vai com autor (foto, nome e link do perfil) e link para ela
 *   no Google Maps; a seção leva "Google Maps" escrito e diz como as
 *   avaliações estão ordenadas.
 */

export interface AvaliacaoGoogle {
  autor: string
  perfil: string | null
  foto: string | null
  nota: number
  /** "há 2 semanas": o texto relativo que o próprio Google devolve. */
  quando: string
  texto: string
  /** A avaliação no Google Maps. */
  link: string | null
}

export interface AvaliacoesGoogle {
  nota: number
  total: number
  /** A ficha da Attra no Google Maps (todas as avaliações). */
  linkGoogle: string
  avaliacoes: AvaliacaoGoogle[]
}

export type ResultadoAvaliacoes =
  | { estado: 'ok'; dados: AvaliacoesGoogle }
  | { estado: 'sem-config' | 'limite' | 'erro' }

const CAMPOS = 'rating,userRatingCount,reviews,googleMapsUri'
const LIMITE_DIA_PADRAO = 30

type Bruto = Record<string, unknown>
const obj = (v: unknown): Bruto | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Bruto) : null)
const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

/**
 * Lê a resposta do Place Details. Sem nota ou sem total válidos, devolve null
 * (a seção não mostra número que não veio do Google). Avaliação sem texto não
 * entra; a ordem é a do Google, que por padrão é a de relevância.
 */
export function lerRespostaDoGoogle(json: unknown, limite = 3): AvaliacoesGoogle | null {
  const lugar = obj(json)
  if (!lugar) return null
  const nota = lugar.rating
  const total = lugar.userRatingCount
  const linkGoogle = texto(lugar.googleMapsUri)
  if (typeof nota !== 'number' || nota < 1 || nota > 5) return null
  if (typeof total !== 'number' || !Number.isInteger(total) || total < 1) return null
  if (!linkGoogle) return null

  const avaliacoes = (Array.isArray(lugar.reviews) ? lugar.reviews : [])
    .map((bruta): AvaliacaoGoogle | null => {
      const r = obj(bruta)
      if (!r) return null
      const conteudo = texto(obj(r.text)?.text) ?? texto(obj(r.originalText)?.text)
      const autor = obj(r.authorAttribution)
      const nome = texto(autor?.displayName)
      if (!conteudo || !nome || typeof r.rating !== 'number') return null
      return {
        autor: nome,
        perfil: texto(autor?.uri),
        foto: texto(autor?.photoUri),
        nota: r.rating,
        quando: texto(r.relativePublishTimeDescription) ?? '',
        texto: conteudo,
        link: texto(r.googleMapsUri),
      }
    })
    .filter((a): a is AvaliacaoGoogle => a !== null)
    .slice(0, limite)

  return { nota, total, linkGoogle, avaliacoes }
}

export function configuracaoGoogle(env: Record<string, string | undefined> = process.env) {
  const chave = env.GOOGLE_PLACES_API_KEY?.trim()
  const lugar = env.GOOGLE_PLACE_ID?.trim()
  if (!chave || !lugar) return null
  const limite = Number.parseInt(env.GOOGLE_PLACES_LIMITE_DIA ?? '', 10)
  return { chave, lugar, limiteDia: Number.isFinite(limite) && limite >= 0 ? limite : LIMITE_DIA_PADRAO }
}

// Teto diário em memória: o site roda num processo só (pm2 "attra"). Zera na
// virada do dia em Brasília e num restart, o que no pior caso dobra o teto
// num dia de deploy, ainda longe das 1.000 grátis do mês.
const uso = { dia: '', usadas: 0 }

export function podeConsultar(limiteDia: number, agora = new Date()): boolean {
  const dia = agora.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
  if (uso.dia !== dia) {
    uso.dia = dia
    uso.usadas = 0
  }
  if (uso.usadas >= limiteDia) return false
  uso.usadas++
  return true
}

/** Só para teste. */
export function zerarUsoDoDia() {
  uso.dia = ''
  uso.usadas = 0
}

export async function buscarAvaliacoesGoogle(opcoes: {
  env?: Record<string, string | undefined>
  agora?: Date
  buscar?: typeof fetch
} = {}): Promise<ResultadoAvaliacoes> {
  const config = configuracaoGoogle(opcoes.env)
  if (!config) return { estado: 'sem-config' }
  if (!podeConsultar(config.limiteDia, opcoes.agora)) return { estado: 'limite' }

  try {
    const resposta = await (opcoes.buscar ?? fetch)(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(config.lugar)}?languageCode=pt-BR`,
      {
        // A chave vai no cabeçalho, nunca na URL (que aparece em log).
        headers: { 'X-Goog-Api-Key': config.chave, 'X-Goog-FieldMask': CAMPOS },
        cache: 'no-store',
      },
    )
    if (!resposta.ok) {
      console.error('[avaliacoes-google] Places API respondeu', resposta.status)
      return { estado: 'erro' }
    }
    const dados = lerRespostaDoGoogle(await resposta.json())
    return dados ? { estado: 'ok', dados } : { estado: 'erro' }
  } catch (erro) {
    console.error('[avaliacoes-google] falha ao consultar:', erro instanceof Error ? erro.message : erro)
    return { estado: 'erro' }
  }
}
