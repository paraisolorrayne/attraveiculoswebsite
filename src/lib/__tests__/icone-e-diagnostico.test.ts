import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const raiz = path.resolve(__dirname, '../../..')

describe('ícone do iPhone', () => {
  // O Safari do iPhone pede /apple-touch-icon-precomposed.png por conta própria,
  // mesmo com o ícone declarado no <head>: 153 pedidos com 404 em 7 dias
  // (diagnóstico de 05/12/2026).
  it('/apple-touch-icon-precomposed.png existe e é o mesmo ícone', () => {
    const precomposto = readFileSync(path.join(raiz, 'public/apple-touch-icon-precomposed.png'))
    expect(precomposto.equals(readFileSync(path.join(raiz, 'public/apple-touch-icon.png')))).toBe(true)
  })
})

describe('diagnóstico do servidor', () => {
  // A seção 9 saiu vazia em 05/12/2026: o `grep -r` não segue os links que o
  // sites-enabled tem no lugar dos arquivos. O `nginx -T` mostra a
  // configuração que o nginx está usando, com tudo que ela inclui.
  it('a seção 9 lê a configuração com nginx -T', () => {
    const script = readFileSync(path.join(raiz, 'scripts/diagnostico/erros-do-servidor.sh'), 'utf8')
    const secao9 = script.slice(script.indexOf('== 9.'), script.indexOf('== 10.'))
    expect(secao9).toMatch(/nginx -T/)
    expect(secao9).not.toMatch(/grep -r[a-zA-Z]* [^|]*sites-enabled/)
  })
})
