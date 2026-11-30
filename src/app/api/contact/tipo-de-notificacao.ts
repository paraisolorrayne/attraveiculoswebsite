import type { NotificationType } from '@/lib/notifications'

/**
 * Tipo do aviso (e-mail e WhatsApp da loja) a partir do formulário que enviou.
 * Fica fora do route.ts porque rota do Next só pode exportar os métodos HTTP.
 */
export function tipoDeNotificacao(formType?: string, sourcePage?: string): NotificationType {
  if (formType) {
    const typeMap: Record<string, NotificationType> = {
      'contact': 'contact_form',
      'lead_magnet': 'lead_magnet',
      'vehicle_alert': 'vehicle_alert',
      'vehicle_inquiry': 'vehicle_inquiry',
      'financing': 'financing_inquiry',
      'trade_in': 'trade_in_inquiry',
      'general': 'general_inquiry',
      // Os três pedidos do formulário da home (27/11/2026, ver pedido-do-site.ts).
      'pedido_encontrar': 'car_search_request',
      'pedido_importacao': 'import_quote',
      'pedido_vender': 'sell_consign',
    }
    return typeMap[formType] || 'contact_form'
  }

  // Infer from source page if formType not provided
  if (sourcePage) {
    if (sourcePage.includes('financiamento')) return 'financing_inquiry'
    if (sourcePage.includes('vender') || sourcePage.includes('troca')) return 'trade_in_inquiry'
    if (sourcePage.includes('veiculo') || sourcePage.includes('estoque') || sourcePage.includes('veiculos')) return 'vehicle_inquiry'
    if (sourcePage.includes('lead_magnet') || sourcePage.includes('guia')) return 'lead_magnet'
    if (sourcePage.includes('alerta')) return 'vehicle_alert'
  }

  return 'contact_form'
}
