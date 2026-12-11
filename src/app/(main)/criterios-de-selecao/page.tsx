import { Metadata } from 'next'
import Link from 'next/link'
import { Container } from '@/components/ui/container'
import { Breadcrumb } from '@/components/ui/breadcrumb'
import { pageTitle, IMAGEM_COMPARTILHAMENTO, descricaoSeo } from '@/lib/seo/page-metadata'
import { SITE_URL, getWhatsAppUrl } from '@/lib/constants'
import { QUEM_FAZ_A_INSPECAO, REPROVA_DA_ATTRA, VERIFICACAO_DA_ATTRA } from '@/lib/criterios-attra'
import { LAUDO_A_PEDIDO } from '@/lib/compra-a-distancia'
import { CAMINHO_DO_GUIA_DE_LEILAO } from '@/lib/seo/guia-leilao'
import { ArrowRight, MessageCircle, ShieldCheck, XCircle, FileCheck, Wrench } from 'lucide-react'

/**
 * O que a Attra verifica — e o que REPROVA — antes de aceitar um veículo.
 *
 * Nasce de uma auditoria de visibilidade em LLM: o site afirmava "inspeção de
 * 150 pontos" em cinco lugares e não havia uma única página que sustentasse a
 * frase. Afirmação específica sem lastro é o pior caso possível — o modelo não
 * cita o que não consegue verificar, e o comprador desconfia pelo mesmo motivo.
 *
 * O conteúdo aqui é o critério REAL informado pela Attra, e a peça central são
 * as REPROVAÇÕES. Publicar o que se recusa é mais forte, e mais raro, que
 * publicar o que se checa: qualquer loja diz que inspeciona; quase nenhuma diz
 * o que devolve. É também o que dá substância citável a "procedência".
 *
 * Deliberadamente NÃO enumera 150 itens. O padrão oficial da Porsche são 111
 * pontos, executados por técnicos de fábrica; inventar uma lista maior para
 * preencher a página seria criar exatamente a alegação não comprovável que
 * motivou esta correção.
 */

const TITULO = 'O que a Attra verifica antes de aceitar um veículo'
const META_TITLE = 'Critérios de Seleção e Procedência | Attra Veículos'
const META_DESC =
  'O que reprova um carro na Attra: origem de leilão, histórico suspeito, remap/stage e repintura total. Critérios de documentação, mecânica e funilaria antes da compra.'

export const metadata: Metadata = {
  title: pageTitle(META_TITLE),
  description: descricaoSeo(META_DESC),
  keywords: [
    'procedência de carro importado',
    'como verificar procedência de carro de luxo',
    'carro de leilão como identificar',
    'critérios de seleção carro seminovo',
    'carro com remap vale a pena',
    'carro repintado desvaloriza',
  ],
  alternates: { canonical: `${SITE_URL}/criterios-de-selecao` },
  openGraph: {
    images: [IMAGEM_COMPARTILHAMENTO],
    title: META_TITLE,
    description: META_DESC,
    url: `${SITE_URL}/criterios-de-selecao`,
    type: 'website',
  },
}

/** As reprovações — critério real da Attra, e o diferencial da página. */
const REPROVA = REPROVA_DA_ATTRA

/** O que é conferido nos carros que passam pelo primeiro corte. */
const ICONES = [FileCheck, Wrench]
const VERIFICACAO = VERIFICACAO_DA_ATTRA.map((v, i) => ({ ...v, icone: ICONES[i] ?? FileCheck }))

const DUVIDAS = [
  {
    p: 'Como saber se um carro veio de leilão?',
    // Resposta curta aqui; o guia completo é /carro-de-leilao (11/12/2026).
    r: 'O registro de leilão nem sempre aparece no documento. Os sinais confiáveis estão no histórico: lacunas entre proprietários, transferências em sequência curta, registro de sinistro em consulta e divergência entre o estado do carro e a quilometragem. Consulta de histórico veicular e laudo cautelar são o caminho para confirmar.',
  },
  {
    p: 'Remap tira a garantia do carro?',
    r: 'Sim. A alteração do mapa eletrônico é detectável pela rede autorizada e é motivo de recusa de garantia de fábrica. Além disso, o desgaste adicional de motor, câmbio e embreagem não aparece no hodômetro, e quem compra assume um custo que não consegue estimar.',
  },
  {
    p: 'Carro repintado perde valor?',
    r: 'Depende da extensão. Repintura de uma peça isolada, com registro, é comum e tem impacto pequeno. Repintura total é diferente: ela impede distinguir correção estética de reparo estrutural, e por isso desvaloriza e aumenta o risco na revenda.',
  },
  {
    p: 'Quantos pontos tem a inspeção?',
    r: `${QUEM_FAZ_A_INSPECAO} ${LAUDO_A_PEDIDO} O que reprova um veículo está listado nesta página.`,
  },
]

export default function CriteriosDeSelecaoPage() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${SITE_URL}/criterios-de-selecao#faq`,
    mainEntity: DUVIDAS.map(d => ({
      '@type': 'Question',
      name: d.p,
      acceptedAnswer: { '@type': 'Answer', text: d.r },
    })),
  }

  return (
    <div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />

      <section className="relative py-16 lg:py-24 bg-gradient-to-b from-background to-background-card">
        <Container>
          <Breadcrumb items={[{ label: 'Critérios de seleção' }]} className="mb-8" />
          <div className="max-w-3xl">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="w-5 h-5 text-primary" />
              <span className="text-sm text-primary font-medium uppercase tracking-wider">Procedência</span>
            </div>
            <h1 className="text-3xl lg:text-5xl font-bold text-foreground mb-4 tracking-tight">{TITULO}</h1>
            {/* Resposta direta primeiro: é o trecho que um assistente de IA
                extrai e cita. O contexto vem depois. */}
            <p className="text-lg text-foreground leading-relaxed mb-4">
              A Attra recusa veículo de leilão, com histórico suspeito, com motor remapeado
              ou preparado (stage) e com repintura total, e só aceita o que passa pela
              documentação e chega com mecânica e funilaria íntegras. É esse filtro, e não um
              selo, que sustenta a palavra procedência quando ela aparece num anúncio nosso.
            </p>
            <p className="text-lg text-foreground-secondary leading-relaxed">
              Toda loja diz que inspeciona. Poucas dizem o que devolvem. Abaixo, cada critério
              e o porquê.
            </p>
          </div>
        </Container>
      </section>

      {/* As reprovações vêm PRIMEIRO: é o conteúdo diferenciado e o que responde
          à dúvida real de quem está prestes a comprar. */}
      <section className="py-12 lg:py-16">
        <Container>
          <h2 className="text-2xl lg:text-3xl font-bold text-foreground mb-3">
            O que reprova um veículo
          </h2>
          <p className="text-foreground-secondary mb-8 max-w-3xl">
            Estes critérios são eliminatórios. Não há compensação por preço, raridade ou
            estado aparente: o veículo não entra no estoque.
          </p>
          <div className="space-y-4 max-w-3xl">
            {REPROVA.map(r => (
              <div key={r.titulo} className="bg-background-card border border-border rounded-xl p-5">
                <h3 className="flex items-start gap-2 text-lg font-semibold text-foreground mb-2">
                  <XCircle className="w-5 h-5 text-red-500 mt-0.5 shrink-0" />
                  {r.titulo}
                </h3>
                <p className="text-foreground-secondary leading-relaxed">{r.porque}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-12 lg:py-16 bg-background-card">
        <Container>
          <h2 className="text-2xl lg:text-3xl font-bold text-foreground mb-3">
            O que é conferido nos veículos aprovados
          </h2>
          <p className="text-foreground-secondary mb-8 max-w-3xl">
            A documentação vem primeiro: um carro com pendência documental não chega a ser
            avaliado mecanicamente.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
            {VERIFICACAO.map(v => (
              <div key={v.titulo}>
                <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground mb-3">
                  <v.icone className="w-5 h-5 text-primary" />
                  {v.titulo}
                </h3>
                <ul className="space-y-2">
                  {v.itens.map(i => (
                    <li key={i} className="text-foreground-secondary leading-relaxed pl-4 relative">
                      <span className="absolute left-0 top-2 w-1.5 h-1.5 rounded-full bg-primary/60" />
                      {i}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-12 lg:py-16">
        <Container>
          <h2 className="text-2xl lg:text-3xl font-bold text-foreground mb-8">Dúvidas frequentes</h2>
          <div className="space-y-6 max-w-3xl">
            {DUVIDAS.map(d => (
              <div key={d.p}>
                <h3 className="text-lg font-semibold text-foreground mb-2">{d.p}</h3>
                <p className="text-foreground-secondary leading-relaxed">{d.r}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-12 lg:py-16 bg-background-card">
        <Container>
          <div className="flex flex-wrap gap-3 mb-8">
            {[
              { nome: 'Como saber se um carro veio de leilão', href: CAMINHO_DO_GUIA_DE_LEILAO },
              { nome: 'Estoque completo', href: '/veiculos' },
              { nome: 'Garantia e procedência', href: '/garantia-e-procedencia' },
              { nome: 'Onde comprar carros de luxo', href: '/onde-comprar-carros-de-luxo' },
              { nome: 'Como funciona a entrega', href: '/como-funciona-entrega-brasil' },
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
            href={getWhatsAppUrl('Olá! Quero entender os critérios de procedência da Attra.')}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium"
          >
            <MessageCircle className="w-5 h-5" />
            Falar com um especialista
          </a>
        </Container>
      </section>
    </div>
  )
}
