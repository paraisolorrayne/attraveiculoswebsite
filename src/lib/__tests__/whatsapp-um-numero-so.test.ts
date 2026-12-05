import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { WHATSAPP_NUMBER } from '../constants'

/**
 * Um WhatsApp só nas páginas públicas.
 *
 * A auditoria de 04/12/2026 achou três números nos links do site: o oficial
 * (WHATSAPP_NUMBER, 4.810 links), um celular fixo no modelo dos posts do blog
 * desde 04/01/2026 (324 links) e um fixo no "Agendar atendimento exclusivo"
 * de /veiculos e da home. Quem clicava nesses dois caía fora do número que o
 * atendimento acompanha, e a mensagem saía sem o código de origem.
 */

const raiz = path.resolve(__dirname, '../../..')

describe('WhatsApp nas páginas públicas', () => {
  it('nenhum número escrito à mão fora do WHATSAPP_NUMBER', () => {
    const arquivos = execFileSync('git', ['ls-files', 'src'], { cwd: raiz, encoding: 'utf8' })
      .split('\n')
      .filter((f) => /\.(?:ts|tsx)$/.test(f) && !f.includes('__tests__') && !f.startsWith('src/app/admin') && !f.startsWith('src/components/admin'))
    const outros: string[] = []
    for (const f of arquivos) {
      const texto = readFileSync(path.join(raiz, f), 'utf8')
      for (const m of texto.matchAll(/(?:wa\.me\/|phone=|whatsappNumber\s*=\s*['"])(\d{10,})/g)) {
        if (m[1] !== WHATSAPP_NUMBER) outros.push(`${f}: ${m[1]}`)
      }
    }
    expect(outros).toEqual([])
  })
})
