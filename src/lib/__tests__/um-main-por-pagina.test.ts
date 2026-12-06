import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Um <main> por página.
 *
 * O layout do site já põe o <main> (MainDaPagina). Em 05/12/2026, 25 arquivos
 * de página (ficha de veículo, /comprar, guias, notícias, blog) abriam outro
 * <main> dentro dele: o validador do W3C acusa "A document must not include
 * more than one visible main element", e o leitor de tela anuncia duas áreas
 * principais.
 */
const raiz = path.resolve(__dirname, '../../..')
const PAGINAS = path.join(raiz, 'src/app/(main)')

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const p = path.join(dir, nome)
    if (statSync(p).isDirectory()) return arquivos(p)
    return /\.tsx$/.test(nome) ? [p] : []
  })
}

describe('um <main> por página', () => {
  it('o layout das páginas põe o <main>', () => {
    expect(readFileSync(path.join(raiz, 'src/components/layout/main-da-pagina.tsx'), 'utf8')).toMatch(/<main\b/)
    expect(readFileSync(path.join(PAGINAS, 'layout.tsx'), 'utf8')).toMatch(/<MainDaPagina>/)
  })

  it('nenhuma página dentro dele abre outro <main>', () => {
    const comMain = arquivos(PAGINAS)
      .filter((f) => !f.endsWith(`${path.sep}layout.tsx`))
      .filter((f) => /<main\b/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(raiz, f))
    expect(comMain).toEqual([])
  })
})
