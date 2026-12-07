/**
 * Tipos do banco pro Kysely — parte da migração Supabase → Postgres puro na VPS
 * (ver docs/MIGRACAO_POSTGRES_PURO.md).
 *
 * ESTRATÉGIA: o `Database` cresce por MÓDULO, na ordem do estrangulamento.
 * A primeira fatia é o TRACKING (writes service-role, sem auth/RLS — o mais
 * seguro de migrar). Conforme cada módulo sai do supabase-js, suas tabelas
 * são adicionadas aqui.
 *
 * Convenções Kysely:
 *   - `Generated<T>`: coluna com default no banco (id, created_at) — opcional no INSERT.
 *   - `ColumnType<Select, Insert, Update>`: quando os três diferem.
 *   - Timestamps chegam como Date (driver pg) — tipamos como Date na leitura.
 */
import type { Generated, ColumnType } from 'kysely'

/** TIMESTAMPTZ: lê Date; no insert/update aceita Date ou ISO string (default no banco). */
type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>

/** JSONB: lê objeto; grava qualquer valor (o driver pg serializa objetos).
 *  Insert/update tipados como `unknown` porque jsonb é schemaless e aceita
 *  interfaces específicas (BlogAuthor, etc.) sem index signature. */
type Json = ColumnType<Record<string, unknown>, unknown, unknown>
type JsonNullable = ColumnType<Record<string, unknown> | null, unknown, unknown>

// ─────────────────────────── TRACKING ───────────────────────────

export interface VisitorFingerprintsTable {
  id: Generated<string>
  visitor_id: string
  /** 'aleatorio' identifica UMA pessoa; 'aparelho' é o esquema antigo, colidido. */
  origem_id: Generated<string>
  browser_name: string | null
  browser_version: string | null
  os_name: string | null
  os_version: string | null
  device_type: string | null
  screen_resolution: string | null
  timezone: string | null
  language: string | null
  confidence_score: ColumnType<number | null, number | string | null, number | string | null>
  first_seen_at: Timestamp
  last_seen_at: Timestamp
  total_visits: Generated<number>
  resolved_profile_id: string | null
  is_bot: Generated<boolean>
  created_at: Timestamp
  updated_at: Timestamp
}

export interface VisitorSessionsTable {
  id: Generated<string>
  fingerprint_id: string
  session_id: string
  started_at: Timestamp
  ended_at: Timestamp | null
  duration_seconds: number | null
  // Origem do tráfego
  referrer_url: string | null
  referrer_domain: string | null
  utm_source: string | null
  utm_medium: string | null
  utm_campaign: string | null
  utm_content: string | null
  utm_term: string | null
  // Click IDs (20260219) + campaign IDs (20260420)
  gclid: string | null
  fbclid: string | null
  ttclid: string | null
  /** Substitutos do gclid no iOS com ATT (20260927). Um OU outro, nunca ambos. */
  wbraid: string | null
  gbraid: string | null
  utm_id: string | null
  adset_id: string | null
  ad_id: string | null
  // Parâmetros do modelo de rastreamento do Google Ads (20260809). Valor CRU,
  // em código de uma letra; a tradução para exibição vive em parametros-anuncio.
  match_type: string | null
  /** O que a PLATAFORMA informa. Não confundir com `device_type` do fingerprint,
   *  que é o que o NAVEGADOR informa. */
  ads_device: string | null
  ads_network: string | null
  // Geo
  ip_address: string | null
  country_code: string | null
  region: string | null
  city: string | null
  // Métricas / eventos
  page_views_count: Generated<number>
  vehicles_viewed: Generated<number>
  contacted_whatsapp: Generated<boolean>
  submitted_form: Generated<boolean>
  used_calculator: Generated<boolean>
  // Heartbeat + extras (20260226_tracking_improvements)
  last_activity_at: Timestamp
  metadata: Generated<Record<string, unknown>>
  created_at: Timestamp
}

export interface VisitorProfilesTable {
  id: Generated<string>
  // Identificadores
  email: string | null
  phone: string | null
  cpf_hash: string | null
  // Pessoais
  first_name: string | null
  last_name: string | null
  full_name: string | null
  // Profissionais (B2B)
  company_name: string | null
  company_domain: string | null
  company_industry: string | null
  company_size: string | null
  job_title: string | null
  linkedin_url: string | null
  // Enriquecimento
  enrichment_source: string | null
  enrichment_data: ColumnType<Record<string, unknown>, Record<string, unknown> | string | undefined, Record<string, unknown> | string>
  enriched_at: Timestamp | null
  // Scores
  lead_score: Generated<number>
  engagement_score: Generated<number>
  // Status
  status: Generated<string>
  converted_to_lead_id: string | null
  // LGPD (base + 20260219)
  consent_marketing: Generated<boolean>
  consent_tracking: Generated<boolean>
  consent_date: Timestamp | null
  consent_given: Generated<boolean>
  consent_given_at: Timestamp | null
  legitimate_interest_basis: string | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface IdentityEventsTable {
  id: Generated<string>
  fingerprint_id: string | null
  profile_id: string | null
  event_type: string
  event_data: ColumnType<Record<string, unknown>, Record<string, unknown> | string | undefined, Record<string, unknown> | string>
  source: string | null
  created_at: Timestamp
}

export interface VisitorPageViewsTable {
  id: Generated<string>
  session_id: string
  fingerprint_id: string
  page_url: string
  page_path: string
  page_title: string | null
  page_type: string | null
  vehicle_id: string | null
  vehicle_slug: string | null
  vehicle_brand: string | null
  vehicle_model: string | null
  vehicle_price: ColumnType<number | null, number | string | null, number | string | null>
  time_on_page_seconds: number | null
  scroll_depth_percent: number | null
  clicked_whatsapp: Generated<boolean>
  clicked_phone: Generated<boolean>
  clicked_form: Generated<boolean>
  played_engine_sound: Generated<boolean>
  viewed_at: Timestamp
}

export interface ConversionEventsTable {
  id: Generated<string>
  fingerprint_id: string | null
  profile_id: string | null
  session_id: string | null
  event_name: string
  event_value: ColumnType<number | null, number | string | null, number | string | null>
  currency: Generated<string>
  gclid: string | null
  fbclid: string | null
  ttclid: string | null
  hashed_email: string | null
  hashed_phone: string | null
  sent_to_google: Generated<boolean>
  sent_to_google_at: Timestamp | null
  google_response: JsonNullable
  sent_to_meta: Generated<boolean>
  sent_to_meta_at: Timestamp | null
  meta_response: JsonNullable
  page_path: string | null
  vehicle_id: string | null
  metadata: Json
  created_at: Timestamp
}

export interface IpGeolocationCacheTable {
  ip_address: string // INET PK — obrigatório no insert
  country_code: string | null
  region: string | null
  city: string | null
  cached_at: Timestamp
  expires_at: Timestamp
}

// ─────────────────────────── CONTEÚDO / CONFIG ───────────────────────────

export interface SiteSettingsTable {
  id: Generated<string>
  key: string
  value: ColumnType<unknown, unknown, unknown> // jsonb (boolean/string/objeto)
  description: string | null
  updated_by: string | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface VehicleSectionContentTable {
  id: Generated<number> // BIGSERIAL
  vehicle_id: number
  vehicle_slug: string
  photo_count: number
  overview_photo_url: string
  exterior_photo_url: string
  interior_photo_url: string
  overview_copy: string | null
  exterior_copy: string | null
  interior_copy: string | null
  classified_at: Timestamp
  copy_generated_at: Timestamp | null
  created_at: Timestamp
  updated_at: Timestamp
}

// ─────────────────────────── VEÍCULOS (conteúdo) ───────────────────────────

export interface VehicleSoundsTable {
  id: Generated<string>
  vehicle_id: string
  vehicle_name: string
  vehicle_brand: string
  vehicle_slug: Generated<string>
  sound_file_url: string
  description: string | null
  icon: Generated<string>
  is_electric: Generated<boolean>
  is_active: Generated<boolean>
  display_order: Generated<number>
  created_at: Timestamp
  updated_at: Timestamp
}

export interface VehicleHeroAssetTable {
  id: Generated<number>
  vehicle_id: number
  vehicle_slug: string
  source_photo_url: string
  no_bg_storage_path: string | null
  no_bg_public_url: string | null
  rembg_score: number | null
  rembg_status: string | null
  composite_storage_path: string | null
  composite_public_url: string | null
  composite_generated_at: Timestamp | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface VehicleEmbeddingsTable {
  id: Generated<number>
  vehicle_id: number
  vehicle_slug: string
  passage_text: string
  embedding: string // pgvector VECTOR(1024) — string tipo '[...]'; match via SQL cru
  created_at: Timestamp
  updated_at: Timestamp
}

/**
 * Rótulos de intenção por veículo — correção humana, separada de
 * `vehicle_embeddings` porque aquela é derivada e regerável e esta não pode
 * sumir numa ressincronização.
 */
export interface VehicleSemanticLabelsTable {
  vehicle_id: number
  rotulos_uso: string[]
  rotulos_comprador: string[]
  rotulos_forca: string[]
  prosa: string | null
  /** E-mail de quem sobrescreveu. Nulo = derivado só por regra. */
  sobrescrito_por: string | null
  criado_em: Generated<Timestamp>
  atualizado_em: Generated<Timestamp>
}

/** Chamadas ao servidor MCP público. Sem dado pessoal (ver a migration 20261204). */
export interface McpRequestsTable {
  id: Generated<string>
  criado_em: Generated<Timestamp>
  metodo: string
  ferramenta: string | null
  cliente: string
  resultados: number | null
  sucesso: boolean
  erro: string | null
  duracao_ms: number | null
}

/**
 * Pedidos dos robôs de IA por dia, robô e caminho, lidos do log do nginx pelo
 * cron diário (scripts/robos-ia-por-dia.ts). Migration 20261206.
 */
export interface RobosIaPorDiaTable {
  /** date: o driver devolve Date; grava-se 'AAAA-MM-DD'. */
  dia: ColumnType<Date, string, string>
  robo: string
  caminho: string
  pedidos: number
  s2xx: number
  s3xx: number
  s4xx: number
  s5xx: number
  atualizado_em: Generated<Timestamp>
}

// ─────────────────────────── BLOG / NEWS ───────────────────────────

export interface DualBlogPostsTable {
  id: Generated<string>
  post_type: string
  title: string
  slug: string
  excerpt: Generated<string>
  content: Generated<string>
  featured_image: Generated<string>
  featured_image_alt: Generated<string>
  author: Json
  published_date: Timestamp
  updated_date: Timestamp | null
  reading_time: Generated<string>
  is_published: Generated<boolean>
  educativo: JsonNullable
  car_review: JsonNullable
  seo: Json
  source: Generated<string>
  created_at: Timestamp
  updated_at: Timestamp
}

// `BlogPostsTable` foi removida em 11/08/2026: a tabela `blog_posts` nunca
// existiu em banco nenhum (zero ocorrências no dump do Supabase de 22/07) e o
// blog roda em `dual_blog_posts`, logo acima. A única leitora era /api/blog,
// que a própria rota declarava legada e que nunca recebeu uma requisição —
// zero acessos em todos os logs rotacionados do nginx. Rota e tipo saíram
// juntos, senão o tipo continuaria prometendo uma tabela inexistente.

export interface BlogAiGenerationsTable {
  id: Generated<string>
  run_date: Generated<string>
  run_at: Timestamp
  strategy: string
  blog_post_id: string | null
  source: Json
  success: Generated<boolean>
  error_message: string | null
  created_at: Timestamp
}

export interface NewsCyclesTable {
  id: Generated<string>
  week_start: string
  week_end: string
  is_active: Generated<boolean>
  created_at: Timestamp
  updated_at: Timestamp
}

export interface NewsCategoriesTable {
  id: Generated<number>
  slug: string
  name: string
  description: string | null
  created_at: Timestamp
}

export interface NewsSourcesTable {
  id: Generated<number>
  slug: string
  name: string
  created_at: Timestamp
}

export interface NewsArticlesTable {
  id: Generated<string>
  // slug existe no banco vivo (o código insere/consulta), mesmo ausente nas
  // migrations do repo — divergência a reconciliar no dump da Fase 1.
  slug: Generated<string>
  news_cycle_id: string
  category_id: number
  source_id: number
  title: string
  description: string | null
  content: string | null
  image_url: string | null
  source_name: string
  original_url: string
  published_at: Timestamp
  is_featured: Generated<boolean>
  featured_order: number | null
  created_at: Timestamp
  updated_at: Timestamp
}

// ─────────────────────────── MARKETING ───────────────────────────

export interface MarketingStrategiesTable {
  id: Generated<string>
  name: string
  description: string | null
  category: string
  status: Generated<string>
  budget: ColumnType<number | null, number | string | null, number | string | null>
  start_date: string | null
  end_date: string | null
  goals: Json
  created_by: string | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface MarketingTasksTable {
  id: Generated<string>
  title: string
  description: string | null
  strategy_id: string | null
  category: string
  status: Generated<string>
  priority: Generated<string>
  due_date: Timestamp | null
  estimated_hours: ColumnType<number | null, number | string | null, number | string | null>
  actual_hours: ColumnType<number | null, number | string | null, number | string | null>
  created_by: string | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface TaskAssignmentsTable {
  id: Generated<string>
  task_id: string
  user_id: string
  assigned_by: string | null
  assigned_at: Timestamp
}

export interface TaskCommentsTable {
  id: Generated<string>
  task_id: string
  user_id: string
  content: string
  created_at: Timestamp
  updated_at: Timestamp
}

export interface TaskStatusHistoryTable {
  id: Generated<string>
  task_id: string
  old_status: string | null
  new_status: string
  changed_by: string | null
  changed_at: Timestamp
}

export interface MarketingCampaignsTable {
  id: Generated<string>
  name: string
  description: string | null
  status: Generated<string>
  created_by: string | null
  /** Id da campanha na Meta, quando veio da sincronia (migration 20261115). */
  meta_campaign_id: string | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface MarketingCreativesTable {
  id: Generated<string>
  image_url: string
  vehicle_name: string | null
  created_by: string | null
  created_by_name: string | null
  status: Generated<string>
  format: Generated<string>   // 'stories' (1080×1920) | 'feed' (1080×1350) — ver src/lib/marketing-creatives.ts
  created_at: Timestamp
}

export interface WhatsappClicksTable {
  id: Generated<string>
  session_db_id: string
  clicked_at: Generated<Timestamp>
  page_path: string | null
  vehicle_id: string | null
  /** Marcado quando uma conversa é atribuída a este clique — um clique, uma conversa. */
  consumido_em: Timestamp | null
  card_id: string | null
  /**
   * O código invisível que foi na mensagem deste clique (codigo-whatsapp.ts), desde 29/10/2026.
   * bigint: o driver devolve como texto.
   */
  codigo_whatsapp: ColumnType<string | null, number | string | null, number | string | null>
}

export interface CampaignVehiclesTable {
  id: Generated<string>
  campaign_id: string
  vehicle_name: string
  added_date: string | null
  notes: string | null
  display_order: Generated<number>
  ended_date: string | null
  end_reason: string | null
  /** Coluna do board: publicada | encerrada_ganho | encerrada_desempenho. */
  status: Generated<string>
  /** Anúncios da Meta deste carro (migration 20261115). Vazio = card digitado à mão. */
  meta_ad_ids: Generated<string[]>
  /** Algum anúncio do card está ativo na Meta? null = card sem ligação. */
  meta_no_ar: boolean | null
  /** Gasto dos últimos 30 dias. numeric: o driver devolve como texto. */
  meta_gasto_30d: ColumnType<string | null, number | string | null, number | string | null>
  created_at: Timestamp
}

// ─────────────────────────── NEWSLETTER / CRM / INFRA ───────────────────────────

export interface NewsletterCampaignsTable {
  id: Generated<string>
  title: string
  subject: string | null
  featured_image: string | null
  sections: Json
  html_content: string | null
  status: Generated<string>
  scheduled_at: Timestamp | null
  sent_at: Timestamp | null
  recipient_count: Generated<number>
  created_by: string | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface NewsletterSubscribersTable {
  id: Generated<string>
  email: string
  name: string | null
  is_active: Generated<boolean>
  source: Generated<string>
  subscribed_at: Timestamp
  unsubscribed_at: Timestamp | null
  created_at: Timestamp
}

export interface CrmCardsTable {
  id: string
  etapa: string
  nome: string | null
  telefone: string | null
  email: string | null
  veiculo: string | null
  valor: ColumnType<number | null, number | string | null, number | string | null>
  origem: string | null
  vendedor: string | null
  // Contrato v2 (2026-07): campos de 1ª classe do standup/negociação
  fonte_evento: string | null
  situacao: string | null
  andamento: string | null
  impedimento: string | null
  proxima_acao: string | null
  proxima_acao_em: Timestamp | null
  motivo_encerramento: string | null
  veiculo_troca: string | null
  atribuido_em: Timestamp | null
  primeiro_contato_em: Timestamp | null
  encerrado_em: Timestamp | null
  dados: JsonNullable
  criado_em: Timestamp
  atualizado_em: Timestamp
}

export interface CrmEventosSaidaTable {
  sequencia: Generated<string>
  id: string
  card_id: string
  corpo: string
  criado_em: Timestamp
  entregue_em: Timestamp | null
  tentativas: Generated<number>
  proxima_tentativa_em: Timestamp
  ultimo_erro: string | null
}

export interface InventorySnapshotsTable {
  id: Generated<string>
  source: string
  payload: Json
  vehicle_count: Generated<number>
  created_at: Timestamp
}

/**
 * Carros que já passaram pela listagem da AutoConf, para a ficha de vendido.
 * Ver migration 20261102_veiculos_publicados e src/lib/veiculos-publicados.ts.
 */
export interface VeiculosPublicadosTable {
  autoconf_id: ColumnType<string, number | string, number | string>
  slug: string
  marca: string | null
  dados: Json
  primeiro_visto: Timestamp
  ultimo_visto: Timestamp
}

/**
 * Carros que já tiveram criativo, uma linha por carro. Alimenta "Carros sem
 * criativo" na tela inicial do admin. Ver migration 20261114_criativos_gerados
 * e src/lib/criativos-gerados.ts.
 */
export interface CriativosGeradosTable {
  autoconf_id: ColumnType<string, number | string, number | string>
  nome: string | null
  origem: Generated<string>
  pecas: Generated<number>
  criado_por: string | null
  criado_por_nome: string | null
  primeiro_em: Generated<Timestamp>
  ultimo_em: Generated<Timestamp>
}

/** Última assinatura submetida ao IndexNow por URL — ver src/lib/indexnow.ts. */
export interface IndexnowSubmissionsTable {
  url: string
  assinatura: string
  submitted_at: Generated<Timestamp>
}

export interface AdminUsersTable {
  id: string
  email: string
  role: Generated<string> // admin | owner | operador | marketing | gerente
  name: string | null
  is_active: Generated<boolean>
  last_login_at: Timestamp | null
  /** Última visita autenticada ao admin (ver src/lib/auth/ultimo-acesso.ts). */
  ultimo_acesso_em: Timestamp | null
  password_hash: string | null // bcrypt (Auth.js Credentials) — Fase 5
  // Exceções de acesso por usuário: { '<prefixo>': true|false }. Ver
  // canAccessRoute em src/lib/auth/roles.ts.
  secoes_extras: Generated<Record<string, boolean>>
  /** Agência do usuário de papel `agencia` (spec 2026-10-02-area-agencia). */
  agencia_id: string | null
  created_at: Timestamp
  updated_at: Timestamp
}

/**
 * Interface raiz do banco. Chave = nome da tabela no schema `public`.
 * Adicione novas tabelas AQUI conforme cada módulo migra do supabase-js.
 */
export type PlataformaCampanha = 'google' | 'meta' | 'webmotors'

/** Agências que veem a própria área (Media House, EB…). Ver migration 20261002_agencias. */
export interface AgenciasTable {
  id: Generated<string>
  nome: string
  slug: string
  /**
   * Marcadores que decidem a quem a visita pertence (migration 20261003): o
   * utm_campaign ou utm_content começa com um prefixo, ou utm_medium / utm_id
   * está na lista. Mantidos pela Attra.
   */
  prefixos: Generated<string[]>
  utm_medium_marca: Generated<string[]>
  ids_campanha: Generated<string[]>
  criado_em: Generated<Timestamp>
}

/** Quem pausou ou reativou anúncio na Meta pelo painel (migration 20261116). */
export interface MetaAcoesTable {
  id: Generated<string>
  card_id: string | null
  carro: string
  acao: string
  motivo: string | null
  ad_ids: Generated<string[]>
  por: string | null
  por_nome: string | null
  resultado: string
  criado_em: Generated<Timestamp>
}

/** Boletos dos clientes, cadastrados pelo financeiro. Ver migration 20261118_boletos. */
export interface BoletosTable {
  id: Generated<string>
  nome: string
  /** Só dígitos, com DDD e sem o 55. */
  telefone: string
  email: string | null
  /** date: o driver devolve Date; grava-se 'AAAA-MM-DD'. */
  vencimento: ColumnType<Date, string, string>
  /** numeric: o driver devolve como texto. */
  valor: ColumnType<string | null, number | string | null, number | string | null>
  descricao: string | null
  carro: string | null
  placa: string | null
  /** "Parcela 3 de 10": parcela = 3, parcelas = 10. */
  parcela: number | null
  parcelas: number | null
  status: Generated<string>
  pago_em: ColumnType<Date | null, string | null, string | null>
  origem: Generated<string>
  lote_id: string | null
  lembretes: Generated<number>
  ultimo_lembrete_em: Timestamp | null
  /** Devolvidos pelo Fykos: dia que o cliente disse que paga, comprovante (link) e falha de entrega. */
  promessa_em: ColumnType<Date | null, string | null, string | null>
  comprovante_em: Timestamp | null
  comprovante_url: string | null
  falha_envio: string | null
  criado_por: string | null
  criado_por_nome: string | null
  // Timestamp puro (e não Generated<Timestamp>): o insert já é opcional e o
  // update aceita Date. Embrulhado em Generated, o update não aceitava nada.
  criado_em: Timestamp
  atualizado_em: Timestamp
}

export interface BoletoEventosTable {
  id: Generated<string>
  boleto_id: string
  tipo: string
  descricao: string | null
  por: string | null
  por_nome: string | null
  /** Id do evento no Fykos, para o mesmo evento não entrar duas vezes. */
  id_externo: string | null
  // Timestamp puro: o insert é opcional e aceita a hora em que o evento ocorreu no Fykos.
  criado_em: Timestamp
}

/** Fila do que o painel avisa ao Fykos sobre os boletos. Mesmo desenho de `crm_eventos_saida`. */
export interface BoletoEventosSaidaTable {
  sequencia: Generated<string>
  id: string
  evento: string
  corpo: string
  criado_em: Timestamp
  entregue_em: Timestamp | null
  tentativas: Generated<number>
  proxima_tentativa_em: Timestamp
  ultimo_erro: string | null
}

export interface Database {
  boletos: BoletosTable
  boleto_eventos: BoletoEventosTable
  boleto_eventos_saida: BoletoEventosSaidaTable
  meta_acoes: MetaAcoesTable
  visitor_fingerprints: VisitorFingerprintsTable
  visitor_sessions: VisitorSessionsTable
  visitor_page_views: VisitorPageViewsTable
  identity_events: IdentityEventsTable
  visitor_profiles: VisitorProfilesTable
  conversion_events: ConversionEventsTable
  ip_geolocation_cache: IpGeolocationCacheTable
  site_settings: SiteSettingsTable
  vehicle_section_content: VehicleSectionContentTable
  vehicle_sounds: VehicleSoundsTable
  vehicle_hero_asset: VehicleHeroAssetTable
  vehicle_embeddings: VehicleEmbeddingsTable
  vehicle_semantic_labels: VehicleSemanticLabelsTable
  mcp_requests: McpRequestsTable
  robos_ia_por_dia: RobosIaPorDiaTable
  dual_blog_posts: DualBlogPostsTable
  blog_ai_generations: BlogAiGenerationsTable
  news_cycles: NewsCyclesTable
  news_categories: NewsCategoriesTable
  news_sources: NewsSourcesTable
  news_articles: NewsArticlesTable
  marketing_strategies: MarketingStrategiesTable
  marketing_tasks: MarketingTasksTable
  task_assignments: TaskAssignmentsTable
  task_comments: TaskCommentsTable
  task_status_history: TaskStatusHistoryTable
  marketing_campaigns: MarketingCampaignsTable
  marketing_creatives: MarketingCreativesTable
  campaign_vehicles: CampaignVehiclesTable
  whatsapp_clicks: WhatsappClicksTable
  newsletter_campaigns: NewsletterCampaignsTable
  newsletter_subscribers: NewsletterSubscribersTable
  crm_cards: CrmCardsTable
  crm_eventos_saida: CrmEventosSaidaTable
  inventory_snapshots: InventorySnapshotsTable
  indexnow_submissions: IndexnowSubmissionsTable
  admin_users: AdminUsersTable
  agencias: AgenciasTable
  veiculos_publicados: VeiculosPublicadosTable
  criativos_gerados: CriativosGeradosTable
}

/**
 * As tabelas de `Database` como VALOR, para poder conferi-las contra o banco.
 *
 * Existe por causa de 11/08/2026: quatro tabelas estavam declaradas aqui e não
 * existiam em produção — `site_settings` desde 06/02, `newsletter_campaigns` e
 * `newsletter_subscribers` desde 27/02, e `blog_posts`, que nunca existiu em
 * lugar nenhum. Duas features ficaram mortas seis meses sem ninguém notar,
 * porque as rotas capturavam o erro e devolviam defaults.
 *
 * `Database` é só um tipo: some na compilação e não dá para percorrer em tempo
 * de execução. Esta lista é a ponte — o teste de integração a compara com
 * `pg_tables`, e o bloco abaixo garante que ela não fique para trás do tipo.
 */
export const TABELAS_DO_CODIGO = [
  'visitor_fingerprints', 'visitor_sessions', 'visitor_page_views', 'visitor_profiles',
  'identity_events', 'conversion_events', 'ip_geolocation_cache', 'site_settings',
  'vehicle_section_content', 'vehicle_sounds', 'vehicle_hero_asset', 'vehicle_embeddings',
  'vehicle_semantic_labels', 'mcp_requests', 'robos_ia_por_dia',
  'dual_blog_posts', 'blog_ai_generations', 'news_cycles', 'news_categories',
  'news_sources', 'news_articles', 'marketing_strategies', 'marketing_tasks',
  'task_assignments', 'task_comments', 'task_status_history', 'marketing_campaigns',
  'marketing_creatives', 'campaign_vehicles', 'whatsapp_clicks', 'newsletter_campaigns',
  'newsletter_subscribers', 'crm_cards', 'crm_eventos_saida', 'inventory_snapshots', 'indexnow_submissions', 'admin_users',
  'agencias', 'veiculos_publicados', 'criativos_gerados', 'meta_acoes', 'boletos', 'boleto_eventos', 'boleto_eventos_saida',
] as const satisfies readonly (keyof Database)[]

/**
 * Trava de completude, em tempo de COMPILAÇÃO.
 *
 * Se alguém acrescentar uma tabela a `Database` e esquecer da lista acima,
 * `Faltando` deixa de ser `never` e o `tsc` quebra aqui — em vez de a tabela
 * nova escapar do teste de integração justamente por ser nova. O `satisfies`
 * acima cobre o outro sentido: nome na lista que não existe em `Database`.
 */
type Faltando = Exclude<keyof Database, (typeof TABELAS_DO_CODIGO)[number]>
const _todasAsTabelasEstaoNaLista: Faltando extends never ? true : ['faltando na lista:', Faltando] = true
void _todasAsTabelasEstaoNaLista
