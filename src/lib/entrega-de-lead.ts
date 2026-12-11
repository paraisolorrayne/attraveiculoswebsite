/**
 * Entrega de um lead aos três canais da loja: e-mail, WhatsApp (Avisa) e o
 * CRM Fykos.
 *
 * Saiu de `src/app/api/contact/route.ts` em 04/12/2026 para que o formulário
 * do site e o servidor MCP (`registrar_interesse`, `agendar_contato`, `solicitar_cancelamento`) entreguem
 * pelo mesmo caminho e respeitem a mesma regra: **lead só conta como entregue
 * se ao menos um canal recebeu**. Foi a falta dessa regra que escondeu, de
 * 12/02/2026 a 03/08/2026, que nenhum e-mail de lead saía do site.
 */

import { sendNotification, logNotificationEvent, type NotificationType } from '@/lib/notifications'
import { sendFykosLead, type FykosTraffic } from '@/lib/fykos'

export interface LeadParaEntregar {
  tipo: NotificationType
  nome: string
  email?: string
  telefone?: string
  assunto?: string
  mensagem?: string
  paginaDeOrigem?: string
  metadata?: Record<string, unknown>
  /** Veículo de interesse, como o Fykos espera (marca e modelo separados). */
  marca?: string
  modelo?: string
  ano?: string
  km?: string
  valor?: string
  sessionId?: string
  traffic?: FykosTraffic
  /** Rótulo da origem que aparece no card do Fykos ("Google Ads", "Assistente de IA"...). */
  rotuloDeOrigem?: string
}

export interface ResultadoDaEntrega {
  entregue: boolean
  email: boolean
  avisa: boolean
  fykos: boolean
  erros: { email?: string; avisa?: string; fykos?: string }
}

export async function entregarLead(lead: LeadParaEntregar): Promise<ResultadoDaEntrega> {
  const notificacao = await sendNotification({
    type: lead.tipo,
    senderName: lead.nome,
    senderEmail: lead.email || '',
    senderPhone: lead.telefone,
    subject: lead.assunto,
    message: lead.mensagem,
    sourcePage: lead.paginaDeOrigem,
    metadata: lead.metadata && Object.keys(lead.metadata).length > 0 ? lead.metadata : undefined,
  })

  // Sem e-mail, nome nem telefone de quem pediu: o log do servidor é registro
  // técnico, e a política de privacidade diz que ele não guarda esses dados.
  logNotificationEvent(lead.tipo, notificacao.email.success || notificacao.avisa.success, {
    email: notificacao.email,
    avisa: notificacao.avisa,
    sourcePage: lead.paginaDeOrigem,
  })

  // Só vai ao Fykos com telefone: sem ele a loja não tem como iniciar o
  // atendimento. Falha do Fykos não bloqueia: e-mail e Avisa também contam.
  const temTelefone = Boolean(lead.telefone?.replace(/\D/g, ''))
  const fykos = temTelefone
    ? await sendFykosLead({
        name: lead.nome,
        email: lead.email,
        phone: lead.telefone!,
        message: lead.mensagem,
        brand: lead.marca,
        model: lead.modelo,
        year: lead.ano,
        mileage: lead.km,
        vehicleValue: lead.valor,
        sessionId: lead.sessionId,
        traffic: lead.traffic,
        leadSource: lead.rotuloDeOrigem,
      })
    : { success: false, error: 'sem telefone — não enviado ao Fykos' }

  return {
    entregue: notificacao.email.success || notificacao.avisa.success || fykos.success,
    email: notificacao.email.success,
    avisa: notificacao.avisa.success,
    fykos: fykos.success,
    erros: {
      email: notificacao.email.error,
      avisa: notificacao.avisa.error,
      fykos: fykos.error,
    },
  }
}
