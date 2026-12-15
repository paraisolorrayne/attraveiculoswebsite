import { Fragment } from 'react'
import { Metadata } from 'next'
import { Container } from '@/components/ui/container'
import { Breadcrumb } from '@/components/ui/breadcrumb'
import { Shield, Lock, Eye, FileText, UserCheck, MessageCircle, Share2, Mail, Bot, Cookie } from 'lucide-react'
import { metadadosDaPagina } from '@/lib/seo/page-metadata'
import { partesComNegrito } from '@/lib/texto-com-negrito'
import { EMAIL } from '@/lib/constants'
import { TEXTO_ASSISTENTES_DE_IA, TITULO_ASSISTENTES_DE_IA } from '@/lib/politica-assistentes-ia'

export const metadata: Metadata = metadadosDaPagina('/politica-privacidade', {
  titulo: 'Política de Privacidade',
  descricao: 'Na Attra Veículos, privacidade e segurança são prioridades. Saiba como coletamos, usamos e protegemos seus dados pessoais ao navegar em nosso site ou interagir via WhatsApp.',
})

const sections = [
  {
    icon: Eye,
    title: '1. Coleta de Informações',
    content: `Coletamos dados necessários para oferecer uma experiência personalizada e segura:

• **No Site:** Nome, e-mail, telefone e interesse em modelos específicos através de nossos formulários de contato.
• **Via WhatsApp:** Além dos dados de contato, podemos registrar o histórico de conversas, preferências de veículos e documentos necessários para simulações de financiamento ou faturamento.
• **Cookies e medição:** usamos ferramentas que medem as visitas e os resultados dos nossos anúncios, descritas na seção 5.`
  },
  {
    icon: FileText,
    title: '2. Uso dos Dados',
    content: `Seus dados são utilizados exclusivamente para:

• Responder suas solicitações de orçamento e disponibilidade de estoque.
• Enviar informações sobre novos veículos que correspondam ao seu perfil de busca.
• Processar etapas de compra, venda ou consignação de veículos.
• Garantir a segurança jurídica das transações automotivas.`
  },
  {
    icon: MessageCircle,
    title: '3. Atendimento via WhatsApp',
    content: `Ao iniciar uma conversa conosco via WhatsApp, você concorda que:

• As informações compartilhadas serão utilizadas para agilizar seu atendimento.
• Podemos enviar atualizações sobre o veículo de seu interesse, salvo se você solicitar a interrupção do contato.
• **Origem do contato:** quando você abre o WhatsApp por um botão do site, a mensagem leva um código de referência que não aparece no texto. Ele associa a sua visita ao site (página, veículo e campanha de origem) ao atendimento, para que o consultor saiba o que você estava vendo e para medirmos quais anúncios trazem contatos. O código em si não traz nome, telefone ou outro dado seu: ele só liga esses dois registros.
• **Segurança:** Nunca solicitaremos senhas ou códigos de confirmação via chat. Documentos sensíveis devem ser enviados apenas para nossos números oficiais.`
  },
  {
    icon: Bot,
    title: `4. ${TITULO_ASSISTENTES_DE_IA}`,
    content: TEXTO_ASSISTENTES_DE_IA,
  },
  {
    id: 'cookies',
    icon: Cookie,
    title: '5. Cookies e Medição do Site',
    content: `Para medir as visitas e os resultados dos nossos anúncios, o site usa estas ferramentas:

• **Google Analytics e Google Ads:** páginas vistas, cliques e a campanha de origem da visita.
• **Meta (Facebook e Instagram):** páginas e veículos vistos, para medir e exibir os nossos anúncios.
• **Microsoft Clarity:** mapas de calor e gravações da navegação, usados para melhorar o site.
• **OpenAI:** páginas vistas e envio de formulário, para medir anúncios no ChatGPT.

**Sua escolha:** os cookies dessas ferramentas só ficam salvos no seu navegador se você aceitar no aviso de cookies. Sem o aceite, o Google, a Meta e o Microsoft Clarity medem a visita sem salvar cookies, e a ferramenta da OpenAI não é carregada. Se você recusar, apagamos os cookies dessas ferramentas que já estiverem no seu navegador. Você pode mudar a escolha a qualquer momento em "Preferências de cookies", no rodapé do site.

**Medição do próprio site:** com qualquer escolha, o site registra a visita com um identificador próprio, guardado no seu navegador: páginas vistas, cliques nos botões de contato, campanha de origem, cidade aproximada (calculada pelo endereço de internet) e dados do aparelho e do navegador. Usamos esses dados para ligar o seu contato ao veículo e à campanha que o trouxeram, como descrito em "Origem do contato".

**Base legal:** os cookies das ferramentas acima são salvos com o seu consentimento. A medição do próprio site se apoia no legítimo interesse da Attra em atender você e em saber quais canais trazem cada contato.`
  },
  {
    icon: Share2,
    title: '6. Compartilhamento com Terceiros',
    content: `A Attra Veículos não vende seus dados. Compartilhamos informações apenas com parceiros essenciais para a conclusão do seu negócio, tais como:

• Instituições financeiras (para aprovação de crédito).
• Órgãos de trânsito (para transferência de propriedade).
• Empresas de vistorias cautelares.

**Plataformas de anúncio:** compartilhamos de forma codificada dados de contato (como telefone e e-mail) e de interação com os nossos anúncios com plataformas de publicidade, como Google e Meta, para medir os resultados das campanhas e exibir anúncios mais relevantes.`
  },
  {
    icon: UserCheck,
    title: '7. Seus Direitos',
    content: `De acordo com a **LGPD (Lei Geral de Proteção de Dados)**, você tem o direito de:

• Confirmar a existência do tratamento de seus dados.
• Solicitar a correção de dados incompletos ou desatualizados.
• Solicitar a exclusão de seus dados de nossa base de marketing a qualquer momento.`
  },
  {
    icon: Lock,
    title: '8. Alterações nesta Política',
    content: `Reservamo-nos o direito de atualizar esta política periodicamente para refletir mudanças em nosso estoque ou em regulamentações legais. Recomendamos a leitura regular desta página.

**Última atualização**: Dezembro de 2026`
  },
]

export default function PoliticaPrivacidadePage() {
  return (
    <>
      <section className="pt-28 pb-12 bg-gradient-to-b from-background-soft to-background">
        <Container>
          <Breadcrumb items={[{ label: 'Política de Privacidade', href: '/politica-privacidade' }]} afterHero />
          <div className="max-w-3xl mx-auto text-center mt-8">
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 border border-primary/20 rounded-full mb-6">
              <Shield className="w-4 h-4 text-primary" />
              <span className="text-sm font-medium text-primary">LGPD Compliant</span>
            </div>
            <h1 className="text-4xl lg:text-5xl font-bold text-foreground mb-6">Política de Privacidade</h1>
            <p className="text-lg text-foreground-secondary max-w-2xl mx-auto">
              Na <strong className="text-foreground">Attra Veículos</strong>, privacidade e segurança são prioridades. Esta política descreve como coletamos, usamos e protegemos seus dados pessoais ao navegar em nosso site ou ao interagir com nossos consultores via WhatsApp.
            </p>
          </div>
        </Container>
      </section>

      <section className="py-16 bg-background">
        <Container>
          <div className="max-w-4xl mx-auto space-y-8">
            {sections.map((section) => (
              <div
                key={section.title}
                id={'id' in section ? section.id : undefined}
                className="bg-background-card border border-border rounded-2xl p-6 lg:p-8 scroll-mt-28"
              >
                <div className="flex items-start gap-4">
                  <div className="p-3 bg-primary/10 rounded-xl shrink-0">
                    <section.icon className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-foreground mb-4">{section.title}</h2>
                    <div className="text-foreground-secondary leading-relaxed whitespace-pre-line prose prose-sm max-w-none">
                      {partesComNegrito(section.content).map((parte, i) =>
                        parte.negrito ? (
                          <strong key={i} className="text-foreground">{parte.texto}</strong>
                        ) : (
                          <Fragment key={i}>{parte.texto}</Fragment>
                        ),
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}

            {/* Contact section */}
            <div className="bg-background-card border border-border rounded-2xl p-6 lg:p-8">
              <div className="flex items-start gap-4">
                <div className="p-3 bg-primary/10 rounded-xl shrink-0">
                  <Mail className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-foreground mb-4">Contato</h2>
                  <p className="text-foreground-secondary leading-relaxed">
                    Para dúvidas sobre seus dados, entre em contato através do e-mail:{' '}
                    <a href={`mailto:${EMAIL}`} className="text-primary hover:underline font-medium">
                      {EMAIL}
                    </a>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Container>
      </section>
    </>
  )
}

