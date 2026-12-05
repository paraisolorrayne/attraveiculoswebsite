import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { importedBlogPosts } from '../imported-blog-posts'

/**
 * Posts antigos (do WordPress) sem foto quebrada.
 *
 * Em 04/12/2026 a auditoria achou 55 fotos citadas nos posts importados que
 * não existem em public/ (nem no Wayback): o visitante via o ícone de foto
 * quebrada, o console mostrava 404 e o /_next/image respondia 400. As que não
 * existem saíram do texto, da galeria e da capa (a capa passa a ser outra foto
 * do mesmo post).
 */

const raiz = path.resolve(__dirname, '../../..')
const existe = (url: string) => existsSync(path.join(raiz, 'public', url))

describe('posts importados', () => {
  it('toda foto local citada existe em public/', () => {
    const texto = readFileSync(path.join(raiz, 'src/lib/imported-blog-posts.ts'), 'utf8')
    // Só endereço local: começa logo depois da aspa (foto de outro site pode ter /images/ no meio).
    const citadas = [...new Set([...texto.matchAll(/(?<=")\/images\/[^"\\\s)]+\.(?:jpe?g|png|webp|gif|avif)/gi)].map((m) => m[0]))]
    expect(citadas.length).toBeGreaterThan(0)
    expect(citadas.filter((u) => !existe(u))).toEqual([])
  })

  it('todo post publicado tem capa', () => {
    const semCapa = importedBlogPosts.filter((p) => p.is_published && !p.featured_image).map((p) => p.slug)
    expect(semCapa).toEqual([])
  })
})
