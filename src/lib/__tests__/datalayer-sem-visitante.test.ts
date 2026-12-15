import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CAMPOS_DO_VISITANTE, semDadosDoVisitante } from '../datalayer-sem-visitante'

/**
 * O dataLayer não leva o ID do visitante, o da sessão, a cidade nem o
 * aparelho (15/12/2026). Nenhuma tag do GTM lê esses campos, e o dataLayer é
 * público no console. Ver src/lib/datalayer-sem-visitante.ts.
 */

const raiz = path.resolve(__dirname, '../../..')

describe('semDadosDoVisitante', () => {
  it('tira os campos do visitante e mantém o resto', () => {
    expect(
      semDadosDoVisitante({
        event: 'interaction_whatsapp',
        visitor_id: 'v-1',
        session_id: 's-1',
        user_city: 'Uberlândia',
        user_region: 'MG',
        user_country: 'BR',
        device_type: 'mobile',
        browser_name: 'Safari',
        vehicle_id: '1006232',
        utm_source: 'instagram',
      }),
    ).toEqual({ event: 'interaction_whatsapp', vehicle_id: '1006232', utm_source: 'instagram' })
  })
})

describe('o que chega ao dataLayer', () => {
  let dataLayer: Record<string, unknown>[]

  beforeEach(() => {
    vi.resetModules()
    dataLayer = []
    const memoria = new Map<string, string>()
    const armazenamento = {
      getItem: (k: string) => memoria.get(k) ?? null,
      setItem: (k: string, v: string) => void memoria.set(k, v),
      removeItem: (k: string) => void memoria.delete(k),
    }
    vi.stubGlobal('window', { dataLayer, localStorage: armazenamento, sessionStorage: armazenamento })
    vi.stubGlobal('localStorage', armazenamento)
    vi.stubGlobal('sessionStorage', armazenamento)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const semCampoDoVisitante = () => {
    for (const item of dataLayer) {
      for (const campo of CAMPOS_DO_VISITANTE) expect(item).not.toHaveProperty(campo)
    }
  }

  it('evento com o contexto completo do visitante sai sem os campos dele', async () => {
    const { pushAnalyticsEvent } = await import('@/hooks/use-analytics')
    pushAnalyticsEvent('comparar_veiculos', { quantidade: 3 }, {
      visitorId: 'v-1',
      sessionId: 's-1',
      geolocation: { city: 'Uberlândia', region: 'MG', country: 'BR' },
      device: { type: 'mobile', browser: 'Safari', os: 'iOS' },
      traffic: { utmSource: 'instagram' },
    } as never)

    expect(dataLayer).toEqual([{ event: 'comparar_veiculos', quantidade: 3, utm_source: 'instagram' }])
  })

  it('session_start e visitor_identified saem sem ID, cidade e aparelho', async () => {
    const { pushSessionStartEvent, pushVisitorIdentifiedEvent, setGA4UserProperties } = await import(
      '@/hooks/use-analytics'
    )
    pushSessionStartEvent({ utm_source: 'google', utm_medium: 'cpc', utm_campaign: null })
    pushVisitorIdentifiedEvent('form', true, true, false)
    setGA4UserProperties({ user_identified: true, user_city: 'Uberlândia', user_region: 'MG' })

    expect(dataLayer.map(item => item.event)).toEqual(['session_start', 'visitor_identified', 'user_properties_set'])
    expect(dataLayer[0]).toMatchObject({ utm_source: 'google', utm_medium: 'cpc' })
    expect(dataLayer[2]).toEqual({ event: 'user_properties_set', user_properties: { user_identified: true } })
    semCampoDoVisitante()
  })

  it('o envio de interações do rastreio de visitas passa pelo mesmo filtro', () => {
    const fonte = readFileSync(path.join(raiz, 'src/components/providers/visitor-tracking-provider.tsx'), 'utf8')
    expect(fonte).toContain('window.dataLayer.push(semDadosDoVisitante({')
    expect(fonte).not.toMatch(/visitor_id: visitorIdRef\.current/)
  })
})
