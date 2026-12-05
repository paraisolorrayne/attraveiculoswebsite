import { describe, expect, it } from 'vitest'
import { limparPost, postsImportadosLimpos, previewDoBanco } from '../blog-api'
import { trocarStorageLegado } from '../storage/url-legada'
import { importedBlogPosts } from '../imported-blog-posts'
import type { DualBlogPost } from '@/types'

/**
 * O que sai do blog para a tela (auditoria de 04/12/2026):
 *
 * - 16 posts tinham a galeria inteira (20 fotos cada) apontando para o
 *   storage do Supabase antigo, que não existe mais: o /_next/image respondia
 *   500 em 320 endereços (640 visitas, celular e computador); a troca de
 *   endereços da migração não passou pelo campo car_review. Só 52 dessas fotos
 *   estão no /media; as outras se perderam (blog-galeria-sem-foto-perdida).
 * - Os posts importados do WordPress não passavam pelo filtro de travessão
 *   que os posts do banco já usam: 17 posts com " – " na tela.
 */

const SUPABASE = 'https://vtqcoxcclpimzlikpmzs.supabase.co/storage/v1/object/public/'

describe('trocarStorageLegado', () => {
  it('troca o storage do Supabase pelo /media do site, em qualquer campo', () => {
    const post = {
      featured_image: `${SUPABASE}blog-images/capa.jpg`,
      car_review: { gallery_images: [`${SUPABASE}blog-images/snapshots/a.jpg`, 'https://attraveiculos.com.br/media/blog-images/b.jpg'] },
      content: `<p>texto</p><img src="${SUPABASE}blog-images/c.jpg">`,
    }
    const limpo = trocarStorageLegado(post)
    expect(limpo.featured_image).toBe('https://attraveiculos.com.br/media/blog-images/capa.jpg')
    expect(limpo.car_review.gallery_images).toEqual([
      'https://attraveiculos.com.br/media/blog-images/snapshots/a.jpg',
      'https://attraveiculos.com.br/media/blog-images/b.jpg',
    ])
    expect(limpo.content).not.toContain('supabase.co')
  })

  it('não mexe em outras URLs nem em valores que não são texto', () => {
    expect(trocarStorageLegado('https://autoconf.exemplo/foto.jpg')).toBe('https://autoconf.exemplo/foto.jpg')
    expect(trocarStorageLegado({ ano: 2024, ativo: true, nada: null })).toEqual({ ano: 2024, ativo: true, nada: null })
  })
})

describe('limparPost', () => {
  it('post importado sai sem travessão no título, resumo e texto', () => {
    const comTravessao = importedBlogPosts.filter((p) => /—| – /.test(`${p.title} ${p.excerpt} ${p.content}`))
    expect(comTravessao.length).toBeGreaterThan(0)
    for (const post of comTravessao) {
      const limpo = limparPost(post)
      expect(`${limpo.title} ${limpo.excerpt} ${limpo.content}`).not.toMatch(/—| – /)
    }
  })

  it('conserta o link que uma versão antiga do linkador enfiou dentro do endereço de outro link', () => {
    // Forma achada no ar em 04/12/2026 (2 posts): o termo "porsche" do slug
    // virou link, e o href do link de fora quebrou (/blog/%3Ca%20href= → 404).
    const quebrado =
      'Este <strong><a href="/blog/<a href="/blog/porsche-cayenne-s-coupe" class="blog-internal-link">porsche</a>-911-turbo-s-2021-azul-wfqu" class="blog-internal-link">Porsche 911 Turbo S</a></strong> chegou.'
    const post = { title: 'T', excerpt: 'R', content: quebrado } as unknown as DualBlogPost
    expect(limparPost(post).content).toBe(
      'Este <strong><a href="/blog/porsche-911-turbo-s-2021-azul-wfqu" class="blog-internal-link">Porsche 911 Turbo S</a></strong> chegou.',
    )
  })

  it('tira endereço solto do site antigo com placa (404 de propósito; a placa não aparece)', () => {
    // Placa de ficção; a forma é a achada no resumo de um post em 04/12/2026.
    const post = {
      title: 'T',
      excerpt: 'https://attraveiculos.com.br/veiculo/lamborghini-aventador-roadster-2015-abc-1234/Recentemente, avaliamos um 911.',
      content: '<p>Veja https://attraveiculos.com.br/veiculo/ferrari-458-2014-xyz1a23/ e também <a href="/veiculos">o estoque</a>.</p>',
    } as unknown as DualBlogPost
    const limpo = limparPost(post)
    expect(limpo.excerpt).toBe('Recentemente, avaliamos um 911.')
    expect(limpo.content).toBe('<p>Veja e também <a href="/veiculos">o estoque</a>.</p>')
  })

  it('não confunde modelo e ano ("gts-2024") com placa', () => {
    const texto = '<p>Veja https://attraveiculos.com.br/veiculo/porsche-911-carrera-gts-2024 e https://attraveiculos.com.br/veiculo/amg-gt-2023</p>'
    const post = { title: 'T', excerpt: 'R', content: texto } as unknown as DualBlogPost
    expect(limparPost(post).content).toBe(texto)
  })

  it('a prévia das listagens passa pela mesma limpeza (placa, travessão, storage)', () => {
    const p = previewDoBanco({
      id: '1',
      post_type: 'educativo',
      slug: 's',
      title: 'Título — com travessão',
      excerpt: 'https://attraveiculos.com.br/veiculo/aventador-2015-abc-1234/Recentemente, avaliamos.',
      featured_image: 'https://vtqcoxcclpimzlikpmzs.supabase.co/storage/v1/object/public/blog-images/a.jpg',
      published_date: new Date('2026-11-20T01:30:00Z'),
    })
    expect(p.title).not.toMatch(/—/)
    expect(p.excerpt).toBe('Recentemente, avaliamos.')
    expect(p.featured_image).toBe('https://attraveiculos.com.br/media/blog-images/a.jpg')
    expect(p.published_date).toBe('2026-11-20T01:30:00.000Z')
  })

  it('os posts importados são limpos uma vez só (os dados são fixos)', () => {
    expect(postsImportadosLimpos()).toBe(postsImportadosLimpos())
  })

  it('mantém endereço de ficha atual (sem placa) e link de verdade', () => {
    const texto = '<p>Página: https://attraveiculos.com.br/veiculo/mercedes-gle-450-2024-900003 e <a href="https://attraveiculos.com.br/veiculo/mercedes-gle-450-2024-900003">aqui</a>.</p>'
    const post = { title: 'T', excerpt: 'R', content: texto } as unknown as DualBlogPost
    expect(limparPost(post).content).toBe(texto)
  })

  it('galeria do post do banco sai com o endereço do servidor', () => {
    const post = {
      title: 'Teste',
      excerpt: 'Resumo',
      content: '<p>Texto</p>',
      featured_image: `${SUPABASE}blog-images/capa.jpg`,
      car_review: { brand: 'Porsche', model: '911', year: 2024, gallery_images: [`${SUPABASE}blog-images/snapshots/a.jpg`] },
    } as unknown as DualBlogPost
    const limpo = limparPost(post)
    expect(JSON.stringify(limpo)).not.toContain('supabase.co')
  })
})
