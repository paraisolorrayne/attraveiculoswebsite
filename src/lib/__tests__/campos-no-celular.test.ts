import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Campos do site no celular (melhorias de 27/11/2026).
 *
 * - O iPhone dá zoom na página quando o campo tocado tem fonte menor que 16 px.
 *   A busca do estoque tinha 14 px (`text-sm`).
 * - Campo de telefone/WhatsApp precisa de `type="tel"` para abrir o teclado de
 *   números. Todos eram campo de texto e abriam o teclado de letras.
 *
 * O admin fica de fora: lá a fonte base é maior (112,5%) e o uso é no computador.
 */

const SRC = path.resolve(__dirname, '../..')
const FORA = [
  path.join(SRC, 'app', 'admin'),
  path.join(SRC, 'app', 'api'),
  path.join(SRC, 'components', 'admin'),
]

function arquivosDoSite(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = path.join(pasta, nome)
    if (statSync(caminho).isDirectory()) {
      return nome === '__tests__' || FORA.includes(caminho) ? [] : arquivosDoSite(caminho)
    }
    return /\.tsx$/.test(nome) ? [caminho] : []
  })
}

/**
 * As tags de abertura dos campos (`<input`, `<Input`, `<select`, `<textarea`...),
 * inteiras: anda até o `>` que fecha a tag, pulando o que está entre chaves e
 * entre aspas (o `>` de um `=>` dentro de `onChange={...}` não fecha nada).
 */
function tagsDeCampo(codigo: string): string[] {
  const tags: string[] = []
  for (const achado of codigo.matchAll(/<(input|Input|select|Select|textarea|Textarea)\b/g)) {
    let i = achado.index! + achado[0].length
    let chaves = 0
    let aspas: string | null = null
    for (; i < codigo.length; i++) {
      const c = codigo[i]
      if (aspas) {
        if (c === aspas && codigo[i - 1] !== '\\') aspas = null
        continue
      }
      if (c === '"' || c === "'" || c === '`') aspas = c
      else if (c === '{') chaves++
      else if (c === '}') chaves--
      else if (c === '>' && chaves === 0) break
    }
    tags.push(codigo.slice(achado.index!, i + 1))
  }
  return tags
}

const CAMPOS = arquivosDoSite(SRC).flatMap((arquivo) =>
  tagsDeCampo(readFileSync(arquivo, 'utf8')).map((tag) => ({
    arquivo: path.relative(SRC, arquivo),
    tag,
  })),
)

/** Fonte menor que 16 px sem prefixo de tela (`sm:text-sm` vale só do tablet para cima). */
const FONTE_PEQUENA = /(?<![\w:-])(text-xs|text-sm|text-\[(?:\d|1[0-5])(?:\.\d+)?px\])(?![\w-])/

/** Campo de telefone: o registro do formulário ou o id/nome dizem que é. */
const E_TELEFONE = /register\(\s*['"](phone|telefone|whatsapp|celular)['"]|(id|name)="[^"]*(telefone|whatsapp|celular|phone)[^"]*"/i

describe('campos do site no celular', () => {
  it('nenhum campo abre com fonte menor que 16 px (o iPhone daria zoom)', () => {
    const pequenos = CAMPOS.filter(({ tag }) => FONTE_PEQUENA.test(tag)).map(
      ({ arquivo, tag }) => `${arquivo}: ${tag.replace(/\s+/g, ' ').slice(0, 120)}`,
    )
    expect(pequenos).toEqual([])
  })

  it('todo campo de telefone/WhatsApp abre o teclado de números', () => {
    const telefones = CAMPOS.filter(({ tag }) => E_TELEFONE.test(tag))
    const semTeclado = telefones
      .filter(({ tag }) => !/type="tel"/.test(tag) || !/autoComplete="tel"/.test(tag))
      .map(({ arquivo, tag }) => `${arquivo}: ${tag.replace(/\s+/g, ' ').slice(0, 120)}`)
    expect(semTeclado).toEqual([])
  })

  it('a varredura enxerga os campos que importam', () => {
    // Sem isto, um caminho errado deixaria os testes acima passando à toa.
    const arquivos = new Set(CAMPOS.map(({ arquivo }) => arquivo))
    expect([...arquivos]).toEqual(
      expect.arrayContaining([
        path.join('components', 'vehicles', 'vehicle-search-bar.tsx'),
        path.join('components', 'forms', 'contact-form.tsx'),
        path.join('components', 'home', 'lead-capture-section.tsx'),
      ]),
    )
    expect(CAMPOS.filter(({ tag }) => E_TELEFONE.test(tag)).length).toBeGreaterThanOrEqual(6)
  })
})
