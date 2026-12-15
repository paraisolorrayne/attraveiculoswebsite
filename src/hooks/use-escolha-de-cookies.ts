'use client'

import { useSyncExternalStore } from 'react'
import { EVENTO_DA_ESCOLHA, escolhaAtual, type Escolha } from '@/lib/consentimento'

function assinar(avisar: () => void): () => void {
  window.addEventListener(EVENTO_DA_ESCOLHA, avisar)
  return () => window.removeEventListener(EVENTO_DA_ESCOLHA, avisar)
}

/** No servidor não há cookie para ler: "ainda não sei". */
function noServidor(): undefined {
  return undefined
}

/**
 * A escolha do aviso de cookies neste navegador.
 *
 * `undefined` no servidor e na hidratação, depois a escolha ou `null` para
 * quem ainda não escolheu. Muda na hora em que a pessoa clica no aviso, sem
 * recarregar a página.
 */
export function useEscolhaDeCookies(): Escolha | null | undefined {
  return useSyncExternalStore(assinar, escolhaAtual, noServidor)
}
