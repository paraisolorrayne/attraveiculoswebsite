import { describe, expect, it } from 'vitest'
import { descricaoDaFicha } from '../descricao-da-ficha'
import { buildVehiclePageSchemas, buildVehicleSchema } from '../vehicle-schema'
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
    expect(veiculo.offers.availableAtOrFrom?.['@id']).toMatch(/\/#organization$/)
  })

  // Handoff de AEO (06/12/2026), T1: a ficha publicava um Vehicle e um Product,
  // cada um com a sua Offer, e a IA via dois itens à venda na mesma página.
  it('uma única entidade à venda, com uma única Offer', () => {
    const schemas = buildVehiclePageSchemas(gla, [{ question: 'Aceita troca?', answer: 'Sim.' }], '2026-12-06T12:00:00.000Z')
    const tipos = schemas.map(s => (s as { '@type': string })['@type'])
    expect(tipos.filter(t => t === 'Vehicle' || t === 'Product' || t === 'Car')).toEqual(['Vehicle'])
    const ofertas = JSON.stringify(schemas).match(/"@type":"Offer"/g) ?? []
    expect(ofertas).toHaveLength(1)
  })

  it('a oferta aponta o vendedor pelo @id da organização, sem repetir a loja', () => {
    const { offers } = buildVehicleSchema(gla) as unknown as { offers: Record<string, unknown> }
    expect(offers.seller).toEqual({ '@id': 'https://attraveiculos.com.br/#organization' })
    expect(offers).toMatchObject({
      price: 299000,
      priceCurrency: 'BRL',
      availability: 'https://schema.org/InStock',
      areaServed: { '@type': 'Country', name: 'Brasil' },
    })
  })

  it('o Vehicle leva os campos de produto que estavam no Product', () => {
    const v = buildVehicleSchema(gla) as unknown as Record<string, unknown>
    expect(v.sku).toBe('900002')
    expect(v.mpn).toBe('900002')
  })

  it('carro vendido sai como SoldOut, não OutOfStock', () => {
    const { offers, description } = buildVehicleSchema({ ...gla, status: 'sold' } as Vehicle) as unknown as {
      offers: { availability: string }
      description: string
    }
    expect(offers.availability).toBe('https://schema.org/SoldOut')
    expect(description).toContain('vendido pela Attra')
  })
})
