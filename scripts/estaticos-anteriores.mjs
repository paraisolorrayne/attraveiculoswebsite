#!/usr/bin/env node
// Deploy sem perder o que a versão anterior já servia (deploy/deploy-vps.sh).
//
// 1. Antes de parar o site: copia para a versão nova os estáticos da versão no
//    ar que a nova não tem. Os chunks do Next têm o hash no nome; quem abriu o
//    site antes do deploy (ou um robô com a página guardada) ainda pede os da
//    versão anterior. Quando o build novo apagava todos, eram 404: ~360 nos
//    logs da Meta em 14 dias (04/12/2026), e a navegação quebrava com
//    ChunkLoadError. Só copia arquivo com até 7 dias e guarda a data original,
//    então um chunk some sozinho 7 dias depois do build que o criou.
//
//      node scripts/estaticos-anteriores.mjs .next .next-novo
//
// 2. Com o site parado, depois da troca de pastas: move o cache de imagens
//    otimizadas para a versão nova, para o servidor não reconverter todas as
//    fotos logo depois do deploy. Fica para depois do stop porque, rodando, o
//    servidor ainda escreve nesse cache.
//
//      node scripts/estaticos-anteriores.mjs --cache .next.anterior .next

import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, statSync, utimesSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIAS_PADRAO = 7
const DIA = 24 * 60 * 60 * 1000

/**
 * Pasta interna do standalone de uma versão (`<raiz>/standalone/<distDir>`),
 * achada pelo BUILD_ID. O nome depende do distDir usado no build (`.next` ou
 * `.next-novo`).
 */
export function pastaDaVersao(raiz) {
  const standalone = path.join(raiz, 'standalone')
  if (!existsSync(standalone)) return null
  for (const nome of readdirSync(standalone)) {
    const pasta = path.join(standalone, nome)
    if (nome.startsWith('.next') && existsSync(path.join(pasta, 'BUILD_ID'))) return pasta
  }
  return null
}

function* arquivos(pasta, relativo = '') {
  for (const item of readdirSync(path.join(pasta, relativo), { withFileTypes: true })) {
    const rel = path.join(relativo, item.name)
    if (item.isDirectory()) yield* arquivos(pasta, rel)
    else if (item.isFile()) yield rel
  }
}

/** Copia os estáticos da versão anterior que a nova não tem (até `dias` de idade). */
export function manterEstaticosAnteriores(raizAnterior, raizNova, { dias = DIAS_PADRAO, agora = Date.now() } = {}) {
  const resultado = { copiados: 0 }
  const anterior = pastaDaVersao(raizAnterior)
  const nova = pastaDaVersao(raizNova)
  if (!anterior || !nova) return resultado

  const origem = path.join(anterior, 'static')
  const destino = path.join(nova, 'static')
  if (!existsSync(origem)) return resultado
  for (const rel of arquivos(origem)) {
    const de = path.join(origem, rel)
    const para = path.join(destino, rel)
    if (existsSync(para)) continue
    const { atime, mtime, mtimeMs } = statSync(de)
    if (agora - mtimeMs > dias * DIA) continue
    mkdirSync(path.dirname(para), { recursive: true })
    copyFileSync(de, para)
    utimesSync(para, atime, mtime)
    resultado.copiados++
  }
  return resultado
}

/** Move o cache de imagens otimizadas da versão anterior para a nova (site parado). */
export function levarCacheDeImagens(raizAnterior, raizNova) {
  const anterior = pastaDaVersao(raizAnterior)
  const nova = pastaDaVersao(raizNova)
  if (!anterior || !nova) return false
  const de = path.join(anterior, 'cache', 'images')
  const para = path.join(nova, 'cache', 'images')
  if (!existsSync(de) || existsSync(para)) return false
  mkdirSync(path.dirname(para), { recursive: true })
  renameSync(de, para)
  return true
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2)
  const soCache = args[0] === '--cache'
  const [anterior, nova] = soCache ? args.slice(1) : args
  if (!anterior || !nova) {
    console.error('Uso: node scripts/estaticos-anteriores.mjs [--cache] <versão anterior> <versão nova>')
    process.exit(2)
  }
  if (soCache) {
    console.log(`    cache de imagens ${levarCacheDeImagens(anterior, nova) ? 'levado' : 'não levado'}`)
  } else {
    console.log(`    estáticos da versão anterior mantidos: ${manterEstaticosAnteriores(anterior, nova).copiados}`)
  }
}
