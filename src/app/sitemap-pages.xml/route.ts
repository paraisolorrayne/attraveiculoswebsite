import { ORDEM_DAS_CATEGORIAS } from '@/lib/blog-categorias'
import { paginaDaMarcaDoModelo } from '@/lib/seo/pagina-do-modelo'
import { SITE_URL } from '@/lib/constants'
import { sitemapResponse, type SitemapUrl } from '@/lib/sitemap-utils'
import { getVehicles } from '@/lib/autoconf-api'
import { getBlogPosts } from '@/lib/blog-api'
import { LASTMOD_CONTEUDO_ESTATICO, dataMaisRecente, lastmodDoEstoque } from '@/lib/seo/frescor'
import { SEO_BRANDS } from '@/lib/seo-brands'
import { MARCAS_EDITORIAL } from '@/lib/seo/marcas-editorial'
import { seNoAr } from '@/lib/seo/marcas-na-raiz'
import {
	MODELOS,
	PRECOS,
	CONDICOES,
	FAIXAS_PRECO,
	PERFIS_COMPRADOR,
	GUIAS_OPERACIONAIS,
	CONFIANCA_PAGES,
	IMPORTACAO_MARCAS,
} from '@/lib/seo'

export const revalidate = 3600

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? SITE_URL

export async function GET() {
	// Três lastmods, nenhum deles a hora do build (ver src/lib/seo/frescor.ts):
	//   estoque — publicação mais nova entre os veículos: muda quando entra carro;
	//   blog    — post mais recente (publicado ou atualizado);
	//   lastmod — conteúdo fixo, data mantida à mão.
	// Antes tudo era `new Date()` e o sitemap dizia que 300 páginas mudaram a
	// cada build — um sinal que o buscador aprende a ignorar.
	const lastmod = LASTMOD_CONTEUDO_ESTATICO
	let estoque = lastmod
	let blog = lastmod
	try {
		const { vehicles } = await getVehicles({ registros_por_pagina: 1000 })
		estoque = lastmodDoEstoque(vehicles)
	} catch (err) {
		console.error('sitemap-pages: estoque indisponível, lastmod estático', err)
	}
	try {
		const posts = await getBlogPosts({ limit: 50 })
		blog = dataMaisRecente(posts.map(p => p.updated_date || p.published_date)) ?? lastmod
	} catch (err) {
		console.error('sitemap-pages: blog indisponível, lastmod estático', err)
	}

	const pages: SitemapUrl[] = [
		{ loc: BASE, lastmod: estoque, changefreq: 'daily', priority: 1.0 },
		{ loc: `${BASE}/veiculos`, lastmod: estoque, changefreq: 'hourly', priority: 0.9 },
		{ loc: `${BASE}/sobre`, lastmod, changefreq: 'monthly', priority: 0.7 },
		{ loc: `${BASE}/contato`, lastmod, changefreq: 'monthly', priority: 0.8 },
		{ loc: `${BASE}/financiamento`, lastmod, changefreq: 'monthly', priority: 0.8 },
		{ loc: `${BASE}/servicos/consignado`, lastmod, changefreq: 'monthly', priority: 0.7 },
		// Estavam indexadas e fora de todos os sitemaps (auditoria SEO/GEO 01/08/2026, P1.11).
		{ loc: `${BASE}/servicos/importacao`, lastmod, changefreq: 'monthly', priority: 0.7 },
		{ loc: `${BASE}/compramos-seu-carro`, lastmod, changefreq: 'monthly', priority: 0.7 },
		{ loc: `${BASE}/solicitar-veiculo`, lastmod, changefreq: 'monthly', priority: 0.6 },
		{ loc: `${BASE}/blog`, lastmod: blog, changefreq: 'daily', priority: 0.8 },
		{ loc: `${BASE}/blog/arquivo`, lastmod: blog, changefreq: 'daily', priority: 0.6 },
		// Categorias com endereço próprio e o hub dos guias (handoff de SEO de 02/11/2026).
		...ORDEM_DAS_CATEGORIAS.map(c => ({ loc: `${BASE}/blog/${c}`, lastmod: blog, changefreq: 'daily' as const, priority: 0.6 })),
		{ loc: `${BASE}/guia`, lastmod, changefreq: 'monthly', priority: 0.7 },
		{ loc: `${BASE}/videos`, lastmod, changefreq: 'daily', priority: 0.7 },
		// Índice de notícias: revalida a cada ciclo semanal de ingestão, daí o changefreq weekly.
		{ loc: `${BASE}/news`, lastmod, changefreq: 'weekly', priority: 0.6 },
		{ loc: `${BASE}/guia-supercarro-gratis`, lastmod, changefreq: 'monthly', priority: 0.6 },
		// Páginas de intenção criadas em 05/08/2026 para cobrir consultas em que a
		// Attra não era citada nas respostas de LLM. Prioridade alta porque são as
		// duas intenções que mais convertem no tráfego do site.
		{ loc: `${BASE}/onde-comprar-carros-de-luxo`, lastmod, changefreq: 'monthly', priority: 0.9 },
		// Guia da compra à distância: a resposta para a pergunta sem cidade
		// (handoff de AEO, 06/12/2026, C1). Data própria: a página é nova.
		{ loc: `${BASE}/comprar-a-distancia`, lastmod: '2026-12-06T12:00:00.000Z', changefreq: 'monthly', priority: 0.9 },
		{ loc: `${BASE}/carros-de-luxo-uberlandia`, lastmod, changefreq: 'monthly', priority: 0.9 },
		// Ativo de confiança: o que REPROVA um veículo. Sustenta a palavra
		// "procedência" que o site usa em todo anúncio.
		{ loc: `${BASE}/criterios-de-selecao`, lastmod, changefreq: 'monthly', priority: 0.9 },
		// Guia do leilão (relatório de visibilidade, 11/12/2026). Data própria: a
		// página é nova.
		{ loc: `${BASE}/carro-de-leilao`, lastmod: '2026-12-11T12:00:00.000Z', changefreq: 'monthly', priority: 0.9 },
		{ loc: `${BASE}/troca`, lastmod, changefreq: 'monthly', priority: 0.9 },
		{ loc: `${BASE}/jornada`, lastmod, changefreq: 'monthly', priority: 0.5 },
		{ loc: `${BASE}/glossario-automotivo`, lastmod, changefreq: 'weekly', priority: 0.5 },
		{ loc: `${BASE}/politica-privacidade`, lastmod, changefreq: 'yearly', priority: 0.3 },
		{ loc: `${BASE}/termos-uso`, lastmod, changefreq: 'yearly', priority: 0.3 },
		// SEO landing pages — brand/model hubs
		{ loc: `${BASE}/comprar`, lastmod: estoque, changefreq: 'daily', priority: 0.8 },
		...SEO_BRANDS.flatMap(brand => [
			// `as const` obrigatório: dentro do flatMap o literal alarga para
			// string e deixa de satisfazer SitemapUrl, o que contaminava a
			// inferência de TODOS os blocos seguintes do array.
			{ loc: `${BASE}/comprar/${brand.slug}`, lastmod: estoque, changefreq: 'daily' as const, priority: 0.8 },
			...brand.models.map(model => ({
				loc: `${BASE}/comprar/${brand.slug}/${model.slug}`,
				lastmod: estoque,
				changefreq: 'daily' as const,
				priority: 0.7,
			})),
		]),
		// Páginas editoriais de marca na raiz (/ferrari, /porsche…).
		//
		// Entram no sitemap SÓ AGORA, e a espera foi deliberada: enquanto elas
		// renderizavam o mesmo componente de /comprar/marca, submetê-las era pedir
		// indexação de uma cópia — o buscador escolheria uma das duas e descartaria
		// a outra. Com editorial próprio elas são páginas distintas, de intenção
		// informacional, e somam em vez de competir.
		//
		// A lista vem de MARCAS_EDITORIAL, não de SEO_BRANDS: só existe rota para
		// marca com texto escrito. changefreq menor que o da página comercial —
		// história de marca não muda toda semana; estoque muda.
		// `seNoAr`: fora do ar, o bloco some do sitemap. Anunciar URL que responde
		// 404 ensina o crawler que o domínio publica link morto.
		...seNoAr(Object.keys(MARCAS_EDITORIAL)).map(slug => ({
			loc: `${BASE}/${slug}`,
			lastmod,
			changefreq: 'weekly' as const,
			priority: 0.8,
		})),
		// Bloco 1 — Páginas de modelo (as que têm página da marca equivalente
		// redirecionam para ela e ficam fora; ver pagina-do-modelo.ts)
		...MODELOS.filter(m => !paginaDaMarcaDoModelo(m.slug)).map(m => ({
			loc: `${BASE}/comprar/modelo/${m.slug}`,
			lastmod: estoque,
			changefreq: 'monthly' as const,
			priority: 0.7,
		})),
		// Bloco 2 — Páginas de preço
		...PRECOS.map(p => ({
			loc: `${BASE}/preco/${p.slug}`,
			lastmod: estoque,
			changefreq: 'monthly' as const,
			priority: 0.7,
		})),
		// Bloco 3 — Condição
		...CONDICOES.map(c => ({
			loc: `${BASE}/comprar/condicao/${c.slug}`,
			lastmod: estoque,
			changefreq: 'monthly' as const,
			priority: 0.6,
		})),
		// Bloco 4 — Faixa de preço
		...FAIXAS_PRECO.map(f => ({
			loc: `${BASE}/comprar/faixa-preco/${f.slug}`,
			lastmod: estoque,
			changefreq: 'monthly' as const,
			priority: 0.6,
		})),
		// Bloco 5 — Perfil do comprador
		...PERFIS_COMPRADOR.map(p => ({
			loc: `${BASE}/comprar/perfil/${p.slug}`,
			lastmod: estoque,
			changefreq: 'monthly' as const,
			priority: 0.6,
		})),
		// Bloco 6 — Guias operacionais
		...GUIAS_OPERACIONAIS.map(g => ({
			loc: `${BASE}/guia/${g.slug}`,
			lastmod,
			changefreq: 'monthly' as const,
			priority: 0.7,
		})),
		// Bloco 7 — Confiança
		...CONFIANCA_PAGES.map(c => ({
			loc: `${BASE}/${c.slug}`,
			lastmod,
			changefreq: 'monthly' as const,
			priority: 0.7,
		})),
		// Bloco 8 — Importação
		{ loc: `${BASE}/importacao-de-veiculos-de-luxo`, lastmod, changefreq: 'monthly', priority: 0.8 },
		...IMPORTACAO_MARCAS.map(m => ({
			loc: `${BASE}/importacao/${m.slug}`,
			lastmod,
			changefreq: 'monthly' as const,
			priority: 0.6,
		})),
	]

	return sitemapResponse(pages)
}
