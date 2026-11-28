import { beforeEach, describe, it, expect, vi } from 'vitest'
import {
  buscarAvaliacoesGoogle,
  configuracaoGoogle,
  lerRespostaDoGoogle,
  podeConsultar,
  zerarUsoDoDia,
} from '../avaliacoes-google'

// Formato da Places API (New), Place Details, com dados inventados para teste.
const RESPOSTA = {
  rating: 4.9,
  userRatingCount: 84,
  googleMapsUri: 'https://maps.google.com/?cid=1',
  reviews: [
    {
      rating: 5,
      relativePublishTimeDescription: 'há 2 semanas',
      text: { text: 'Atendimento impecável do começo ao fim.', languageCode: 'pt' },
      authorAttribution: { displayName: 'Pessoa A', uri: 'https://www.google.com/maps/contrib/1', photoUri: 'https://lh3.googleusercontent.com/a/1' },
      googleMapsUri: 'https://www.google.com/maps/reviews/1',
    },
    {
      rating: 5,
      relativePublishTimeDescription: 'há 1 mês',
      authorAttribution: { displayName: 'Pessoa sem texto' },
    },
    {
      rating: 4,
      relativePublishTimeDescription: 'há 3 meses',
      originalText: { text: 'Carro entregue como combinado.' },
      authorAttribution: { displayName: 'Pessoa B' },
    },
  ],
}

const ENV = { GOOGLE_PLACES_API_KEY: 'chave-de-teste', GOOGLE_PLACE_ID: 'lugar-de-teste' }

beforeEach(() => zerarUsoDoDia())

describe('leitura da resposta do Google', () => {
  it('traz nota, total, link e as avaliações com texto, na ordem do Google', () => {
    const dados = lerRespostaDoGoogle(RESPOSTA)
    expect(dados).toMatchObject({ nota: 4.9, total: 84, linkGoogle: 'https://maps.google.com/?cid=1' })
    expect(dados!.avaliacoes.map((a) => a.autor)).toEqual(['Pessoa A', 'Pessoa B'])
    expect(dados!.avaliacoes[0]).toEqual({
      autor: 'Pessoa A',
      perfil: 'https://www.google.com/maps/contrib/1',
      foto: 'https://lh3.googleusercontent.com/a/1',
      nota: 5,
      quando: 'há 2 semanas',
      texto: 'Atendimento impecável do começo ao fim.',
      link: 'https://www.google.com/maps/reviews/1',
    })
  })

  it('respeita o limite de avaliações', () => {
    expect(lerRespostaDoGoogle(RESPOSTA, 1)!.avaliacoes).toHaveLength(1)
  })

  it('sem nota ou sem total válidos, não mostra número nenhum', () => {
    expect(lerRespostaDoGoogle({ ...RESPOSTA, rating: undefined })).toBeNull()
    expect(lerRespostaDoGoogle({ ...RESPOSTA, userRatingCount: 0 })).toBeNull()
    expect(lerRespostaDoGoogle({ ...RESPOSTA, googleMapsUri: '' })).toBeNull()
    expect(lerRespostaDoGoogle(null)).toBeNull()
  })
})

describe('configuração', () => {
  it('sem chave ou sem place ID, fica desligado', () => {
    expect(configuracaoGoogle({})).toBeNull()
    expect(configuracaoGoogle({ GOOGLE_PLACES_API_KEY: 'x' })).toBeNull()
  })

  it('teto diário de 30 por padrão, ou o da variável', () => {
    expect(configuracaoGoogle(ENV)!.limiteDia).toBe(30)
    expect(configuracaoGoogle({ ...ENV, GOOGLE_PLACES_LIMITE_DIA: '100' })!.limiteDia).toBe(100)
  })
})

describe('teto diário', () => {
  it('libera até o teto e zera no dia seguinte (horário de Brasília)', () => {
    const noite = new Date('2026-11-27T23:30:00-03:00')
    expect([podeConsultar(2, noite), podeConsultar(2, noite), podeConsultar(2, noite)]).toEqual([true, true, false])
    expect(podeConsultar(2, new Date('2026-11-28T00:05:00-03:00'))).toBe(true)
  })
})

describe('consulta à Places API', () => {
  it('sem configuração, nem consulta', async () => {
    const buscar = vi.fn()
    expect(await buscarAvaliacoesGoogle({ env: {}, buscar })).toEqual({ estado: 'sem-config' })
    expect(buscar).not.toHaveBeenCalled()
  })

  it('pede só os campos usados, com a chave no cabeçalho e não na URL', async () => {
    const buscar = vi.fn(async () => new Response(JSON.stringify(RESPOSTA), { status: 200 }))
    const resultado = await buscarAvaliacoesGoogle({ env: ENV, buscar: buscar as unknown as typeof fetch })
    expect(resultado.estado).toBe('ok')
    const [url, init] = buscar.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://places.googleapis.com/v1/places/lugar-de-teste?languageCode=pt-BR')
    expect(url).not.toContain('chave-de-teste')
    expect(init.headers).toEqual({ 'X-Goog-Api-Key': 'chave-de-teste', 'X-Goog-FieldMask': 'rating,userRatingCount,reviews,googleMapsUri' })
    expect(init.cache).toBe('no-store')
  })

  it('erro do Google não derruba a página', async () => {
    const buscar = vi.fn(async () => new Response('{"error":{}}', { status: 403 }))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await buscarAvaliacoesGoogle({ env: ENV, buscar: buscar as unknown as typeof fetch })).toEqual({ estado: 'erro' })
    const quebra = vi.fn(async () => { throw new Error('rede') })
    expect(await buscarAvaliacoesGoogle({ env: ENV, buscar: quebra as unknown as typeof fetch })).toEqual({ estado: 'erro' })
  })

  it('passou do teto, não consulta', async () => {
    const buscar = vi.fn(async () => new Response(JSON.stringify(RESPOSTA), { status: 200 }))
    const env = { ...ENV, GOOGLE_PLACES_LIMITE_DIA: '1' }
    await buscarAvaliacoesGoogle({ env, buscar: buscar as unknown as typeof fetch })
    expect(await buscarAvaliacoesGoogle({ env, buscar: buscar as unknown as typeof fetch })).toEqual({ estado: 'limite' })
    expect(buscar).toHaveBeenCalledTimes(1)
  })
})
