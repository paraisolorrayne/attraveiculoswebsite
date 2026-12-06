import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Logos com width/height na proporção do arquivo (1080 × 287).
 *
 * O Lighthouse (o mesmo motor do PageSpeed) apontava "Displays images with
 * incorrect aspect ratio" no logo da abertura: os atributos diziam 140 × 40
 * (3,5) e o arquivo é 3,76. Escondida, a imagem é medida pelos atributos.
 */
const raiz = path.resolve(__dirname, '../../..')
const PROPORCAO = 1080 / 287

describe('logos da Attra', () => {
  it('todo <Image> do logo tem width/height na proporção do arquivo (até 2%)', () => {
    const arquivos = execFileSync('git', ['grep', '-l', '/images/logo-', '--', 'src'], { cwd: raiz, encoding: 'utf8' })
      .split('\n')
      .filter((f) => f.endsWith('.tsx'))
    const fora: string[] = []
    let vistos = 0
    for (const f of arquivos) {
      const fonte = readFileSync(path.join(raiz, f), 'utf8')
      for (const m of fonte.matchAll(/src="\/images\/logo-(?:white|black)\.png"[\s\S]*?\/>/g)) {
        const w = Number(m[0].match(/width=\{(\d+)\}/)?.[1])
        const h = Number(m[0].match(/height=\{(\d+)\}/)?.[1])
        if (!w || !h) continue
        vistos++
        if (Math.abs(w / h - PROPORCAO) / PROPORCAO > 0.02) fora.push(`${f}: ${w}×${h}`)
      }
    }
    expect(vistos).toBeGreaterThan(5)
    expect(fora).toEqual([])
  })

  // O logo do rodapé ia com o lazy padrão do next/image, e o Chrome avisava
  // "imagem lazy na primeira tela" em 160 páginas (auditoria de 05/12/2026).
  // Lazy não economiza nada aqui: é o mesmo arquivo que o cabeçalho já baixou.
  it('nenhum logo carrega com lazy', () => {
    const arquivos = execFileSync('git', ['grep', '-l', '/images/logo-', '--', 'src'], { cwd: raiz, encoding: 'utf8' })
      .split('\n')
      .filter((f) => f.endsWith('.tsx'))
    const lazy: string[] = []
    let vistos = 0
    for (const f of arquivos) {
      const fonte = readFileSync(path.join(raiz, f), 'utf8')
      for (const m of fonte.matchAll(/<Image\b(?:(?!\/>)[\s\S])*?src="\/images\/logo-(?:white|black)\.png"[\s\S]*?\/>/g)) {
        vistos++
        if (!/loading="eager"|\bpriority\b/.test(m[0])) lazy.push(`${f}: ${m[0].match(/logo-\w+/)?.[0]}`)
      }
    }
    expect(vistos).toBeGreaterThan(5)
    expect(lazy).toEqual([])
  })
})
