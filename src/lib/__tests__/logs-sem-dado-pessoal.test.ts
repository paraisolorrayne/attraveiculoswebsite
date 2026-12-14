import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * O log do servidor (pm2) é registro técnico. A política de privacidade diz
 * que esses registros não guardam nome nem telefone, e até 11/12/2026 a
 * entrega de lead escrevia o e-mail de quem pediu em todo lead (e nome e
 * telefone quando o Fykos estava sem endpoint).
 */
const NOME = 'Fulana de Teste'
const EMAIL = 'fulana@exemplo.com'
const TELEFONE = '(34) 98888-7777'

vi.mock('@/lib/notifications', async importOriginal => {
  const real = await importOriginal<typeof import('@/lib/notifications')>()
  return {
    ...real,
    sendNotification: vi.fn(async () => ({ email: { success: true }, avisa: { success: true } })),
  }
})

afterEach(() => vi.restoreAllMocks())

/** Tudo o que foi escrito em console.* durante a chamada, num texto só. */
function capturarLogs() {
  const linhas: string[] = []
  for (const nivel of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, nivel).mockImplementation((...args: unknown[]) => {
      linhas.push(args.map(a => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '))
    })
  }
  return () => linhas.join('\n')
}

describe('logs da entrega de lead', () => {
  it.each([
    ['sem endpoint do Fykos', ''],
    ['com o Fykos configurado', 'https://fykos.exemplo/webhooks/webmotors'],
  ])('não escrevem nome, e-mail nem telefone de quem pediu (%s)', async (_caso, url) => {
    vi.stubEnv('FYKOS_WEBHOOK_URL', url)
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))
    vi.resetModules()
    const { entregarLead } = await import('@/lib/entrega-de-lead')
    const logs = capturarLogs()

    await entregarLead({ tipo: 'contact_form', nome: NOME, email: EMAIL, telefone: TELEFONE, assunto: 'a', mensagem: 'm', paginaDeOrigem: 'mcp' })

    const texto = logs()
    expect(texto).toContain('mcp')
    for (const dado of [NOME, EMAIL, TELEFONE, '98888']) expect(texto).not.toContain(dado)
    vi.unstubAllEnvs()
  })
})
