import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

/**
 * Deploy sem tirar o site do ar.
 *
 * Até 04/12/2026 o deploy parava o pm2 durante todo o build (minutos), e quem
 * abria o site nesse tempo via "502 Bad Gateway" do nginx. Agora o build vai
 * para `.next-novo` (distDir pela env NEXT_DIST_DIR) enquanto o site segue
 * servindo `.next`; no fim, o pm2 para só para a troca das pastas.
 */

const raiz = path.resolve(__dirname, '../../..')
const ler = (arquivo: string) => readFileSync(path.join(raiz, arquivo), 'utf8')

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('distDir do build', () => {
  it('segue NEXT_DIST_DIR quando o deploy pede outra pasta', async () => {
    vi.stubEnv('NEXT_DIST_DIR', '.next-novo')
    const { default: config } = await import('../../../next.config')
    expect(config.distDir).toBe('.next-novo')
  })

  it('fica em .next sem a env (dev, CI e build local)', async () => {
    vi.stubEnv('NEXT_DIST_DIR', '')
    const { default: config } = await import('../../../next.config')
    expect(config.distDir ?? '.next').toBe('.next')
  })

  it('o tsconfig já inclui os tipos da pasta nova, senão o build reescreve o arquivo na VPS e trava o git pull seguinte', () => {
    const tsconfig = JSON.parse(ler('tsconfig.json'))
    expect(tsconfig.include).toEqual(expect.arrayContaining(['.next-novo/types/**/*.ts', '.next-novo/dev/types/**/*.ts']))
  })

  it('o prepare-standalone copia os estáticos para a pasta do distDir usado', () => {
    expect(ler('scripts/prepare-standalone.mjs')).toMatch(/process\.env\.NEXT_DIST_DIR/)
  })

  it('o prebuild limpa o cache da pasta do build, não o da versão no ar', () => {
    // Com o caminho fixo em .next, o build em .next-novo apagava o cache
    // (imagens otimizadas) do site rodando (revisão de 04/12/2026).
    const pacote = JSON.parse(ler('package.json'))
    expect(pacote.scripts.prebuild).toMatch(/NEXT_DIST_DIR/)
    expect(pacote.scripts.prebuild).not.toMatch(/'\.next\/standalone\/\.next\/cache'/)
  })

  it('as pastas de troca ficam fora do git', () => {
    const gitignore = ler('.gitignore')
    expect(gitignore).toMatch(/^\/\.next-novo\/$/m)
    expect(gitignore).toMatch(/^\/\.next\.anterior\/$/m)
  })
})

describe('deploy-vps.sh', () => {
  const script = ler('deploy/deploy-vps.sh')
  const comandos = script
    .split('\n')
    .filter((linha) => !linha.trim().startsWith('#'))
    .join('\n')

  it('constrói em .next-novo', () => {
    expect(comandos).toMatch(/NEXT_DIST_DIR="?\$NOVO"?[^\n]*npm run build/)
    expect(comandos).toMatch(/NOVO=\.next-novo/)
  })

  it('só para o pm2 depois do build, para a troca', () => {
    const build = comandos.indexOf('npm run build')
    const paradas = [...comandos.matchAll(/pm2 stop attra/g)].map((m) => m.index!)
    expect(build).toBeGreaterThan(0)
    // A única parada antes do build é a do servidor com pouca memória.
    const antes = paradas.filter((i) => i < build)
    expect(antes.length).toBeLessThanOrEqual(1)
    if (antes.length) expect(comandos.slice(Math.max(0, antes[0] - 400), antes[0])).toMatch(/MemAvailable|memoria|memória/i)
    expect(paradas.some((i) => i > build)).toBe(true)
  })

  it('leva os estáticos da versão no ar para a nova antes de parar o site, e só então troca', () => {
    const build = comandos.indexOf('npm run build')
    const manter = comandos.indexOf('node scripts/estaticos-anteriores.mjs .next "$NOVO"')
    const parada = comandos.indexOf('pm2 stop attra', build)
    const troca = comandos.indexOf('mv "$NOVO" .next')
    const restart = comandos.indexOf('pm2 restart attra --update-env', troca)
    expect(manter).toBeGreaterThan(build)
    expect(parada).toBeGreaterThan(manter)
    expect(troca).toBeGreaterThan(parada)
    expect(restart).toBeGreaterThan(troca)
  })

  it('leva o cache de imagens só com o site parado, depois da troca e antes do restart', () => {
    const build = comandos.indexOf('npm run build')
    const troca = comandos.indexOf('mv "$NOVO" .next')
    const cache = comandos.indexOf('node scripts/estaticos-anteriores.mjs --cache .next.anterior .next')
    const restart = comandos.indexOf('pm2 restart attra --update-env', troca)
    expect(cache).toBeGreaterThan(troca)
    expect(cache).toBeLessThan(restart)
    expect(cache).toBeGreaterThan(build)
  })

  it('apaga a versão guardada mais antiga antes de parar o site (apagar pasta grande leva segundos)', () => {
    const build = comandos.indexOf('npm run build')
    const parada = comandos.indexOf('pm2 stop attra', build)
    const apagar = comandos.indexOf('rm -rf .next.anterior', build)
    expect(apagar).toBeGreaterThan(build)
    expect(apagar).toBeLessThan(parada)
  })

  it('com build quebrado, apaga só a pasta nova e não mexe no site no ar', () => {
    const falha = comandos.slice(comandos.indexOf('npm run build'), comandos.indexOf('exit 1'))
    expect(falha).toMatch(/rm -rf "\$NOVO"/)
    expect(falha).not.toMatch(/rm -rf \.next\b(?!-)/)
  })
})
