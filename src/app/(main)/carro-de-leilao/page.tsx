import { Metadata } from 'next'
import Link from 'next/link'
import { Container } from '@/components/ui/container'
import { Breadcrumb } from '@/components/ui/breadcrumb'
import { pageTitle, IMAGEM_COMPARTILHAMENTO } from '@/lib/seo/page-metadata'
import { SITE_URL, getWhatsAppUrl } from '@/lib/constants'
import { organizationRef } from '@/lib/schema-entity'
import {
  CAMINHO_DO_GUIA_DE_LEILAO,
  DUVIDAS_DO_GUIA_DE_LEILAO,
  RESPOSTA_DIRETA_LEILAO,
  SECOES_DO_GUIA_DE_LEILAO,
  TITULO_DO_GUIA_DE_LEILAO,
} from '@/lib/seo/guia-leilao'
import { ArrowRight, MessageCircle, ShieldCheck } from 'lucide-react'

/**
 * Guia "Como saber se um carro de luxo veio de leilão" (relatório de
 * visibilidade, 11/12/2026). A resposta direta vem primeiro, porque é o trecho
 * que um assistente de IA cita; depois as seções e as perguntas frequentes, as
 * mesmas do FAQPage. Textos em src/lib/seo/guia-leilao.ts.
 */

const URL_DO_GUIA = `${SITE_URL}${CAMINHO_DO_GUIA_DE_LEILAO}`
// 53 caracteres com a marca; cabe nos 60.
const META_TITLE = 'Como Saber se o Carro Veio de Leilão | Attra Veículos'
const META_DESC =
  'Os sinais de leilão no histórico, como confirmar com consulta veicular e laudo cautelar, e por que a Attra não aceita carro de leilão.'

export const metadata: Metadata = {
  title: pageTitle(META_TITLE),
  description: META_DESC,
  keywords: [
    'como saber se o carro veio de leilão',
    'carro de leilão como identificar',
    'carro de luxo de leilão',
    'laudo cautelar leilão',
    'procedência de carro de luxo',
  ],
  alternates: { canonical: URL_DO_GUIA },
  openGraph: {
    images: [IMAGEM_COMPARTILHAMENTO],
    title: META_TITLE,
    description: META_DESC,
    url: URL_DO_GUIA,
    type: 'article',
  },
}

/** Para onde cada seção leva quem quer saber mais. */
const LINK_DA_SECAO: Record<string, { nome: string; href: string }> = {
  'por-que': { nome: 'Todos os critérios de seleção', href: '/criterios-de-selecao' },
  'na-attra': { nome: 'Ver o estoque', href: '/veiculos' },
}

export default function CarroDeLeilaoPage() {
  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': URL_DO_GUIA,
      url: URL_DO_GUIA,
      name: TITULO_DO_GUIA_DE_LEILAO,
      description: META_DESC,
      inLanguage: 'pt-BR',
      isPartOf: { '@id': `${SITE_URL}/#website` },
      about: { '@type': 'Thing', name: 'Carro de leilão' },
      provider: organizationRef(),
      breadcrumb: {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, item: { '@id': SITE_URL, name: 'Início' } },
          { '@type': 'ListItem', position: 2, item: { '@id': URL_DO_GUIA, name: TITULO_DO_GUIA_DE_LEILAO } },
        ],
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      '@id': `${URL_DO_GUIA}#faq`,
      mainEntity: DUVIDAS_DO_GUIA_DE_LEILAO.map(d => ({
        '@type': 'Question',
        name: d.pergunta,
        acceptedAnswer: { '@type': 'Answer', text: d.resposta },
      })),
    },
  ]

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />

      <section className="relative py-16 lg:py-24 bg-gradient-to-b from-background to-background-card">
        <Container>
          <Breadcrumb items={[{ label: TITULO_DO_GUIA_DE_LEILAO }]} className="mb-8" />
          <div className="max-w-3xl">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="w-5 h-5 text-primary" />
              <span className="text-sm text-rotulo font-medium uppercase tracking-wider">Procedência</span>
            </div>
            <h1 className="text-3xl lg:text-5xl font-bold text-foreground mb-4 tracking-tight">{TITULO_DO_GUIA_DE_LEILAO}</h1>
            {/* Resposta direta primeiro: é o trecho que um assistente de IA extrai e cita. */}
            <p className="text-lg lg:text-xl text-foreground leading-relaxed">{RESPOSTA_DIRETA_LEILAO}</p>
          </div>
        </Container>
      </section>

      {SECOES_DO_GUIA_DE_LEILAO.map((secao, i) => (
        <section key={secao.id} id={secao.id} className={i % 2 ? 'py-12 lg:py-16 bg-background-card' : 'py-12 lg:py-16'}>
          <Container>
            <div className="max-w-3xl">
              <h2 className="text-2xl lg:text-3xl font-bold text-foreground mb-6">{secao.titulo}</h2>
              {secao.paragrafos.map(p => (
                <p key={p} className="text-lg text-foreground-secondary leading-relaxed mb-4">{p}</p>
              ))}
              {secao.itens && (
                <ul className="mt-2 space-y-3 list-disc pl-5 text-lg text-foreground-secondary leading-relaxed">
                  {secao.itens.map(item => <li key={item}>{item}</li>)}
                </ul>
              )}
              {LINK_DA_SECAO[secao.id] && (
                <Link
                  href={LINK_DA_SECAO[secao.id].href}
                  className="mt-4 inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  {LINK_DA_SECAO[secao.id].nome} <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </Container>
        </section>
      ))}

      <section id="perguntas" className="py-12 lg:py-16">
        <Container>
          <h2 className="text-2xl lg:text-3xl font-bold text-foreground mb-8">Perguntas frequentes</h2>
          <div className="space-y-6 max-w-3xl">
            {DUVIDAS_DO_GUIA_DE_LEILAO.map(d => (
              <div key={d.pergunta}>
                <h3 className="text-xl font-semibold text-foreground mb-2">{d.pergunta}</h3>
                <p className="text-lg text-foreground-secondary leading-relaxed">{d.resposta}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-12 lg:py-16 bg-background-card">
        <Container>
          <h2 className="text-2xl lg:text-3xl font-bold text-foreground mb-6">Onde continuar</h2>
          <div className="flex flex-wrap gap-3 mb-8">
            {[
              { nome: 'Critérios de seleção', href: '/criterios-de-selecao' },
              { nome: 'Estoque completo', href: '/veiculos' },
              { nome: 'Garantia e procedência', href: '/garantia-e-procedencia' },
              { nome: 'Comprar de outro estado', href: '/comprar-a-distancia' },
              { nome: 'Seu carro na troca', href: '/troca' },
            ].map(l => (
              <Link
                key={l.href}
                href={l.href}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-border text-foreground hover:border-primary/50 transition-colors"
              >
                {l.nome}
                <ArrowRight className="w-4 h-4" />
              </Link>
            ))}
          </div>
          <a
            href={getWhatsAppUrl('Olá! Quero o laudo cautelar de um carro da Attra.')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium"
          >
            <MessageCircle className="w-5 h-5" />
            Pedir o laudo de um carro
          </a>
        </Container>
      </section>
    </div>
  )
}
