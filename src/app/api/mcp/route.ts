import { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { db } from '@/lib/db'
import { getVehicleBySlug } from '@/lib/autoconf-api'
import { loadListedInventory } from '@/app/api/llm/_inventory'
import { semanticSearch } from '@/lib/busca-veiculos'
import { entregarLead } from '@/lib/entrega-de-lead'
import { checkRateLimit, getClientIP } from '@/lib/rate-limit'
import { criarFerramentas } from '@/lib/mcp/ferramentas'
import { tratarRequisicao, type RegistroDeChamada, type TipoDeFerramenta } from '@/lib/mcp/protocolo'

export const dynamic = 'force-dynamic'

/**
 * Servidor MCP público do estoque da Attra (Streamable HTTP, resposta JSON).
 *
 * Desenho: docs/superpowers/specs/2026-08-16-mcp-estoque-para-agentes-design.md.
 * Protocolo em src/lib/mcp/protocolo.ts; ferramentas em src/lib/mcp/ferramentas.ts;
 * documentação pública em /api/mcp/docs.
 *
 * Sem chave, de propósito: chave mataria o valor de qualquer assistente
 * conectar. As defesas são o limite de taxa, a validação dos campos e a
 * repetição que colapsa (ver ferramentas.ts).
 *
 * Substitui a prova de conceito de 16/08 (só `ping`), que provou em 21/11 que
 * um cliente MCP real (claude.ai) conecta num route handler do Next 16.
 */

const ferramentas = criarFerramentas({
  carregarEstoque: async () => (await loadListedInventory()).vehicles,
  buscarPorSlug: slug => getVehicleBySlug(slug),
  buscaSemantica: (pergunta, limite) => semanticSearch(pergunta, limite),
  entregarLead,
  agora: () => new Date(),
  // 6 caracteres hexadecimais: curto para a pessoa repetir, raro de colidir no volume da loja.
  novoProtocolo: () => `AT-${randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`,
})

/**
 * Limites por conexão (IP + sessão) e um teto por IP.
 *
 * O teto por IP não pode ser o limite principal: os assistentes chamam a
 * partir dos servidores deles, e todo usuário do mesmo assistente chega pelo
 * mesmo punhado de IPs. 5 pedidos por hora POR IP travaria o canal inteiro.
 *
 * O limite por conexão é cooperativo: o Mcp-Session-Id vem do cliente, e quem
 * trocar o cabeçalho a cada chamada cai sempre num balde novo. O que segura
 * abuso de verdade é o teto por IP (o IP que o nginx escreve, ver getClientIP).
 * Calibrar os números com o que mcp_requests mostrar.
 */
const LIMITES: Record<TipoDeFerramenta, { conexao: { limit: number; windowMs: number }; ip: { limit: number; windowMs: number } }> = {
  leitura: { conexao: { limit: 60, windowMs: 60_000 }, ip: { limit: 300, windowMs: 60_000 } },
  escrita: { conexao: { limit: 5, windowMs: 3_600_000 }, ip: { limit: 60, windowMs: 3_600_000 } },
}

function registrar(r: RegistroDeChamada): void {
  // Medição, não caminho crítico: falha aqui não pode derrubar a resposta.
  db.insertInto('mcp_requests')
    .values({
      metodo: r.metodo,
      ferramenta: r.ferramenta,
      cliente: r.cliente,
      resultados: r.resultados,
      sucesso: r.sucesso,
      erro: r.erro,
      duracao_ms: r.duracaoMs,
    })
    .execute()
    .catch(err => console.error('[mcp] falha ao gravar mcp_requests:', err instanceof Error ? err.message : err))
}

export async function POST(request: NextRequest) {
  let corpo: unknown
  try {
    corpo = await request.json()
  } catch {
    // -32700: parse error, conforme JSON-RPC 2.0.
    return Response.json(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON inválido' } },
      { status: 400 },
    )
  }

  const ip = getClientIP(request)
  const sessao = request.headers.get('mcp-session-id')
  const conexao = `${ip}:${sessao ?? 'sem-sessao'}`

  const resposta = await tratarRequisicao(corpo, sessao, {
    ferramentas,
    limitar: tipo =>
      checkRateLimit(conexao, { ...LIMITES[tipo].conexao, prefix: `mcp-${tipo}` }).success &&
      checkRateLimit(ip, { ...LIMITES[tipo].ip, prefix: `mcp-${tipo}-ip` }).success,
    registrar,
    uuid: () => randomUUID(),
    agoraMs: () => Date.now(),
  })

  if (resposta.corpo === null) return new Response(null, { status: resposta.status, headers: resposta.cabecalhos })
  return Response.json(resposta.corpo, { status: resposta.status, headers: resposta.cabecalhos })
}

/**
 * O servidor não abre fluxo SSE: toda resposta vai no corpo do POST. Pela
 * especificação do Streamable HTTP, GET sem SSE responde 405.
 */
export async function GET() {
  return new Response('Use POST (MCP Streamable HTTP). Documentação: /api/mcp/docs', {
    status: 405,
    headers: { Allow: 'POST', 'Content-Type': 'text/plain; charset=utf-8' },
  })
}

/** Sem estado de sessão no servidor: não há o que encerrar. */
export async function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: 'POST' } })
}
