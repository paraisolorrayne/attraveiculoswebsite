import { db } from '@/lib/db'

// Integração com o CRM Fykos: um POST por lead novo capturado nos
// formulários do site, no mesmo formato dos leads Webmotors/iCarros
// (diferenciados pelo campo `origem`).
//
// Endpoint do CRM para leads de formulário. SEM PADRÃO, de propósito.
//
// O padrão anterior apontava para /webhooks/webmotors, que é a entrada da
// integração Webmotors e nunca aceitou o nosso payload — o time do CRM
// confirmou em 01/08/2026 que não existe endpoint deles para este envio.
// Ou seja: todo lead de formulário era postado num lugar que o rejeitava, e
// o que se perdia não era atribuição, era o lead virar card. (Ninguém sumiu:
// o formulário também captura por e-mail e pelo Avisa.)
//
// Manter um padrão que falha é pior do que não enviar: gasta tempo de request
// e passa a impressão de que os leads chegam ao funil. Quando o CRM abrir uma
// entrada de verdade, basta definir FYKOS_WEBHOOK_URL para religar.
const FYKOS_WEBHOOK_URL = process.env.FYKOS_WEBHOOK_URL?.trim() || null

// Atribuição de mídia do visitante (UTM + click IDs), capturada no browser
// por src/lib/visitor-tracking.ts. Mesmos nomes camelCase do payload dos forms.
export interface FykosTraffic {
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  utmContent?: string
  utmTerm?: string
  utmId?: string
  adsetId?: string
  adId?: string
  matchType?: string
  adsDevice?: string
  adsNetwork?: string
  gclid?: string
  fbclid?: string
  ttclid?: string
  /** iOS com ATT: substituem o gclid e valem como clique pago do Google. */
  wbraid?: string
  gbraid?: string
  referrer?: string
  landingPage?: string
}

export interface FykosLeadInput {
  name: string
  email?: string
  phone: string
  message?: string
  // Campos de veículo vindos dos formulários (troca, financiamento, busca)
  brand?: string
  model?: string
  year?: string
  mileage?: string
  vehicleValue?: string
  // ID de sessão do tracking do browser (attra_session_id) — usado para
  // resolver lead_id e, na ausência de veículo no formulário, buscar os
  // veículos visitados na sessão.
  sessionId?: string
  // Atribuição de mídia — DE ONDE o lead veio (campanha, termo, gclid). Sem
  // isso o time comercial não sabe qual anúncio/campanha gerou o atendimento.
  traffic?: FykosTraffic
  // Rótulo legível da fonte já classificada (ex.: "Google Ads"), de
  // classifyLeadSource → fonteLabels.
  leadSource?: string
}

/**
 * Monta o objeto de atribuição enxuto (só campos preenchidos) em snake_case,
 * pronto pro payload do Fykos. Retorna null se não houver nada.
 */
export function buildFykosAttribution(
  traffic?: FykosTraffic,
  leadSource?: string,
): Record<string, string> | null {
  const map: Record<string, string | undefined> = {
    lead_source:  leadSource,
    utm_source:   traffic?.utmSource,
    utm_medium:   traffic?.utmMedium,
    utm_campaign: traffic?.utmCampaign,
    utm_content:  traffic?.utmContent,
    utm_term:     traffic?.utmTerm,
    utm_id:       traffic?.utmId,
    adset_id:     traffic?.adsetId,
    ad_id:        traffic?.adId,
    match_type:   traffic?.matchType,
    ads_device:   traffic?.adsDevice,
    ads_network:  traffic?.adsNetwork,
    gclid:        traffic?.gclid,
    fbclid:       traffic?.fbclid,
    ttclid:       traffic?.ttclid,
    wbraid:       traffic?.wbraid,
    gbraid:       traffic?.gbraid,
    referrer:     traffic?.referrer,
    landing_page: traffic?.landingPage,
  }
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(map)) {
    const s = v?.trim()
    if (s) out[k] = s
  }
  return Object.keys(out).length ? out : null
}

/**
 * Linha legível de atribuição pro time de vendas ver direto no card do lead
 * (campanha e termo em destaque). Retorna null se não houver o que mostrar.
 */
export function formatAttributionLine(attr: Record<string, string> | null): string | null {
  if (!attr) return null
  const parts: string[] = []
  if (attr.lead_source) parts.push(`Origem: ${attr.lead_source}`)
  if (attr.utm_campaign) parts.push(`Campanha: ${attr.utm_campaign}`)
  if (attr.utm_term) parts.push(`Termo: ${attr.utm_term}`)
  if (!attr.lead_source && attr.utm_source) parts.push(`Fonte: ${attr.utm_source}`)
  if (attr.utm_medium) parts.push(`Mídia: ${attr.utm_medium}`)
  if (attr.gclid) parts.push(`gclid: ${attr.gclid}`)
  if (attr.wbraid) parts.push(`wbraid: ${attr.wbraid}`)
  if (attr.gbraid) parts.push(`gbraid: ${attr.gbraid}`)
  return parts.length ? parts.join(' · ') : null
}

interface FykosVehicle {
  vehicle_type: string
  brand: string | null
  model: string | null
  version: string | null
  year: string | null
  fabric_year: string | null
  plate: string | null
  km: number | null
  price: number | null
  condition: string
  simulations: never[]
}

// "AAAA-MM-DD HH:MM:SS" no fuso da loja
function nowSaoPaulo(): string {
  return new Date()
    .toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo', hour12: false })
    .replace('T', ' ')
}

function onlyDigits(value?: string): string | null {
  const digits = (value || '').replace(/\D/g, '')
  return digits || null
}

function toInt(value?: string | number | null): number | null {
  if (value === null || value === undefined) return null
  const digits = String(value).replace(/\D/g, '')
  if (!digits) return null
  return parseInt(digits, 10)
}

// brand = primeira palavra, model = o resto (regra do payload Fykos)
function splitVehicleName(full: string): { brand: string; model: string | null } {
  const parts = full.trim().split(/\s+/)
  return { brand: parts[0], model: parts.slice(1).join(' ') || null }
}

/**
 * Resolve dados da sessão de tracking: id do registro em visitor_sessions
 * (vira lead_id) e, se necessário, o último veículo visitado na sessão.
 */
async function lookupSession(sessionId: string, needVehicle: boolean): Promise<{
  sessionDbId: string | null
  vehicle: FykosVehicle | null
}> {
  try {
    const session = await db.selectFrom('visitor_sessions')
      .select('id')
      .where('session_id', '=', sessionId)
      .executeTakeFirst()

    if (!session?.id) return { sessionDbId: null, vehicle: null }
    if (!needVehicle) return { sessionDbId: session.id, vehicle: null }

    const view = await db.selectFrom('visitor_page_views')
      .select(['vehicle_brand', 'vehicle_model', 'vehicle_slug', 'viewed_at'])
      .where('session_id', '=', session.id)
      .where('vehicle_slug', 'is not', null)
      .orderBy('viewed_at', 'desc')
      .limit(1)
      .executeTakeFirst()

    if (!view) return { sessionDbId: session.id, vehicle: null }

    return {
      sessionDbId: session.id,
      vehicle: {
        vehicle_type: 'Carros',
        brand: view.vehicle_brand || null,
        model: view.vehicle_model || null,
        version: null,
        year: null,
        fabric_year: null,
        plate: null,
        km: null,
        price: null,
        condition: 'usado',
        simulations: [],
      },
    }
  } catch (err) {
    console.error('[Fykos] Session lookup error:', err)
    return { sessionDbId: null, vehicle: null }
  }
}

function buildFormVehicle(input: FykosLeadInput): FykosVehicle | null {
  if (!input.brand && !input.model) return null

  let brand = input.brand?.trim() || null
  let model = input.model?.trim() || null
  // Formulários que mandam o veículo inteiro num campo só: brand = primeira
  // palavra, model = o resto.
  if (brand && !model) {
    const split = splitVehicleName(brand)
    brand = split.brand
    model = split.model
  }

  return {
    vehicle_type: 'Carros',
    brand,
    model,
    version: null,
    year: input.year?.trim() || null,
    fabric_year: null,
    plate: null,
    km: toInt(input.mileage),
    price: toInt(input.vehicleValue),
    condition: 'usado',
    simulations: [],
  }
}

/**
 * Envia um lead de formulário do site para o Fykos. Nunca lança — falha é
 * logada e o fluxo do formulário segue (email/Avisa são os canais garantidos).
 */
export async function sendFykosLead(input: FykosLeadInput): Promise<{ success: boolean; error?: string }> {
  if (!FYKOS_WEBHOOK_URL) {
    // Log de uma linha por lead: é o registro de que existe um lead que o CRM
    // não recebeu, para dimensionar o impacto enquanto a entrada não existe.
    // Sem nome nem telefone: o log do servidor não guarda dado pessoal.
    console.warn('[CRM] Lead NÃO enviado (sem endpoint configurado)')
    return { success: false, error: 'CRM sem endpoint configurado (FYKOS_WEBHOOK_URL)' }
  }
  try {
    const createAt = nowSaoPaulo()
    const message = input.message?.trim() || null

    // Veículo de interesse: campos do formulário primeiro; sem eles,
    // busca as páginas de veículo que a sessão visitou no site.
    const formVehicle = buildFormVehicle(input)
    const { sessionDbId, vehicle: visitedVehicle } = input.sessionId
      ? await lookupSession(input.sessionId, !formVehicle)
      : { sessionDbId: null, vehicle: null }

    const interestedVehicle = formVehicle || visitedVehicle

    // Atribuição de mídia: de onde o lead veio (campanha/termo/gclid). Vai
    // estruturada no payload E numa linha legível no histórico, pra garantir
    // que o comercial veja mesmo que o Fykos não mapeie o campo estruturado.
    const attribution = buildFykosAttribution(input.traffic, input.leadSource)
    const attrLine = formatAttributionLine(attribution)

    const baseConvText = message
      ? `[${createAt.slice(0, 16)}] ${input.name} (cliente): ${message}`
      : null
    const conversationText = attrLine
      ? [baseConvText, `[rastreamento] ${attrLine}`].filter(Boolean).join('\n')
      : baseConvText

    const payload = {
      type: 'Novo Atendimento',
      origem: 'Formulario Site',
      create_at: createAt,
      visited: null,
      reason: null,
      store: null,
      creates_rescue_lead: null,
      // lead_id NÃO carrega mais o id da sessão. O endpoint receptor herda o
      // formato da integração Webmotors, onde este campo é um inteiro — mandar
      // um UUID aqui derruba a validação do payload INTEIRO, perdendo o lead e
      // não só o identificador (confirmado pelo time do CRM em 01/08/2026).
      lead_id: null,
      // Id da sessão do site em nome próprio, sem colidir com o contrato do
      // receptor. Se for ignorado, não faz mal: o caminho que hoje entrega
      // atribuição de verdade é o marcador [ref: ...] na mensagem do WhatsApp.
      site_session_id: sessionDbId,
      codigo_lead: null,
      cockpit_url: null,
      user_res: null,
      user_email: null,
      name: input.name,
      email: input.email?.trim() || null,
      cpf: null,
      mobile_phone: onlyDigits(input.phone),
      phone: onlyDigits(input.phone),
      message,
      conversation: message
        ? [{ datetime: createAt, author: 'cliente', author_name: input.name, text: message }]
        : [],
      conversation_text: conversationText,
      negotiation_type: null,
      negotiation_type_slug: null,
      interested_in_vehicle: interestedVehicle ? [interestedVehicle] : [],
      evaluated_vehicles: [],
      origins: [],
      // Atribuição de mídia (UTM + click IDs). Campo extra — Fykos ignora se
      // não suportar; um integrador que leia isso ganha campanha/termo/gclid.
      attribution: attribution ?? null,
    }

    console.log('[Fykos] Sending lead:', interestedVehicle?.brand || 'sem veículo', attrLine ? `· ${attrLine}` : '')

    const response = await fetch(FYKOS_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      const text = await response.text().catch(() => '')
      console.error('[Fykos] Webhook error:', response.status, text.slice(0, 200))
      return { success: false, error: `HTTP ${response.status}` }
    }

    // Preservado em produção pelo mesmo motivo do e-mail: é o comprovante.
    console.warn('[CRM] Lead enviado com sucesso')
    return { success: true }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    console.error('[Fykos] Error sending lead:', msg)
    return { success: false, error: msg }
  }
}
