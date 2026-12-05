import { MODELOS } from './modelos'
import { SEO_BRANDS } from '../seo-brands'

/**
 * Página da marca (/comprar/<marca>/<modelo>) equivalente a uma página de
 * modelo (/comprar/modelo/<slug>), quando existe.
 *
 * As duas disputavam a mesma busca (Porsche 911, Cayenne, Macan, BMW M3, X5 e
 * X6). Decisão dela em 05/12/2026: ficam as da marca. A de modelo com
 * equivalente redireciona (301) e sai do sitemap; os links vão direto.
 */
export function paginaDaMarcaDoModelo(slugDoModelo: string): string | null {
  const modelo = MODELOS.find((m) => m.slug === slugDoModelo)
  if (!modelo) return null
  const marca = SEO_BRANDS.find((b) => b.name.toLowerCase() === modelo.brand.toLowerCase())
  if (!marca) return null
  const equivalente = marca.models.find(
    (m) => `${marca.slug}-${m.slug}` === modelo.slug || m.name.toLowerCase() === modelo.model.toLowerCase(),
  )
  return equivalente ? `/comprar/${marca.slug}/${equivalente.slug}` : null
}

/** Para onde um link de modelo deve apontar: a da marca, se houver. */
export function enderecoDoModelo(slugDoModelo: string): string {
  return paginaDaMarcaDoModelo(slugDoModelo) ?? `/comprar/modelo/${slugDoModelo}`
}
