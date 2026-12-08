import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEFINICOES } from '@/lib/mcp/protocolo'

/**
 * O pacote do plugin da Attra no diretório do ChatGPT
 * (docs/agentes-ia/plugin-chatgpt), pelas regras do portal de plugins da OpenAI
 * conferidas em 07/12/2026 (submission, submission-errors, app-review) e pelos
 * schemas publicados em agent-plugins.org/schemas/1.0.0. Um campo fora do limite
 * só apareceria na hora do upload; aqui aparece no CI.
 */
const PASTA = join(process.cwd(), 'docs/agentes-ia/plugin-chatgpt')
const ler = (arquivo: string) => readFileSync(join(PASTA, arquivo), 'utf8')
const plugin = JSON.parse(ler('plugin.json'))
const mcp = JSON.parse(ler('mcp.json'))
const openai = plugin.extensions['com.openai']
const ui = openai.interface

/** Largura e altura de um PNG, lidas do cabeçalho IHDR. */
function tamanhoDoPng(caminho: string) {
  const b = readFileSync(caminho)
  expect(b.subarray(1, 4).toString('ascii')).toBe('PNG')
  return { largura: b.readUInt32BE(16), altura: b.readUInt32BE(20), bytes: b.length }
}

describe('plugin.json', () => {
  it('passa no schema do Agent Plugins 1.0.0', () => {
    expect(plugin.$schema).toBe('https://agent-plugins.org/schemas/1.0.0/plugin.schema.json')
    expect(plugin.name).toMatch(/^(?!.*(?:--|\.\.))[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/)
    expect(plugin.name.length).toBeLessThanOrEqual(64)
    const permitidas = ['$schema', 'name', 'version', 'description', 'author', 'homepage', 'repository', 'license', 'keywords', 'extensions']
    expect(Object.keys(plugin).filter(k => !permitidas.includes(k))).toEqual([])
    expect(Object.keys(plugin.author).filter(k => !['name', 'email', 'url'].includes(k))).toEqual([])
  })

  it('versão semântica, descrição e palavras-chave dentro dos limites', () => {
    expect(plugin.version).toMatch(/^\d+\.\d+\.\d+$/)
    expect(plugin.description.length).toBeLessThanOrEqual(1024)
    expect(plugin.keywords.length).toBeLessThanOrEqual(25)
  })

  it('ficha do diretório nos limites da submissão final', () => {
    expect(ui.displayName).toBe('Attra Veículos')
    expect(ui.displayName.length).toBeLessThanOrEqual(30)
    expect(ui.shortDescription.length).toBeLessThanOrEqual(30)
    expect(ui.longDescription.length).toBeLessThanOrEqual(4000)
    expect(ui.developerName.length).toBeLessThanOrEqual(80)
    expect([
      'Productivity', 'Creativity', 'Developer Tools', 'Business & Operations', 'Data & Analytics', 'Communication',
      'Education & Research', 'Security', 'Finance', 'Healthcare', 'Travel', 'Entertainment', 'Other',
    ]).toContain(ui.category)
  })

  it('os quatro endereços exigidos na revisão de MCP são HTTPS e existem no site', () => {
    const rotas: Record<string, string> = {
      websiteURL: 'src/app/(main)/page.tsx',
      supportURL: 'src/app/(main)/contato/page.tsx',
      privacyPolicyURL: 'src/app/(main)/politica-privacidade/page.tsx',
      termsOfServiceURL: 'src/app/(main)/termos-uso/page.tsx',
    }
    for (const [campo, arquivo] of Object.entries(rotas)) {
      expect(ui[campo], campo).toMatch(/^https:\/\/attraveiculos\.com\.br(\/|$)/)
      expect(ui[campo].length).toBeLessThanOrEqual(1024)
      expect(existsSync(join(process.cwd(), arquivo)), arquivo).toBe(true)
    }
  })

  it('sugestões de pergunta: até 3, sem repetir, sem @ e até 128 caracteres', () => {
    expect(ui.defaultPrompt.length).toBeLessThanOrEqual(3)
    expect(new Set(ui.defaultPrompt).size).toBe(ui.defaultPrompt.length)
    for (const p of ui.defaultPrompt) {
      expect(p.length).toBeLessThanOrEqual(128)
      expect(p).not.toContain('@')
    }
  })

  it('cores no formato #RRGGBB', () => {
    expect(ui.brandColor).toMatch(/^#[0-9A-F]{6}$/i)
    expect(ui.brandColorDark).toMatch(/^#[0-9A-F]{6}$/i)
  })

  it('ícones: caminho com ./, PNG quadrado de 512 px, menos de 5 MiB', () => {
    for (const campo of ['logo', 'composerIcon']) {
      expect(ui[campo]).toMatch(/^\.\//)
      const { largura, altura, bytes } = tamanhoDoPng(join(PASTA, ui[campo]))
      expect({ largura, altura }).toEqual({ largura: 512, altura: 512 })
      expect(bytes).toBeLessThan(5 * 1024 * 1024)
    }
  })

  it('skill de entrada existe, com nome e descrição no cabeçalho', () => {
    expect(openai.onboardingSkill).toBe('./skills/get-started/SKILL.md')
    const skill = ler('skills/get-started/SKILL.md')
    const cabecalho = skill.match(/^---\nname: (.+)\ndescription: (.+)\n---\n/)
    expect(cabecalho).not.toBeNull()
    expect(cabecalho![1]).toBe('get-started')
    expect(cabecalho![2].length).toBeLessThanOrEqual(1024)
    expect(`${plugin.name}:${cabecalho![1]}`.length).toBeLessThanOrEqual(64)
  })

  it('skill traz as travas das ferramentas: só fotos da Attra e pedido em português', () => {
    const skill = ler('skills/get-started/SKILL.md')
    // Na skill a instrução passou no scan da OpenAI; na descrição das ferramentas, não (ver protocolo.ts).
    expect(skill).toContain("Never use web image search or any outside photo to illustrate Attra's cars. Show only the photo links returned by these tools, and link to the car page.")
    expect(skill).toContain('in Brazilian Portuguese, whatever the language of the conversation')
    for (const campo of ['procurando', 'observacao', 'motivo']) expect(skill).toContain(`\`${campo}\``)
  })

  it('Brasil, com tradução em pt-BR nos limites', () => {
    expect(openai.publication.countries).toEqual(['BR'])
    expect(openai.publication.release_notes.length).toBeGreaterThan(0)
    const pt = openai.publication.translations['pt-BR']
    expect(pt.subtitle.length).toBeLessThanOrEqual(30)
    expect(pt.subtitle).not.toMatch(/[\n\t]/)
    expect(pt.description.length).toBeLessThanOrEqual(4000)
    expect(pt.description).not.toMatch(/\t/)
  })
})

describe('casos de teste da revisão', () => {
  type Caso = { description: string; prompt: string; expected_behavior?: string; tools_triggered: string }
  const { positive, negative } = openai.review.test_cases as { positive: Caso[]; negative: Caso[] }
  const ferramentas = DEFINICOES.map(d => d.name)
  /** tools_triggered é texto, com os nomes separados por vírgula (o portal recusa lista). */
  const ferramentasDoCaso = (c: Caso) => c.tools_triggered.split(',').map(n => n.trim())

  it('exatamente 5 positivos e 3 negativos, como a revisão inicial de MCP exige', () => {
    expect(positive).toHaveLength(5)
    expect(negative).toHaveLength(3)
    for (const c of positive) {
      expect(c.description && c.prompt && c.expected_behavior).toBeTruthy()
    }
    for (const c of negative) expect(c.description && c.prompt).toBeTruthy()
  })

  it('tools_triggered é texto, não lista: "Input should be a valid string" no portal', () => {
    for (const c of positive) {
      expect(typeof c.tools_triggered, c.description).toBe('string')
      expect(c.tools_triggered).toMatch(/^[a-z_]+(, [a-z_]+)*$/)
    }
  })

  it('cada ferramenta do servidor aparece num caso positivo, com o nome real', () => {
    const usadas = positive.flatMap(ferramentasDoCaso)
    expect(usadas.filter(n => !ferramentas.includes(n as never))).toEqual([])
    expect([...new Set(usadas)].sort()).toEqual([...ferramentas].sort())
  })

  it('os pedidos usam o nome "Teste Muse/OpenAI" e o WhatsApp da própria Attra', () => {
    const escrita = DEFINICOES.filter(d => d.tipo === 'escrita').map(d => d.name)
    const pedidos = positive.filter(c => ferramentasDoCaso(c).some(n => escrita.includes(n as never)))
    expect(pedidos).toHaveLength(3)
    for (const c of pedidos) {
      expect(c.prompt).toContain('Teste Muse/OpenAI')
      expect(c.prompt).toContain('(34) 99944-4747')
    }
  })

  it('sem campos que o ZIP recusa e sem venda pelo plugin', () => {
    expect(openai.review).not.toHaveProperty('test_credentials')
    expect(openai.review).not.toHaveProperty('reviewer_instructions')
    expect(openai.review.commerce).toBe(false)
  })
})

describe('mcp.json', () => {
  /**
   * O schema publicado (agent-plugins.org 1.0.0) recusa qualquer campo além de
   * type, url e headers, mas o portal da OpenAI exige a autenticação declarada:
   * "Declare extensions.com.openai.auth.type for the MCP server" (07/12/2026).
   * Vale o portal.
   */
  it('um único servidor remoto, o de produção, sem cabeçalho e com "sem autenticação" declarado', () => {
    expect(mcp.$schema).toBe('https://agent-plugins.org/schemas/1.0.0/mcp.schema.json')
    const servidores = Object.values(mcp.mcpServers) as Array<Record<string, unknown>>
    expect(servidores).toHaveLength(1)
    expect(servidores[0]).toEqual({
      type: 'streamable-http',
      url: 'https://attraveiculos.com.br/api/mcp',
      extensions: { 'com.openai': { auth: { type: 'none' } } },
    })
  })
})

describe('textos do pacote', () => {
  it('sem travessão', () => {
    const tudo = [ler('plugin.json'), ler('skills/get-started/SKILL.md')].join('\n')
    expect(tudo).not.toMatch(/—| – /)
  })
})
