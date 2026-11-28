import { NextRequest, NextResponse } from 'next/server'
import { buscarAvaliacoesGoogle } from '@/lib/avaliacoes-google'
import { checkRateLimit, getClientIP } from '@/lib/rate-limit'

// Avaliação do Google não pode ser guardada (termos da Places API): cada
// visita que chega na seção faz a sua consulta. Ver avaliacoes-google.ts.
export const dynamic = 'force-dynamic'

// Quem recarrega a página não gasta o teto do dia sozinho.
const POR_VISITANTE = { limit: 3, windowMs: 10 * 60 * 1000, prefix: 'avaliacoes-google' }

const SEM_CACHE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  if (!checkRateLimit(getClientIP(request), POR_VISITANTE).success) {
    return NextResponse.json({ disponivel: false, motivo: 'limite' }, { status: 429, headers: SEM_CACHE })
  }
  const resultado = await buscarAvaliacoesGoogle()
  if (resultado.estado !== 'ok') {
    return NextResponse.json({ disponivel: false, motivo: resultado.estado }, { headers: SEM_CACHE })
  }
  return NextResponse.json({ disponivel: true, ...resultado.dados }, { headers: SEM_CACHE })
}
