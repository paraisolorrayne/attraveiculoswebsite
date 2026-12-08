import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TEXTO_ASSISTENTES_DE_IA, TITULO_ASSISTENTES_DE_IA } from '@/lib/politica-assistentes-ia'

const ler = (arquivo: string) => readFileSync(join(process.cwd(), arquivo), 'utf8')

describe('política de privacidade: assistentes de IA', () => {
  it('texto exatamente como a Attra aprovou (08/12/2026)', () => {
    expect(TITULO_ASSISTENTES_DE_IA).toBe('Assistentes de IA (ChatGPT, Meta AI e outros)')
    expect(TEXTO_ASSISTENTES_DE_IA).toBe(
      'Você pode consultar o estoque da Attra por um assistente de IA sem informar nenhum dado pessoal. Quando você pede, pelo assistente, que a Attra entre em contato, agende uma videochamada ou visita, ou cancele um agendamento, recebemos o seu nome, o seu WhatsApp, o seu e-mail (se você informar), o que você procura, a data e a modalidade desejadas e a sua cidade (se você informar). Usamos esses dados só para atender o pedido, e eles chegam à nossa equipe de vendas pelo e-mail, pelo WhatsApp da loja e pelo nosso sistema de atendimento. Os registros técnicos das chamadas, sem nome nem telefone, ficam 180 dias. Os dados do pedido ficam 12 meses. Para corrigir ou apagar os seus dados, fale com faleconosco@attraveiculos.com.br ou pelo WhatsApp (34) 99944-4747.',
    )
    expect(TEXTO_ASSISTENTES_DE_IA).not.toMatch(/—| – /)
  })

  it('a página mostra a seção com título próprio e a data de dezembro', () => {
    const pagina = ler('src/app/(main)/politica-privacidade/page.tsx')
    expect(pagina).toContain('title: `4. ${TITULO_ASSISTENTES_DE_IA}`')
    expect(pagina).toContain('content: TEXTO_ASSISTENTES_DE_IA')
    expect(pagina).toContain('**Última atualização**: Dezembro de 2026')
    // Um só e-mail de contato na página: o da seção nova.
    expect(pagina).not.toContain('contato@attraveiculos.com.br')
  })

  it('os 180 dias batem com o que o servidor MCP guarda e apaga', () => {
    // O log não tem nome, telefone nem argumentos.
    const tabela = ler('supabase/migrations/20261204_mcp_requests.sql').replace(/--.*$/gm, '')
    const colunas = [...tabela.matchAll(/^\s+(\w+)\s+(?:bigserial|timestamptz|text|integer|boolean)/gm)].map(m => m[1])
    expect(colunas.sort()).toEqual(['cliente', 'criado_em', 'duracao_ms', 'erro', 'ferramenta', 'id', 'metodo', 'resultados', 'sucesso'])
    // E é apagado depois de 180 dias, pelo cron diário.
    expect(ler('src/app/api/cron/cleanup-tracking/route.ts')).toContain("DELETE FROM mcp_requests WHERE criado_em < now() - interval '180 days'")
    expect(ler('src/lib/mcp/documentacao.ts')).toContain('por 180 dias')
  })
})
