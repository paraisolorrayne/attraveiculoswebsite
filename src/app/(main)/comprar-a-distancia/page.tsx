import { Metadata } from 'next'
import Link from 'next/link'
import { Container } from '@/components/ui/container'
import { Breadcrumb } from '@/components/ui/breadcrumb'
import { pageTitle, IMAGEM_COMPARTILHAMENTO } from '@/lib/seo/page-metadata'
import { SITE_URL, getWhatsAppUrl } from '@/lib/constants'
import { organizationRef } from '@/lib/schema-entity'
import { ESTADOS_COM_ENTREGA, ENTREGAS_EM, porExtenso } from '@/lib/entregas-attra'
import { PRAZOS_DE_ENTREGA } from '@/lib/compra-a-distancia'
import { CAMINHO_DO_GUIA_A_DISTANCIA } from '@/lib/seo/llms-abertura'
import { DUVIDAS_DO_GUIA, RESPOSTA_DIRETA, SECOES_DO_GUIA, TITULO_DO_GUIA } from '@/lib/seo/guia-a-distancia'
import { ArrowRight, MapPin, MessageCircle } from 'lucide-react'

/**
 * Guia "Como comprar um carro de luxo de outro estado" (handoff de AEO,
 * 06/12/2026, C1).
 *
 * É a página que responde à pergunta sem cidade: quem pergunta a uma IA onde
 * comprar um carro de luxo, sem dizer "Uberlândia", quase sempre está em outro
 * estado. A resposta direta vem primeiro (é o trecho citado); depois, as seções
 * do handoff e as perguntas frequentes, as mesmas do FAQPage.
 *
 * Textos em src/lib/seo/guia-a-distancia.ts; fatos em compra-a-distancia.ts e
 * entregas-attra.ts. Linkada no rodapé, em /onde-comprar-carros-de-luxo, em
 * /jornada e nas páginas /comprar/{marca}/{modelo}.
 */

const URL_DO_GUIA = `${SITE_URL}${CAMINHO_DO_GUIA_A_DISTANCIA}`
// 54 caracteres com a marca; cabe nos 60.
const META_TITLE = 'Comprar Carro de Luxo de Outro Estado | Attra Veículos'
const META_DESC =
  'Como comprar um carro de luxo sem ir à loja: negociação por vídeo, pagamento seguro, transporte em caminhão fechado, transferência e troca.'

export const metadata: Metadata = {
  title: pageTitle(META_TITLE),
  description: META_DESC,
  keywords: [
    'comprar carro de luxo de outro estado',
    'comprar carro de luxo à distância',
    'comprar carro sem ir à loja',
    'entrega de carro de luxo',
    'transferência de veículo para outro estado',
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
  negociacao: { nome: 'Critérios de seleção', href: '/criterios-de-selecao' },
  transporte: { nome: 'Como funciona a entrega', href: '/como-funciona-entrega-brasil' },
  troca: { nome: 'Seu carro na troca', href: '/troca' },
}

export default function ComprarADistanciaPage() {
  const schema = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': URL_DO_GUIA,
      url: URL_DO_GUIA,
      name: TITULO_DO_GUIA,
      description: META_DESC,
      inLanguage: 'pt-BR',
      isPartOf: { '@id': `${SITE_URL}/#website` },
      about: { '@type': 'Thing', name: 'Compra de carro de luxo à distância' },
      provider: organizationRef(),
      breadcrumb: {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, item: { '@id': SITE_URL, name: 'Início' } },
          { '@type': 'ListItem', position: 2, item: { '@id': URL_DO_GUIA, name: TITULO_DO_GUIA } },
        ],
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      '@id': `${URL_DO_GUIA}#faq`,
      mainEntity: DUVIDAS_DO_GUIA.map(d => ({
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
          <Breadcrumb items={[{ label: TITULO_DO_GUIA }]} className="mb-8" />
          <div className="max-w-3xl">
            <div className="flex items-center gap-2 mb-3">
              <MapPin className="w-5 h-5 text-primary" />
              <span className="text-sm text-primary font-medium uppercase tracking-wider">Compra à distância</span>
            </div>
            <h1 className="text-3xl lg:text-5xl font-bold text-foreground mb-4 tracking-tight">{TITULO_DO_GUIA}</h1>
            {/* Resposta direta primeiro: é o trecho que um assistente de IA extrai e cita. */}
            <p className="text-lg text-foreground leading-relaxed">{RESPOSTA_DIRETA}</p>
          </div>
        </Container>
      </section>

      {SECOES_DO_GUIA.map((secao, i) => (
        <section key={secao.id} id={secao.id} className={i % 2 ? 'py-12 lg:py-16 bg-background-card' : 'py-12 lg:py-16'}>
          <Container>
            <div className="max-w-3xl">
              <h2 className="text-2xl lg:text-3xl font-bold text-foreground mb-6">{secao.titulo}</h2>
              {secao.paragrafos.map(p => (
                <p key={p} className="text-foreground-secondary leading-relaxed mb-4">{p}</p>
              ))}
              {secao.itens && (
                <ul className="mt-2 space-y-3 list-disc pl-5 text-foreground-secondary leading-relaxed">
                  {secao.itens.map(item => <li key={item}>{item}</li>)}
                </ul>
              )}

              {secao.id === 'transporte' && (
                <>
                  <table className="mt-6 w-full text-left text-sm">
                    <caption className="sr-only">Prazos estimados do transporte por região</caption>
                    <thead>
                      <tr className="border-b border-border text-foreground">
                        <th scope="col" className="py-2 pr-4 font-semibold">Região</th>
                        <th scope="col" className="py-2 font-semibold">Prazo estimado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {PRAZOS_DE_ENTREGA.map(p => (
                        <tr key={p.regiao} className="border-b border-border/60 text-foreground-secondary">
                          <td className="py-2 pr-4 first-letter:uppercase">{p.regiao}</td>
                          <td className="py-2">{p.dias}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="mt-6 text-sm text-foreground-secondary leading-relaxed">
                    A Attra já entregou carros em {ENTREGAS_EM}:{' '}
                    {porExtenso(ESTADOS_COM_ENTREGA.map(e => e.nome))}.
                  </p>
                </>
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
            {DUVIDAS_DO_GUIA.map(d => (
              <div key={d.pergunta}>
                <h3 className="text-lg font-semibold text-foreground mb-2">{d.pergunta}</h3>
                <p className="text-foreground-secondary leading-relaxed">{d.resposta}</p>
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
              { nome: 'Estoque completo', href: '/veiculos' },
              { nome: 'Jornada de compra', href: '/jornada' },
              { nome: 'Critérios de seleção', href: '/criterios-de-selecao' },
              { nome: 'Onde comprar carros de luxo', href: '/onde-comprar-carros-de-luxo' },
              { nome: 'Pedir um carro que não está no estoque', href: '/solicitar-veiculo' },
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
            href={getWhatsAppUrl('Olá! Moro em outro estado e quero saber como comprar um carro na Attra.')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium"
          >
            <MessageCircle className="w-5 h-5" />
            Falar com a Attra pelo WhatsApp
          </a>
        </Container>
      </section>
    </div>
  )
}
