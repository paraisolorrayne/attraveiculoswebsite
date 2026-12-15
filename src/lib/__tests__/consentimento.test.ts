import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  COOKIE_DA_ESCOLHA,
  EVENTO_DA_ESCOLHA,
  cookiesDeMedicao,
  dominiosDoCookie,
  lerEscolha,
  registrarEscolha,
  scriptDoConsentimentoInicial,
} from '../consentimento'
import { TEXTO_DO_AVISO } from '@/components/privacidade/aviso-de-cookies'

/**
 * Aviso de cookies (15/12/2026): "carrega tudo e o aceite só mantém o
 * salvamento". Ver src/lib/consentimento.ts.
 */

const raiz = path.resolve(__dirname, '../../..')
const ler = (arquivo: string) => readFileSync(path.join(raiz, arquivo), 'utf8')

/** Um `document.cookie` de mentira: grava, sobrescreve e apaga com Max-Age=0. */
function poteDeCookies(inicial: Record<string, string> = {}) {
  const pote = new Map(Object.entries(inicial))
  return {
    pote,
    get cookie() {
      return [...pote].map(([nome, valor]) => `${nome}=${valor}`).join('; ')
    },
    set cookie(linha: string) {
      const [par, ...atributos] = linha.split(';').map(parte => parte.trim())
      const igual = par.indexOf('=')
      const nome = par.slice(0, igual)
      const valor = par.slice(igual + 1)
      if (atributos.some(a => a.toLowerCase() === 'max-age=0')) pote.delete(nome)
      else pote.set(nome, valor)
    },
  }
}

type Janela = Record<string, unknown> & {
  dataLayer?: unknown[]
  fbq?: ((...args: unknown[]) => void) & { queue?: unknown[][] }
  clarity?: ((...args: unknown[]) => void) & { q?: unknown[][] }
}

/** Roda o trecho do `<head>` numa janela de mentira. */
function rodarTrechoInicial(cookie: string, janela: Janela = {}): Janela {
  new Function('window', 'document', scriptDoConsentimentoInicial())(janela, { cookie })
  return janela
}

/** Os argumentos de um comando do Google guardado no dataLayer. */
const comando = (item: unknown) => Array.from(item as ArrayLike<unknown>)

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('lerEscolha', () => {
  it('lê aceito e recusado no meio de outros cookies', () => {
    expect(lerEscolha(`_ga=GA1.1.1; ${COOKIE_DA_ESCOLHA}=aceito; _fbp=fb.1`)).toBe('aceito')
    expect(lerEscolha(`${COOKIE_DA_ESCOLHA}=recusado`)).toBe('recusado')
  })

  it('sem escolha, ou com valor estranho, é null', () => {
    expect(lerEscolha('')).toBeNull()
    expect(lerEscolha(undefined)).toBeNull()
    expect(lerEscolha(`${COOKIE_DA_ESCOLHA}=talvez`)).toBeNull()
    expect(lerEscolha(`x${COOKIE_DA_ESCOLHA}=aceito`)).toBeNull()
  })
})

describe('trecho do <head>, antes do GTM', () => {
  it('sem aceite: Google sem armazenamento, Meta sem cookie, Clarity sem consentimento', () => {
    const janela = rodarTrechoInicial('')

    expect(janela.dataLayer).toHaveLength(1)
    expect(comando(janela.dataLayer![0])).toEqual([
      'consent',
      'default',
      { ad_storage: 'denied', analytics_storage: 'denied' },
    ])
    // A fila padrão da Meta, que o modelo do GTM reaproveita.
    expect(janela.fbq?.queue?.map(comando)).toEqual([['set', 'firstPartyCookies', false]])
    expect(janela.clarity?.q?.map(comando)).toEqual([['consent', false]])
  })

  it('com aceite: só o Consent Mode em granted, Meta e Clarity carregam como sempre', () => {
    const janela = rodarTrechoInicial(`${COOKIE_DA_ESCOLHA}=aceito`)

    expect(comando(janela.dataLayer![0])).toEqual([
      'consent',
      'default',
      { ad_storage: 'granted', analytics_storage: 'granted' },
    ])
    expect(janela.fbq).toBeUndefined()
    expect(janela.clarity).toBeUndefined()
  })

  it('recusado conta como sem aceite', () => {
    const janela = rodarTrechoInicial(`${COOKIE_DA_ESCOLHA}=recusado`)
    expect(comando(janela.dataLayer![0])[2]).toEqual({ ad_storage: 'denied', analytics_storage: 'denied' })
  })

  it('não cria window.gtag (cada evento do pushEvent iria em dobro para o GA4)', () => {
    expect(rodarTrechoInicial('').gtag).toBeUndefined()
  })

  it('preserva um fbq que já exista e só acrescenta o pedido de não gravar cookie', () => {
    const chamadas: unknown[][] = []
    const fbq = Object.assign((...args: unknown[]) => chamadas.push(args), { queue: [] })
    rodarTrechoInicial('', { fbq })
    expect(chamadas).toEqual([['set', 'firstPartyCookies', false]])
  })

  it('vai no mesmo trecho e antes do bootstrap do GTM', () => {
    const fonte = ler('src/components/analytics/google-tag-manager.tsx')
    const consentimento = fonte.indexOf('${scriptDoConsentimentoInicial()}')
    const gtm = fonte.indexOf("'gtm.start'")
    expect(consentimento).toBeGreaterThan(-1)
    expect(gtm).toBeGreaterThan(consentimento)
  })
})

describe('registrarEscolha', () => {
  function prepararJanela(cookiesIniciais: Record<string, string> = {}) {
    const documento = poteDeCookies(cookiesIniciais)
    const chamadas = { fbq: [] as unknown[][], clarity: [] as unknown[][], oaiq: [] as unknown[][] }
    const eventos: string[] = []
    const janela = {
      location: { protocol: 'https:', hostname: 'www.attraveiculos.com.br' },
      dataLayer: [] as unknown[],
      fbq: (...args: unknown[]) => chamadas.fbq.push(args),
      clarity: (...args: unknown[]) => chamadas.clarity.push(args),
      oaiq: (...args: unknown[]) => chamadas.oaiq.push(args),
      dispatchEvent: (evento: CustomEvent) => eventos.push(`${evento.type}:${evento.detail}`),
    }
    vi.stubGlobal('window', janela)
    vi.stubGlobal('document', documento)
    return { documento, chamadas, eventos, janela }
  }

  it('aceito: guarda a escolha por um ano e libera o armazenamento das quatro ferramentas', () => {
    const { documento, chamadas, eventos, janela } = prepararJanela()
    registrarEscolha('aceito')

    expect(documento.pote.get(COOKIE_DA_ESCOLHA)).toBe('aceito')
    expect(comando(janela.dataLayer.at(-1))).toEqual([
      'consent',
      'update',
      { ad_storage: 'granted', analytics_storage: 'granted' },
    ])
    expect(chamadas.fbq).toEqual([['set', 'firstPartyCookies', true]])
    expect(chamadas.clarity).toEqual([['consent', true]])
    expect(chamadas.oaiq).toEqual([['consent', true]])
    expect(eventos).toEqual([`${EVENTO_DA_ESCOLHA}:aceito`])
  })

  it('recusado: nega o armazenamento e apaga os cookies de medição já gravados', () => {
    const { documento, chamadas, janela } = prepararJanela({
      _ga: 'GA1.1.123',
      _ga_0BW7NRWZ0M: 'GS1',
      _gcl_au: '1.1',
      _fbp: 'fb.1.2',
      _clck: 'abc',
      __obref: 'x',
      attra_visitor: 'fica',
    })
    registrarEscolha('recusado')

    expect(comando(janela.dataLayer.at(-1))[2]).toEqual({ ad_storage: 'denied', analytics_storage: 'denied' })
    expect(chamadas.fbq).toEqual([['set', 'firstPartyCookies', false]])
    expect(chamadas.clarity).toEqual([['consent', false]])
    expect(chamadas.oaiq).toEqual([['consent', false]])
    expect([...documento.pote.keys()].sort()).toEqual([COOKIE_DA_ESCOLHA, 'attra_visitor'].sort())
  })

  it('sem as ferramentas na página, só grava a escolha', () => {
    const documento = poteDeCookies()
    vi.stubGlobal('window', {
      location: { protocol: 'https:', hostname: 'attraveiculos.com.br' },
      dispatchEvent: () => true,
    })
    vi.stubGlobal('document', documento)
    expect(() => registrarEscolha('aceito')).not.toThrow()
    expect(documento.pote.get(COOKIE_DA_ESCOLHA)).toBe('aceito')
  })
})

describe('cookies de medição', () => {
  it('reconhece os cookies das ferramentas e deixa os do site', () => {
    expect(
      cookiesDeMedicao('_ga=1; _ga_0BW7NRWZ0M=2; _gcl_au=3; _fbp=4; _fbc=5; _clck=6; _clsk=7; __obref=8; attra_cookies=aceito; tema=escuro'),
    ).toEqual(['_ga', '_ga_0BW7NRWZ0M', '_gcl_au', '_fbp', '_fbc', '_clck', '_clsk', '__obref'])
  })

  it('tenta apagar no host e em cada domínio acima dele', () => {
    expect(dominiosDoCookie('www.attraveiculos.com.br')).toEqual([
      '.www.attraveiculos.com.br',
      '.attraveiculos.com.br',
      '.com.br',
    ])
  })
})

describe('o que fica de fora até o aceite', () => {
  it('o pixel da OpenAI só carrega com o aceite (o SDK não tem modo sem armazenamento)', () => {
    const fonte = ler('src/components/analytics/openai-pixel.tsx')
    expect(fonte).toContain("escolha !== 'aceito'")
    expect(fonte).toContain('oaiq("consent",true)')
  })

  it('o aviso fica no layout raiz e o link de preferências no rodapé', () => {
    expect(ler('src/app/layout.tsx')).toContain('<AvisoDeCookies />')
    expect(ler('src/components/layout/footer.tsx')).toContain('Preferências de cookies')
  })

  it('o texto do aviso diz o que acontece e não tem travessão', () => {
    const texto = Object.values(TEXTO_DO_AVISO).join('')
    expect(texto).toContain('só ficam salvos no seu navegador se você aceitar')
    // Continuar navegando não é aceite: o texto não pode dizer que é.
    expect(texto).not.toMatch(/continuar navegando/i)
    expect(texto).not.toMatch(/—| – /)
  })
})

describe('política de privacidade', () => {
  const pagina = ler('src/app/(main)/politica-privacidade/page.tsx')
  const secao = pagina.slice(pagina.indexOf("title: '5. Cookies e Medição do Site'"), pagina.indexOf("title: '6. Compartilhamento"))

  it('tem a seção de cookies, com âncora para o link do aviso', () => {
    expect(secao.length).toBeGreaterThan(0)
    expect(pagina).toContain("id: 'cookies'")
    expect(ler('src/components/privacidade/aviso-de-cookies.tsx')).toContain('/politica-privacidade#cookies')
  })

  it('nomeia as quatro ferramentas, a escolha, a medição do próprio site e a base legal', () => {
    for (const trecho of [
      'Google Analytics e Google Ads',
      'Meta (Facebook e Instagram)',
      'Microsoft Clarity',
      'OpenAI',
      'Preferências de cookies',
      'Medição do próprio site',
      'Base legal',
    ]) {
      expect(secao).toContain(trecho)
    }
  })

  it('sem travessão', () => {
    expect(secao).not.toMatch(/—| – /)
  })
})
