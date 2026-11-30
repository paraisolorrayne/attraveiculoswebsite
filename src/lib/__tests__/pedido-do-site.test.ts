import { describe, it, expect } from 'vitest'
import { PEDIDOS, TIPOS_DE_PEDIDO, corpoDoPedido, mensagemDoPedido } from '../pedido-do-site'
import { tipoDeNotificacao } from '@/app/api/contact/tipo-de-notificacao'

const DADOS = { name: ' Cliente Teste ', phone: '(34) 90000-0000', carro: ' Porsche 911 GT3 ', opcao: '1m-2m' }

describe('pedidos do formulário da home', () => {
  it('são três, nesta ordem', () => {
    expect(TIPOS_DE_PEDIDO.map((tipo) => PEDIDOS[tipo].titulo)).toEqual([
      'Encontrar um carro no Brasil',
      'Cotar uma importação',
      'Vender ou consignar meu carro',
    ])
  })

  it('a mensagem diz o pedido, o carro e a opção escrita por extenso', () => {
    expect(mensagemDoPedido('encontrar', DADOS)).toBe(
      'Quero encontrar um carro no Brasil. Carro: Porsche 911 GT3. Faixa de valor: R$ 1 a 2 milhões.',
    )
    expect(mensagemDoPedido('importar', DADOS)).toBe(
      'Quero cotar uma importação. Carro: Porsche 911 GT3. Faixa de valor: R$ 1 a 2 milhões.',
    )
    expect(mensagemDoPedido('vender', { carro: 'BMW M3 2022', opcao: 'consignar' })).toBe(
      'Quero vender ou consignar meu carro. Carro: BMW M3 2022. Prefiro: Deixar em consignação.',
    )
  })

  it('o corpo do envio leva o tipo, o assunto e a sessão', () => {
    const corpo = corpoDoPedido('importar', DADOS, { traffic: { utmSource: 'google' }, sessionId: 's1' })
    expect(corpo).toMatchObject({
      name: 'Cliente Teste',
      phone: '(34) 90000-0000',
      model: 'Porsche 911 GT3',
      budgetMax: 'R$ 1 a 2 milhões',
      formType: 'pedido_importacao',
      subject: 'Pedido pelo site: cotar uma importação',
      sourcePage: '/',
      traffic: { utmSource: 'google' },
      sessionId: 's1',
    })
  })

  it('no "vender" não vai faixa de valor: a opção é vender ou consignar', () => {
    const corpo = corpoDoPedido('vender', { ...DADOS, opcao: 'vender' }, {})
    expect(corpo).not.toHaveProperty('budgetMax')
    expect(corpo.message).toContain('Prefiro: Vender para a Attra.')
  })

  it('cada pedido chega à loja com o seu tipo de aviso', () => {
    expect(tipoDeNotificacao('pedido_encontrar')).toBe('car_search_request')
    expect(tipoDeNotificacao('pedido_importacao')).toBe('import_quote')
    expect(tipoDeNotificacao('pedido_vender')).toBe('sell_consign')
    // Os que já existiam continuam iguais.
    expect(tipoDeNotificacao('trade_in')).toBe('trade_in_inquiry')
    expect(tipoDeNotificacao(undefined, '/financiamento')).toBe('financing_inquiry')
    expect(tipoDeNotificacao('lead_capture_home')).toBe('contact_form')
  })

  it('nenhum texto do formulário tem travessão', () => {
    const textos = TIPOS_DE_PEDIDO.flatMap((tipo) => {
      const p = PEDIDOS[tipo]
      return [p.titulo, p.descricao, p.assunto, p.rotuloCarro, p.exemploCarro, p.rotuloOpcao, p.botao, p.mensagemWhatsApp, ...p.opcoes.map((o) => o.label)]
    })
    expect(textos.filter((texto) => /—| – /.test(texto))).toEqual([])
  })
})
