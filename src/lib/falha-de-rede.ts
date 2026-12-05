/**
 * Se o erro é só um pedido que não saiu: bloqueador de anúncio, rede caindo,
 * página fechando ou tempo esgotado. Não é erro do site e não vai ao console
 * como erro (quem abre o console com um bloqueador ligado via um erro
 * vermelho por página).
 */
export function ehFalhaDeRede(erro: unknown): boolean {
  if (!erro || typeof erro !== 'object') return false
  const { name, message } = erro as { name?: unknown; message?: unknown }
  if (name === 'AbortError' || name === 'TimeoutError') return true
  return (
    name === 'TypeError' &&
    typeof message === 'string' &&
    /^(?:Failed to fetch|Load failed|fetch failed|NetworkError\b|Network request failed)/i.test(message)
  )
}
