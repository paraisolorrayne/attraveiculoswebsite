import { gerarDocumentacao } from '@/lib/mcp/documentacao'

/**
 * GET /api/mcp/docs: documentação pública do servidor MCP, em Markdown.
 * É o link que vai nas submissões à OpenAI e à Meta (Muse).
 */
export const revalidate = 3600

export function GET() {
  return new Response(gerarDocumentacao(), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  })
}
