import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { ehFalhaDeRede } from '../falha-de-rede'

/**
 * Pedido que não saiu por bloqueador de anúncio, rede caindo ou página
 * fechando não é erro do site.
 *
 * Com um bloqueador (uBlock e outros barram endereços com "tracking"), o
 * console mostrava "[VisitorTracking] Init error: TypeError: Failed to fetch" e
 * "[GeoLocation] Error fetching location" em toda página (auditoria de
 * 04/12/2026). É o tipo de coisa que alguém de fora fotografa como "erro".
 */
describe('ehFalhaDeRede', () => {
  it.each([
    ['Chrome', new TypeError('Failed to fetch')],
    ['Safari', new TypeError('Load failed')],
    ['Firefox', new TypeError('NetworkError when attempting to fetch resource.')],
    ['Node/undici', new TypeError('fetch failed')],
  ])('reconhece a falha de rede do %s', (_, erro) => {
    expect(ehFalhaDeRede(erro)).toBe(true)
  })

  it('reconhece pedido cancelado ou estourado', () => {
    expect(ehFalhaDeRede(new DOMException('The operation was aborted.', 'AbortError'))).toBe(true)
    expect(ehFalhaDeRede(new DOMException('signal timed out', 'TimeoutError'))).toBe(true)
  })

  it('não esconde erro de verdade', () => {
    expect(ehFalhaDeRede(new TypeError("Cannot read properties of undefined (reading 'id')"))).toBe(false)
    expect(ehFalhaDeRede(new SyntaxError('Unexpected token < in JSON'))).toBe(false)
    expect(ehFalhaDeRede('qualquer coisa')).toBe(false)
    expect(ehFalhaDeRede(null)).toBe(false)
  })
})

describe('rastreio de visitas e localização', () => {
  const raiz = path.resolve(__dirname, '../../..')
  const fontes = ['src/components/providers/visitor-tracking-provider.tsx', 'src/lib/webhook.ts'].map((f) => [
    f,
    readFileSync(path.join(raiz, f), 'utf8'),
  ])

  it.each(fontes)('%s não manda falha de rede ao console como erro', (_, fonte) => {
    // Todo console.error que fica num catch (try/catch ou .catch da promessa)
    // passa antes por ehFalhaDeRede.
    const blocos = [
      ...fonte.matchAll(/catch\s*\(\s*(\w+)\s*\)\s*\{([\s\S]*?)\n\s*\}/g),
      ...fonte.matchAll(/\.catch\(\s*\(?\s*(\w+)\s*\)?\s*=>\s*(\{[\s\S]*?\n\s*\}|[^\n]*)/g),
    ]
    const semFiltro = blocos.filter(([, nome, corpo]) => /console\.error/.test(corpo) && !new RegExp(`ehFalhaDeRede\\(${nome}\\)`).test(corpo))
    expect(semFiltro.map(([b]) => b.slice(0, 120))).toEqual([])
  })
})
