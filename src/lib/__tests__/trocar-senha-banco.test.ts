import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

/**
 * deploy/trocar-senha-banco.sh com comandos falsos (sudo/psql/pm2/curl).
 *
 * O script troca a senha do Postgres do site e o .env. O que não pode
 * acontecer: o banco ficar com uma senha e o .env com outra (site fora). A
 * revisão de 04/12/2026 achou que a volta automática usava a senha antiga como
 * vinha na URL (%40 em vez de @) e sem escapar aspas no SQL.
 */

const raiz = path.resolve(__dirname, '../../..')
let pasta: string
let log: string

// Senha de ficção com caractere codificado (%40 = @) e aspas.
const URL_ANTIGA = "postgresql://attra:senha%40Velha'Ficticia@localhost:5432/attra"

function preparar(psqlConecta: boolean, ambiente: Record<string, string | undefined> = {}) {
  pasta = mkdtempSync(path.join(tmpdir(), 'troca-senha-'))
  log = path.join(pasta, 'log.txt')
  const app = path.join(pasta, 'app')
  mkdirSync(path.join(app, '.next/standalone'), { recursive: true })
  const env = `AUTH_SECRET=abc\nDATABASE_URL=${URL_ANTIGA}\nOUTRA=1\n`
  writeFileSync(path.join(app, '.env.production'), env)
  writeFileSync(path.join(app, '.next/standalone/.env.production'), env)
  const bin = path.join(pasta, 'bin')
  mkdirSync(bin)
  const shims: Record<string, string> = {
    sudo: '#!/bin/bash\nshift 2; echo "SQL:" >> "$LOG"; cat >> "$LOG"\n',
    psql: `#!/bin/bash\necho "psql $*" >> "$LOG"; echo ${psqlConecta ? 1 : 0}\n`,
    pm2: '#!/bin/bash\necho "pm2 $* | ${DATABASE_URL##*\\?}" >> "$LOG"\n',
    curl: '#!/bin/bash\necho 200\n',
    sleep: '#!/bin/bash\ntrue\n',
  }
  for (const [nome, corpo] of Object.entries(shims)) {
    writeFileSync(path.join(bin, nome), corpo)
    chmodSync(path.join(bin, nome), 0o755)
  }
  return spawnSync('bash', [path.join(raiz, 'deploy/trocar-senha-banco.sh')], {
    env: { ...process.env, APP_DIR: app, LOG: log, PATH: `${bin}:${process.env.PATH}`, ...ambiente },
    encoding: 'utf8',
  })
}

beforeEach(() => {
  pasta = ''
})
afterEach(() => {
  if (pasta) rmSync(pasta, { recursive: true, force: true })
})

describe('trocar-senha-banco.sh', () => {
  it('troca a senha, os dois .env e reinicia com o banco do [::1]', () => {
    const r = preparar(true)
    expect(r.status, r.stderr).toBe(0)
    const env = readFileSync(path.join(pasta, 'app/.env.production'), 'utf8')
    const copia = readFileSync(path.join(pasta, 'app/.next/standalone/.env.production'), 'utf8')
    const nova = env.match(/attra:([0-9a-f]{48})@/)?.[1]
    expect(nova).toBeTruthy()
    expect(copia).toContain(`attra:${nova}@`)
    const registro = readFileSync(log, 'utf8')
    expect(registro).toContain(`PASSWORD '${nova}'`)
    expect(registro).toMatch(/pm2 restart attra --update-env \| host=::1/)
    // A senha nova nunca aparece na saída.
    expect(r.stdout + r.stderr).not.toContain(nova!)
  })

  it('não enche a saída de aviso de idioma do perl (o Mac manda LC_CTYPE=UTF-8 pelo ssh)', () => {
    // Em 05/12/2026 saíram cinco blocos "perl: warning: Setting locale failed".
    // Um idioma que não existe em sistema nenhum faz o mesmo aqui e no CI.
    const r = preparar(true, { LC_ALL: undefined, LC_CTYPE: 'xx_XX.UTF-8' })
    expect(r.status, r.stderr).toBe(0)
    expect(r.stderr).not.toMatch(/locale/i)
  })

  it('se a senha nova não conecta, volta a antiga (decodificada e escapada) e não mexe no .env', () => {
    const r = preparar(false)
    expect(r.status).not.toBe(0)
    const registro = readFileSync(log, 'utf8')
    expect(registro).toContain(`ALTER ROLE "attra" WITH PASSWORD 'senha@Velha''Ficticia';`)
    expect(readFileSync(path.join(pasta, 'app/.env.production'), 'utf8')).toContain(URL_ANTIGA)
  })
})
