import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { respostaDaImagemLegada } from '../storage/imagem-legada'

/**
 * /_next/image com foto do storage do Supabase antigo (projeto apagado).
 *
 * As páginas já não citam esses endereços, mas os robôs que os guardaram
 * (Bing, Apple e outros) seguiam pedindo e recebiam 500: o otimizador tentava
 * baixar de um endereço que não existe mais. Em 05/12/2026 eram 9 dos 20
 * últimos 5xx do servidor. Agora a foto perdida responde 410 (o robô esquece)
 * e a que veio para o /media, 308 para o mesmo pedido com o endereço novo.
 */
const raiz = path.resolve(__dirname, '../../..')
const SUPABASE = 'https://vtqcoxcclpimzlikpmzs.supabase.co/storage/v1/object/public/blog-images/snapshots/'
const PERDIDA = 'snapshot-1780365695312-1ma23g.jpg'
const VEIO = 'snapshot-1780365695327-kud2we.jpg'

const pedido = (url: string, caminho = '/_next/image') =>
  new URL(`https://attraveiculos.com.br${caminho}?url=${encodeURIComponent(url)}&w=750&q=75`)

describe('respostaDaImagemLegada', () => {
  it('foto perdida: 410', () => {
    expect(respostaDaImagemLegada(pedido(SUPABASE + PERDIDA))).toEqual({ status: 410 })
  })

  it('foto que veio para o /media: 308 para o mesmo pedido com o endereço novo', () => {
    const r = respostaDaImagemLegada(pedido(SUPABASE + VEIO))
    expect(r?.status).toBe(308)
    const destino = r && 'destino' in r ? r.destino : null
    expect(destino?.pathname).toBe('/_next/image')
    expect(destino?.searchParams.get('url')).toBe(`https://attraveiculos.com.br/media/blog-images/snapshots/${VEIO}`)
    expect(destino?.searchParams.get('w')).toBe('750')
    expect(destino?.searchParams.get('q')).toBe('75')
  })

  it('qualquer outro pedido segue normal', () => {
    expect(respostaDaImagemLegada(pedido(`https://attraveiculos.com.br/media/blog-images/snapshots/${VEIO}`))).toBeNull()
    expect(respostaDaImagemLegada(pedido('https://fotos.exemplo.com/carro.jpg'))).toBeNull()
    expect(respostaDaImagemLegada(pedido('https://vtqcoxcclpimzlikpmzs.supabase.co/rest/v1/posts'))).toBeNull()
    expect(respostaDaImagemLegada(pedido(SUPABASE + PERDIDA, '/blog'))).toBeNull()
    expect(respostaDaImagemLegada(new URL('https://attraveiculos.com.br/_next/image?w=750'))).toBeNull()
  })
})

describe('no middleware', () => {
  const middleware = readFileSync(path.join(raiz, 'src/middleware.ts'), 'utf8')

  it('só os pedidos com foto do Supabase passam por ele (as outras imagens não)', () => {
    expect(middleware).toMatch(/source: '\/_next\/image',\s*has: \[\{ type: 'query', key: 'url', value: '[^']*supabase[^']*' \}\]/)
  })

  it('responde com respostaDaImagemLegada', () => {
    expect(middleware).toMatch(/respostaDaImagemLegada\(req\.nextUrl\)/)
  })
})
