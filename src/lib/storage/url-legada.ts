/**
 * Endereços do storage do Supabase antigo → /media do site.
 *
 * Na migração para o Postgres da VPS, os arquivos do storage foram copiados
 * para /var/www/attra-media (servidos pelo nginx em /media) e as URLs gravadas
 * no banco foram trocadas campo a campo (deploy/rewrite-storage-urls.sql). O
 * campo car_review dos posts ficou de fora: em 04/12/2026, 16 posts tinham a
 * galeria inteira no Supabase antigo, que não existe mais, e o /_next/image
 * respondia 500 em 640 fotos. A troca na leitura cobre esse e qualquer outro
 * campo que tenha sobrado, sem depender de mexer no banco.
 *
 * Das 320 fotos dessas galerias, só 52 estavam no /media (conferido em
 * 05/12/2026); as outras se perderam com o projeto e saem das galerias (ver
 * fotos-perdidas.ts).
 */

const MEDIA = (process.env.MEDIA_PUBLIC_URL || 'https://attraveiculos.com.br/media').replace(/\/$/, '')
const SUPABASE_STORAGE = /https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\//g

export function trocarStorageLegado<T>(valor: T): T {
  if (typeof valor === 'string') {
    return (valor.includes('.supabase.co/storage/') ? valor.replace(SUPABASE_STORAGE, `${MEDIA}/`) : valor) as T
  }
  if (Array.isArray(valor)) return valor.map((v) => trocarStorageLegado(v)) as T
  if (valor && typeof valor === 'object' && !(valor instanceof Date)) {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, trocarStorageLegado(v)])) as T
  }
  return valor
}
