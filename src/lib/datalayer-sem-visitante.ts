/**
 * O que NÃO vai para o dataLayer (15/12/2026).
 *
 * O dataLayer é legível por qualquer pessoa no console e por toda tag do GTM.
 * Até esta data ele levava o ID do visitante, o da sessão, a cidade e os dados
 * do aparelho em quase todo evento, e nenhuma tag do contêiner lia esses
 * campos: a única variável de dataLayer do GTM é `quantidade` (backup de
 * 14/12/2026). A ligação entre a visita e a conversa no Fykos não depende
 * disso: ela vai pelo coletor do próprio site (/api/tracking/*).
 *
 * O filtro fica na saída (`pushEvent` e o envio de interações do
 * visitor-tracking-provider), e não na confiança de quem chama: um campo novo
 * com estes nomes é barrado sem ninguém precisar lembrar.
 */
export const CAMPOS_DO_VISITANTE = [
  'visitor_id',
  'session_id',
  'user_city',
  'user_region',
  'user_country',
  'device_type',
  'device_browser',
  'device_os',
  'browser_name',
  'os_name',
  'screen_resolution',
] as const

const BARRADOS: ReadonlySet<string> = new Set(CAMPOS_DO_VISITANTE)

/** Uma cópia dos parâmetros sem os campos do visitante. */
export function semDadosDoVisitante<T extends Record<string, unknown>>(parametros: T): Partial<T> {
  const limpo: Record<string, unknown> = {}
  for (const [chave, valor] of Object.entries(parametros)) {
    if (!BARRADOS.has(chave)) limpo[chave] = valor
  }
  return limpo as Partial<T>
}
