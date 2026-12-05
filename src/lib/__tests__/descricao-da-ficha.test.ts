import { describe, expect, it } from 'vitest'
import { descricaoDaFicha } from '../descricao-da-ficha'
import { buildVehicleSchema, buildVehicleProductSchema } from '../vehicle-schema'
import type { Vehicle } from '@/types'

/**
 * Descrição da ficha (meta description, prévia de link e cartão).
 *
 * Em 04/12/2026 o Muse (Meta), perguntado por "SUV que não seja de portal, nem
 * popular", recomendou a GLA 200 de outra loja de Uberlândia; a da Attra só
 * apareceu quando pedida pelo nome. A ficha dizia o modelo, mas não o tipo
 * (SUV), e a prévia de link (og:description) era o texto genérico montado da
 * AutoConf, com o modelo repetido e sem a loja nem a cidade.
 */

// Carro de ficção (o repositório é público).
const gla = {
  id: '900002',
  slug: 'mercedes-gla-200-2026-900002',
  brand: 'Mercedes-Benz',
  model: 'GLA 200',
  version: 'AMG Line',
  year_manufacture: 2025,
  year_model: 2026,
  mileage: 13530,
  price: 299000,
  color: 'Preto',
  body_type: 'SUV',
  is_new: false,
  status: 'available',
  photos: ['https://exemplo.com/foto-1.jpg'],
} as unknown as Vehicle

describe('descricaoDaFicha', () => {
  it('diz o tipo, a loja e a cidade', () => {
    const d = descricaoDaFicha(gla)
    expect(d).toMatch(/^SUV /)
    expect(d).toContain('na Attra Veículos em Uberlândia (MG)')
    expect(d).toContain('13.530 km')
    expect(d).toContain('R$ 299.000')
  })

  it('cabe no limite do Google sem perder a loja e a cidade', () => {
    const nomeComprido = { ...gla, model: 'GLA 200 Turbo', version: 'AMG Line Edition 1.3 16V TB Automático Híbrido' } as Vehicle
    const d = descricaoDaFicha(nomeComprido)
    expect(d.length).toBeLessThanOrEqual(155)
    expect(d).toContain('Attra Veículos em Uberlândia')
  })

  it('sem tipo claro (vazio ou ambíguo), não inventa', () => {
    expect(descricaoDaFicha({ ...gla, body_type: '' } as Vehicle)).toMatch(/^Mercedes/)
    expect(descricaoDaFicha({ ...gla, body_type: 'Cupê / Conversível' } as Vehicle)).toMatch(/^Mercedes/)
  })

  it('carro zero quilômetro e preço sob consulta', () => {
    const d = descricaoDaFicha({ ...gla, is_new: true, mileage: 0, price: 0 } as Vehicle)
    expect(d).toContain('0 km')
    expect(d).not.toContain('R$')
  })

  it('sem travessão', () => {
    expect(descricaoDaFicha(gla)).not.toMatch(/—| – /)
  })
})

describe('JSON-LD da ficha', () => {
  it('a oferta diz onde o carro está: a loja (AutoDealer com endereço)', () => {
    const veiculo = buildVehicleSchema(gla) as { offers: { availableAtOrFrom?: { '@id': string } } }
    const produto = buildVehicleProductSchema(gla) as { offers: { availableAtOrFrom?: { '@id': string } } }
    expect(veiculo.offers.availableAtOrFrom?.['@id']).toMatch(/\/#organization$/)
    expect(produto.offers.availableAtOrFrom?.['@id']).toMatch(/\/#organization$/)
  })
})
