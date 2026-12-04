// Verificação de domínio do Muse: o Muse confere que este caminho responde 200,
// em texto puro, só com a linha abaixo. Rota e não arquivo em public/: sem
// extensão, o arquivo estático não sairia como text/plain. Apagar esta rota pode
// desfazer a verificação. Ver docs/agentes-ia/pacote-muse.md.
export const dynamic = 'force-static'

const DESAFIO = 'muse-challenge=6df92e18fae966ebd6e1e7ab614075aeb28b6822dcd53677be065fd766fd7346'

export function GET() {
	return new Response(DESAFIO, {
		headers: { 'Content-Type': 'text/plain; charset=utf-8' },
	})
}
