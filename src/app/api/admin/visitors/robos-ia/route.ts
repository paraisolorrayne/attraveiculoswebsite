import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { adminComAcessoA } from '@/lib/auth/guard-api'
import { lerPainelRobosIa } from '@/lib/robos-ia-db'
import { normalizarCaminho } from '@/lib/robos-ia-log'
import { diasDaUrl } from '@/app/admin/visitors/periodos'

// Robôs de IA por dia, lidos do log do nginx pelo cron attra-robos-ia (handoff de
// AEO, 06/12/2026, M1). Só o painel da Attra: a agência não tem esta aba, e o
// middleware já a barra em todo /api/admin fora da área dela.
export async function GET(request: NextRequest) {
	try {
		const admin = await adminComAcessoA('/admin/visitors')
		if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

		const params = new URL(request.url).searchParams
		const dias = diasDaUrl(params.get('dias'))
		const caminho = normalizarCaminho(params.get('caminho'))

		const painel = await lerPainelRobosIa(db, { dias, caminho })
		return NextResponse.json({ periodo: { dias }, ...painel })
	} catch (error) {
		console.error('[Visitors Robôs IA API] Error:', error)
		return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
	}
}
