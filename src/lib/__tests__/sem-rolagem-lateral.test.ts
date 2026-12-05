import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Palavra ou endereço comprido não alarga a página no celular.
 *
 * Em 04/12/2026 dois posts tinham um endereço do site escrito no texto (uma
 * resposta de FAQ e um resumo) e a página ficava com 408 e 453 px numa tela de
 * 390 px: rolagem para o lado. Com overflow-wrap no body, o que não cabe quebra
 * a linha em vez de empurrar a página.
 */
describe('CSS global', () => {
  it('o body quebra palavra que não cabe na linha', () => {
    const css = readFileSync(path.resolve(__dirname, '../../app/globals.css'), 'utf8')
    const body = css.match(/^body\s*\{([\s\S]*?)^\}/m)?.[1] ?? ''
    expect(body).toMatch(/overflow-wrap:\s*break-word/)
  })
})
