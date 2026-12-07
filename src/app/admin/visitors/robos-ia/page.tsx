import { redirect } from 'next/navigation'
import { getCurrentAdmin } from '@/lib/admin-auth'
import { VisitorsNav } from '../visitors-nav'
import { RobosIaPainel } from './robos-ia-painel'

export const metadata = {
	title: 'Robôs de IA · Visitor Intelligence',
	description: 'Quais páginas os robôs de IA leram, dia a dia',
}

// Handoff de AEO, 06/12/2026, M1. O acesso por seção é o das outras abas de
// Visitantes (layout do admin); a agência não chega aqui (middleware).
export default async function RobosIaPage() {
	const admin = await getCurrentAdmin()
	if (!admin) redirect('/admin/login')

	return (
		<div className="space-y-6 p-4 md:p-6">
			<header>
				<h1 className="text-2xl font-semibold text-foreground">Robôs de IA</h1>
				<p className="mt-1 text-sm text-foreground-secondary">
					Quais páginas os robôs do ChatGPT, Claude, Perplexity, Meta e companhia leram, dia a dia. É
					onde se vê se uma página nova já chegou aos assistentes de IA. A contagem sai do log do
					servidor, uma vez por dia.
				</p>
			</header>
			<VisitorsNav />
			<RobosIaPainel />
		</div>
	)
}
