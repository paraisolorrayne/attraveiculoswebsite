/**
 * Senha errada por e-mail no login do admin, em memória do processo.
 *
 * Só a senha errada conta e o login certo zera: contar toda tentativa deixava
 * qualquer um travar o painel de um admin sabendo o e-mail dele (revisão de
 * 04/12/2026). 20 erros em 15 minutos ainda barram quem tenta adivinhar a
 * senha trocando de IP (o limite por IP fica em /api/admin/login).
 */

const LIMITE = 20
const JANELA_MS = 15 * 60 * 1000
const MAXIMO_DE_EMAILS = 5000

const falhas = new Map<string, { n: number; ate: number }>()

export function emailBloqueado(email: string, agora = Date.now()): boolean {
  const f = falhas.get(email)
  return !!f && agora <= f.ate && f.n >= LIMITE
}

export function registrarFalha(email: string, agora = Date.now()): void {
  const f = falhas.get(email)
  if (f && agora <= f.ate) {
    f.n++
    return
  }
  // Quem manda milhares de e-mails diferentes não pode encher a memória.
  if (falhas.size >= MAXIMO_DE_EMAILS) {
    for (const [chave, valor] of falhas) if (agora > valor.ate) falhas.delete(chave)
    if (falhas.size >= MAXIMO_DE_EMAILS) falhas.delete(falhas.keys().next().value as string)
  }
  falhas.set(email, { n: 1, ate: agora + JANELA_MS })
}

export function limparFalhas(email: string): void {
  falhas.delete(email)
}
