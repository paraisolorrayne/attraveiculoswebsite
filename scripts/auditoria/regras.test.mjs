import { describe, expect, it } from 'vitest'
import { enderecosVazios, textoSuspeito, imagensDoJsonLd, problemasDeJsonLd, normalizarMensagem, ehTerceiro } from './regras.mjs'

describe('regras da auditoria', () => {
  it('acha endereço montado com null ou undefined, em atributo, CSS e JSON-LD', () => {
    expect(enderecosVazios('<img src="null">')).toHaveLength(1)
    expect(enderecosVazios('<div style="background:url(undefined)">')).toHaveLength(1)
    expect(enderecosVazios('{"image":"null"}')).toHaveLength(1)
    expect(enderecosVazios('<a href="/veiculo/null">')).toHaveLength(1)
    expect(enderecosVazios('<a href="/veiculo/porsche-911">ok</a>')).toEqual([])
  })

  it('não confunde "todo o Brasil" com TODO (falso positivo da 1ª versão)', () => {
    expect(textoSuspeito('entrega em todo o Brasil')).toEqual([])
    expect(textoSuspeito('TODO: trocar este texto')[0].padrao).toBe('texto provisório')
  })

  it('pega preço zerado, NaN e acentuação quebrada, e deixa preço normal', () => {
    expect(textoSuspeito('Por R$ 0,00').map((s) => s.padrao)).toContain('preço zerado')
    expect(textoSuspeito('Por R$ 299.000,00')).toEqual([])
    expect(textoSuspeito('NaN km').map((s) => s.padrao)).toContain('NaN')
    expect(textoSuspeito('PreÃ§o').map((s) => s.padrao)).toContain('acentuação quebrada')
  })

  it('pega a página de erro do Next como página quebrada', () => {
    expect(textoSuspeito('This page couldn’t load Reload to try again').map((s) => s.padrao)).toContain('página quebrou no navegador')
  })

  it('lista as imagens do JSON-LD em texto, lista e ImageObject', () => {
    const dado = { '@graph': [{ logo: 'https://a.br/logo.png', image: ['https://a.br/1.jpg', { url: 'https://a.br/2.jpg' }] }] }
    expect([...imagensDoJsonLd(dado)].sort()).toEqual(['https://a.br/1.jpg', 'https://a.br/2.jpg', 'https://a.br/logo.png'])
  })

  it('Vehicle com oferta precisa de preço, moeda e imagem', () => {
    expect(problemasDeJsonLd({ '@type': 'Vehicle', name: 'X', offers: { price: 0 } })).toEqual(
      expect.arrayContaining(['Vehicle com oferta sem preço', 'Vehicle com oferta sem moeda', 'Vehicle com oferta e sem image']),
    )
    expect(problemasDeJsonLd({ '@type': 'Vehicle', name: 'X', image: ['i'], offers: { price: 10, priceCurrency: 'BRL' } })).toEqual([])
  })

  it('agrupa mensagens que só mudam no hash do arquivo', () => {
    expect(normalizarMensagem('falhou /_next/static/chunks/8537-171092afee4fdbaf.js')).toBe(normalizarMensagem('falhou /_next/static/chunks/8537-aaaabbbbccccdddd.js'))
  })

  it('separa terceiros pelo domínio', () => {
    expect(ehTerceiro('https://connect.facebook.net/x.js', 'https://attraveiculos.com.br')).toBe(true)
    expect(ehTerceiro('https://attraveiculos.com.br/_next/x.js', 'https://attraveiculos.com.br')).toBe(false)
    expect(ehTerceiro('', 'https://attraveiculos.com.br')).toBe(false)
  })
})
