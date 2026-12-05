import { fotoPerdida } from './fotos-perdidas'
import { trocarStorageLegado } from './url-legada'

/**
 * Pedido ao otimizador (/_next/image) de uma foto do storage do Supabase antigo.
 *
 * O projeto foi apagado e as páginas já não citam esses endereços (url-legada.ts
 * troca na leitura), mas os robôs que os guardaram (Bing, Apple e outros)
 * seguiam pedindo e recebiam 500: o otimizador tentava baixar de um endereço
 * que não existe mais.
 *  - foto que se perdeu (fotos-perdidas.ts): 410, para o robô esquecer;
 *  - foto que veio para o /media: 308 para o mesmo pedido com o endereço novo.
 * Qualquer outro pedido: null (segue normal).
 */
export type RespostaDaImagemLegada = { status: 410 } | { status: 308; destino: URL }

const STORAGE_DO_SUPABASE = /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\//

export function respostaDaImagemLegada(pedido: URL): RespostaDaImagemLegada | null {
  if (pedido.pathname !== '/_next/image') return null
  const url = pedido.searchParams.get('url')
  if (!url || !STORAGE_DO_SUPABASE.test(url)) return null
  if (fotoPerdida(url)) return { status: 410 }
  const destino = new URL(pedido.toString())
  destino.searchParams.set('url', trocarStorageLegado(url))
  return { status: 308, destino }
}
