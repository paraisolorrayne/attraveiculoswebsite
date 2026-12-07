// Verificação de domínio do plugin da Attra no ChatGPT (portal de plugins da
// OpenAI). O portal gera um token e confere que
// https://attraveiculos.com.br/.well-known/openai-apps-challenge responde só com
// ele, em texto puro: sem JSON, sem lista, sem nada a mais.
//
// O token vem de OPENAI_APPS_CHALLENGE no .env.production: quando o portal
// entregar o token, basta pôr a variável e reiniciar o site, sem mudar código.
// Sem a variável, 404 (nada para verificar). Rota e não arquivo em public/, como
// a do Muse: sem extensão, o arquivo estático não sairia como text/plain. Apagar
// esta rota depois de verificado pode desfazer a verificação. Ver
// docs/agentes-ia/plugin-chatgpt/README.md.
export const dynamic = 'force-dynamic'

export function GET() {
	const token = (process.env.OPENAI_APPS_CHALLENGE ?? '').trim()
	return new Response(token || 'Not found', {
		status: token ? 200 : 404,
		headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
	})
}
