import type { CarReviewFields, DualBlogPost } from '@/types'
import { IMAGEM_COMPARTILHAMENTO } from './seo/page-metadata'
import {
  SITE_URL, ADDRESS, PHONE_NUMBER, CELLPHONE_NUMBER,
  EMAIL, OPENING_HOURS, PERFIS_OFICIAIS, GEO, MAPA_URL, RAZAO_SOCIAL, CNPJ,
} from './constants'

interface SchemaContext {
  baseUrl: string
}

function getContext(): SchemaContext {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? SITE_URL
  return { baseUrl: baseUrl.replace(/\/$/, '') }
}

const ORGANIZATION_ID = '#organization'
const WEBSITE_ID = '#website'

function organization(baseUrl: string) {
  return {
    '@type': 'AutoDealer',
    '@id': `${baseUrl}/${ORGANIZATION_ID}`,
    name: 'Attra Veículos',
    // Razão social e CNPJ legíveis por máquina (11/12/2026): um avaliador citado
    // em "a Attra é confiável?" registrou que o site não tinha CNPJ, que só
    // aparecia como texto no rodapé.
    legalName: RAZAO_SOCIAL,
    taxID: CNPJ,
    url: baseUrl,
    // O ícone fica em public/ (até 04/12/2026 estava só na raiz do repositório
    // e o endereço dava 404). A imagem da loja é a fachada, como o Google pede
    // para negócio local.
    logo: `${baseUrl}/attra-openai-icon.png`,
    image: `${baseUrl}${IMAGEM_COMPARTILHAMENTO.url}`,
    telephone: PHONE_NUMBER,
    email: EMAIL,
    address: {
      '@type': 'PostalAddress',
      // Bairro entra no logradouro: PostalAddress não tem campo próprio para
      // ele, e é assim que o endereço brasileiro é escrito (e como o rodapé
      // publica).
      streetAddress: `${ADDRESS.street} - ${ADDRESS.neighborhood}`,
      addressLocality: ADDRESS.city,
      addressRegion: ADDRESS.state,
      postalCode: ADDRESS.postalCode,
      addressCountry: ADDRESS.country === 'Brasil' ? 'BR' : ADDRESS.country,
    },
    // Os dois números que o site publica: `telephone` fica com o oficial e o
    // WhatsApp entra como ponto de contato de vendas (29/10/2026).
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'sales',
        telephone: CELLPHONE_NUMBER,
        areaServed: 'BR',
        availableLanguage: 'Portuguese',
      },
    ],
    openingHoursSpecification: OPENING_HOURS.map(faixa => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: [...faixa.days],
      opens: faixa.opens,
      closes: faixa.closes,
    })),
    areaServed: {
      '@type': 'Country',
      name: 'Brasil',
    },
    // A ficha do Google Meu Negócio entra no sameAs junto dos perfis sociais:
    // é o que amarra esta entidade à ficha que já tem endereço, telefone e
    // avaliações, ajudando buscador e LLM a reconciliar que são a mesma loja.
    sameAs: [...PERFIS_OFICIAIS, MAPA_URL],
    geo: {
      '@type': 'GeoCoordinates',
      latitude: GEO.latitude,
      longitude: GEO.longitude,
    },
    hasMap: MAPA_URL,
    // Continua SEM `priceRange`: é decisão comercial, não dado técnico.
    //
    // E SEM `aggregateRating`. A ficha tem 4,9 com 84 avaliações, mas essas
    // avaliações são do Google e não foram coletadas por este site — republicá-las
    // como marcação própria é exatamente o "self-serving review" que as diretrizes
    // de rich results proíbem, e o risco é penalizar o site inteiro.
  }
}

/** Sem autor, ou assinado como a própria loja ("Attra Veículos", "Equipe Attra"). */
function autorDaLoja(nome: string | undefined): boolean {
  return !nome?.trim() || /\battra\b/i.test(nome)
}

/**
 * Todo post é BlogPosting (handoff de SEO de 02/11/2026). Os reviews saíam como
 * `Review` com o carro em `itemReviewed`: é a loja avaliando o que ela mesma
 * vende, e o Ahrefs ainda classificava esses textos como gerados por IA.
 * O carro fica em `about`, como Thing: para o Google, Vehicle é produto, e
 * produto sem oferta é erro crítico (a oferta, com preço ao vivo, é a da ficha
 * /veiculo/<slug>).
 */
export function buildArticleSchema(post: DualBlogPost) {
  const { baseUrl } = getContext()
  const url = `${baseUrl}/blog/${post.slug}`
  const cr = post.post_type === 'car_review' ? post.car_review : undefined

  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': `${url}#article`,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    headline: post.title,
    description: post.seo?.meta_description || post.excerpt,
    image: post.featured_image ? [post.featured_image] : undefined,
    inLanguage: 'pt-BR',
    datePublished: post.published_date,
    dateModified: post.updated_date || post.published_date,
    // Post assinado pela loja é da organização, não de uma pessoa chamada
    // "Attra Veículos" (era Person nos 158 posts, out/2026). Autor com nome
    // de gente continua Person.
    author: autorDaLoja(post.author?.name)
      ? { '@id': `${baseUrl}/${ORGANIZATION_ID}` }
      : {
          '@type': 'Person',
          name: post.author?.name,
          ...(post.author?.bio ? { description: post.author.bio } : {}),
        },
    // Referência por @id, não o nó inteiro: inlinar a organização aqui fazia o
    // post sair com dois blocos AutoDealer (este e o do layout raiz).
    publisher: { '@id': `${baseUrl}/${ORGANIZATION_ID}` },
    keywords: post.seo?.keywords?.join(', '),
    articleSection: post.educativo?.category ?? (cr ? 'Reviews' : undefined),
    ...(cr ? { about: carroDoPost(cr) } : {}),
  }
}

function carroDoPost(cr: CarReviewFields) {
  return {
    '@type': 'Thing',
    name: [cr.brand, cr.model, cr.version, cr.year].filter(Boolean).join(' '),
  }
}

export function buildFAQSchema(post: DualBlogPost) {
  const faqs = post.car_review?.faq
  if (!faqs || faqs.length === 0) return null
  const { baseUrl } = getContext()
  const url = `${baseUrl}/blog/${post.slug}`

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${url}#faq`,
    mainEntity: faqs.map(f => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  }
}

export function buildBreadcrumbSchema(post: DualBlogPost) {
  const { baseUrl } = getContext()
  const items: { name: string; url: string }[] = [
    { name: 'Início', url: baseUrl },
    { name: 'Blog', url: `${baseUrl}/blog` },
  ]

  if (post.post_type === 'car_review') {
    items.push({ name: 'Reviews', url: `${baseUrl}/blog?tipo=car_review` })
    if (post.car_review) {
      items.push({
        name: `${post.car_review.brand} ${post.car_review.model}`,
        url: `${baseUrl}/blog/${post.slug}`,
      })
    }
  } else if (post.educativo?.category) {
    items.push({
      name: post.educativo.category,
      url: `${baseUrl}/blog?categoria=${post.educativo.category.toLowerCase()}`,
    })
    items.push({ name: post.title, url: `${baseUrl}/blog/${post.slug}` })
  } else {
    items.push({ name: post.title, url: `${baseUrl}/blog/${post.slug}` })
  }

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: it.url,
    })),
  }
}

export function buildCollectionPageSchema(post: DualBlogPost) {
  if (!post.educativo?.is_pillar) return null
  const { baseUrl } = getContext()
  const url = `${baseUrl}/blog/${post.slug}`
  const children = post.educativo.pillar_children ?? []

  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${url}#collection`,
    url,
    name: post.title,
    description: post.seo?.meta_description || post.excerpt,
    inLanguage: 'pt-BR',
    isPartOf: { '@id': `${baseUrl}/${WEBSITE_ID}` },
    publisher: { '@id': `${baseUrl}/${ORGANIZATION_ID}` },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: children.map((c, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${baseUrl}/blog/${c.slug}`,
        ...(c.label ? { name: c.label } : {}),
      })),
    },
  }
}

export function buildBlogPostSchemas(post: DualBlogPost) {
  const schemas = [
    buildArticleSchema(post),
    buildBreadcrumbSchema(post),
    buildFAQSchema(post),
    buildCollectionPageSchema(post),
  ].filter((s): s is NonNullable<typeof s> => s !== null)
  return schemas
}

export function buildOrganizationSchema() {
  const { baseUrl } = getContext()
  return {
    '@context': 'https://schema.org',
    ...organization(baseUrl),
  }
}

export function buildWebsiteSchema() {
  const { baseUrl } = getContext()
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${baseUrl}/${WEBSITE_ID}`,
    url: baseUrl,
    name: 'Attra Veículos',
    inLanguage: 'pt-BR',
    publisher: { '@id': `${baseUrl}/${ORGANIZATION_ID}` },
    // ?q= é o parâmetro que /veiculos e a barra de busca leem. Até 27/11/2026
    // estava ?busca=, que a página ignora: a busca declarada abria o estoque
    // inteiro, sem filtro.
    potentialAction: {
      '@type': 'SearchAction',
      target: `${baseUrl}/veiculos?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  }
}
