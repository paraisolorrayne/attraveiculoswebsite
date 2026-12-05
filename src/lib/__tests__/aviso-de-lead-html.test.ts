import { describe, expect, it } from 'vitest'
import { generateEmailTemplate } from '../notifications'

/**
 * E-mail de lead com o que a pessoa digitou.
 *
 * O HTML do aviso entrava com nome, e-mail, telefone, mensagem e campos extras
 * crus (achado na inspeção de segurança de 29/11/2026). Quem preenchesse o
 * formulário com HTML mandava esse HTML para a caixa da loja: um link falso
 * "clique aqui para ver o lead", uma imagem de rastreio, um formulário.
 */
describe('HTML do aviso de lead', () => {
  const base = {
    type: 'contact_form' as const,
    senderName: 'Visitante de Teste',
    senderEmail: 'visitante@exemplo.com',
  }

  it('escapa o nome', () => {
    const html = generateEmailTemplate({ ...base, senderName: '<img src=x onerror=alert(1)>' })
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })

  it('escapa e-mail e telefone também dentro do link', () => {
    const html = generateEmailTemplate({
      ...base,
      senderEmail: 'a@b.com"><script>alert(1)</script>',
      senderPhone: '"><a href="https://golpe.exemplo">',
    })
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('href="https://golpe.exemplo"')
    expect(html).toContain('mailto:a@b.com&quot;&gt;&lt;script&gt;')
  })

  it('escapa a mensagem e mantém as quebras de linha', () => {
    const html = generateEmailTemplate({ ...base, message: 'Linha 1\n<b>Linha 2</b>' })
    expect(html).toContain('Linha 1<br>&lt;b&gt;Linha 2&lt;/b&gt;')
  })

  it('escapa assunto, origem e campos extras', () => {
    const html = generateEmailTemplate({
      ...base,
      subject: '<u>assunto</u>',
      sourcePage: '/contato"><img src=x>',
      metadata: { details: '<a href="https://golpe.exemplo">ver lead</a>', '<i>chave</i>': 'valor' },
    })
    expect(html).not.toMatch(/<u>|<img src=x>|<a href="https:\/\/golpe|<i>chave/)
    expect(html).toContain('&lt;u&gt;assunto&lt;/u&gt;')
    expect(html).toContain('&lt;a href=&quot;https://golpe.exemplo&quot;&gt;ver lead&lt;/a&gt;')
  })
})
