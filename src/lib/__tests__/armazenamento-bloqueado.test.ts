import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Site com o armazenamento do navegador bloqueado.
 *
 * No Safari com "Bloquear todos os cookies" (e no Chrome com cookies
 * bloqueados), só LER `window.localStorage` já lança SecurityError. O
 * rastreio de visitas lia `sessionStorage` e `localStorage` sem try/catch num
 * efeito que roda em toda página, e o React trocava a página inteira por
 * "Application error: a client-side exception has occurred" (achado em
 * 04/12/2026). Com o armazenamento barrado, tudo segue na memória da página.
 */

const barrado = () => {
  throw new DOMException('The operation is insecure.', 'SecurityError')
}

class ArmazenamentoFalso {
  dados = new Map<string, string>()
  getItem(k: string) {
    return this.dados.has(k) ? this.dados.get(k)! : null
  }
  setItem(k: string, v: string) {
    this.dados.set(k, String(v))
  }
  removeItem(k: string) {
    this.dados.delete(k)
  }
}

function definirArmazenamento(local: () => unknown, sessao: () => unknown) {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: local })
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get: sessao })
}

beforeEach(() => {
  vi.resetModules()
  vi.stubGlobal('window', globalThis)
  vi.stubGlobal('dataLayer', [])
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete (globalThis as Record<string, unknown>).localStorage
  delete (globalThis as Record<string, unknown>).sessionStorage
})

describe('com o armazenamento barrado', () => {
  beforeEach(() => definirArmazenamento(barrado, barrado))

  it('a sessão existe e continua a mesma enquanto a página está aberta', async () => {
    const t = await import('../visitor-tracking')
    const primeira = t.getSessionId()
    expect(primeira).not.toBe('')
    expect(t.getSessionId()).toBe(primeira)
  })

  it('os ids gravados voltam pela memória da página', async () => {
    const t = await import('../visitor-tracking')
    t.setFingerprintDbId('fp-1')
    t.setSessionDbId('s-1')
    t.setStoredVisitorId('v-1')
    expect(t.getFingerprintDbId()).toBe('fp-1')
    expect(t.getSessionDbId()).toBe('s-1')
    expect(t.getStoredVisitorId()).toBe('v-1')
  })

  it('histórico, tempo na página e contagem de visitas não lançam', async () => {
    const t = await import('../visitor-tracking')
    t.recordPageVisit('/veiculos', 'listing')
    t.updateLastPageDwell(1500)
    expect(t.getPageHistory()).toHaveLength(1)
    expect(t.getAndIncrementVisitCount()).toBe(1)
    expect(t.getAndIncrementVisitCount()).toBe(2)
    expect(t.collectBehavioralSignals().totalDwellTimeMs).toBe(1500)
  })

  it('o aviso de lead abandonado sai uma vez só', async () => {
    const t = await import('../visitor-tracking')
    expect(t.jaEnviouLeadAbandonado()).toBe(false)
    t.marcarLeadAbandonadoEnviado()
    expect(t.jaEnviouLeadAbandonado()).toBe(true)
  })

  it('o início de sessão vai ao dataLayer sem lançar', async () => {
    const { pushSessionStartEvent } = await import('../../hooks/use-analytics')
    expect(() => pushSessionStartEvent('v-1', 's-1')).not.toThrow()
    const eventos = (globalThis as unknown as { dataLayer: Record<string, unknown>[] }).dataLayer
    expect(eventos.some((e) => e.is_new_visitor === true)).toBe(true)
  })
})

describe('com leitura que funciona e gravação que falha (cota cheia, Safari privado antigo)', () => {
  it('a sessão continua a mesma: o que não gravou fica na memória e volta na leitura', async () => {
    const soLeitura = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      },
    }
    definirArmazenamento(() => soLeitura, () => soLeitura)
    const t = await import('../visitor-tracking')
    const primeira = t.getSessionId()
    expect(t.getSessionId()).toBe(primeira)
    t.marcarLeadAbandonadoEnviado()
    expect(t.jaEnviouLeadAbandonado()).toBe(true)
  })
})

describe('com o armazenamento funcionando', () => {
  it('a sessão e os ids continuam no armazenamento do navegador', async () => {
    const local = new ArmazenamentoFalso()
    const sessao = new ArmazenamentoFalso()
    definirArmazenamento(() => local, () => sessao)
    const t = await import('../visitor-tracking')
    const id = t.getSessionId()
    t.setFingerprintDbId('fp-2')
    t.marcarLeadAbandonadoEnviado()
    expect([...sessao.dados.values()]).toContain(id)
    expect([...local.dados.values()]).toContain('fp-2')
    expect(sessao.getItem('abandoned_lead_sent')).toBe('true')
  })
})
