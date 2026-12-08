import { describe, it, expect, vi } from 'vitest'
import { ErroDeFerramenta, type Ferramentas } from '../ferramentas'
import { clienteDaSessao, DEFINICOES, EM_PORTUGUES, FOTO_DA_BUSCA, FOTOS_DA_FICHA, novaSessao, tratarRequisicao, type DependenciasDoProtocolo } from '../protocolo'
import { gerarDocumentacao } from '../documentacao'

function montar(over: Partial<DependenciasDoProtocolo> = {}) {
  const ferramentas = {
    buscar_veiculos: vi.fn(async () => ({ texto: 'ok', dados: { veiculos: [] }, resultados: 0 })),
    detalhar_veiculo: vi.fn(async () => { throw new ErroDeFerramenta('Não há veículo') }),
    criterios_da_attra: vi.fn(async () => { throw new Error('banco caiu') }),
    registrar_interesse: vi.fn(async () => ({ texto: 'registrado', dados: { status: 'registrado' }, resultados: 1 })),
    agendar_contato: vi.fn(async () => ({ texto: 'pedido', dados: {}, resultados: 1 })),
    solicitar_cancelamento: vi.fn(async () => ({ texto: 'cancelamento', dados: {}, resultados: 1 })),
  } as unknown as Ferramentas
  const registrar = vi.fn()
  const deps: DependenciasDoProtocolo = {
    ferramentas,
    limitar: () => true,
    registrar,
    uuid: () => '00000000-0000-0000-0000-000000000000',
    agoraMs: () => 0,
    ...over,
  }
  return { deps, ferramentas, registrar }
}

const rpc = (method: string, params?: Record<string, unknown>) =>
  ({ jsonrpc: '2.0', id: 1, method, ...(params ? { params } : {}) })

describe('protocolo MCP', () => {
  it('initialize: negocia a versão e devolve a sessão com o cliente', async () => {
    const { deps } = montar()
    const r = await tratarRequisicao(rpc('initialize', { protocolVersion: '2025-03-26', clientInfo: { name: 'ChatGPT' } }), null, deps)
    const corpo = r.corpo as { result: { protocolVersion: string; capabilities: unknown } }
    expect(corpo.result.protocolVersion).toBe('2025-03-26')
    expect(corpo.result.capabilities).toEqual({ tools: { listChanged: false } })
    expect(r.cabecalhos['Mcp-Session-Id']).toBe('00000000-0000-0000-0000-000000000000.chatgpt')
  })

  it('initialize com versão desconhecida responde a padrão', async () => {
    const { deps } = montar()
    const r = await tratarRequisicao(rpc('initialize', { protocolVersion: '1999-01-01' }), null, deps)
    expect((r.corpo as { result: { protocolVersion: string } }).result.protocolVersion).toBe('2025-06-18')
  })

  it('notificação: 202 sem corpo', async () => {
    const { deps } = montar()
    // Sem `id`: é notificação.
    const r = await tratarRequisicao({ jsonrpc: '2.0', method: 'notifications/initialized' }, null, deps)
    expect(r).toEqual({ status: 202, corpo: null, cabecalhos: {} })
  })

  it('tools/list: as 6 ferramentas, com anotações e sem o campo interno', async () => {
    const { deps } = montar()
    const r = await tratarRequisicao(rpc('tools/list'), null, deps)
    const tools = (r.corpo as { result: { tools: Array<Record<string, unknown>> } }).result.tools
    expect(tools.map(t => t.name)).toEqual(['buscar_veiculos', 'detalhar_veiculo', 'criterios_da_attra', 'registrar_interesse', 'agendar_contato', 'solicitar_cancelamento'])
    expect(tools.every(t => !('tipo' in t) && t.annotations && t.inputSchema)).toBe(true)
    const leitura = tools.find(t => t.name === 'buscar_veiculos')!.annotations as Record<string, boolean>
    const escrita = tools.find(t => t.name === 'registrar_interesse')!.annotations as Record<string, boolean>
    expect(leitura.readOnlyHint).toBe(true)
    expect(escrita.readOnlyHint).toBe(false)
  })

  it('anotações explícitas em toda ferramenta, pelas regras da OpenAI (6.3)', async () => {
    const { deps } = montar()
    const r = await tratarRequisicao(rpc('tools/list'), null, deps)
    const tools = (r.corpo as { result: { tools: Array<{ name: string; annotations: Record<string, unknown> }> } }).result.tools
    const por = Object.fromEntries(tools.map(t => [t.name, t.annotations]))
    for (const t of tools) {
      for (const dica of ['readOnlyHint', 'destructiveHint', 'openWorldHint']) {
        expect(typeof t.annotations[dica], `${t.name}.${dica}`).toBe('boolean')
      }
    }
    // Leitura no catálogo da própria Attra.
    for (const nome of ['buscar_veiculos', 'detalhar_veiculo', 'criterios_da_attra']) {
      expect(por[nome]).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false })
    }
    // Envio de nome e telefone à equipe: irreversível e para fora da conversa.
    for (const nome of ['registrar_interesse', 'agendar_contato', 'solicitar_cancelamento']) {
      expect(por[nome]).toMatchObject({ readOnlyHint: false, destructiveHint: true, openWorldHint: true })
    }
  })

  it('tools/call: usa o cliente da sessão e registra sem dado pessoal', async () => {
    const { deps, ferramentas, registrar } = montar()
    const r = await tratarRequisicao(
      rpc('tools/call', { name: 'registrar_interesse', arguments: { nome: 'Pessoa Teste', telefone: '34999990001', procurando: 'x' } }),
      'abc.muse',
      deps,
    )
    expect((ferramentas.registrar_interesse as ReturnType<typeof vi.fn>).mock.calls[0][1]).toEqual({ cliente: 'muse', clienteNome: 'muse' })
    const result = (r.corpo as { result: { isError: boolean; structuredContent: unknown } }).result
    expect(result.isError).toBe(false)
    expect(result.structuredContent).toEqual({ status: 'registrado' })
    const registro = registrar.mock.calls[0][0]
    expect(registro).toMatchObject({ ferramenta: 'registrar_interesse', cliente: 'muse', sucesso: true, resultados: 1 })
    expect(JSON.stringify(registro)).not.toContain('34999990001')
    expect(JSON.stringify(registro)).not.toContain('Pessoa Teste')
  })

  it('erro de ferramenta vira isError com a mensagem; erro interno não vaza detalhe', async () => {
    const { deps } = montar()
    const a = await tratarRequisicao(rpc('tools/call', { name: 'detalhar_veiculo', arguments: { slug: 'x' } }), null, deps)
    expect((a.corpo as { result: { isError: boolean; content: Array<{ text: string }> } }).result).toMatchObject({ isError: true, content: [{ text: 'Não há veículo' }] })
    const b = await tratarRequisicao(rpc('tools/call', { name: 'criterios_da_attra', arguments: {} }), null, deps)
    const texto = (b.corpo as { result: { content: Array<{ text: string }> } }).result.content[0].text
    expect(texto).not.toContain('banco caiu')
  })

  it('mcp_requests grava o código do erro, nunca a mensagem (que pode ecoar argumento)', async () => {
    const { deps, registrar } = montar()
    await tratarRequisicao(rpc('tools/call', { name: 'detalhar_veiculo', arguments: { slug: 'slug-secreto' } }), null, deps)
    expect(registrar.mock.calls[0][0].erro).toBe('erro_de_uso')
    expect(JSON.stringify(registrar.mock.calls)).not.toContain('Não há veículo')
  })

  it('initialize e tools/list também são registrados', async () => {
    const { deps, registrar } = montar()
    await tratarRequisicao(rpc('initialize', { clientInfo: { name: 'ChatGPT' } }), null, deps)
    await tratarRequisicao(rpc('tools/list'), 'u.chatgpt', deps)
    expect(registrar.mock.calls.map(c => [c[0].metodo, c[0].cliente])).toEqual([['initialize', 'chatgpt'], ['tools/list', 'chatgpt']])
  })

  it('limite de taxa: não chama a ferramenta', async () => {
    const { deps, ferramentas } = montar({ limitar: () => false })
    const r = await tratarRequisicao(rpc('tools/call', { name: 'agendar_contato', arguments: {} }), null, deps)
    expect((r.corpo as { result: { isError: boolean } }).result.isError).toBe(true)
    expect(ferramentas.agendar_contato).not.toHaveBeenCalled()
  })

  it('erros de protocolo', async () => {
    const { deps } = montar()
    const desconhecida = await tratarRequisicao(rpc('tools/call', { name: 'apagar_tudo' }), null, deps)
    expect((desconhecida.corpo as { error: { code: number } }).error.code).toBe(-32602)
    const metodo = await tratarRequisicao(rpc('resources/list'), null, deps)
    expect((metodo.corpo as { error: { code: number } }).error.code).toBe(-32601)
    const lote = await tratarRequisicao([rpc('ping'), { jsonrpc: '2.0', method: 'notifications/initialized' }], null, deps)
    expect(lote.status).toBe(200)
    expect(lote.corpo).toEqual([{ jsonrpc: '2.0', id: 1, result: {} }])
    const vazio = await tratarRequisicao([], null, deps)
    expect(vazio.status).toBe(400)
    const ping = await tratarRequisicao(rpc('ping'), null, deps)
    expect((ping.corpo as { result: unknown }).result).toEqual({})
  })

  it('sessão: cliente sai do cabeçalho; lixo vira agente-ia', () => {
    expect(clienteDaSessao(novaSessao('Claude', 'u'))).toBe('claude')
    expect(clienteDaSessao(null)).toBe('agente-ia')
    expect(clienteDaSessao('sem-ponto')).toBe('agente-ia')
    expect(clienteDaSessao('u.<script>')).toBe('agente-ia')
  })

  it('descrições factuais: escrita avisa que envia dado pessoal e que não é confirmação', () => {
    const escrita = DEFINICOES.filter(d => d.tipo === 'escrita')
    expect(escrita.map(d => d.name)).toEqual(['registrar_interesse', 'agendar_contato', 'solicitar_cancelamento'])
    for (const d of escrita) expect(d.description).toContain('nome e telefone')
    expect(DEFINICOES.find(d => d.name === 'agendar_contato')!.description).toContain('Não é horário confirmado')
    expect(DEFINICOES.find(d => d.name === 'agendar_contato')!.description).toContain('videochamada')
    expect(DEFINICOES.find(d => d.name === 'registrar_interesse')!.description).toContain('Não deduza o prazo')
  })

  it('fotos: a descrição só diz o que a foto é, sem mandar preferir o plugin (scan da OpenAI)', () => {
    expect(DEFINICOES.find(d => d.name === 'buscar_veiculos')!.description).toContain(FOTO_DA_BUSCA)
    expect(DEFINICOES.find(d => d.name === 'detalhar_veiculo')!.description).toContain(FOTOS_DA_FICHA)
    // "appears to compare the plugin with alternatives, disparage them, or instruct the model to prefer this plugin"
    const textos = DEFINICOES.flatMap(d => [
      d.description,
      ...Object.values((d.inputSchema.properties ?? {}) as Record<string, { description?: string }>).map(p => p.description ?? ''),
    ])
    for (const texto of textos) expect(texto).not.toMatch(/never use|web image|image search|outside photo|instead of|other (apps|plugins|tools|sources)/i)
  })

  it('texto livre dos pedidos em português, qualquer que seja a língua da conversa', () => {
    expect(EM_PORTUGUES).toBe('Write in Brazilian Portuguese, whatever the language of the conversation.')
    const campos: Record<string, string> = { registrar_interesse: 'procurando', agendar_contato: 'observacao', solicitar_cancelamento: 'motivo' }
    for (const [nome, campo] of Object.entries(campos)) {
      const props = DEFINICOES.find(d => d.name === nome)!.inputSchema.properties as Record<string, { description: string }>
      expect(props[campo].description, `${nome}.${campo}`).toContain(EM_PORTUGUES)
    }
  })

  it('documentação cobre todas as ferramentas e os limites', () => {
    const doc = gerarDocumentacao()
    for (const d of DEFINICOES) expect(doc).toContain(`\`${d.name}\``)
    expect(doc).toContain('Limites de taxa')
    expect(doc).toContain('Autenticação:** nenhuma')
  })
})
