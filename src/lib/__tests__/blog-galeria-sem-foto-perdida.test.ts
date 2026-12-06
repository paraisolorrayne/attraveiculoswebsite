import { describe, expect, it } from 'vitest'
import type { DualBlogPost } from '@/types'
import { limparPost } from '../blog-api'
import { FOTOS_PERDIDAS, fotoPerdida } from '../storage/fotos-perdidas'

/**
 * Galerias de 16 reviews com fotos que se perderam junto com o storage do
 * Supabase antigo. Em 05/12/2026, das 320 fotos dessas galerias, 268 não
 * estavam no /media (conferidas uma a uma). Depois da troca de endereço
 * (url-legada.ts), cada uma virava um 404 na galeria e no console do
 * navegador. Saem do post antes de ir para a tela.
 */
const SUPABASE = 'https://vtqcoxcclpimzlikpmzs.supabase.co/storage/v1/object/public/blog-images/snapshots/'
const MEDIA = 'https://attraveiculos.com.br/media/blog-images/snapshots/'
const PERDIDA = 'snapshot-1780365695312-1ma23g.jpg'
const OUTRA_PERDIDA = 'snapshot-1780365695946-we201f.jpg'
const VEIO = 'snapshot-1780365695233-rddnm8.jpg'
const NOVA = 'snapshot-1799999999999-ficcao.jpg'

function postComGaleria(galeria: unknown[]): DualBlogPost {
  return {
    id: '1',
    post_type: 'car_review',
    title: 'Review de ficção',
    slug: 'review-de-ficcao',
    excerpt: 'Resumo',
    content: '<p>Texto</p>',
    featured_image: MEDIA + VEIO,
    is_published: true,
    car_review: { brand: 'Marca', model: 'Modelo', year: 2024, gallery_images: galeria },
  } as unknown as DualBlogPost
}

describe('fotoPerdida', () => {
  it('reconhece a foto perdida no /media e no endereço antigo', () => {
    expect(fotoPerdida(MEDIA + PERDIDA)).toBe(true)
    expect(fotoPerdida(SUPABASE + PERDIDA)).toBe(true)
  })

  it('a que veio para o /media, as novas e as de outra pasta ficam', () => {
    expect(fotoPerdida(MEDIA + VEIO)).toBe(false)
    expect(fotoPerdida(MEDIA + NOVA)).toBe(false)
    expect(fotoPerdida(`https://attraveiculos.com.br/media/blog-images/comparisons/${PERDIDA}`)).toBe(false)
  })

  it('a lista tem as 268 medidas em 05/12/2026', () => {
    expect(FOTOS_PERDIDAS.size).toBe(268)
    for (const nome of FOTOS_PERDIDAS) expect(nome).toMatch(/^snapshot-\d{13}-[a-z0-9]{6}\.jpg$/)
    expect(FOTOS_PERDIDAS.has(OUTRA_PERDIDA)).toBe(true)
    expect(FOTOS_PERDIDAS.has(VEIO)).toBe(false)
  })
})

describe('galeria dos reviews', () => {
  it('tira as fotos perdidas (texto ou objeto) e troca o endereço antigo das que vieram', () => {
    const post = limparPost(
      postComGaleria([
        SUPABASE + PERDIDA,
        SUPABASE + VEIO,
        { url: MEDIA + OUTRA_PERDIDA, alt: 'perdida' },
        { url: MEDIA + NOVA, alt: 'nova', caption: 'legenda' },
      ]),
    )
    expect(post.car_review?.gallery_images).toEqual([MEDIA + VEIO, { url: MEDIA + NOVA, alt: 'nova', caption: 'legenda' }])
  })

  it('galeria só com fotos perdidas fica vazia (a seção some da página)', () => {
    const post = limparPost(postComGaleria([SUPABASE + PERDIDA, MEDIA + OUTRA_PERDIDA]))
    expect(post.car_review?.gallery_images).toEqual([])
  })

  it('o travessão sai de todo texto do post, não só do corpo (opcionais, perguntas)', () => {
    // Auditoria de 05/12/2026: "Cor Especial – Viola Pasifae" nos opcionais
    // de um review importado.
    const post = postComGaleria([])
    post.car_review = {
      ...post.car_review!,
      optionals: ['Cor Especial – Viola Pasifae', 'Interior em couro'],
      faq: [{ question: 'Qual a cor?', answer: 'Roxo — muda com a luz.' }],
    } as typeof post.car_review
    const limpo = limparPost(post)
    expect(limpo.car_review?.optionals).toEqual(['Cor Especial, Viola Pasifae', 'Interior em couro'])
    expect(limpo.car_review?.faq?.[0].answer).toBe('Roxo, muda com a luz.')
  })

  it('post sem review continua sem review', () => {
    const semReview = { ...postComGaleria([]), car_review: undefined } as DualBlogPost
    expect(limparPost(semReview).car_review).toBeUndefined()
  })
})
