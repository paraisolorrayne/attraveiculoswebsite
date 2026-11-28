'use client'

import { useState } from 'react'
import Link from 'next/link'
import { medirLeadOpenAI } from '@/components/analytics'
import { FormErrorFallback } from '@/components/forms/form-error-fallback'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowRight, MessageCircle, ShieldCheck, Loader2 } from 'lucide-react'
import { Container } from '@/components/ui/container'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { SectionKicker, SectionHeading } from '@/components/ui/brand'
import { getWhatsAppUrl } from '@/lib/constants'
import { cn } from '@/lib/utils'
import { useAnalytics } from '@/hooks/use-analytics'
import { useVisitorTracking } from '@/components/providers/visitor-tracking-provider'
import { PEDIDOS, TIPOS_DE_PEDIDO, corpoDoPedido, type TipoDePedido } from '@/lib/pedido-do-site'

const schema = z.object({
  name: z.string().min(3, 'Informe seu nome'),
  // Conta os dígitos, não os caracteres: "(34) 99-99" tem 10 caracteres e 6 dígitos.
  phone: z.string().refine((valor) => valor.replace(/\D/g, '').length >= 10, 'WhatsApp inválido'),
  carro: z.string().trim().min(2, 'Conte qual é o carro'),
  opcao: z.string().min(1, 'Escolha uma opção'),
})

type FormData = z.infer<typeof schema>

const ROTULO = 'block text-[13px] font-semibold uppercase tracking-wider text-foreground-secondary mb-1.5'

/**
 * Formulário da home com três pedidos (melhorias de 27/11/2026): encontrar um
 * carro no Brasil, cotar uma importação ou vender e consignar. Até então era
 * só "Nos conte o que você procura", e quem queria importar ou vender não
 * tinha por onde começar na home.
 *
 * O pedido escolhido muda os rótulos, as opções e o botão; nome e WhatsApp
 * ficam. Cada pedido chega à loja com o seu tipo (ver pedido-do-site.ts).
 */
export function LeadCaptureSection() {
  const [tipo, setTipo] = useState<TipoDePedido>('encontrar')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [erroEnvio, setErroEnvio] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const { trackFormSubmission } = useAnalytics()
  const { getVisitorContext, identifyVisitor } = useVisitorTracking()

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
    reset,
  } = useForm<FormData>({ resolver: zodResolver(schema) })

  const pedido = PEDIDOS[tipo]

  const escolher = (novo: TipoDePedido) => {
    if (novo === tipo) return
    setTipo(novo)
    // As opções mudam de um pedido para o outro (faixa de valor ou "vender ou
    // consignar"); a escolhida no anterior não vale no novo.
    setValue('opcao', '')
  }

  const onSubmit = async (data: FormData) => {
    setIsSubmitting(true)
    setErroEnvio(false)
    try {
      const visitorContext = getVisitorContext()
      const resposta = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          corpoDoPedido(tipo, data, { traffic: visitorContext.traffic, sessionId: visitorContext.sessionId }),
        ),
      })
      // A API devolve 502 quando nenhum canal (e-mail, WhatsApp, webhook)
      // recebeu o lead. Sem esta checagem o formulário anunciava sucesso
      // para um envio que não chegou a ninguém.
      if (!resposta.ok) throw new Error('lead não entregue')

      // Conversão do OpenAI Ads — DEPOIS do !resposta.ok, não antes.
      // A rota devolve 502 quando nenhum canal recebeu o lead; medir antes
      // contaria como conversão um envio que não chegou a ninguém.
      medirLeadOpenAI()

      trackFormSubmission(
        {
          formName: 'lead_capture_home',
          formLocation: '/',
          vehicleName: data.carro,
        },
        visitorContext,
      )

      identifyVisitor({ phone: data.phone, name: data.name })

      setIsSuccess(true)
      reset()
    } catch (error) {
      setErroEnvio(true)
      console.error('[LeadCapture] submit error', error)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section
      id="captacao"
      className="py-16 md:py-20 bg-gradient-to-br from-background-soft via-background to-background-soft"
    >
      <Container className="max-w-[max(80%,1280px)]">
        <div className="max-w-2xl mb-10 md:mb-12">
          <SectionKicker className="mb-4">Consultoria Attra</SectionKicker>
          <SectionHeading as="h2" size="lg" className="mb-5">
            Encontrar, importar ou vender. Diga o que você precisa.
          </SectionHeading>
          <p className="text-foreground-secondary text-base md:text-lg leading-relaxed">
            Escolha o pedido e deixe seu WhatsApp. Um consultor da Attra entra em
            contato com o próximo passo.
          </p>
        </div>

        {isSuccess ? (
          <div className="max-w-xl py-6">
            <div className="mb-4 w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-primary" />
            </div>
            <h3 className="text-xl md:text-2xl font-bold text-foreground mb-2">
              Recebido. Um consultor entrará em contato.
            </h3>
            <p className="text-foreground-secondary text-sm md:text-base mb-6">
              Você também pode seguir a conversa agora pelo WhatsApp.
            </p>
            <div className="flex flex-wrap items-center gap-5">
              <a
                href={getWhatsAppUrl(pedido.mensagemWhatsApp)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-primary hover:bg-primary-hover text-white font-semibold px-6 py-3 rounded-xl transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Continuar no WhatsApp
              </a>
              <button
                type="button"
                onClick={() => setIsSuccess(false)}
                className="text-primary text-sm hover:underline"
              >
                Enviar novo pedido
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
            {/* Os três pedidos: rádio de verdade (teclado e leitor de tela),
                com o cartão inteiro clicável. */}
            <fieldset>
              <legend className={ROTULO}>Seu pedido</legend>
              <div className="mt-1 grid gap-3 md:grid-cols-3">
                {TIPOS_DE_PEDIDO.map((opcao) => {
                  const marcado = opcao === tipo
                  return (
                    <label
                      key={opcao}
                      className={cn(
                        'flex cursor-pointer flex-col gap-1 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background',
                        marcado ? 'border-primary bg-primary/5' : 'border-border hover:border-foreground/30',
                      )}
                    >
                      <input
                        type="radio"
                        name="tipo-de-pedido"
                        value={opcao}
                        checked={marcado}
                        onChange={() => escolher(opcao)}
                        className="sr-only"
                      />
                      <span className="flex items-center gap-2 font-semibold text-foreground">
                        <span
                          aria-hidden="true"
                          className={cn(
                            'grid h-4 w-4 shrink-0 place-items-center rounded-full border',
                            marcado ? 'border-primary' : 'border-foreground-secondary/60',
                          )}
                        >
                          {marcado && <span className="h-2 w-2 rounded-full bg-primary" />}
                        </span>
                        {PEDIDOS[opcao].titulo}
                      </span>
                      <span className="pl-6 text-[15px] leading-snug text-foreground-secondary">
                        {PEDIDOS[opcao].descricao}
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
              <div>
                <label htmlFor="consultoria-nome" className={ROTULO}>
                  Nome
                </label>
                <Input id="consultoria-nome"
                  {...register('name')}
                  autoComplete="name"
                  placeholder="Como devemos te chamar?"
                  error={errors.name?.message}
                />
              </div>

              <div>
                <label htmlFor="consultoria-whatsapp" className={ROTULO}>
                  WhatsApp
                </label>
                <Input id="consultoria-whatsapp"
                  {...register('phone')}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="(00) 00000-0000"
                  error={errors.phone?.message}
                />
              </div>

              <div>
                <label htmlFor="consultoria-carro" className={ROTULO}>
                  {pedido.rotuloCarro}
                </label>
                <Input id="consultoria-carro"
                  {...register('carro')}
                  placeholder={pedido.exemploCarro}
                  error={errors.carro ? pedido.erroCarro : undefined}
                />
              </div>

              <div>
                <label htmlFor="consultoria-opcao" className={ROTULO}>
                  {pedido.rotuloOpcao}
                </label>
                <Select id="consultoria-opcao"
                  {...register('opcao')}
                  options={pedido.opcoes}
                  placeholder="Selecione"
                />
                {errors.opcao && (
                  <p className="mt-1 text-sm text-primary">{errors.opcao.message}</p>
                )}
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary-hover text-white font-semibold text-base px-6 py-3 rounded-xl transition-colors disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Enviando...
                    </>
                  ) : (
                    <>
                      {pedido.botao}
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
                <a
                  href={getWhatsAppUrl(pedido.mensagemWhatsApp)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="alvo-toque inline-flex items-center gap-2 text-foreground-secondary hover:text-foreground text-sm font-medium transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span className="border-b border-foreground-secondary/40 hover:border-foreground/60 pb-0.5 transition-colors">
                    Falar agora pelo WhatsApp
                  </span>
                </a>
                {pedido.saibaMais && (
                  <Link
                    href={pedido.saibaMais.href}
                    className="alvo-toque inline-flex items-center gap-1 text-sm font-medium text-foreground-secondary hover:text-foreground"
                  >
                    {pedido.saibaMais.rotulo} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
              <p className="text-[13px] text-foreground-secondary uppercase tracking-wider">
                Confidencial · Rede nacional · Sem compromisso
              </p>
            </div>
            {erroEnvio && <FormErrorFallback />}
          </form>
        )}
      </Container>
    </section>
  )
}
