#!/usr/bin/env node
// Depois do deploy, mantém os arquivos da versão anterior que a nova não tem.
//
// Os chunks do Next têm o hash no nome. Quem abriu o site antes do deploy (ou
// um robô com a página guardada) ainda pede os da versão anterior. Quando o
// build novo apagava todos, eram 404: ~360 nos logs da Meta em 14 dias
// (04/12/2026), e no navegador a navegação quebrava com ChunkLoadError.
//
// Também leva o cache de imagens otimizadas, para o servidor não ter de
// reconverter todas as fotos logo depois do deploy.
//
// Uso (deploy/deploy-vps.sh, depois da troca):
//   node scripts/estaticos-anteriores.mjs .next.anterior .next
//
// Só copia arquivo com até 7 dias. Como a data original vai junto, um chunk
// some sozinho 7 dias depois do build que o criou.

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

/**
 * Copia para a versão nova os estáticos da anterior que ela não tem (até
 * `dias` de idade, guardando a data original) e move o cache de imagens.
 */
export function manterEstaticosAnteriores(raizAnterior, raizNova, { dias = DIAS_PADRAO, agora = Date.now() } = {}) {
  const resultado = { copiados: 0, cacheDeImagens: false }
  const anterior = pastaDaVersao(raizAnterior)
  const nova = pastaDaVersao(raizNova)
  if (!anterior || !nova) return resultado

  const origem = path.join(anterior, 'static')
  const destino = path.join(nova, 'static')
  if (existsSync(origem)) {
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
  }

  const cacheAnterior = path.join(anterior, 'cache', 'images')
  const cacheNovo = path.join(nova, 'cache', 'images')
  if (existsSync(cacheAnterior) && !existsSync(cacheNovo)) {
    mkdirSync(path.dirname(cacheNovo), { recursive: true })
    renameSync(cacheAnterior, cacheNovo)
    resultado.cacheDeImagens = true
  }
  return resultado
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [anterior, nova] = process.argv.slice(2)
  if (!anterior || !nova) {
    console.error('Uso: node scripts/estaticos-anteriores.mjs <versão anterior> <versão nova>')
    process.exit(2)
  }
  const r = manterEstaticosAnteriores(anterior, nova)
  console.log(`    estáticos da versão anterior mantidos: ${r.copiados}; cache de imagens ${r.cacheDeImagens ? 'levado' : 'não levado'}`)
}
