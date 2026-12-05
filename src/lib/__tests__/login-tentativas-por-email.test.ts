import { describe, expect, it } from 'vitest'
import { emailBloqueado, limparFalhas, registrarFalha } from '../auth/tentativas-por-email'

/**
 * Limite de senha errada por e-mail no login do admin.
 *
 * A 1ª versão contava toda tentativa, certa ou errada, antes de conferir a
 * senha: quem soubesse o e-mail de um admin travava o painel dele mandando 10
 * tentativas a cada 15 minutos (revisão de 04/12/2026). Agora só a senha
 * errada conta, o login certo zera, e consultar não conta.
 */
describe('tentativas por e-mail', () => {
  it('bloqueia depois de 20 senhas erradas em 15 minutos', () => {
    const email = `a-${Math.random()}@exemplo.com`
    for (let i = 0; i < 19; i++) registrarFalha(email, 1000)
    expect(emailBloqueado(email, 1000)).toBe(false)
    registrarFalha(email, 1000)
    expect(emailBloqueado(email, 1000)).toBe(true)
  })

  it('consultar não conta como tentativa', () => {
    const email = `b-${Math.random()}@exemplo.com`
    for (let i = 0; i < 100; i++) expect(emailBloqueado(email, 1000)).toBe(false)
  })

  it('o login certo zera as falhas', () => {
    const email = `c-${Math.random()}@exemplo.com`
    for (let i = 0; i < 20; i++) registrarFalha(email, 1000)
    limparFalhas(email)
    expect(emailBloqueado(email, 1000)).toBe(false)
  })

  it('a janela de 15 minutos passa e libera', () => {
    const email = `d-${Math.random()}@exemplo.com`
    for (let i = 0; i < 20; i++) registrarFalha(email, 1000)
    expect(emailBloqueado(email, 1000 + 15 * 60 * 1000 + 1)).toBe(false)
  })
})
