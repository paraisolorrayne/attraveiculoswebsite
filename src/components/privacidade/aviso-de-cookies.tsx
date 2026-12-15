'use client'

import Link from 'next/link'
import { useEffect, useState, type CSSProperties } from 'react'
import { usePathname } from 'next/navigation'
import { EVENTO_ABRIR_PREFERENCIAS, registrarEscolha, type Escolha } from '@/lib/consentimento'
import { useEscolhaDeCookies } from '@/hooks/use-escolha-de-cookies'

/**
 * O texto do aviso, no tom do da Shift (pedido de 15/12/2026), mas dizendo o
 * que acontece de verdade aqui: as ferramentas medem a visita de qualquer
 * jeito, e só o clique em "Aceitar" deixa os cookies delas salvos. Continuar
 * navegando NÃO conta como aceite.
 */
export const TEXTO_DO_AVISO = {
  antes: 'Este site usa cookies e outras tecnologias para medir as visitas e os anúncios, conforme a nossa ',
  link: 'Política de Privacidade',
  depois: '. Eles só ficam salvos no seu navegador se você aceitar.',
} as const

/**
 * Aviso de cookies (15/12/2026).
 *
 * Faixa fina e escura no pé da tela, igual nos dois temas, como a da Shift.
 * Aparece para quem ainda não escolheu e volta pelo link "Preferências de
 * cookies" do rodapé. Recusar é um clique, como aceitar. Fora do admin, que é
 * da equipe.
 *
 * No celular a faixa fica acima da barra de abas (que não existe em /links).
 * Enquanto ela está aberta, o botão flutuante do WhatsApp sobe para não ficar
 * por baixo dela (regra `html[data-aviso-cookies]` em globals.css).
 */
export function AvisoDeCookies() {
  const pathname = usePathname() ?? ''
  const escolha = useEscolhaDeCookies()
  const [reaberto, setReaberto] = useState(false)

  useEffect(() => {
    const abrir = () => setReaberto(true)
    window.addEventListener(EVENTO_ABRIR_PREFERENCIAS, abrir)
    return () => window.removeEventListener(EVENTO_ABRIR_PREFERENCIAS, abrir)
  }, [])

  const visivel = (escolha === null || reaberto) && !pathname.startsWith('/admin')

  useEffect(() => {
    document.documentElement.toggleAttribute('data-aviso-cookies', visivel)
    return () => document.documentElement.removeAttribute('data-aviso-cookies')
  }, [visivel])

  if (!visivel) return null

  const temBarraDeAbas = !pathname.startsWith('/links')
  const distancia = temBarraDeAbas ? 'calc(4rem + env(safe-area-inset-bottom))' : 'env(safe-area-inset-bottom)'

  const escolher = (opcao: Escolha) => {
    registrarEscolha(opcao)
    setReaberto(false)
  }

  return (
    <div
      role="region"
      aria-label="Aviso de cookies"
      style={{ '--aviso-distancia': distancia } as CSSProperties}
      className="fixed inset-x-0 z-[60] bottom-[var(--aviso-distancia)] lg:bottom-0 bg-black/85 text-white backdrop-blur-sm"
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-6 lg:px-6">
        <p className="flex-1 text-xs leading-relaxed text-white/80 sm:text-[13px]">
          {TEXTO_DO_AVISO.antes}
          <Link href="/politica-privacidade#cookies" className="text-white underline underline-offset-2 hover:text-white/70">
            {TEXTO_DO_AVISO.link}
          </Link>
          {TEXTO_DO_AVISO.depois}
        </p>
        <div className="flex shrink-0 items-center justify-end gap-4">
          <button
            type="button"
            onClick={() => escolher('recusado')}
            className="alvo-toque text-xs text-white/70 underline underline-offset-2 hover:text-white sm:text-[13px]"
          >
            Recusar
          </button>
          <button
            type="button"
            onClick={() => escolher('aceito')}
            className="rounded-md bg-white px-5 py-2 text-xs font-medium text-black transition-colors hover:bg-white/85 sm:text-[13px]"
          >
            Aceitar
          </button>
        </div>
      </div>
    </div>
  )
}

/** Reabre o aviso. Usado pelo link do rodapé. */
export function abrirPreferenciasDeCookies(): void {
  window.dispatchEvent(new Event(EVENTO_ABRIR_PREFERENCIAS))
}
