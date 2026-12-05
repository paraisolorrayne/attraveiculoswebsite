/**
 * Login por credenciais direto na rota pública do Auth.js.
 *
 * O painel entra por /api/admin/login, que limita as tentativas por IP e chama
 * o `signIn` do Auth.js por dentro do servidor (sem passar pela rota HTTP).
 * A rota pública /api/auth/callback/credentials (e a /signin/credentials)
 * rodava a mesma checagem de senha sem limite nenhum (inspeção de segurança de
 * 29/11/2026), então fica fechada para POST de fora. Sessão, csrf e saída
 * continuam abertas.
 */
export function ehLoginPorFora(url: string): boolean {
  let caminho: string
  try {
    caminho = new URL(url).pathname
  } catch {
    return false
  }
  return /^\/api\/auth\/(?:callback|signin)\/credentials\/?$/.test(caminho)
}
