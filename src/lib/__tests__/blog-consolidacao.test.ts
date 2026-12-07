import { describe, it, expect } from 'vitest'
import { GUIA_DA_PROCEDENCIA, POSTS_CONSOLIDADOS, postConsolidado } from '@/lib/blog-consolidacao'
import { importedBlogPosts } from '@/lib/imported-blog-posts'

describe('POSTS_CONSOLIDADOS', () => {
	const pares = Object.entries(POSTS_CONSOLIDADOS)

	it('o post que ficou nunca é ele mesmo redirecionado (sem cadeia nem laço)', () => {
		for (const [duplicado, mantido] of pares) {
			expect(mantido).not.toBe(duplicado)
			expect(postConsolidado(mantido)).toBe(false)
		}
	})

	it('slugs no formato de URL', () => {
		for (const slug of pares.flat()) expect(slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
	})

	it('não confunde propriedade herdada com slug', () => {
		expect(postConsolidado('constructor')).toBe(false)
		expect(postConsolidado('toString')).toBe(false)
	})
})

// Handoff de AEO (06/12/2026), C2: os 9 posts de procedência viram um só.
describe('posts de procedência consolidados no Guia definitivo', () => {
	it('os 8 quase iguais apontam para o guia', () => {
		const paraOGuia = Object.entries(POSTS_CONSOLIDADOS).filter(([, mantido]) => mantido === GUIA_DA_PROCEDENCIA)
		expect(paraOGuia).toHaveLength(8)
		expect(postConsolidado(GUIA_DA_PROCEDENCIA)).toBe(false)
	})

	it('o guia reescrito não promete laudo nem histórico de manutenção para todo carro', () => {
		const guia = importedBlogPosts.find(p => p.slug === GUIA_DA_PROCEDENCIA)!
		expect(guia.content).toContain('cada detalhe encontrado fica anotado')
		expect(guia.content).not.toMatch(/cada carimbo|manutenção impecável|laudo cautelar/i)
		expect(guia.content).not.toMatch(/150 itens|200\+|18 anos|quase 20 anos/)
		expect(guia.content).toContain('desde 2008')
		expect(guia.content).toContain('/comprar-a-distancia')
		expect(guia.content).not.toMatch(/—| – /)
	})

	it('os consolidados saem da listagem que alimenta sitemap, llms.txt e /blog', async () => {
		const { postsImportadosLimpos } = await import('@/lib/blog-api')
		const slugs = new Set(postsImportadosLimpos().map(p => p.slug).filter(s => !postConsolidado(s)))
		expect(slugs.has(GUIA_DA_PROCEDENCIA)).toBe(true)
		for (const duplicado of Object.keys(POSTS_CONSOLIDADOS)) expect(slugs.has(duplicado)).toBe(false)
	})
})

describe('redirects dos consolidados no next.config', () => {
	it('respondem 301 (não o 308 do permanent: true)', async () => {
		const config = (await import('../../../next.config')).default
		const redirects = await config.redirects!()
		const doGuia = redirects.filter(r => r.destination === `/blog/${GUIA_DA_PROCEDENCIA}` && r.source.startsWith('/blog/'))
		expect(doGuia).toHaveLength(8)
		for (const r of doGuia) expect(r).toMatchObject({ statusCode: 301 })
	})
})
