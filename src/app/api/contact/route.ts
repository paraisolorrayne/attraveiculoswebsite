import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { entregarLead } from '@/lib/entrega-de-lead'
import { checkRateLimit, getClientIP, RATE_LIMIT_PRESETS } from '@/lib/rate-limit'
import { classifyLeadSource, fonteLabels } from '@/lib/lead-source'
import { tipoDeNotificacao } from './tipo-de-notificacao'

const trafficSchema = z.object({
  utmSource:   z.string().optional(),
  utmMedium:   z.string().optional(),
  utmCampaign: z.string().optional(),
  utmContent:  z.string().optional(),
  utmTerm:     z.string().optional(),
  utmId:       z.string().optional(),  // GA4 Campaign ID (utm_id)
  adsetId:     z.string().optional(),  // Meta adset / Google ad_group
  adId:        z.string().optional(),  // Meta ad / Google creative
  gclid:       z.string().optional(),
  fbclid:      z.string().optional(),
  ttclid:      z.string().optional(),
  referrer:    z.string().optional(),
  landingPage: z.string().optional(),
}).partial().optional()

const contactSchema = z.object({
  name: z.string().min(3),
  // Email is optional — short lead-capture forms (WhatsApp-first) may omit it
  email: z.string().email().optional().or(z.literal('')),
  // Phone é opcional no servidor (guia grátis / exit-intent / alertas não
  // exigem); cada formulário valida a própria obrigatoriedade no client
  phone: z.string().optional().or(z.literal('')),
  subject: z.string().optional(),
  message: z.string().optional(),
  sourcePage: z.string().optional(),
  /** Categoria editorial da origem (ex.: "superesportivos"). */
  sourceCategory: z.string().optional(),
  formType: z.string().optional(), // To specify the type of form
  // Atribuição de mídia (UTM + click IDs)
  traffic: trafficSchema,
  // Additional fields for specific forms
  vehicleValue: z.string().optional(),
  downPayment: z.string().optional(),
  installments: z.string().optional(),
  brand: z.string().optional(),
  model: z.string().optional(),
  year: z.string().optional(),
  mileage: z.string().optional(),
  condition: z.string().optional(),
  yearMin: z.string().optional(),
  yearMax: z.string().optional(),
  budgetMax: z.string().optional(),
  details: z.string().optional(),
  // ID de sessão do tracking (attra_session_id) — correlaciona o lead no
  // Fykos com a navegação do visitante no site
  sessionId: z.string().optional(),
})

export async function POST(request: NextRequest) {
  try {
    // Rate limiting for form submissions
    const clientIP = getClientIP(request)
    const rateLimitResult = checkRateLimit(clientIP, RATE_LIMIT_PRESETS.form)

    if (!rateLimitResult.success) {
      console.warn(`[Contact API] Rate limit exceeded for IP: ${clientIP}`)
      return NextResponse.json(
        {
          success: false,
          error: 'Muitas requisições. Aguarde um momento antes de enviar novamente.'
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rateLimitResult.retryAfter),
          }
        }
      )
    }

    const body = await request.json()
    const data = contactSchema.parse(body)

    console.log('[Contact API] Form submission received:', data.name, data.email)

    // Determine notification type
    const notificationType = tipoDeNotificacao(data.formType, data.sourcePage)

    // Build metadata from additional fields
    const metadata: Record<string, unknown> = {}
    if (data.vehicleValue) metadata.vehicleValue = data.vehicleValue
    if (data.downPayment) metadata.downPayment = data.downPayment
    if (data.installments) metadata.installments = data.installments
    if (data.brand) metadata.brand = data.brand
    if (data.model) metadata.model = data.model
    if (data.sourceCategory) metadata.sourceCategory = data.sourceCategory
    if (data.year) metadata.year = data.year
    if (data.mileage) metadata.mileage = data.mileage
    if (data.condition) metadata.condition = data.condition
    if (data.yearMin) metadata.yearMin = data.yearMin
    if (data.yearMax) metadata.yearMax = data.yearMax
    if (data.budgetMax) metadata.budgetMax = data.budgetMax
    if (data.details) metadata.details = data.details

    // Classificação de fonte (Google Ads / Meta Ads / Orgânico / ...) a partir do traffic
    const fonte = classifyLeadSource({
      utm_source: data.traffic?.utmSource,
      utm_medium: data.traffic?.utmMedium,
      gclid:      data.traffic?.gclid,
      fbclid:     data.traffic?.fbclid,
      ttclid:     data.traffic?.ttclid,
      referrer:   data.traffic?.referrer,
    })
    console.log('[Contact API] Lead source:', fonte)

    // E-mail, WhatsApp e Fykos (ver src/lib/entrega-de-lead.ts).
    const resultado = await entregarLead({
      tipo: notificationType,
      nome: data.name,
      email: data.email,
      telefone: data.phone,
      assunto: data.subject,
      mensagem: data.message,
      paginaDeOrigem: data.sourcePage,
      metadata,
      marca: data.brand,
      modelo: data.model,
      ano: data.year,
      km: data.mileage,
      valor: data.vehicleValue,
      sessionId: data.sessionId,
      // Atribuição: leva campanha/termo/gclid pro CRM (antes era descartada)
      traffic: data.traffic,
      rotuloDeOrigem: fonteLabels[fonte],
    })

    // A rota respondia 200 success:true mesmo com TODOS os canais falhando. Foi
    // isso que escondeu, de 12/02/2026 a 03/08/2026, que nenhum e-mail de lead
    // saía do site: o visitante via "enviado com sucesso", a loja não recebia
    // nada e o log de erro não era lido. Se nenhum canal entregou, o lead não
    // chegou a ninguém — e a resposta precisa dizer isso.
    const entregue = resultado.entregue

    if (!entregue) {
      console.error('[Contact API] NENHUM canal entregou o lead:', {
        email: resultado.erros.email,
        avisa: resultado.erros.avisa,
        fykos: resultado.erros.fykos,
        senderEmail: data.email,
        sourcePage: data.sourcePage,
      })
      return NextResponse.json(
        {
          success: false,
          message: 'Não conseguimos registrar seu contato agora. Fale com a gente pelo WhatsApp.',
          notifications: { email: false, avisa: false, fykos: false },
        },
        { status: 502 },
      )
    }

    return NextResponse.json({
      success: true,
      message: 'Mensagem enviada com sucesso!',
      notifications: {
        email: resultado.email,
        avisa: resultado.avisa,
        fykos: resultado.fykos,
      }
    })
  } catch (error) {
    console.error('[Contact API] Error:', error)

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, message: 'Dados inválidos', errors: error.issues },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { success: false, message: 'Erro ao enviar mensagem' },
      { status: 500 }
    )
  }
}

