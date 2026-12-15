'use client'

import Script from 'next/script'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { EVENTOS_OPENAI } from '@/lib/openai-pixel'
import { useEscolhaDeCookies } from '@/hooks/use-escolha-de-cookies'

/**
 * Pixel do OpenAI Ads.
 *
 * Ligado por `NEXT_PUBLIC_OPENAI_PIXEL_ID`. Sem a variável, nada é carregado —
 * mesmo padrão do GTM e do Clarity aqui do lado, e o que permite desligar a
 * medição sem deploy.
 *
 * `debug` fica ligado APENAS fora de produção. O trecho que a OpenAI entrega
 * vem com `debug:true`, o que é útil para conferir a instalação e ruim para o
 * visitante: enche o console e não tem função nenhuma no ar.
 *
 * `afterInteractive` e não `beforeInteractive`, apesar de a documentação pedir
 * "no head, perto do topo". O motivo é que o próprio trecho da OpenAI cria uma
 * FILA (`q.q.push`) antes do SDK carregar — qualquer `oaiq(...)` disparado
 * cedo fica guardado e é processado depois. Então não há evento perdido, e o
 * carregamento deixa de competir com a renderização da página.
 */

const PIXEL_ID = process.env.NEXT_PUBLIC_OPENAI_PIXEL_ID

type Oaiq = (...args: unknown[]) => void

declare global {
  interface Window {
    oaiq?: Oaiq
  }
}

/**
 * Dispara um evento de conversão. Seguro de chamar de qualquer lugar: se o
 * pixel não estiver configurado, vira no-op em vez de quebrar a página.
 *
 * Não engole erro em silêncio no desenvolvimento — se a chamada falhar, o
 * console avisa, senão um evento quebrado passa despercebido até alguém
 * comparar relatório de mídia com o CRM.
 */
export function medirOpenAI(
  evento: string,
  parametros: Record<string, unknown> = {},
): void {
  if (typeof window === 'undefined' || !window.oaiq) return
  try {
    window.oaiq('measure', evento, parametros)
  } catch (erro) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[OpenAI Pixel] falha ao medir', evento, erro)
    }
  }
}

/**
 * O lead de formulário enviado, no formato que o SDK aceita. Clique no WhatsApp
 * não é lead e não chama isto (src/lib/__tests__/clique-nao-e-lead.test.ts).
 * Ver src/lib/openai-pixel.ts.
 */
export function medirLeadOpenAI(): void {
  medirOpenAI(EVENTOS_OPENAI.lead.evento, EVENTOS_OPENAI.lead.parametros)
}

/** Dispara `page_viewed` a cada rota — inclusive nas trocas sem recarregar. */
function PageViewTracker() {
  const pathname = usePathname()

  useEffect(() => {
    // O site é uma SPA: sem isto, só a primeira página da visita seria contada,
    // e quem entra pelo anúncio e navega até a ficha do carro apareceria como
    // uma visualização só.
    medirOpenAI(EVENTOS_OPENAI.paginaVista.evento, EVENTOS_OPENAI.paginaVista.parametros)
  }, [pathname])

  return null
}

/*
 * Clique no WhatsApp não mede lead (27/11/2026). Até essa data, um ouvinte aqui
 * mandava `lead_created` a cada clique em link de WhatsApp, e a OpenAI contava
 * como lead quem só clicou. A Attra conta o lead quando ele chega ao vendedor.
 */

/*
 * Só depois do aceite do aviso de cookies (15/12/2026). A regra da Attra é
 * "carrega tudo e o aceite só mantém o salvamento", mas o SDK da OpenAI não
 * tem modo sem armazenamento: `oaiq('consent', false)` corta o envio inteiro.
 * Então, para não salvar nada sem o aceite, ele nem carrega. Quem aceita no
 * meio da visita passa a ser medido dali em diante, sem recarregar a página.
 * O `oaiq("consent",true)` depois do `init` desfaz uma recusa anterior, que o
 * SDK guarda sozinho no localStorage. Ver src/lib/consentimento.ts.
 */
export function OpenAIPixel() {
  const escolha = useEscolhaDeCookies()
  if (!PIXEL_ID || escolha !== 'aceito') return null

  const debug = process.env.NODE_ENV !== 'production'

  return (
    <>
      <Script id="openai-pixel" strategy="afterInteractive">
        {`!function(w,d,s,u){if(w.oaiq)return;var q=function(){q.q.push(arguments)};q.q=[];w.oaiq=q;var j=d.createElement(s);j.async=1;j.src=u;var f=d.getElementsByTagName(s)[0];f.parentNode.insertBefore(j,f)}(window,document,"script","https://bzrcdn.openai.com/sdk/oaiq.min.js");oaiq("init",{pixelId:${JSON.stringify(PIXEL_ID)},debug:${debug}});oaiq("consent",true);`}
      </Script>
      <PageViewTracker />
    </>
  )
}
