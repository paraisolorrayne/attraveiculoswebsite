/**
 * Consentimento de cookies (15/12/2026).
 *
 * A REGRA DA ATTRA: "carrega tudo e o aceite só mantém o salvamento". As
 * ferramentas de medição rodam para todo visitante; o aceite decide apenas se
 * os cookies delas ficam salvos no navegador. Cada uma tem o seu jeito de
 * rodar sem cookie, conferido no código de cada script em 15/12/2026:
 *
 * - Google (GA4 e Google Ads, pelo GTM): Consent Mode. Com `ad_storage` e
 *   `analytics_storage` em "denied", as tags carregam e mandam o sinal sem ler
 *   nem gravar cookie. Só os dois sinais de armazenamento dependem do aceite;
 *   `ad_user_data` e `ad_personalization` ficam como estavam (não definidos).
 * - Meta (pixel, pela tag 5 do GTM): `fbq('set', 'firstPartyCookies', false)`
 *   liga a trava global `disableFirstPartyCookies` do fbevents.js, e o pixel
 *   manda os eventos sem gravar `_fbp` nem `_fbc`. O modelo do GTM reaproveita
 *   um `fbq` que já exista e injeta o fbevents.js de qualquer jeito, então a
 *   fila criada aqui é a que o pixel processa, nesta ordem.
 * - Microsoft Clarity (tag 24 do GTM): `clarity('consent', false)` põe o
 *   armazenamento em "denied"; a gravação segue, sem os cookies `_clck`/`_clsk`.
 * - OpenAI: o SDK não tem modo sem armazenamento. `oaiq('consent', false)`
 *   corta o envio inteiro. Por isso o pixel da OpenAI só é carregado depois do
 *   aceite (ver components/analytics/openai-pixel.tsx).
 *
 * A medição do próprio site (/api/tracking/*) não passa por aqui: é dela que
 * sai a ligação entre o clique e a conversa no Fykos, e a política de
 * privacidade a descreve à parte.
 */

/** Guarda a escolha. É o único cookie que o aviso grava. */
export const COOKIE_DA_ESCOLHA = 'attra_cookies'

export type Escolha = 'aceito' | 'recusado'

/** Um ano. Passado isso, o aviso volta a perguntar. */
const VALIDADE_EM_SEGUNDOS = 365 * 24 * 60 * 60

/** Disparado no `window` sempre que a pessoa escolhe. */
export const EVENTO_DA_ESCOLHA = 'attra:consentimento'

/** Disparado pelo link do rodapé para reabrir o aviso. */
export const EVENTO_ABRIR_PREFERENCIAS = 'attra:preferencias-de-cookies'

/** A escolha guardada, a partir do texto de `document.cookie`. */
export function lerEscolha(cookies: string | null | undefined): Escolha | null {
  if (!cookies) return null
  for (const parte of cookies.split(';')) {
    const igual = parte.indexOf('=')
    if (igual === -1) continue
    if (parte.slice(0, igual).trim() !== COOKIE_DA_ESCOLHA) continue
    const valor = parte.slice(igual + 1).trim()
    return valor === 'aceito' || valor === 'recusado' ? valor : null
  }
  return null
}

/**
 * O trecho que roda no `<head>` ANTES do GTM.
 *
 * Sem o aceite guardado: Consent Mode do Google em "denied" para os dois
 * armazenamentos, a fila do `fbq` com os cookies da Meta desligados e a fila
 * do Clarity com o consentimento negado. Com o aceite: só o Consent Mode em
 * "granted", e a Meta e o Clarity carregam como sempre carregaram.
 *
 * O `gtag` daqui é local de propósito. Um `window.gtag` global faria o
 * `pushEvent` de hooks/use-analytics.ts mandar cada evento também pelo
 * comando `gtag('event')`, que a tag do Google no GTM processa: todo evento
 * iria em dobro para o GA4.
 */
export function scriptDoConsentimentoInicial(): string {
  return [
    '(function(w,d){',
    'var aceito=false;',
    `try{aceito=/(?:^|;\\s*)${COOKIE_DA_ESCOLHA}=aceito(?:;|$)/.test(d.cookie)}catch(e){}`,
    'w.dataLayer=w.dataLayer||[];',
    'function gtag(){w.dataLayer.push(arguments)}',
    "var estado=aceito?'granted':'denied';",
    "gtag('consent','default',{ad_storage:estado,analytics_storage:estado});",
    'if(aceito)return;',
    'if(!w.fbq){var n=w.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};',
    "if(!w._fbq)w._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[]}",
    "w.fbq('set','firstPartyCookies',false);",
    'if(!w.clarity){w.clarity=function(){(w.clarity.q=w.clarity.q||[]).push(arguments)}}',
    "w.clarity('consent',false);",
    '})(window,document);',
  ].join('')
}

/** Os cookies de medição de terceiros que o site conhece. */
const COOKIES_DE_MEDICAO = [
  /^_ga$/,
  /^_ga_/,
  /^_gcl_/,
  /^_fbp$/,
  /^_fbc$/,
  /^_clck$/,
  /^_clsk$/,
  /^__obref$/,
  /^__oppref$/,
]

/** Quais dos cookies presentes são de medição. */
export function cookiesDeMedicao(cookies: string | null | undefined): string[] {
  if (!cookies) return []
  return cookies
    .split(';')
    .map(parte => parte.split('=')[0].trim())
    .filter(nome => nome && COOKIES_DE_MEDICAO.some(regra => regra.test(nome)))
}

/**
 * Os domínios em que um cookie pode ter sido gravado: o próprio host e cada
 * domínio acima dele (`.attraveiculos.com.br`). O navegador recusa sozinho o
 * que for sufixo público, como `.com.br`.
 */
export function dominiosDoCookie(host: string): string[] {
  const partes = host.split('.').filter(Boolean)
  const dominios: string[] = []
  for (let i = 0; i < partes.length - 1; i++) {
    dominios.push(`.${partes.slice(i).join('.')}`)
  }
  return dominios
}

type Fila = (...args: unknown[]) => void

interface JanelaDeMedicao {
  dataLayer?: unknown[]
  fbq?: Fila
  clarity?: Fila
  oaiq?: Fila
}

/** Grava a escolha e avisa as ferramentas que já estão na página. */
export function registrarEscolha(escolha: Escolha): void {
  if (typeof window === 'undefined') return
  const aceito = escolha === 'aceito'
  const seguro = window.location.protocol === 'https:' ? '; Secure' : ''
  try {
    document.cookie = `${COOKIE_DA_ESCOLHA}=${escolha}; Max-Age=${VALIDADE_EM_SEGUNDOS}; Path=/; SameSite=Lax${seguro}`
  } catch {
    // Cookies bloqueados: a escolha vale só para esta página.
  }

  const janela = window as unknown as JanelaDeMedicao
  const estado = aceito ? 'granted' : 'denied'
  gtagLocal(janela)('consent', 'update', { ad_storage: estado, analytics_storage: estado })
  janela.fbq?.('set', 'firstPartyCookies', aceito)
  janela.clarity?.('consent', aceito)
  janela.oaiq?.('consent', aceito)

  if (!aceito) apagarCookiesDeMedicao()

  window.dispatchEvent(new CustomEvent(EVENTO_DA_ESCOLHA, { detail: escolha }))
}

/**
 * Um `gtag` só para este módulo. O GTM só reconhece o comando de
 * consentimento quando ele chega ao dataLayer como um objeto `arguments`;
 * um array com os mesmos valores é ignorado.
 */
function gtagLocal(janela: JanelaDeMedicao): (...comando: unknown[]) => void {
  return function () {
    janela.dataLayer = janela.dataLayer || []
    // eslint-disable-next-line prefer-rest-params
    janela.dataLayer.push(arguments)
  }
}

/** Apaga os cookies de medição de terceiros já gravados neste navegador. */
export function apagarCookiesDeMedicao(): void {
  if (typeof document === 'undefined') return
  let cookies = ''
  try {
    cookies = document.cookie
  } catch {
    return
  }
  const dominios = dominiosDoCookie(window.location.hostname)
  for (const nome of cookiesDeMedicao(cookies)) {
    const expirado = `${nome}=; Max-Age=0; Path=/`
    try {
      document.cookie = expirado
      for (const dominio of dominios) document.cookie = `${expirado}; Domain=${dominio}`
    } catch {
      // Sem acesso a cookies: nada a apagar.
    }
  }
}

/** A escolha guardada neste navegador, lida na hora. */
export function escolhaAtual(): Escolha | null {
  if (typeof document === 'undefined') return null
  try {
    return lerEscolha(document.cookie)
  } catch {
    return null
  }
}
