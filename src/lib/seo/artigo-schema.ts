import { SITE_URL } from '@/lib/constants'
import { IMAGEM_COMPARTILHAMENTO } from '@/lib/seo/page-metadata'
import { LASTMOD_CONTEUDO_ESTATICO } from '@/lib/seo/frescor'

/**
 * JSON-LD Article das páginas de conteúdo fixo (/guia e /manual-attra), com os
 * campos que o Google recomenda: headline (até 110 caracteres), image,
 * datePublished, dateModified e publisher com logo. Em 04/12/2026, 103 páginas
 * saíam sem image e sem datePublished (aviso amarelo no teste de resultados).
 *
 * `publicadoEm` é a data em que a página entrou no ar (histórico do git). A
 * atualização é a última revisão do conteúdo fixo, a mesma do sitemap.
 */
export function artigoDePaginaFixa({
  titulo,
  descricao,
  url,
  publicadoEm,
}: {
  titulo: string
  descricao: string
  url: string
  publicadoEm: string
}) {
  const atualizadoEm = new Date(LASTMOD_CONTEUDO_ESTATICO) > new Date(publicadoEm) ? LASTMOD_CONTEUDO_ESTATICO : publicadoEm
  const headline = titulo.length > 110 ? `${titulo.slice(0, 109).trimEnd()}…` : titulo
  const attra = { '@type': 'Organization' as const, name: 'Attra Veículos', url: SITE_URL }
  return {
    '@context': 'https://schema.org',
    '@type': 'Article' as const,
    headline,
    name: titulo,
    description: descricao,
    url,
    image: `${SITE_URL}${IMAGEM_COMPARTILHAMENTO.url}`,
    datePublished: publicadoEm,
    dateModified: atualizadoEm,
    author: attra,
    publisher: { ...attra, logo: { '@type': 'ImageObject' as const, url: `${SITE_URL}/attra-openai-icon.png` } },
    mainEntityOfPage: { '@type': 'WebPage' as const, '@id': url },
  }
}
