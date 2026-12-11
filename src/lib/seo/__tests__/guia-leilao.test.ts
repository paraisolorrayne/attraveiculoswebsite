import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CAMINHO_DO_GUIA_DE_LEILAO,
  DUVIDAS_DO_GUIA_DE_LEILAO,
  RESPOSTA_DIRETA_LEILAO,
  SECOES_DO_GUIA_DE_LEILAO,
} from '../guia-leilao'
import { PROCEDENCIA_EM_UMA_FRASE, QUEM_FAZ_A_INSPECAO } from '@/lib/criterios-attra'
import { LAUDO_A_PEDIDO } from '@/lib/compra-a-distancia'
import { buildOrganizationSchema } from '@/lib/blog-schema'

/**
 * Relatório de visibilidade de 11/12/2026: o guia do leilão, a procedência no
 * topo das páginas de marca, o CNPJ legível por máquina e a inspeção dita de um
 * jeito só em todo o site (a Attra confere, uma empresa independente emite o
 * laudo; Lorrayne, 11/12/2026).
 */
const raiz = process.cwd()
const ler = (arquivo: string) => readFileSync(join(raiz, arquivo), 'utf8')

const todoTexto = [
  RESPOSTA_DIRETA_LEILAO,
  ...SECOES_DO_GUIA_DE_LEILAO.flatMap(s => [s.titulo, ...s.paragrafos, ...(s.itens ?? [])]),
  ...DUVIDAS_DO_GUIA_DE_LEILAO.flatMap(d => [d.pergunta, d.resposta]),
].join('\n')

describe('guia do leilão', () => {
  it('a resposta direta abre com a pergunta e diz que a Attra não aceita carro de leilão', () => {
    expect(RESPOSTA_DIRETA_LEILAO).toMatch(/^Como saber se um carro de luxo usado veio de leilão\? O registro de leilão nem sempre aparece no documento/)
    expect(RESPOSTA_DIRETA_LEILAO).toContain('carro de leilão não entra no estoque')
    expect(RESPOSTA_DIRETA_LEILAO).toContain('uma empresa independente emite o laudo cautelar, de cerca de 200 itens.')
  })

  it('perguntas frequentes para o FAQPage, sem repetir, e o laudo a quem pedir', () => {
    expect(DUVIDAS_DO_GUIA_DE_LEILAO.length).toBeGreaterThanOrEqual(4)
    expect(new Set(DUVIDAS_DO_GUIA_DE_LEILAO.map(d => d.pergunta)).size).toBe(DUVIDAS_DO_GUIA_DE_LEILAO.length)
    for (const d of DUVIDAS_DO_GUIA_DE_LEILAO) expect(d.pergunta.endsWith('?')).toBe(true)
    expect(todoTexto).toContain(LAUDO_A_PEDIDO)
  })

  it('sem travessão e sem promessa que o site não sustenta', () => {
    expect(todoTexto).not.toMatch(/—| – /)
    expect(todoTexto).not.toMatch(/garantimos|100%|nunca falha|todo carro tem/i)
  })

  it('está no sitemap, no llms.txt e nos links de /criterios-de-selecao', () => {
    expect(CAMINHO_DO_GUIA_DE_LEILAO).toBe('/carro-de-leilao')
    expect(ler('src/app/sitemap-pages.xml/route.ts')).toContain('${BASE}/carro-de-leilao')
    expect(ler('src/app/llms.txt/route.ts')).toContain('${BASE}${CAMINHO_DO_GUIA_DE_LEILAO}')
    expect(ler('src/app/(main)/criterios-de-selecao/page.tsx')).toContain('href: CAMINHO_DO_GUIA_DE_LEILAO')
  })
})

describe('inspeção dita de um jeito só', () => {
  it('a Attra confere, uma empresa independente emite o laudo de cerca de 200 itens', () => {
    expect(QUEM_FAZ_A_INSPECAO).toBe(
      'A Attra confere cada carro antes de aceitá-lo no estoque, e uma empresa independente emite o laudo cautelar, de cerca de 200 itens.',
    )
  })

  it('nenhuma página diz "protocolo proprietário" nem "sem contagem fechada de itens"', () => {
    const arquivos = [
      'src/app/(main)/criterios-de-selecao/page.tsx',
      'src/lib/manual-attra-data.ts',
      'src/components/home/proof-of-solidity.tsx',
      'src/components/home/journey-preview.tsx',
      'src/components/seo/faq-schema.tsx',
      'src/components/vehicles/editorial-section.tsx',
      'src/app/(main)/jornada/page.tsx',
    ]
    for (const a of arquivos) {
      const codigo = ler(a).replace(/\/\/.*$/gm, '')
      expect(codigo, a).not.toMatch(/protocolo propriet|inspeção proprietária|contagem fechada|111 pontos|ultrassom/i)
    }
  })
})

describe('procedência no topo das páginas de marca', () => {
  it('a frase sai dos critérios e leva para /criterios-de-selecao', () => {
    expect(PROCEDENCIA_EM_UMA_FRASE).toMatch(/^Carro de leilão, com histórico suspeito, motor remapeado ou repintura total não entra no estoque da Attra\. /)
    const pagina = ler('src/components/brand/brand-landing-page.tsx')
    expect(pagina).toContain('{PROCEDENCIA_EM_UMA_FRASE}')
    expect(pagina).toContain('href="/criterios-de-selecao"')
  })
})

describe('dados da loja', () => {
  it('razão social e CNPJ legíveis por máquina', () => {
    const org = buildOrganizationSchema() as { legalName?: string; taxID?: string }
    expect(org.legalName).toBe('Attra Veículos Multimarcas Ltda')
    expect(org.taxID).toBe('07.627.884/0001-58')
  })
})
