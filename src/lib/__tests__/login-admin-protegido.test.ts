import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { ehLoginPorFora } from '../auth/login-por-fora'
import { checkRateLimit, getClientIP } from '../rate-limit'

/**
 * Login do admin (inspeção de segurança de 29/11/2026).
 *
 * - O limite de 5 tentativas a cada 15 min só existia em /api/admin/login. A
 *   rota pública do Auth.js (/api/auth/callback/credentials, listada em
 *   /api/auth/providers) rodava a mesma checagem de senha sem limite nenhum.
 * - O IP do limite era o 1º valor do X-Forwarded-For, que quem ataca escreve
 *   como quiser: bastava trocar o valor a cada tentativa.
 */

const raiz = path.resolve(__dirname, '../../..')

describe('rota pública de login do Auth.js', () => {
  it.each([
    'https://attraveiculos.com.br/api/auth/callback/credentials',
    'https://attraveiculos.com.br/api/auth/signin/credentials',
    'http://localhost:3000/api/auth/callback/credentials?x=1',
  ])('%s é login por fora', (url) => {
    expect(ehLoginPorFora(url)).toBe(true)
  })

  it.each([
    'https://attraveiculos.com.br/api/auth/signout',
    'https://attraveiculos.com.br/api/auth/session',
    'https://attraveiculos.com.br/api/auth/csrf',
  ])('%s continua aberta', (url) => {
    expect(ehLoginPorFora(url)).toBe(false)
  })

  it('a rota do Auth.js recusa o login por fora antes de chegar à senha', () => {
    const rota = readFileSync(path.join(raiz, 'src/app/api/auth/[...nextauth]/route.ts'), 'utf8')
    expect(rota).toMatch(/ehLoginPorFora\(/)
  })

  it('a checagem de senha tem limite de senha errada por e-mail, valha a rota que for', () => {
    const auth = readFileSync(path.join(raiz, 'src/auth.ts'), 'utf8')
    expect(auth).toMatch(/emailBloqueado\(email\)/)
    expect(auth).toMatch(/registrarFalha\(email\)/)
    expect(auth).toMatch(/limparFalhas\(email\)/)
  })
})

describe('IP de quem pede', () => {
  const pedido = (cabecalhos: Record<string, string>) => new Request('https://attraveiculos.com.br/api/admin/login', { headers: cabecalhos })

  it('usa o X-Real-IP que o nginx escreve', () => {
    expect(getClientIP(pedido({ 'x-real-ip': '203.0.113.7', 'x-forwarded-for': '1.2.3.4, 203.0.113.7' }))).toBe('203.0.113.7')
  })

  it('X-Real-IP mandado pelo cliente não vale mais que o X-Forwarded-For que o nginx acrescenta', () => {
    // Se o nginx não reescrever o X-Real-IP, ele chega como o cliente mandou
    // (revisão de 04/12/2026). O último valor do X-Forwarded-For é o do nginx.
    expect(getClientIP(pedido({ 'x-real-ip': '9.9.9.9', 'x-forwarded-for': '203.0.113.9' }))).toBe('203.0.113.9')
  })

  it('sem X-Forwarded-For, usa o X-Real-IP', () => {
    expect(getClientIP(pedido({ 'x-real-ip': '203.0.113.7' }))).toBe('203.0.113.7')
  })

  it('sem X-Real-IP, usa o último valor do X-Forwarded-For (o que o nginx acrescenta), não o primeiro', () => {
    expect(getClientIP(pedido({ 'x-forwarded-for': '1.2.3.4, 203.0.113.7' }))).toBe('203.0.113.7')
  })

  it('nenhuma rota lê o X-Forwarded-For por conta própria: todas usam getClientIP', async () => {
    const { execFileSync } = await import('node:child_process')
    let saida = ''
    try {
      saida = execFileSync('git', ['grep', '-l', '-i', 'x-forwarded-for', '--', 'src/app'], { cwd: raiz, encoding: 'utf8' })
    } catch (e) {
      // git grep sai com 1 quando não acha nada.
      if ((e as { status?: number }).status !== 1) throw e
    }
    expect(saida.split('\n').filter(Boolean)).toEqual([])
  })

  it('trocar o X-Forwarded-For a cada tentativa não zera o limite', () => {
    const prefixo = `teste-${Date.now()}`
    const config = { limit: 3, windowMs: 60_000, prefix: prefixo }
    const resultados = ['9.9.9.1', '9.9.9.2', '9.9.9.3', '9.9.9.4'].map((falso) =>
      checkRateLimit(getClientIP(pedido({ 'x-forwarded-for': `${falso}, 203.0.113.9`, 'x-real-ip': '203.0.113.9' })), config),
    )
    expect(resultados.map((r) => r.success)).toEqual([true, true, true, false])
  })
})
