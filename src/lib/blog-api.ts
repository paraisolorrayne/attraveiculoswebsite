import { semTravessao } from './sem-travessao'
import { unstable_cache } from 'next/cache'
import type { DualBlogPost, BlogPostType, BlogAuthor, EducativoFields, CarReviewFields, CarReviewGalleryImage, BlogPostSEO } from '@/types'
import { importedBlogPosts } from './imported-blog-posts'
import { processInstagramEmbeds } from './instagram-processor'
import { db } from '@/lib/db'
import { postConsolidado } from './blog-consolidacao'
import { trocarStorageLegado } from './storage/url-legada'
import { fotoPerdida } from './storage/fotos-perdidas'

// Migrado de supabase-js → Kysely (ver docs/MIGRACAO_POSTGRES_PURO.md).

// ===========================================
// HELPERS
// ===========================================

function isoOrUndef(v: unknown): string | undefined {
  if (v == null) return undefined
  return v instanceof Date ? v.toISOString() : String(v)
}

/**
 * O que vale para todo post antes de ir para a tela, do banco ou importado do
 * WordPress:
 * - sem travessão (ver sem-travessao.ts) em todo texto: título, resumo, corpo
 *   e os campos do review (opcionais, perguntas). Os posts importados não
 *   passavam pelo filtro e 17 saíam com " – " (04/12/2026); os opcionais de um
 *   review ainda tinham um em 05/12/2026;
 * - endereço do storage do Supabase antigo trocado pelo /media do site, em
 *   qualquer campo (a galeria de 16 posts dava 500, ver storage/url-legada.ts);
 * - sem as fotos dessas galerias que se perderam com o Supabase (268 de 320,
 *   ver storage/fotos-perdidas.ts): no /media cada uma dava 404.
 */
export function limparPost(post: DualBlogPost): DualBlogPost {
  return semFotosPerdidas(
    mapearTextos(
      {
        ...post,
        title: semTravessao(post.title),
        excerpt: semTravessao(post.excerpt),
        content: consertarLinkAninhado(semTravessao(post.content)),
      },
      (texto) => semUrlComPlaca(trocarStorageLegado(semTravessao(texto))),
    ),
  )
}

function semFotosPerdidas(post: DualBlogPost): DualBlogPost {
  const galeria = post.car_review?.gallery_images as (string | CarReviewGalleryImage)[] | undefined
  if (!post.car_review || !galeria?.length) return post
  const restantes = galeria.filter((foto) => !fotoPerdida(typeof foto === 'string' ? foto : foto?.url ?? ''))
  if (restantes.length === galeria.length) return post
  return { ...post, car_review: { ...post.car_review, gallery_images: restantes as CarReviewFields['gallery_images'] } }
}

/**
 * Posts importados do WordPress, publicados e limpos. Os dados são fixos
 * (imported-blog-posts.ts): limpa uma vez por processo, não a cada chamada.
 */
let importadosLimpos: DualBlogPost[] | null = null
export function postsImportadosLimpos(): DualBlogPost[] {
  importadosLimpos ??= importedBlogPosts.filter(p => p.is_published).map(limparPost)
  return importadosLimpos
}

/** Linha do banco das listagens → prévia, com a mesma limpeza dos posts. */
export function previewDoBanco(r: Record<string, unknown>): BlogPostPreview {
  return toPreview(limparPost({ ...r, published_date: isoOrUndef(r.published_date) } as unknown as DualBlogPost))
}

/** Aplica `fn` a todo texto de um valor (objetos e listas inclusive). */
function mapearTextos<T>(valor: T, fn: (texto: string) => string): T {
  if (typeof valor === 'string') return fn(valor) as T
  if (Array.isArray(valor)) return valor.map((v) => mapearTextos(v, fn)) as T
  if (valor && typeof valor === 'object' && !(valor instanceof Date)) {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, mapearTextos(v, fn)])) as T
  }
  return valor
}

/**
 * Endereço solto (fora de href) de ficha do site antigo, com a placa no fim do
 * slug ("...-abc-1234/"). Essas páginas dão 404 de propósito desde outubro e a
 * placa não deve aparecer; um post de 04/12/2026 tinha um assim colado no
 * começo do resumo, que virava a descrição no Google.
 */
// Placa antiga ("abc-1234", sem ano no lugar dos 4 números: "gts-2024" é
// modelo e ano) ou Mercosul ("abc1d23").
const URL_COM_PLACA = /(?<!=["'])\s?https?:\/\/(?:www\.)?attraveiculos\.com\.br\/veiculo\/[a-z0-9-]*?-(?:[a-z]{3}-(?!(?:19[5-9]\d|20[0-4]\d)(?!\d))\d{4}|[a-z]{3}\d[a-z]\d{2})(?![a-z0-9-])\/?/gi
function semUrlComPlaca(texto: string): string {
  if (!texto.includes('/veiculo/')) return texto
  return texto.replace(URL_COM_PLACA, '').replace(/^\s+/, '')
}

/**
 * Uma versão antiga do linkador interno (blog-ai/internal-linker.ts, que hoje
 * pula termos dentro de tags) transformou em link uma palavra que estava DENTRO
 * do href de outro link: href="/blog/<a href="..." class="...">porsche</a>-911-...".
 * O link de fora ia para /blog/%3Ca%20href= (404). Volta ao href original.
 */
function consertarLinkAninhado(html: string): string
function consertarLinkAninhado(html: string | null | undefined): string | null | undefined
function consertarLinkAninhado(html: string | null | undefined) {
  if (!html || !html.includes('<a href="', 0) || !/href="[^"<]*<a /.test(html)) return html
  return html.replace(/href="([^"<]*)<a href="[^"]*"[^>]*>([^<]*)<\/a>([^"]*)"/g, 'href="$1$2$3"')
}

// Posts do banco foram escritos pela IA antes da regra de não usar travessão;
// o filtro vale para título, resumo e corpo (ver sem-travessao.ts).
function transformDbPost(p: Record<string, unknown>): DualBlogPost {
  return limparPost({
    id: p.id as string,
    post_type: p.post_type as BlogPostType,
    title: p.title as string,
    slug: p.slug as string,
    excerpt: p.excerpt as string,
    content: p.content as string,
    featured_image: p.featured_image as string,
    featured_image_alt: p.featured_image_alt as string,
    author: p.author as BlogAuthor,
    published_date: isoOrUndef(p.published_date) as string,
    updated_date: isoOrUndef(p.updated_date),
    reading_time: p.reading_time as string,
    is_published: p.is_published as boolean,
    educativo: p.educativo as EducativoFields | undefined,
    car_review: p.car_review as CarReviewFields | undefined,
    seo: p.seo as BlogPostSEO,
  })
}

// ===========================================
// API FUNCTIONS
// ===========================================

export interface GetBlogPostsOptions {
  type?: BlogPostType | 'all'
  limit?: number
  category?: string
}

export async function getBlogPosts(options: GetBlogPostsOptions = {}): Promise<DualBlogPost[]> {
  const { type = 'all', limit, category } = options

  // Fetch published posts do banco
  let supabasePosts: DualBlogPost[] = []
  try {
    const dbPosts = await db.selectFrom('dual_blog_posts').selectAll()
      .where('is_published', '=', true)
      .orderBy('published_date', 'desc')
      .execute()
    supabasePosts = dbPosts.map(p => transformDbPost(p as unknown as Record<string, unknown>))
  } catch (error) {
    console.error('DB error in getBlogPosts:', error)
  }

  // Merge with imported WordPress posts. Duplicados consolidados redirecionam
  // para o post que ficou e não entram em sitemap, llms.txt nem listagens.
  let posts = [...supabasePosts, ...postsImportadosLimpos()]
    .filter(p => !postConsolidado(p.slug))

  if (type !== 'all') {
    posts = posts.filter(p => p.post_type === type)
  }

  if (category && type === 'educativo') {
    posts = posts.filter(p => p.educativo?.category === category)
  }

  // Sort by date (newest first)
  posts.sort((a, b) => new Date(b.published_date).getTime() - new Date(a.published_date).getTime())

  if (limit) {
    posts = posts.slice(0, limit)
  }

  return posts
}

export async function getBlogPost(slug: string): Promise<DualBlogPost | null> {
  // Try DB first (admin-created posts)
  try {
    const dbPost = await db.selectFrom('dual_blog_posts').selectAll()
      .where('slug', '=', slug)
      .where('is_published', '=', true)
      .executeTakeFirst()

    if (dbPost) {
      const post = transformDbPost(dbPost as unknown as Record<string, unknown>)
      return {
        ...post,
        content: processInstagramEmbeds(post.content),
      }
    }
  } catch (error) {
    console.error('DB error in getBlogPost:', error)
  }

  // Fall back to imported WordPress posts
  const post = postsImportadosLimpos().find(p => p.slug === slug)
  if (!post) return null

  return {
    ...post,
    content: processInstagramEmbeds(post.content),
  }
}

export async function getRelatedPosts(currentSlug: string, postType: BlogPostType, limit = 3): Promise<DualBlogPost[]> {
  const posts = await getBlogPosts({ type: postType, limit: limit + 1 })
  return posts.filter(p => p.slug !== currentSlug).slice(0, limit)
}

export function getEducativoCategories(): string[] {
  return ['Curadoria', 'Mercado', 'Dicas', 'Lifestyle']
}

// ===========================================
// PREVIEW (listagens) — sem `content`/`seo` pra não inflar o payload RSC
// ===========================================

export interface BlogPostPreview {
  id: string
  post_type: BlogPostType
  title: string
  slug: string
  excerpt: string
  featured_image: string
  featured_image_alt: string
  published_date: string
  reading_time: string
  educativo?: { category?: string; seo_keyword?: string }
  car_review?: { brand: string; model: string; year: number; version?: string }
}

export function toPreview(post: DualBlogPost): BlogPostPreview {
  return {
    id: post.id,
    post_type: post.post_type,
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    featured_image: post.featured_image,
    featured_image_alt: post.featured_image_alt,
    published_date: post.published_date,
    reading_time: post.reading_time,
    educativo: post.educativo
      ? { category: post.educativo.category, seo_keyword: post.educativo.seo_keyword }
      : undefined,
    car_review: post.car_review
      ? {
          brand: post.car_review.brand,
          model: post.car_review.model,
          year: post.car_review.year,
          version: post.car_review.version,
        }
      : undefined,
  }
}

// Busca leve (sem `content`) + cache de 30 min: as páginas de listagem viram
// dinâmicas por causa de searchParams, e sem isto cada request (inclusive
// crawler paginando o arquivo) faria um full scan da tabela com o conteúdo
// integral de todos os posts.
async function fetchAllPreviews(): Promise<BlogPostPreview[]> {
  let dbPreviews: BlogPostPreview[] = []
  try {
    const rows = await db.selectFrom('dual_blog_posts')
      .select([
        'id', 'post_type', 'title', 'slug', 'excerpt', 'featured_image',
        'featured_image_alt', 'published_date', 'reading_time', 'educativo', 'car_review',
      ])
      .where('is_published', '=', true)
      .orderBy('published_date', 'desc')
      .execute()
    dbPreviews = rows.map(r => previewDoBanco(r as unknown as Record<string, unknown>))
  } catch (error) {
    console.error('DB error in fetchAllPreviews:', error)
  }

  const imported = postsImportadosLimpos().map(toPreview)
  const posts = [...dbPreviews, ...imported].filter(p => !postConsolidado(p.slug))
  posts.sort((a, b) => new Date(b.published_date).getTime() - new Date(a.published_date).getTime())
  return posts
}

const getAllPreviewsCached = unstable_cache(fetchAllPreviews, ['blog-posts-preview'], { revalidate: 1800 })

export async function getBlogPostsPreview(options: GetBlogPostsOptions = {}): Promise<BlogPostPreview[]> {
  const { type = 'all', limit, category } = options
  let posts = await getAllPreviewsCached()
  if (type !== 'all') {
    posts = posts.filter(p => p.post_type === type)
  }
  if (category && type === 'educativo') {
    posts = posts.filter(p => p.educativo?.category === category)
  }
  if (limit) {
    posts = posts.slice(0, limit)
  }
  return posts
}

