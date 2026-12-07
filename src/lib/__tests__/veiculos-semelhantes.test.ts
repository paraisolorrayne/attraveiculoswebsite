import { describe, it, expect } from 'vitest'
import { descreverSimilares, faixaDePreco, lerSlug, ordenarPorSemelhanca, semelhantesDoSlug, semelhantesDoVeiculo, similaresDoModeloSemEstoque, valorCurto } from '../veiculos-semelhantes'
import type { Vehicle } from '@/types'

function v(brand: string, model: string, year: number, price: number, id = String(Math.abs(price))): Vehicle {
  return {
    id, slug: `${brand}-${model}-${year}-${id}`.toLowerCase(), brand, model, version: null,
    year_manufacture: year, year_model: year, color: 'Preto', mileage: 1000,
    fuel_type: 'Gasolina', transmission: 'Automático', price, category: 'sports',
    body_type: 'Cupê', doors: 2, location_id: '1', photos: ['https://cdn/1.jpg'],
    videos: null, options: null, description: 'd', seo_title: null, seo_description: null,
    status: 'available', is_new: false,
  } as Vehicle
}

const ESTOQUE = [
  v('Porsche', '911', 2023, 899_000),
  v('Porsche', '911', 2025, 1_150_000),
  v('Porsche', 'Cayenne', 2024, 749_000),
  v('Porsche', 'Panamera', 2025, 1_090_000),
  v('BMW', 'M3', 2025, 749_000),
  v('Mercedes', 'GLC', 2022, 249_000),
]

describe('leitura do slug', () => {
  it('separa id, ano e prefixo do caso real', () => {
    expect(lerSlug('porsche-911-2019-950539')).toEqual({
      prefixo: 'porsche-911', ano: 2019, id: '950539',
    })
  })

  it('lê de trás para frente, então marca composta não atrapalha', () => {
    expect(lerSlug('land-rover-defender-2023-123456')).toEqual({
      prefixo: 'land-rover-defender', ano: 2023, id: '123456',
    })
  })

  it('aguenta slug sem ano', () => {
    expect(lerSlug('cybertruck-1070715')).toEqual({ prefixo: 'cybertruck', ano: null, id: '1070715' })
  })

  it('aguenta slug sem nada reconhecível', () => {
    expect(lerSlug('xxxxx')).toEqual({ prefixo: 'xxxxx', ano: null, id: null })
  })

  it('não confunde ano com id de quatro dígitos no fim', () => {
    // O id sai primeiro; só então o ano é considerado.
    expect(lerSlug('bmw-m3-2025-1000847').ano).toBe(2025)
  })
})

describe('ordenação por semelhança', () => {
  const pedido = lerSlug('porsche-911-2019-950539')

  it('mesmo modelo vem antes de tudo', () => {
    const ordenado = ordenarPorSemelhanca(ESTOQUE, pedido)
    expect(ordenado.slice(0, 2).map(x => x.model)).toEqual(['911', '911'])
  })

  it('mesma marca vem antes de outra marca', () => {
    const ordenado = ordenarPorSemelhanca(ESTOQUE, pedido)
    const marcas = ordenado.map(x => x.brand)
    expect(marcas.indexOf('Porsche')).toBeLessThan(marcas.indexOf('BMW'))
  })

  it('nunca devolve lista vazia — quem chegou precisa ver algo', () => {
    const semNada = ordenarPorSemelhanca(ESTOQUE, lerSlug('bugatti-chiron-2020-1'))
    expect(semNada).toHaveLength(ESTOQUE.length)
  })

  it('ano próximo desempata dentro do mesmo modelo', () => {
    const estoque = [v('Porsche', '911', 2025, 900_000), v('Porsche', '911', 2020, 900_000)]
    const ordenado = ordenarPorSemelhanca(estoque, lerSlug('porsche-911-2019-1'))
    expect(ordenado[0].year_model).toBe(2020)
  })

  it('preço não elimina ninguém, só desempata', () => {
    // O GLC de R$ 249 mil continua na lista mesmo pedindo um 911 de R$ 1 mi.
    const ordenado = ordenarPorSemelhanca(ESTOQUE, pedido)
    expect(ordenado.some(x => x.model === 'GLC')).toBe(true)
  })
})

describe('semelhantes a partir do slug', () => {
  it('reconhece marca e modelo do carro que saiu', () => {
    const r = semelhantesDoSlug(ESTOQUE, 'porsche-911-2019-950539')
    expect(r.marca).toBe('Porsche')
    expect(r.modelo).toBe('911')
  })

  it('respeita o limite', () => {
    expect(semelhantesDoSlug(ESTOQUE, 'porsche-911-2019-950539', 2).veiculos).toHaveLength(2)
  })

  it('marca desconhecida não inventa reconhecimento', () => {
    const r = semelhantesDoSlug(ESTOQUE, 'bugatti-chiron-2020-1')
    expect(r.marca).toBeNull()
    expect(r.modelo).toBeNull()
    // Mas ainda sugere carros.
    expect(r.veiculos.length).toBeGreaterThan(0)
  })

  it('estoque vazio não quebra', () => {
    const r = semelhantesDoSlug([], 'porsche-911-2019-950539')
    expect(r.veiculos).toEqual([])
    expect(r.marca).toBeNull()
  })

  it('casa "Mercedes" do estoque com slug "mercedes-glc"', () => {
    const r = semelhantesDoSlug(ESTOQUE, 'mercedes-glc-2022-1025906')
    expect(r.marca).toBe('Mercedes')
    expect(r.modelo).toBe('GLC')
    expect(r.veiculos[0].model).toBe('GLC')
  })
})

describe('similares de um veículo em estoque', () => {
  // O caso de 23/10/2026: o S 63 mostrava Porsche, Ferrari e GWM com outros
  // Mercedes no estoque.
  const S63 = v('Mercedes', 'S-63', 2025, 1_690_000, '1142317')
  const ESTOQUE_MB = [
    v('Porsche', '911', 2026, 1_700_000, '1'),
    v('Ferrari', '812', 2024, 3_900_000, '2'),
    v('GWM', 'Tank', 2026, 300_000, '3'),
    v('Mercedes-Benz', 'GT', 2025, 1_790_000, '4'),
    v('Mercedes', 'G-63', 2021, 1_690_000, '5'),
    v('Mercedes', 'SL-63', 2025, 1_650_000, '6'),
    v('Mercedes', 'CLA-35', 2026, 420_000, '7'),
    S63,
  ]

  it('dentro da faixa, a mesma marca vem antes, a de preço mais próximo primeiro', () => {
    // Até 27/11/2026 o quarto era o CLA 35 (R$ 420 mil) só por ser Mercedes.
    // "Mostrar similares na mesma faixa de preço": entra o 911 de R$ 1,7 milhão.
    expect(semelhantesDoVeiculo(ESTOQUE_MB, S63, 4).map(x => x.model)).toEqual(['G-63', 'SL-63', 'GT', '911'])
  })

  it('carro fora da faixa não entra enquanto houver carro dentro dela', () => {
    const modelos = semelhantesDoVeiculo(ESTOQUE_MB, S63, 4).map(x => x.model)
    expect(modelos).not.toContain('CLA-35')
    expect(modelos).not.toContain('812')
  })

  it('faixa com poucos carros completa com os de preço mais próximo, não com a mesma marca', () => {
    const f812 = v('Ferrari', '812', 2024, 6_300_000, '1154688')
    const estoque = [
      v('Ferrari', 'Portofino', 2021, 1_200_000, '11'),
      v('Lamborghini', 'Urus', 2024, 3_500_000, '12'),
      v('Rolls-Royce', 'Cullinan', 2023, 4_600_000, '13'),
      f812,
    ]
    expect(semelhantesDoVeiculo(estoque, f812, 3).map(x => x.model)).toEqual(['Cullinan', 'Urus', 'Portofino'])
  })

  it('carro sem preço segue a ordem de modelo e marca', () => {
    const semPreco = v('Porsche', '911', 2023, 0, '777')
    expect(semelhantesDoVeiculo([...ESTOQUE, semPreco], semPreco, 3).map(x => x.model)).toEqual(['911', '911', 'Cayenne'])
  })

  it('nunca sugere o próprio carro', () => {
    expect(semelhantesDoVeiculo(ESTOQUE_MB, S63, 10).map(x => x.id)).not.toContain('1142317')
  })

  it('o mesmo modelo vem antes da mesma marca', () => {
    const atual = v('Porsche', '911', 2023, 899_000, '899180')
    expect(semelhantesDoVeiculo([...ESTOQUE, atual], atual, 2).map(x => x.model)).toEqual(['911', '911'])
  })

  it('sem outro carro da marca, vale o preço mais próximo', () => {
    const atual = v('GMC', 'Sierra', 2024, 1_190_000, '958456')
    expect(semelhantesDoVeiculo(ESTOQUE, atual, 2).map(x => x.price)).toEqual([1_150_000, 1_090_000])
  })
})

describe('faixa de preço dos similares', () => {
  it('vai de 30% abaixo a 30% acima, arredondada para fora', () => {
    // 1,69 mi: 1,183 a 2,197 mi, arredondado a 100 mil para fora.
    expect(faixaDePreco(1_690_000)).toEqual({ de: 1_100_000, ate: 2_200_000 })
    // Abaixo de 1 milhão o degrau é 10 mil: 629.300 vira 620 mil.
    expect(faixaDePreco(899_000)).toEqual({ de: 620_000, ate: 1_200_000 })
  })

  it('carro sem preço não tem faixa', () => {
    expect(faixaDePreco(0)).toBeNull()
    expect(faixaDePreco(Number.NaN)).toBeNull()
  })

  it('diz se todos os mostrados estão na faixa', () => {
    const S63 = v('Mercedes', 'S-63', 2025, 1_690_000, '1142317')
    const dentro = [v('Mercedes', 'G-63', 2021, 1_690_000, '5'), v('Porsche', '911', 2026, 1_700_000, '1')]
    expect(descreverSimilares(S63, dentro)).toEqual({ faixa: { de: 1_100_000, ate: 2_200_000 }, todosNaFaixa: true })
    const comUmFora = [...dentro, v('Mercedes', 'CLA-35', 2026, 420_000, '7')]
    expect(descreverSimilares(S63, comUmFora).todosNaFaixa).toBe(false)
    expect(descreverSimilares(S63, []).todosNaFaixa).toBe(false)
  })

  it('escreve o valor como se fala', () => {
    expect(valorCurto(1_100_000)).toBe('R$ 1,1 milhão')
    expect(valorCurto(2_200_000)).toBe('R$ 2,2 milhões')
    expect(valorCurto(1_000_000)).toBe('R$ 1 milhão')
    expect(valorCurto(2_000_000)).toBe('R$ 2 milhões')
    expect(valorCurto(620_000)).toBe('R$ 620 mil')
  })
})

// Handoff de AEO (06/12/2026), T2: /comprar/ferrari/sf90 sem SF90 no estoque.
describe('similares de um modelo sem estoque', () => {
  const estoque = [
    v('Ferrari', '812', 2021, 6_300_000),
    v('Ferrari', 'Portofino', 2020, 1_250_000),
    v('McLaren', 'Artura', 2024, 2_100_000),
    v('Lamborghini', 'Huracán', 2022, 1_400_000),
    v('Porsche', '911', 2025, 1_150_000),
    v('Mercedes', 'GLC', 2022, 249_000),
  ]

  it('mesma marca primeiro, do mais caro ao mais barato', () => {
    const r = similaresDoModeloSemEstoque(estoque, { marca: 'Ferrari' }, 4)
    expect(r.slice(0, 2).map(x => x.model)).toEqual(['812', 'Portofino'])
  })

  it('completa com a faixa de preço dos carros da marca, até pelo menos 3', () => {
    const r = similaresDoModeloSemEstoque(estoque, { marca: 'Ferrari' }, 4)
    expect(r).toHaveLength(4)
    // Mediana Ferrari = 3,775 mi; a faixa (2,6 a 5 mi) está vazia, então vence o
    // preço mais próximo: Artura (2,1 mi) e depois Huracán (1,4 mi).
    expect(r.slice(2).map(x => x.model)).toEqual(['Artura', 'Huracán'])
    expect(r.map(x => x.model)).not.toContain('GLC')
  })

  it('sem nenhum carro da marca, vêm os preferidos da categoria, do mais caro', () => {
    const esportivo = (x: Vehicle) => x.body_type === 'Cupê'
    const comSuv = [...estoque, { ...v('BMW', 'X7', 2025, 9_000_000), body_type: 'SUV' } as Vehicle]
    const r = similaresDoModeloSemEstoque(comSuv, { marca: 'Bugatti', preferir: esportivo }, 3)
    expect(r.map(x => x.model)).toEqual(['812', 'Artura', 'Huracán'])
  })

  it('marca grafada diferente no estoque ("Mercedes" e "Mercedes-Benz") conta como a mesma', () => {
    const r = similaresDoModeloSemEstoque(estoque, { marca: 'Mercedes-Benz' }, 3)
    expect(r[0].model).toBe('GLC')
  })

  it('estoque vazio devolve lista vazia', () => {
    expect(similaresDoModeloSemEstoque([], { marca: 'Ferrari' })).toEqual([])
  })
})
