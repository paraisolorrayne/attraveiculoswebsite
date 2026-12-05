import { tituloDoVeiculo } from '@/lib/identidade-do-veiculo'
import { descricaoSeo } from '@/lib/seo/page-metadata'
import { formatPrice } from '@/lib/utils'
import type { Vehicle } from '@/types'

/**
 * Descrição da ficha: meta description, prévia de link (og:description) e
 * cartão do X. Uma linha com tipo, modelo, ano, cor, km, loja, cidade e preço,
 * em até 155 caracteres.
 *
 * O tipo (SUV, Cupê...) e "na Attra Veículos em Uberlândia (MG)" vêm antes do
 * preço: quando o texto passa de 155, o corte é no fim da última frase, e a
 * loja e a cidade não podem ser o que cai. Em 04/12/2026 o Muse (Meta),
 * perguntado por "SUV que não seja de portal", recomendou a GLA de outra loja
 * de Uberlândia; a ficha da Attra não dizia "SUV", e a prévia de link era o
 * texto genérico montado da AutoConf, sem a loja nem a cidade.
 *
 * Carroceria ambígua ("Cupê / Conversível") ou vazia fica de fora: dizer o
 * tipo errado seria inventar especificação.
 */
export function descricaoDaFicha(vehicle: Vehicle): string {
  const tipo = (vehicle.body_type ?? '').trim()
  const prefixo = tipo && !tipo.includes('/') ? `${tipo} ` : ''
  const nome = tituloDoVeiculo(vehicle)
  const cor = vehicle.color ? ` ${vehicle.color.toLowerCase()}` : ''
  const km = vehicle.is_new || vehicle.mileage === 0 ? '0 km' : `${vehicle.mileage.toLocaleString('pt-BR')} km`
  const preco = vehicle.price > 0 ? `, por ${formatPrice(vehicle.price)}` : ''
  return descricaoSeo(
    `${prefixo}${nome}${cor}, ${km}, na Attra Veículos em Uberlândia (MG)${preco}. Entrega em todo o Brasil.`,
  )
}
