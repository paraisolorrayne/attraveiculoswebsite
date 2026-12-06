import { describe, expect, it } from 'vitest'
import { importedBlogPosts } from '../imported-blog-posts'
import { processInstagramEmbeds } from '../instagram-processor'

/**
 * O corpo dos posts importados do WordPress vai para a página por
 * dangerouslySetInnerHTML, e HTML quebrado ali vaza para fora do bloco. Na
 * auditoria de 05/12/2026, dois posts davam o erro #418 do React (a página
 * montada no navegador não batia com a do servidor):
 *  - um </main> solto fechava o <main> da própria página;
 *  - um post cortado no meio de um atributo engolia o resto da página.
 * Outros seis tinham um <main> dentro do <main> da página, e três, o embed do
 * Instagram sem fechar.
 */

// Tags que, abertas ou fechadas fora de lugar, mudam o que fica em volta do bloco.
const VIGIADAS = new Set(['a', 'blockquote', 'div', 'section', 'article', 'table', 'ul', 'ol', 'figure', 'svg', 'g', 'span', 'strong', 'em', 'b', 'i'])
const DA_PAGINA = new Set(['main', 'html', 'body', 'head'])

function problemas(html: string): string[] {
  const achados: string[] = []
  if (html.lastIndexOf('<') > html.lastIndexOf('>')) achados.push('cortado no meio de uma tag')
  const pilha: string[] = []
  for (const [, fecha, bruto, auto] of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g)) {
    const nome = bruto.toLowerCase()
    if (DA_PAGINA.has(nome)) {
      achados.push(`<${fecha}${nome}> no corpo`)
      continue
    }
    if (!VIGIADAS.has(nome) || auto) continue
    if (!fecha) {
      if (nome === 'a' && pilha.includes('a')) achados.push('<a> dentro de <a>')
      pilha.push(nome)
      continue
    }
    const i = pilha.lastIndexOf(nome)
    if (i === -1) {
      achados.push(`</${nome}> sem abrir`)
      continue
    }
    for (const aberta of pilha.splice(i).slice(1)) achados.push(`<${aberta}> sem fechar`)
  }
  for (const aberta of pilha) achados.push(`<${aberta}> sem fechar`)
  return [...new Set(achados)]
}

describe('o verificador', () => {
  it('acha o que quebrou a página em 05/12/2026', () => {
    expect(problemas('<p>texto</p></main>')).toContain('</main> no corpo')
    expect(problemas('<main><p>texto</p>')).toContain('<main> no corpo')
    expect(problemas('<blockquote><a href="#">x</a>')).toContain('<blockquote> sem fechar')
    expect(problemas('<a href="#">x <a href="#">y</a></a>')).toContain('<a> dentro de <a>')
    expect(problemas('<p>x</p><div style="width: 0;')).toContain('cortado no meio de uma tag')
    expect(problemas('<p>certo <a href="#">link</a></p><img src="a.jpg" /><br>')).toEqual([])
  })
})

describe('HTML dos posts importados', () => {
  it.each(importedBlogPosts.map((p) => [p.slug, p.content ?? '']))('%s', (_slug, corpo) => {
    expect(problemas(corpo)).toEqual([])
  })

  it('os embeds do Instagram que estavam cortados viram o componente do Instagram', () => {
    const corpo = (inicio: string) => importedBlogPosts.find((p) => p.slug.startsWith(inicio))?.content ?? ''
    expect(processInstagramEmbeds(corpo('lamborghini-huracan-tecnica'))).toContain('INSTAGRAM_EMBED:https://www.instagram.com/p/DH9cgouJydo')
    expect(processInstagramEmbeds(corpo('mercedes-benz-e-300-exclusive'))).toContain('INSTAGRAM_EMBED:https://www.instagram.com/p/DCjkmwFJNCG')
    expect(processInstagramEmbeds(corpo('aston-martin-vantage-o-apice'))).toContain('INSTAGRAM_EMBED:https://www.instagram.com/p/DCCzHlipSGU')
  })
})
