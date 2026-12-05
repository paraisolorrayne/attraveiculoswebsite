/**
 * localStorage e sessionStorage que nunca lançam.
 *
 * No Safari com "Bloquear todos os cookies" (e no Chrome com cookies
 * bloqueados), só ler `window.localStorage` já lança SecurityError. Lido sem
 * proteção num efeito do React, isso derruba a página inteira. Aqui, se o
 * armazenamento do navegador não responde, o valor fica na memória da página
 * e some quando ela fecha, que é o máximo possível nesse caso.
 */

export type AreaDeArmazenamento = 'local' | 'sessao'

const memoria: Record<AreaDeArmazenamento, Map<string, string>> = {
  local: new Map(),
  sessao: new Map(),
}

function area(qual: AreaDeArmazenamento): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return qual === 'local' ? window.localStorage : window.sessionStorage
  } catch {
    return null
  }
}

export function lerGuardado(qual: AreaDeArmazenamento, chave: string): string | null {
  const a = area(qual)
  if (a) {
    try {
      // Sem valor no navegador, vale o da memória: a leitura pode funcionar e
      // a gravação falhar (cota cheia, Safari privado antigo), e aí o que foi
      // "guardado" só existe aqui.
      return a.getItem(chave) ?? memoria[qual].get(chave) ?? null
    } catch {
      // cai para a memória
    }
  }
  return memoria[qual].get(chave) ?? null
}

export function guardar(qual: AreaDeArmazenamento, chave: string, valor: string): void {
  memoria[qual].set(chave, valor)
  const a = area(qual)
  if (!a) return
  try {
    a.setItem(chave, valor)
  } catch {
    // cota cheia ou armazenamento barrado: fica a memória
  }
}
