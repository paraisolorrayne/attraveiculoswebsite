import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Pelo ssh sem terminal, o node e o pm2 do nvm não estão no PATH da VPS.
 *
 * O deploy-vps.sh põe o caminho logo no começo. O trocar-senha-banco.sh não
 * punha: em 05/12/2026 a troca parou no restart com "pm2: command not found",
 * com a senha nova já no banco e no .env e o site ainda com a antiga.
 *
 * Regra: todo script que chama o pm2 põe antes o mesmo caminho do
 * deploy-vps.sh, no próprio script ou no comando que manda pelo ssh.
 */
const raiz = path.resolve(__dirname, '../../..')

function scripts(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const p = path.join(dir, nome)
    if (statSync(p).isDirectory()) return nome === 'node_modules' ? [] : scripts(p)
    return nome.endsWith('.sh') ? [p] : []
  })
}

const chamaPm2 = (linha: string) => !linha.trim().startsWith('#') && /(^|[^a-z_./-])pm2 /.test(linha)
// Linha que manda o comando pelo ssh (script que roda no Mac).
const peloSsh = (linha: string) => /SSH\[@\]|(^|[\s"'(])ssh\s/.test(linha)

const caminho = readFileSync(path.join(raiz, 'deploy/deploy-vps.sh'), 'utf8').match(
  /^export PATH="(\/root\/\.nvm\/versions\/node\/[^/"]+\/bin):\$PATH"$/m,
)?.[1]

const comPm2 = [...scripts(path.join(raiz, 'deploy')), ...scripts(path.join(raiz, 'scripts'))].filter((f) =>
  readFileSync(f, 'utf8').split('\n').some(chamaPm2),
)

describe('pm2 pelo ssh', () => {
  it('o deploy-vps.sh põe o node do nvm no PATH', () => {
    expect(caminho).toBeTruthy()
  })

  it('a varredura acha os scripts que chamam o pm2', () => {
    expect(comPm2.map((f) => path.relative(raiz, f))).toEqual(
      expect.arrayContaining([
        'deploy/deploy-vps.sh',
        'deploy/trocar-senha-banco.sh',
        'deploy/subir-atribuicao.sh',
        'scripts/diagnostico/erros-do-servidor.sh',
      ]),
    )
  })

  it.each(comPm2.map((f) => [path.relative(raiz, f), f]))('%s põe o pm2 do nvm no PATH antes de chamá-lo', (_nome, arquivo) => {
    const linhas = readFileSync(arquivo, 'utf8').split('\n').map((l, i) => ({ l, i }))
    const noMac = linhas.some(({ l }) => chamaPm2(l) && peloSsh(l))
    const noComeco = linhas.findIndex(({ l }) => l.trim() === `export PATH="${caminho}:$PATH"`)
    const semCaminho = linhas
      .filter(({ l, i }) =>
        noMac
          ? // Roda no Mac: o PATH do Mac não vai pelo ssh; vai dentro do comando.
            chamaPm2(l) && peloSsh(l) && !l.includes(`${caminho}:`)
          : // Roda na VPS: o export vem antes do primeiro pm2.
            chamaPm2(l) && !(noComeco !== -1 && noComeco < i),
      )
      .map(({ l, i }) => `${i + 1}: ${l.trim()}`)
    expect(semCaminho).toEqual([])
  })
})
