// Handlers do Auth.js (login/logout/callback). Ver src/auth.ts.
import type { NextRequest } from 'next/server'
import { handlers } from '@/auth'
import { ehLoginPorFora } from '@/lib/auth/login-por-fora'

export const { GET } = handlers

// O login do painel passa por /api/admin/login (com limite de tentativas).
// POST de fora direto na checagem de senha do Auth.js não tem limite: fechado.
export async function POST(request: NextRequest) {
  if (ehLoginPorFora(request.url)) {
    return new Response('Not Found', { status: 404 })
  }
  return handlers.POST(request)
}
