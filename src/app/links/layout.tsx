import type { Metadata } from 'next'
import { IMAGEM_COMPARTILHAMENTO } from '@/lib/seo/page-metadata'
import { SITE_URL } from '@/lib/constants'

// Atalho do link da bio: fora do índice, mas com os links seguidos (são do
// próprio site). O openGraph daqui substitui o do layout raiz inteiro, então
// a imagem da prévia precisa estar aqui também (sem ela, link sem foto).
export const metadata: Metadata = {
  title: 'Links | Attra Veículos',
  description:
    'Seu hub de acesso rápido à Attra Veículos. Fale com um especialista no WhatsApp, veja nossos veículos premium e conheça nosso showroom.',
  robots: {
    index: false,
    follow: true,
  },
  alternates: { canonical: `${SITE_URL}/links` },
  openGraph: {
    title: 'Links da Attra Veículos',
    description:
      'Curadoria de veículos nacionais, importados e esportivos, com showroom em Uberlândia e entregas em todo o Brasil.',
    type: 'website',
    images: [IMAGEM_COMPARTILHAMENTO],
  },
}

export default function LinksLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <>{children}</>
}
