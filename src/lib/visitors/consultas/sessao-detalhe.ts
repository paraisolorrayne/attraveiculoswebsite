import { sql } from 'kysely'
import { db } from '@/lib/db'
import { classificarCanal, corCanal, normalizarFonte, rotuloCampanha, rotuloCanal, rotuloFonte } from '@/lib/traffic-channel'
import { escopoDaAgencia, naAgencia, type Escopo } from '@/lib/visitors/escopo'
import { conversasDaSessao } from '@/lib/visitors/consultas/conversas-da-sessao'

// Migrado de supabase-js → Kysely (ver docs/MIGRACAO_POSTGRES_PURO.md).

/**
 * Os três identificadores de clique pago do Google. No iPhone com ATT o
 * anúncio não manda `gclid`: manda `gbraid` ou `wbraid` no lugar, e a visita
 * chega com o Google como referrer. Até 27/11/2026 esta tela olhava só o
 * `gclid` e chamava essa visita paga de "Organic - Google". O classificador
 * comum (src/lib/traffic-channel.ts) já tratava os três como o mesmo clique.
 */
const CLIQUES_DO_GOOGLE = ['gclid', 'gbraid', 'wbraid'] as const

// Helper: extract query params from URL string. Exportada para teste.
export function extractUrlParams(url: string): Record<string, string> {
  try {
    const parsed = new URL(url)
    const params: Record<string, string> = {}
    for (const [key, value] of parsed.searchParams.entries()) {
      if (['fbclid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', ...CLIQUES_DO_GOOGLE, 'ttclid'].includes(key)) {
        params[key] = value
      }
    }
    return params
  } catch {
    return {}
  }
}

/**
 * "fb" e "ig" só como palavra inteira da fonte (fb, ig_stories, ads-fb). Como
 * substring, "ig" casava com digital, origem e indicacao-amigo, e a visita
 * aparecia como "Paid - Facebook/Instagram" com confiança alta (06/12/2026).
 */
const APELIDO_DA_META = /(^|[^a-z])(fb|ig)([^a-z]|$)/

// Helper: determine likely origin. Exportada para teste.
export function determineLikelyOrigin(session: Record<string, unknown>, extractedParams: Record<string, string>): { origin: string; confidence: string } {
  const fbclid = session.fbclid || extractedParams.fbclid
  const cliqueDoGoogle = CLIQUES_DO_GOOGLE.some(campo => session[campo] || extractedParams[campo])
  const utmSource = (session.utm_source as string) || extractedParams.utm_source || ''
  const utmMedium = (session.utm_medium as string) || extractedParams.utm_medium || ''
  const referrer = (session.referrer_domain as string) || ''

  // Assistente de IA pela regra do painel (classificarCanal): o ChatGPT manda
  // utm_source=chatgpt.com, e até 06/12/2026 esta tela mostrava "Campaign -
  // chatgpt.com" (ou "Referral - chatgpt.com" pelo referrer) enquanto as abas
  // de Visitantes já diziam "Assistente de IA". Handoff de AEO, M1. Marcado na
  // URL (utm) é alta; só pelo referrer, média, como o resto desta função.
  const atribuicao = {
    utm_source: utmSource,
    utm_medium: utmMedium,
    gclid: String(session.gclid || extractedParams.gclid || ''),
    gbraid: String(session.gbraid || extractedParams.gbraid || ''),
    wbraid: String(session.wbraid || extractedParams.wbraid || ''),
    fbclid: String(fbclid || ''),
    ttclid: String(session.ttclid || extractedParams.ttclid || ''),
    referrer_domain: referrer,
  }
  if (classificarCanal(atribuicao) === 'assistente_ia') {
    const marcada = Boolean(utmSource.trim()) || utmMedium.trim().toLowerCase() === 'mcp'
    return { origin: `Assistente de IA - ${rotuloFonte(normalizarFonte(atribuicao))}`, confidence: marcada ? 'alta' : 'media' }
  }

  const fonte = utmSource.toLowerCase()
  if (cliqueDoGoogle) return { origin: 'Paid - Google Ads', confidence: 'alta' }
  if (fbclid || fonte.includes('facebook') || APELIDO_DA_META.test(fonte)) {
    return { origin: 'Paid - Facebook/Instagram', confidence: 'alta' }
  }
  if (session.ttclid || extractedParams.ttclid) return { origin: 'Paid - TikTok Ads', confidence: 'alta' }
  if (utmSource) return { origin: `Campaign - ${utmSource}`, confidence: 'media' }
  if (referrer.includes('google')) return { origin: 'Organic - Google', confidence: 'media' }
  if (referrer.includes('facebook') || referrer.includes('instagram')) return { origin: 'Social - Facebook/Instagram', confidence: 'media' }
  if (referrer) return { origin: `Referral - ${referrer}`, confidence: 'baixa' }
  return { origin: 'Direct / Unknown', confidence: 'baixa' }
}

// Helper: generate recommendations
function generateRecommendations(
  pageViews: Record<string, unknown>[],
  leads: Record<string, unknown>[],
  conversionEvents: Record<string, unknown>[],
  likelyOrigin: { origin: string; confidence: string }
): string[] {
  const recommendations: string[] = []
  const hasConversion = leads.length > 0 || conversionEvents.length > 0
  const isPaid = likelyOrigin.origin.startsWith('Paid')
  const avgTimeOnPage = pageViews.length > 0
    ? pageViews.reduce((sum, pv) => sum + ((pv.time_on_page_seconds as number) || 0), 0) / pageViews.length
    : 0
  const hasWhatsappClick = pageViews.some(pv => pv.clicked_whatsapp)
  const hasPhoneClick = pageViews.some(pv => pv.clicked_phone)
  const hasFormClick = pageViews.some(pv => pv.clicked_form)

  if (isPaid && !hasConversion) {
    recommendations.push('Origem paga sem conversão: revisar landing page, verificar parâmetros UTM e testar CTA mais visível (ex.: botão de WhatsApp com tracking event).')
  }
  if (pageViews.length > 3 && !hasWhatsappClick && !hasPhoneClick && !hasFormClick) {
    recommendations.push('Muitas page_views sem interação (clique WhatsApp/telefone/formulário): adicionar teste A/B de CTA, otimizar posicionamento e visibilidade do botão de contato.')
  }
  if (avgTimeOnPage < 15 && pageViews.length > 1) {
    recommendations.push(`Tempo médio por página baixo (${avgTimeOnPage.toFixed(0)}s): otimizar velocidade de carregamento, melhorar UX e revisar relevância do conteúdo da página.`)
  }
  if (leads.length > 0 && leads.every(l => (l as Record<string, unknown>).match_type !== 'exact_session')) {
    recommendations.push('Lead encontrado por correspondência alternativa (IP/fbclid/período): consolidar regras de atribuição session→lead para rastreamento mais preciso.')
  }
  if (isPaid && hasConversion) {
    recommendations.push('Conversão de campanha paga confirmada. Considerar escalar orçamento neste público/criativo e monitorar ROAS.')
  }
  if (pageViews.length === 1 && !hasConversion) {
    recommendations.push('Sessão com bounce (apenas 1 page_view sem conversão): avaliar relevância da landing page em relação ao anúncio/público.')
  }
  if (recommendations.length === 0) {
    recommendations.push('Sessão aparenta comportamento normal. Monitorar padrões similares em lote para identificar tendências.')
  }
  return recommendations.slice(0, 5)
}

export async function consultarSessaoDetalhe(endereco: string, escopo: Escopo) {
  const { searchParams } = new URL(endereco)
  const sessionId = searchParams.get('session_id')

  if (!sessionId) {
    return { erro: 400 as const, mensagem: 'session_id query parameter is required' }
  }

  // Sanidade do session_id: é a string gerada no client (`${ts}-${base36}`),
  // NÃO um UUID (era o bug — a validação de UUID rejeitava ids válidos).
  if (!/^[\w-]{6,80}$/.test(sessionId)) {
    return { erro: 400 as const, mensagem: 'Invalid session_id format.' }
  }

  // ── Step 1: Get session data ──
  const session = await db.selectFrom('visitor_sessions').selectAll()
    .where('session_id', '=', sessionId).executeTakeFirst()

  if (!session) {
    return { erro: 404 as const, mensagem: 'Session not found', session_id: sessionId }
  }

  const sessionDbId = session.id // UUID primary key

  // Agência só abre sessão das campanhas DELA — um link copiado de outra
  // origem responde como se a sessão não existisse. "Dela" é a agência inteira,
  // não o recorte da tela: o filtro de plataforma/campanha não esconde o que é dela.
  const ehAgencia = escopo.tipo === 'agencia'
  const daAgenciaInteira = escopoDaAgencia(escopo)
  if (ehAgencia) {
    const dela = await sql<{ ok: boolean }>`
      select true as ok from visitor_sessions s where s.id = ${sessionDbId} and ${naAgencia(daAgenciaInteira)}
    `.execute(db)
    if (dela.rows.length === 0) return { erro: 404 as const, mensagem: 'Session not found' }
  }

  // ── Step 2: Get all page views for this session ──
  const pageViews = await db.selectFrom('visitor_page_views').selectAll()
    .where('session_id', '=', sessionDbId)
    .orderBy('viewed_at', 'asc').limit(500).execute()

  // Extract params from first page URL
  const firstPageUrl = pageViews[0]?.page_url || ''
  const extractedParams = extractUrlParams(firstPageUrl)

  // ── Step 3: (removido) correlação com leads do CRM ──
  // O CRM saiu do site (migrou para o Fykos); mantemos o campo
  // leads_found vazio para compatibilidade com a UI de visitantes.
  const matchedLeads: Array<Record<string, unknown> & { match_type: string }> = []

  // ── Step 4: Get identity events for this session's fingerprint ──
  const identityEvents = await db.selectFrom('identity_events').selectAll()
    .where('fingerprint_id', '=', session.fingerprint_id)
    .orderBy('created_at', 'asc').limit(200).execute()

  // ── Step 5: Get conversion events for this session ──
  const conversionEvents = await db.selectFrom('conversion_events').selectAll()
    .where('session_id', '=', sessionDbId)
    .orderBy('created_at', 'asc').limit(200).execute()

  // ── Step 5b: outras visitas do MESMO visitante ──
  // A pergunta que a tela da sessão precisa responder é "de onde essa pessoa
  // veio da primeira vez?" — e a resposta quase nunca está na sessão que
  // converteu (ver a matriz primeira × última origem). Aqui vêm todas as
  // visitas do mesmo fingerprint, com o canal de cada uma.
  const outrasBrutas = await db.selectFrom('visitor_sessions')
    .select([
      'session_id', 'started_at', 'duration_seconds', 'city', 'region',
      'utm_source', 'utm_medium', 'utm_campaign', 'utm_id',
      // wbraid/gbraid: sem eles o classificador vê só o Google como referrer
      // e chama de busca orgânica o clique pago feito no iPhone.
      'gclid', 'wbraid', 'gbraid', 'fbclid', 'ttclid', 'referrer_domain',
      'contacted_whatsapp', 'submitted_form', 'page_views_count',
    ])
    .where('fingerprint_id', '=', session.fingerprint_id)
    .orderBy('started_at', 'asc')
    .limit(200)
    .execute()

  // Para a agência, visita que veio de fora das campanhas dela aparece só com o
  // canal ("outra origem: Busca paga"): fonte e nome de campanha seriam dado de
  // outra agência (a EB) ou da própria loja.
  const daAgencia = ehAgencia
    ? new Set(
        (
          await sql<{ session_id: string }>`
            select s.session_id from visitor_sessions s
            where s.fingerprint_id = ${session.fingerprint_id} and ${naAgencia(daAgenciaInteira)}
          `.execute(db)
        ).rows.map(r => r.session_id),
      )
    : null

  const outrasSessoes = outrasBrutas.map(o => {
    const canal = classificarCanal(o)
    const fonte = normalizarFonte(o)
    return {
      session_id: o.session_id,
      started_at: o.started_at,
      duration_seconds: o.duration_seconds,
      cidade: [o.city, o.region].filter(Boolean).join(' · ') || null,
      canal,
      rotulo_canal: rotuloCanal(canal),
      cor_canal: corCanal(canal),
      rotulo_fonte: rotuloFonte(fonte),
      campanha: rotuloCampanha(o.utm_campaign, o.utm_id),
      page_views_count: o.page_views_count,
      contacted_whatsapp: o.contacted_whatsapp,
      submitted_form: o.submitted_form,
      atual: o.session_id === session.session_id,
      origem_de_fora: false,
    }
  }).map(o =>
    daAgencia && !daAgencia.has(o.session_id)
      ? { ...o, rotulo_fonte: null, campanha: null, origem_de_fora: true }
      : o,
  )

  // Quantos veículos DIFERENTES esta sessão abriu (mesma definição do painel).
  const veiculos = await sql<{ slug: string; marca: string | null; modelo: string | null }>`
    select distinct pv.vehicle_slug as slug, max(pv.vehicle_brand) as marca, max(pv.vehicle_model) as modelo
    from visitor_page_views pv
    where pv.session_id = ${sessionDbId} and pv.vehicle_slug is not null
    group by pv.vehicle_slug
  `.execute(db)

  // ── Step 5c: do clique à conversa no CRM ──
  // Enriquecimento: se falhar (a migration 20261029 ainda não rodou, por exemplo),
  // a sessão abre sem esta parte.
  const whatsappCrm = await conversasDaSessao(sessionDbId, session.session_id, ehAgencia).catch((e: unknown) => {
    console.warn('[Sessão] cliques e leads do CRM não carregados:', e)
    return null
  })

  // ── Step 6: Build summary ──
  const likelyOrigin = determineLikelyOrigin(session as unknown as Record<string, unknown>, extractedParams)

  const navigationTimeline = pageViews.map(pv => ({
    page_path: pv.page_path,
    page_title: pv.page_title,
    page_type: pv.page_type,
    viewed_at: pv.viewed_at,
    time_on_page_seconds: pv.time_on_page_seconds,
    scroll_depth_percent: pv.scroll_depth_percent,
    clicked_whatsapp: pv.clicked_whatsapp,
    clicked_phone: pv.clicked_phone,
    clicked_form: pv.clicked_form,
    played_engine_sound: pv.played_engine_sound,
    vehicle_brand: pv.vehicle_brand,
    vehicle_model: pv.vehicle_model,
    vehicle_price: pv.vehicle_price,
  }))

  const leadsFound: Record<string, unknown>[] = []

  const events = [
    // event_data de identidade pode trazer e-mail/telefone de quem se
    // identificou: a agência vê que o evento aconteceu, não o conteúdo.
    ...identityEvents.map(e => ({
      type: 'identity',
      event_type: e.event_type,
      ...(ehAgencia ? {} : { event_data: e.event_data }),
      source: e.source,
      created_at: e.created_at,
    })),
    ...conversionEvents.map(e => ({
      type: 'conversion',
      event_name: e.event_name,
      event_value: e.event_value,
      page_path: e.page_path,
      created_at: e.created_at,
    })),
  ].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())

  const recommendations = generateRecommendations(
    pageViews as unknown as Record<string, unknown>[],
    matchedLeads,
    conversionEvents as unknown as Record<string, unknown>[],
    likelyOrigin
  )

  return {
    success: true,
    data: {
      outras_sessoes: outrasSessoes,
      veiculos: veiculos.rows,
      whatsapp_crm: whatsappCrm,
      session_summary: {
        fingerprint_id: session.fingerprint_id,
        device_type: null as string | null,
        session_id: session.session_id,
        session_db_id: sessionDbId,
        session_start: session.started_at || session.created_at,
        session_end: session.ended_at,
        duration_seconds: session.duration_seconds,
        ...(ehAgencia ? {} : { ip_address: session.ip_address }),
        country_code: session.country_code,
        region: session.region,
        city: session.city,
        first_page_url: firstPageUrl,
        referrer_url: session.referrer_url,
        referrer_domain: session.referrer_domain,
        utm_source: session.utm_source,
        utm_medium: session.utm_medium,
        utm_campaign: session.utm_campaign,
        utm_content: session.utm_content,
        utm_term: session.utm_term,
        fbclid: session.fbclid,
        gclid: session.gclid,
        gbraid: session.gbraid,
        wbraid: session.wbraid,
        ttclid: session.ttclid,
        extracted_params: extractedParams,
        page_views_count: session.page_views_count,
        vehicles_viewed: session.vehicles_viewed,
        contacted_whatsapp: session.contacted_whatsapp,
        submitted_form: session.submitted_form,
        used_calculator: session.used_calculator,
      },
      navigation_timeline: navigationTimeline,
      leads_found: leadsFound,
      leads_count: leadsFound.length,
      events,
      events_count: events.length,
      likely_origin: likelyOrigin,
      recommendations,
    },
  }
}
