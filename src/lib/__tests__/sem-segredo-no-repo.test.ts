import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Segredos no repositório público.
 *
 * A inspeção de 29/11/2026 achou no GitHub a senha do banco do site (valor
 * padrão em deploy/setup-env-nginx.sh, EM USO na VPS) e um CRON_SECRET antigo
 * em duas migrations. Repositório público é lido por robô que coleta segredo.
 * Senha e chave ficam só no .env.production da VPS.
 */

const raiz = path.resolve(__dirname, '../../..')
const arquivos = execFileSync('git', ['ls-files'], { cwd: raiz, encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && /\.(?:sh|sql|ts|tsx|js|mjs|cjs|json|ya?ml|env\w*|md|txt|conf)$/.test(f))
  .filter((f) => !f.includes('__tests__') && !f.startsWith('node_modules/') && f !== 'package-lock.json')

// Valores de exemplo que não são segredo.
const EXEMPLO = /^(?:<[^>]+>|\$\{?\w+\}?|senha|password|SENHA|PASSWORD|sua[_-]?senha|xxx+|\*+|\.\.\.)$/i

describe('repositório sem segredo', () => {
  it('nenhuma URL de banco com senha de verdade', () => {
    const achados: string[] = []
    for (const f of arquivos) {
      const texto = readFileSync(path.join(raiz, f), 'utf8')
      for (const m of texto.matchAll(/postgres(?:ql)?:\/\/([^:@\s/'"]+):([^@\s'"]+)@/g)) {
        if (!EXEMPLO.test(m[2])) achados.push(`${f}: usuário ${m[1]}`)
      }
    }
    expect(achados).toEqual([])
  })

  it('nenhum Bearer com chave hexadecimal longa', () => {
    const achados: string[] = []
    for (const f of arquivos) {
      const texto = readFileSync(path.join(raiz, f), 'utf8')
      if (/Bearer\s+[0-9a-f]{32,}/i.test(texto)) achados.push(f)
    }
    expect(achados).toEqual([])
  })
})
