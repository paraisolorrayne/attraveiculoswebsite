import { describe, it, expect, vi } from 'vitest'
import type { Vehicle } from '@/types'
import type { LeadParaEntregar, ResultadoDaEntrega } from '@/lib/entrega-de-lead'
import {
  criarFerramentas,
  marcarLink,
  slugDoCliente,
  telefoneValido,
  ErroDeFerramenta,
  type ContextoDaChamada,
  type DependenciasDasFerramentas,
} from '../ferramentas'

// Dado fictício: nenhum carro, nome ou telefone real.
function carro(over: Partial<Vehicle>): Vehicle {
  return {
    id: '1', slug: 'porsche-macan-gts-2024-1', brand: 'Porsche', model: 'Macan', version: 'GTS',
    year_manufacture: 2023, year_model: 2024, color: 'Cinza', mileage: 19930, fuel_type: 'Gasolina',
    transmission: 'Automático', price: 499000, category: 'premium', body_type: 'SUV', doors: 4,
    location_id: 'x', photos: ['https://img.exemplo/1.jpg'], videos: null, options: ['Teto solar'],
    description: 'Exemplo', seo_title: null, seo_description: null, status: 'available',
    is_featured: false, is_new: false, created_at: '', updated_at: '', crm_id: null,
    horsepower: 440, torque: null, acceleration: null, top_speed: null, engine: '2.9 V6',
    origin: 'imported', audio_url: null,
    ...over,
  } as Vehicle
}

const ESTOQUE = [
  carro({}),
  carro({ id: '2', slug: 'bmw-x6-m-2024-2', brand: 'BMW', model: 'X6', version: 'M Competition', price: 869000, mileage: 16170 }),
  carro({ id: '3', slug: 'porsche-911-carrera-2012-3', brand: 'Porsche', model: '911', version: 'Carrera S', year_model: 2012, price: 599000, body_type: 'Cupê', mileage: 8380 }),
  carro({ id: '4', slug: 'ferrari-296-gtb-2023-4', brand: 'Ferrari', model: '296', version: 'GTB', price: 0, body_type: 'Cupê' }),
]

const ENTREGUE: ResultadoDaEntrega = { entregue: true, email: true, avisa: true, fykos: true, erros: {} }
const CTX: ContextoDaChamada = { cliente: 'chatgpt', clienteNome: 'chatgpt' }

function montar(over: Partial<DependenciasDasFerramentas> = {}) {
  const entregarLead = vi.fn<(l: LeadParaEntregar) => Promise<ResultadoDaEntrega>>(async () => ENTREGUE)
  const deps: DependenciasDasFerramentas = {
    carregarEstoque: async () => ESTOQUE,
    buscarPorSlug: async slug => ESTOQUE.find(v => v.slug === slug) ?? null,
    buscaSemantica: async () => null,
    entregarLead,
    // Sexta, 04/12/2026, 10h em Brasília.
    agora: () => new Date('2026-12-04T13:00:00Z'),
    novoProtocolo: () => 'AT-TESTE1',
    ...over,
  }
  return { f: criarFerramentas(deps), entregarLead }
}

describe('utilidades', () => {
  it('slug do cliente para UTM', () => {
    expect(slugDoCliente('ChatGPT')).toBe('chatgpt')
    expect(slugDoCliente('Claude Desktop')).toBe('claude-desktop')
    expect(slugDoCliente('')).toBe('agente-ia')
    expect(slugDoCliente(null)).toBe('agente-ia')
  })

  it('marca só link do próprio site', () => {
    const u = new URL(marcarLink('https://attraveiculos.com.br/veiculo/x', 'muse', 'buscar_veiculos'))
    expect(u.searchParams.get('utm_source')).toBe('muse')
    expect(u.searchParams.get('utm_medium')).toBe('mcp')
    expect(marcarLink('https://maps.google.com/?cid=1', 'muse', 'x')).toBe('https://maps.google.com/?cid=1')
  })

  it('telefone: aceita com e sem 55, recusa lixo', () => {
    expect(telefoneValido('(34) 99999-0001')).toBe('34999990001')
    expect(telefoneValido('+55 34 99999-0001')).toBe('34999990001')
    expect(telefoneValido('3432100001')).toBe('3432100001')
    expect(telefoneValido('34 89999-0001')).toBeNull() // celular sem o 9
    expect(telefoneValido('00 99999-0001')).toBeNull()
    expect(telefoneValido('34 99999-9999')).toBeNull()
    expect(telefoneValido('123')).toBeNull()
    expect(telefoneValido('034 99999-0001')).toBe('34999990001') // zero de tronco
    expect(telefoneValido('20 99999-0001')).toBeNull() // DDD que não existe
  })
})

describe('buscar_veiculos', () => {
  it('devolve poucos, com link marcado e preço', async () => {
    const { f } = montar()
    const r = await f.buscar_veiculos({ pergunta: 'porsche' }, CTX)
    const veiculos = r.dados.veiculos as Array<Record<string, unknown>>
    expect(veiculos.map(v => v.slug)).toEqual(expect.arrayContaining(['porsche-macan-gts-2024-1', 'porsche-911-carrera-2012-3']))
    expect(veiculos.every(v => String(v.url).includes('utm_medium=mcp'))).toBe(true)
    expect(r.resultados).toBe(veiculos.length)
  })

  it('filtro de preço tira o carro sem preço publicado', async () => {
    const { f } = montar()
    const r = await f.buscar_veiculos({ pergunta: 'cupê', preco_max: 700000 }, CTX)
    const slugs = (r.dados.veiculos as Array<{ slug: string }>).map(v => v.slug)
    expect(slugs).toContain('porsche-911-carrera-2012-3')
    expect(slugs).not.toContain('ferrari-296-gtb-2023-4')
  })

  it('pergunta que não casa termo nenhum ainda responde pelos filtros', async () => {
    const { f } = montar()
    const r = await f.buscar_veiculos({ pergunta: 'algo até 550 mil', preco_max: 550000 }, CTX)
    expect((r.dados.veiculos as Array<{ slug: string }>).map(v => v.slug)).toEqual(['porsche-macan-gts-2024-1'])
  })

  it('sem resultado: diz o tamanho do estoque e o catálogo, nunca "não há carros"', async () => {
    const { f } = montar()
    const r = await f.buscar_veiculos({ pergunta: 'trator agrícola' }, CTX)
    expect(r.resultados).toBe(0)
    expect(r.texto).toContain('4 veículos à venda')
    expect(r.dados.estoque_total).toBe(4)
  })

  it('estoque fora do ar é erro explícito', async () => {
    const { f } = montar({ carregarEstoque: async () => [] })
    await expect(f.buscar_veiculos({ pergunta: 'porsche' }, CTX)).rejects.toBeInstanceOf(ErroDeFerramenta)
  })

  it('filtro responde sozinho quando o que casou com a pergunta não passa nele', async () => {
    // "300" casa a versão de um carro caro; o filtro de preço o tira, e os
    // baratos que não casaram termo nenhum precisam aparecer.
    const estoque = [
      carro({ id: '9', slug: 'mercedes-c-300-9', brand: 'Mercedes-Benz', model: 'C', version: '300', price: 350000 }),
      carro({ id: '8', slug: 'audi-a4-8', brand: 'Audi', model: 'A4', version: 'Prestige', price: 250000 }),
    ]
    const { f } = montar({ carregarEstoque: async () => estoque })
    const r = await f.buscar_veiculos({ pergunta: 'algo até 300 mil', preco_max: 300000 }, CTX)
    expect((r.dados.veiculos as Array<{ slug: string }>).map(v => v.slug)).toEqual(['audi-a4-8'])
  })

  it('carroceria e marca como a pessoa escreve', async () => {
    const estoque = [
      carro({ id: '7', slug: 'mercedes-c-7', brand: 'Mercedes-Benz', model: 'C', body_type: 'Sedã', price: 300000 }),
      carro({ id: '6', slug: 'land-rover-6', brand: 'Land Rover', model: 'Defender', body_type: 'SUV', price: 700000 }),
    ]
    const { f } = montar({ carregarEstoque: async () => estoque })
    const sedan = await f.buscar_veiculos({ pergunta: 'carro', carroceria: 'sedan' }, CTX)
    expect((sedan.dados.veiculos as Array<{ slug: string }>).map(v => v.slug)).toEqual(['mercedes-c-7'])
    const mb = await f.buscar_veiculos({ pergunta: 'carro', marca: 'Mercedes Benz' }, CTX)
    expect((mb.dados.veiculos as Array<{ slug: string }>).map(v => v.slug)).toEqual(['mercedes-c-7'])
    const lr = await f.buscar_veiculos({ pergunta: 'carro', marca: 'Land-Rover' }, CTX)
    expect((lr.dados.veiculos as Array<{ slug: string }>).map(v => v.slug)).toEqual(['land-rover-6'])
  })

  it('marca casa nos dois sentidos', async () => {
    const { f } = montar()
    const r = await f.buscar_veiculos({ pergunta: 'suv', marca: 'bmw' }, CTX)
    expect((r.dados.veiculos as Array<{ slug: string }>).map(v => v.slug)).toEqual(['bmw-x6-m-2024-2'])
  })
})

describe('detalhar_veiculo', () => {
  it('carro vendido é dito como vendido', async () => {
    const vendido = carro({ slug: 'vendido-1', status: 'sold' })
    const { f } = montar({ buscarPorSlug: async () => vendido })
    const r = await f.detalhar_veiculo({ slug: 'vendido-1' }, CTX)
    expect(r.dados.disponibilidade).toBe('vendido')
    expect(r.texto).toContain('VENDIDO')
  })

  it('slug inexistente é erro', async () => {
    const { f } = montar()
    await expect(f.detalhar_veiculo({ slug: 'nao-existe' }, CTX)).rejects.toThrow('pode ter sido vendido')
  })

  it('preço zero vira "sob consulta" e preco_brl null', async () => {
    const { f } = montar()
    const r = await f.detalhar_veiculo({ slug: 'ferrari-296-gtb-2023-4' }, CTX)
    expect(r.dados.preco_brl).toBeNull()
    expect(r.dados.preco_texto).toBe('sob consulta')
  })
})

describe('criterios_da_attra', () => {
  it('traz reprovações e páginas marcadas', async () => {
    const { f } = montar()
    const r = await f.criterios_da_attra({}, CTX)
    expect((r.dados.reprova as Array<{ titulo: string }>).map(x => x.titulo)).toContain('Veículo de leilão')
    expect(String((r.dados.paginas as Record<string, string>).criterios)).toContain('utm_medium=mcp')
  })
})

describe('registrar_interesse', () => {
  const base = { nome: 'Pessoa Teste', telefone: '34 99999-0001', procurando: 'SUV para família' }

  it('entrega com origem de IA e prazo só quando informado', async () => {
    const { f, entregarLead } = montar()
    const r = await f.registrar_interesse({ ...base, veiculo_slug: 'porsche-macan-gts-2024-1', prazo_de_compra: 'ate_3_meses' }, CTX)
    expect(r.dados.status).toBe('registrado')
    const lead = entregarLead.mock.calls[0][0]
    expect(lead.telefone).toBe('34999990001')
    expect(lead.paginaDeOrigem).toBe('mcp')
    expect(lead.rotuloDeOrigem).toBe('Assistente de IA (chatgpt)')
    expect(lead.traffic).toEqual({ utmSource: 'chatgpt', utmMedium: 'mcp', utmCampaign: 'registrar_interesse' })
    expect(lead.mensagem).toContain('Prazo de compra: até 3 meses')
    expect(lead.marca).toBe('Porsche')
  })

  it('sem prazo informado, a mensagem não inventa prazo', async () => {
    const { f, entregarLead } = montar()
    await f.registrar_interesse(base, CTX)
    expect(entregarLead.mock.calls[0][0].mensagem).not.toContain('Prazo')
  })

  it('repetição em 30 min não reenvia', async () => {
    const { f, entregarLead } = montar()
    await f.registrar_interesse(base, CTX)
    const r = await f.registrar_interesse(base, CTX)
    expect(r.dados.status).toBe('ja_registrado')
    expect(entregarLead).toHaveBeenCalledTimes(1)
  })

  it('nenhum canal recebeu: erro com o WhatsApp da loja, e não marca como enviado', async () => {
    const falhou: ResultadoDaEntrega = { entregue: false, email: false, avisa: false, fykos: false, erros: {} }
    const entregarLead = vi.fn(async () => falhou)
    const { f } = montar({ entregarLead })
    await expect(f.registrar_interesse(base, CTX)).rejects.toThrow('WhatsApp')
    await expect(f.registrar_interesse(base, CTX)).rejects.toThrow('WhatsApp')
    expect(entregarLead).toHaveBeenCalledTimes(2)
  })

  it('pedidos diferentes do mesmo telefone não colapsam; chamadas simultâneas não duplicam', async () => {
    const { f, entregarLead } = montar()
    await f.registrar_interesse(base, CTX)
    await f.registrar_interesse({ ...base, procurando: 'quero vender meu carro' }, CTX)
    expect(entregarLead).toHaveBeenCalledTimes(2)
    const { f: g, entregarLead: e2 } = montar()
    const [a, b] = await Promise.all([g.registrar_interesse(base, CTX), g.registrar_interesse(base, CTX)])
    expect([a.dados.status, b.dados.status].sort()).toEqual(['ja_registrado', 'registrado'])
    expect(e2).toHaveBeenCalledTimes(1)
  })

  it('metadata não leva campo vazio (sairia "null" no aviso da loja)', async () => {
    const { f, entregarLead } = montar()
    await f.registrar_interesse(base, CTX)
    expect(Object.values(entregarLead.mock.calls[0][0].metadata ?? {})).not.toContain(null)
    expect(entregarLead.mock.calls[0][0].metadata).not.toHaveProperty('prazo_de_compra')
  })

  it('valida telefone, prazo e carro vendido', async () => {
    const { f } = montar({ buscarPorSlug: async () => carro({ status: 'sold' }) })
    await expect(f.registrar_interesse({ ...base, telefone: '123' }, CTX)).rejects.toThrow('Telefone inválido')
    await expect(f.registrar_interesse({ ...base, prazo_de_compra: 'logo' }, CTX)).rejects.toThrow('aceita só')
    await expect(f.registrar_interesse({ ...base, veiculo_slug: 'x' }, CTX)).rejects.toThrow('já foi vendido')
  })
})

describe('agendar_contato', () => {
  const base = { nome: 'Pessoa Teste', telefone: '34 99999-0001' }

  it('videochamada: é pedido, com protocolo, sem endereço da loja', async () => {
    const { f, entregarLead } = montar()
    const r = await f.agendar_contato({ ...base, modalidade: 'videochamada', data_desejada: '2026-12-07', periodo: 'tarde', cidade: 'São Paulo' }, CTX)
    expect(r.dados).toMatchObject({ status: 'pedido_enviado', confirmado: false, protocolo: 'AT-TESTE1', modalidade: 'videochamada' })
    expect(r.dados).not.toHaveProperty('endereco')
    expect(r.texto).toContain('não um horário confirmado')
    expect(r.texto).toContain('solicitar_cancelamento')
    const msg = entregarLead.mock.calls[0][0].mensagem!
    expect(msg).toContain('PEDIDO DE VIDEOCHAMADA')
    expect(msg).toContain('Protocolo: AT-TESTE1')
    expect(msg).toContain('Cidade da pessoa: São Paulo')
    expect(msg).toContain('07/12/2026 (tarde)')
  })

  it('visita: traz endereço e mapa', async () => {
    const { f, entregarLead } = montar()
    const r = await f.agendar_contato({ ...base, modalidade: 'visita', data_desejada: '2026-12-05', periodo: 'manha' }, CTX)
    expect(r.dados).toHaveProperty('endereco')
    expect(entregarLead.mock.calls[0][0].mensagem).toContain('PEDIDO DE VISITA À LOJA')
  })

  it('modalidade é obrigatória', async () => {
    const { f } = montar()
    await expect(f.agendar_contato({ ...base, data_desejada: '2026-12-07' }, CTX)).rejects.toThrow('videochamada ou visita')
    await expect(f.agendar_contato({ ...base, modalidade: 'telefone', data_desejada: '2026-12-07' }, CTX)).rejects.toThrow('aceita só')
  })

  it('repetição devolve o mesmo protocolo e não reenvia', async () => {
    let n = 0
    const { f, entregarLead } = montar({ novoProtocolo: () => `AT-${++n}` })
    const a = await f.agendar_contato({ ...base, modalidade: 'videochamada', data_desejada: '2026-12-07' }, CTX)
    const b = await f.agendar_contato({ ...base, modalidade: 'videochamada', data_desejada: '2026-12-07' }, CTX)
    expect(b.dados).toMatchObject({ status: 'pedido_ja_enviado', protocolo: a.dados.protocolo })
    expect(entregarLead).toHaveBeenCalledTimes(1)
  })

  it('recusa data passada, inexistente, domingo e mais de 60 dias', async () => {
    const { f } = montar()
    const c = { ...base, modalidade: 'videochamada' }
    await expect(f.agendar_contato({ ...c, data_desejada: '2026-12-03' }, CTX)).rejects.toThrow('já passou')
    await expect(f.agendar_contato({ ...c, data_desejada: '2026-12-06' }, CTX)).rejects.toThrow('não atende nesse dia')
    await expect(f.agendar_contato({ ...c, data_desejada: '2027-03-01' }, CTX)).rejects.toThrow('60 dias')
    await expect(f.agendar_contato({ ...c, data_desejada: '05/12/2026' }, CTX)).rejects.toThrow('AAAA-MM-DD')
    await expect(f.agendar_contato({ ...c, data_desejada: '2026-11-31' }, CTX)).rejects.toThrow('data válida')
    await expect(f.agendar_contato({ ...base, modalidade: 'visita', data_desejada: '2026-12-06' }, CTX)).rejects.toThrow('A loja não atende')
  })

  it('sábado só de manhã; hoje depois do horário não', async () => {
    const { f } = montar()
    await expect(f.agendar_contato({ ...base, modalidade: 'visita', data_desejada: '2026-12-05', periodo: 'tarde' }, CTX)).rejects.toThrow('só dá de manhã')
    const { f: noite } = montar({ agora: () => new Date('2026-12-04T22:00:00Z') }) // 19h em Brasília
    await expect(noite.agendar_contato({ ...base, modalidade: 'videochamada', data_desejada: '2026-12-04' }, CTX)).rejects.toThrow('já encerrou')
  })

  it('hoje, dentro do horário, vale', async () => {
    const { f } = montar()
    const r = await f.agendar_contato({ ...base, modalidade: 'videochamada', data_desejada: '2026-12-04' }, CTX)
    expect(r.dados.status).toBe('pedido_enviado')
  })
})

describe('solicitar_cancelamento', () => {
  const base = { nome: 'Pessoa Teste', telefone: '34 99999-0001' }

  it('envia a solicitação com protocolo; nunca dá como cancelado', async () => {
    const { f, entregarLead } = montar()
    const r = await f.solicitar_cancelamento({ ...base, protocolo: 'at-teste1', motivo: 'mudou de ideia' }, CTX)
    expect(r.dados).toMatchObject({ status: 'cancelamento_solicitado', confirmado: false, protocolo: 'AT-TESTE1' })
    const msg = entregarLead.mock.calls[0][0].mensagem!
    expect(msg).toContain('SOLICITAÇÃO DE CANCELAMENTO')
    expect(msg).toContain('Protocolo: AT-TESTE1')
    expect(msg).toContain('Motivo: mudou de ideia')
  })

  it('aceita a data no lugar do protocolo; exige um dos dois', async () => {
    const { f, entregarLead } = montar()
    await f.solicitar_cancelamento({ ...base, data_agendada: '2026-12-07' }, CTX)
    expect(entregarLead.mock.calls[0][0].mensagem).toContain('Data agendada: 07/12/2026')
    await expect(f.solicitar_cancelamento(base, CTX)).rejects.toThrow('protocolo do agendamento ou a data')
  })

  it('repetição não reenvia', async () => {
    const { f, entregarLead } = montar()
    await f.solicitar_cancelamento({ ...base, protocolo: 'AT-1' }, CTX)
    const r = await f.solicitar_cancelamento({ ...base, protocolo: 'AT-1' }, CTX)
    expect(r.dados.status).toBe('cancelamento_ja_solicitado')
    expect(entregarLead).toHaveBeenCalledTimes(1)
  })
})
