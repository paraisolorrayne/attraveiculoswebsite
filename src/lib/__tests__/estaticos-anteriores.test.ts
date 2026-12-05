import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { levarCacheDeImagens, manterEstaticosAnteriores, pastaDaVersao } from '../../../scripts/estaticos-anteriores.mjs'

/**
 * Arquivos da versão anterior depois do deploy.
 *
 * Os chunks do Next têm o hash no nome. Quem abriu o site antes do deploy (ou
 * um robô com a página guardada) ainda pede os da versão anterior; quando o
 * build novo apagava todos, eram 404: ~360 nos logs da Meta em 14 dias
 * (04/12/2026), e no navegador a navegação quebra com ChunkLoadError.
 */

let raiz: string
const DIA = 24 * 60 * 60 * 1000

function arquivo(caminho: string, conteudo: string, idadeEmDias = 0) {
  mkdirSync(path.dirname(caminho), { recursive: true })
  writeFileSync(caminho, conteudo)
  const quando = new Date(Date.now() - idadeEmDias * DIA)
  utimesSync(caminho, quando, quando)
}

beforeEach(() => {
  raiz = mkdtempSync(path.join(tmpdir(), 'estaticos-'))
})
afterEach(() => {
  rmSync(raiz, { recursive: true, force: true })
})

describe('pastaDaVersao', () => {
  it('acha a pasta interna do standalone pelo BUILD_ID, com o nome que o build usou', () => {
    arquivo(path.join(raiz, 'a/standalone/.next/BUILD_ID'), 'x')
    arquivo(path.join(raiz, 'b/standalone/.next-novo/BUILD_ID'), 'y')
    expect(pastaDaVersao(path.join(raiz, 'a'))).toBe(path.join(raiz, 'a/standalone/.next'))
    expect(pastaDaVersao(path.join(raiz, 'b'))).toBe(path.join(raiz, 'b/standalone/.next-novo'))
  })

  it('devolve null quando não há build', () => {
    expect(pastaDaVersao(path.join(raiz, 'nada'))).toBeNull()
  })
})

describe('manterEstaticosAnteriores', () => {
  beforeEach(() => {
    arquivo(path.join(raiz, 'anterior/standalone/.next/BUILD_ID'), 'velho')
    arquivo(path.join(raiz, 'nova/standalone/.next-novo/BUILD_ID'), 'novo')
  })

  it('copia os chunks que só existem na versão anterior, sem sobrescrever os da nova', () => {
    arquivo(path.join(raiz, 'anterior/standalone/.next/static/chunks/a-111.js'), 'velho-a', 1)
    arquivo(path.join(raiz, 'anterior/standalone/.next/static/css/igual.css'), 'velho-igual', 1)
    arquivo(path.join(raiz, 'nova/standalone/.next-novo/static/css/igual.css'), 'novo-igual')

    const r = manterEstaticosAnteriores(path.join(raiz, 'anterior'), path.join(raiz, 'nova'))

    expect(r.copiados).toBe(1)
    expect(readFileSync(path.join(raiz, 'nova/standalone/.next-novo/static/chunks/a-111.js'), 'utf8')).toBe('velho-a')
    expect(readFileSync(path.join(raiz, 'nova/standalone/.next-novo/static/css/igual.css'), 'utf8')).toBe('novo-igual')
  })

  it('guarda a data original do arquivo copiado, para a limpeza contar a idade dele', () => {
    arquivo(path.join(raiz, 'anterior/standalone/.next/static/chunks/b-222.js'), 'b', 3)
    manterEstaticosAnteriores(path.join(raiz, 'anterior'), path.join(raiz, 'nova'))
    const idade = Date.now() - statSync(path.join(raiz, 'nova/standalone/.next-novo/static/chunks/b-222.js')).mtimeMs
    expect(Math.round(idade / DIA)).toBe(3)
  })

  it('não traz de volta arquivo com mais de 7 dias e não apaga nada da versão nova', () => {
    arquivo(path.join(raiz, 'anterior/standalone/.next/static/chunks/velho-333.js'), 'v', 8)
    arquivo(path.join(raiz, 'nova/standalone/.next-novo/static/chunks/novo-444.js'), 'n')

    const r = manterEstaticosAnteriores(path.join(raiz, 'anterior'), path.join(raiz, 'nova'))

    expect(r.copiados).toBe(0)
    expect(existsSync(path.join(raiz, 'nova/standalone/.next-novo/static/chunks/velho-333.js'))).toBe(false)
    expect(existsSync(path.join(raiz, 'nova/standalone/.next-novo/static/chunks/novo-444.js'))).toBe(true)
  })

  it('não mexe no cache de imagens da versão no ar (o servidor ainda escreve nele)', () => {
    arquivo(path.join(raiz, 'anterior/standalone/.next/cache/images/abc/60.1.etag.webp'), 'img')
    manterEstaticosAnteriores(path.join(raiz, 'anterior'), path.join(raiz, 'nova'))
    expect(existsSync(path.join(raiz, 'anterior/standalone/.next/cache/images/abc/60.1.etag.webp'))).toBe(true)
  })

  it('não falha quando não há versão anterior', () => {
    const r = manterEstaticosAnteriores(path.join(raiz, 'nao-existe'), path.join(raiz, 'nova'))
    expect(r).toEqual({ copiados: 0 })
  })
})

describe('levarCacheDeImagens (com o site parado, depois da troca)', () => {
  beforeEach(() => {
    arquivo(path.join(raiz, 'anterior/standalone/.next/BUILD_ID'), 'velho')
    arquivo(path.join(raiz, 'nova/standalone/.next-novo/BUILD_ID'), 'novo')
  })

  it('leva o cache de imagens otimizadas, para o servidor não reconverter tudo depois do deploy', () => {
    arquivo(path.join(raiz, 'anterior/standalone/.next/cache/images/abc/60.1.etag.webp'), 'img')
    expect(levarCacheDeImagens(path.join(raiz, 'anterior'), path.join(raiz, 'nova'))).toBe(true)
    expect(readFileSync(path.join(raiz, 'nova/standalone/.next-novo/cache/images/abc/60.1.etag.webp'), 'utf8')).toBe('img')
  })

  it('sem cache na versão anterior, não faz nada', () => {
    expect(levarCacheDeImagens(path.join(raiz, 'anterior'), path.join(raiz, 'nova'))).toBe(false)
  })
})
