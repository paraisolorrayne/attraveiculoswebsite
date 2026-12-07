import type { NextConfig } from "next";
import { POSTS_CONSOLIDADOS } from "./src/lib/blog-consolidacao";
import { PAGINAS_LEGADAS, POSTS_WP_NA_RAIZ } from "./src/lib/seo/urls-legadas";

// Security headers configuration
const securityHeaders = [
  // Prevent XSS attacks by controlling resource loading
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      // Scripts: self, inline (for Next.js), eval (for dev), and trusted CDNs.
      // bzrcdn.openai.com é o SDK do pixel da OpenAI (components/analytics/openai-pixel.tsx),
      // que ficou bloqueado de 08/08 a 26/11/2026 por faltar aqui. Script de medição
      // novo entra nesta lista no mesmo commit (src/lib/__tests__/csp-medicao.test.ts confere).
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://www.youtube.com https://s.ytimg.com https://connect.facebook.net https://static.hotjar.com https://script.hotjar.com https://*.clarity.ms https://clarity.ms https://www.instagram.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://www.google.com https://www.google.com.br https://bzrcdn.openai.com",
      // Styles: self and inline (required for styled-components/emotion/tailwind)
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      // Images: self, data URIs, blobs, and external sources
      "img-src 'self' data: blob: https: http:",
      // Fonts: self and Google Fonts
      "font-src 'self' https://fonts.gstatic.com data:",
      // Connect: API endpoints and analytics.
      // www.facebook.com: o pixel da Meta só manda por imagem o evento de até 2.048
      // caracteres (32 mil no app do Instagram e do Facebook). Os do site têm de 6 a
      // 13 mil, então fora do app vão por sendBeacon ou fetch. Sem isto, nenhum evento
      // de quem navega no Chrome ou no Safari chegava à Meta.
      // bzrcdn.openai.com: de onde o SDK da OpenAI baixa a configuração do pixel.
      // bzr.openai.com: para onde ele manda os eventos.
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://analytics.google.com https://*.google-analytics.com https://region1.google-analytics.com https://*.hotjar.com https://*.hotjar.io wss://*.hotjar.com https://api.resend.com https://*.clarity.ms https://clarity.ms wss://*.clarity.ms https://www.instagram.com https://graph.instagram.com https://www.googletagmanager.com https://googleads.g.doubleclick.net https://www.googleadservices.com https://*.googleadservices.com https://www.google.com https://*.google.com https://www.google.com.br https://*.google.com.br https://*.doubleclick.net https://*.googlesyndication.com https://www.facebook.com https://bzrcdn.openai.com https://bzr.openai.com",
      // Frames: YouTube embeds, Instagram embeds, Google Ads, and same origin.
      // www.facebook.com: iframe escondido que recebe o POST de reserva do pixel da Meta.
      "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://www.instagram.com https://td.doubleclick.net https://www.googletagmanager.com https://www.facebook.com",
      // Media: self and external sources
      "media-src 'self' https: blob:",
      // Objects: none (no Flash/plugins)
      "object-src 'none'",
      // Base URI: self only
      "base-uri 'self'",
      // Form actions: o próprio site e o POST de reserva do pixel da Meta, que o
      // fbevents.js usa quando sendBeacon e fetch falham.
      "form-action 'self' https://www.facebook.com",
      // Frame ancestors: prevent clickjacking
      "frame-ancestors 'self'",
      // Upgrade insecure requests in production
      process.env.NODE_ENV === 'production' ? "upgrade-insecure-requests" : "",
    ].filter(Boolean).join('; ')
  },
  // Prevent MIME type sniffing
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff'
  },
  // Prevent clickjacking
  {
    key: 'X-Frame-Options',
    value: 'SAMEORIGIN'
  },
  // Control referrer information
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin'
  },
  // Control browser features/APIs
  {
    key: 'Permissions-Policy',
    value: [
      'camera=()',
      'microphone=()',
      'geolocation=(self)',
      'interest-cohort=()',
      'payment=(self)',
      'usb=()',
      'magnetometer=()',
      'gyroscope=()',
      'accelerometer=()',
    ].join(', ')
  },
  // Force HTTPS (only in production)
  ...(process.env.NODE_ENV === 'production' ? [{
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains; preload'
  }] : []),
  // Prevent XSS in older browsers
  {
    key: 'X-XSS-Protection',
    value: '1; mode=block'
  },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  // O deploy constrói em outra pasta (NEXT_DIST_DIR=.next-novo) enquanto o
  // site segue servindo .next, e troca as duas no fim (deploy/deploy-vps.sh).
  distDir: process.env.NEXT_DIST_DIR || '.next',
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  // Strip console.log/info/debug in production builds (keep error/warn for monitoring)
  compiler: {
    removeConsole: process.env.NODE_ENV === 'production'
      ? { exclude: ['error', 'warn'] }
      : false,
  },
  // Disable source maps in production for security
  productionBrowserSourceMaps: false,
  // Powered by header removal
  poweredByHeader: false,

  // Metadados (title, description, robots, canonical) sempre no <head>, para
  // todo user-agent. Por padrão o Next "transmite" os metadados depois do
  // conteúdo para quem executa JS — e trata o Googlebot assim. Nas rotas com
  // loading.tsx (o post do blog) isso punha o canonical no <body>, onde o
  // Google o ignora: em 14/10/2026, os 148 posts estavam assim, e o Search
  // Console tinha 106 páginas em "Cópia sem página canônica selecionada pelo
  // usuário". O post também perdeu o loading.tsx (ver blog/[slug]/page.tsx);
  // isto garante o <head> para qualquer rota que ainda tenha um.
  htmlLimitedBots: /.*/,

  // Chave do IndexNow na raiz (/{chave}.txt), servida por src/app/indexnow/[arquivo].
  // `afterFiles` (o padrão) roda depois de llms.txt, robots.txt e public/, mas
  // antes da rota dinâmica [brand]; a rota devolve 404 se não for a chave da env.
  async rewrites() {
    return [
      { source: '/:arquivo([A-Za-z0-9-]{8,128}\\.txt)', destination: '/indexnow/:arquivo' },
    ]
  },

  // 301 Redirects for old URLs (SEO - permanent redirects)
  async redirects() {
    return [
      // www → domínio sem www. O www respondia 200 com o mesmo conteúdo
      // (20/10/2026); o canonical apontava certo, mas são dois hosts para o
      // robô rastrear e para links externos dividirem. Depende de o nginx
      // repassar o Host (proxy_set_header Host $host); sem isso a regra só não
      // dispara. A query string segue junto.
      {
        source: '/:path*',
        has: [{ type: 'host' as const, value: 'www.attraveiculos.com.br' }],
        destination: 'https://attraveiculos.com.br/:path*',
        permanent: true,
      },
      // Posts duplicados do blog → o que ficou de cada grupo (ver src/lib/blog-consolidacao.ts).
      // Aqui e não na página: a rota do post tem loading.tsx, e um redirect
      // durante o streaming sairia com HTTP 200. 301, não o 308 do
      // `permanent: true`: os dois são permanentes, e o handoff de AEO
      // (06/12/2026, C2) pede 301 no critério de aceite.
      ...Object.entries(POSTS_CONSOLIDADOS).map(([duplicado, mantido]) => ({
        source: `/blog/${duplicado}`,
        destination: `/blog/${mantido}`,
        statusCode: 301 as const,
      })),
      // Endereços do WordPress antigo com equivalente no site atual (ver
      // src/lib/seo/urls-legadas.ts). Post consolidado vai direto para o que
      // ficou, sem passar por dois redirects.
      ...POSTS_WP_NA_RAIZ.map(slug => ({
        source: `/${slug}`,
        destination: `/blog/${POSTS_CONSOLIDADOS[slug] ?? slug}`,
        permanent: true,
      })),
      ...Object.entries(PAGINAS_LEGADAS).map(([source, destination]) => ({
        source,
        destination,
        permanent: true,
      })),
      // Old /estoque → /veiculos (premium rebrand)
      {
        source: '/estoque',
        destination: '/veiculos',
        permanent: true,
      },
      // Landing de importação descontinuada: a URL segue indexada no Google
      // (auditoria SEO/GEO de 01/08/2026, item P1.10) e hoje responde 404, então
      // o 301 devolve o sinal para a página viva de importação.
      // O :path* cobre a variante com barra final e qualquer sufixo herdado
      // que ainda apareça em links externos (ex.: /lp-importacao/obrigado).
      {
        source: '/lp-importacao',
        destination: '/importacao-de-veiculos-de-luxo',
        permanent: true,
      },
      {
        source: '/lp-importacao/:path*',
        destination: '/importacao-de-veiculos-de-luxo',
        permanent: true,
      },
      // Old brand pages → vehicles filter
      {
        source: '/marca/:brand',
        destination: '/veiculos?marca=:brand',
        permanent: true,
      },
      // Old model pages → vehicles
      {
        source: '/modelo/:model',
        destination: '/veiculos',
        permanent: true,
      },
      // Old pagination pattern
      {
        source: '/estoque-2-2',
        destination: '/veiculos',
        permanent: true,
      },
      // Old company page → about
      {
        source: '/empresa',
        destination: '/sobre',
        permanent: true,
      },
      // Old blog posts without /blog/ prefix (specific slugs from Google Search Console)
      {
        source: '/mercedes-amg-gt63-s-e-performance-coupe-2025-a-revolucao-hibrida-da-performance',
        destination: '/blog/mercedes-amg-gt63-s-e-performance-coupe-2025-a-revolucao-hibrida-da-performance',
        permanent: true,
      },
      {
        source: '/bmw-r1300-gs-2024-a-revolucao-que-redefine-a-adventure-premium',
        destination: '/blog/bmw-r1300-gs-2024-a-revolucao-que-redefine-a-adventure-premium',
        permanent: true,
      },
      {
        source: '/lamborghini-huracan-tecnica-lp640-2-a-obra-prima-italiana-que-a-attra-veiculos-trouxe-para-o-brasil',
        destination: '/blog/lamborghini-huracan-tecnica-lp640-2-a-obra-prima-italiana-que-a-attra-veiculos-trouxe-para-o-brasil',
        permanent: true,
      },
      {
        source: '/bmw-m2-2025-a-nova-geracao-do-icone-esportivo-compacto',
        destination: '/blog/bmw-m2-2025-a-nova-geracao-do-icone-esportivo-compacto',
        permanent: true,
      },
      {
        source: '/volvo-xc90-t8-ultimate-dark-luxo-escandinavo-com-consciencia-sustentavel',
        destination: '/blog/volvo-xc90-t8-ultimate-dark-luxo-escandinavo-com-consciencia-sustentavel',
        permanent: true,
      },
      {
        source: '/mercedes-amg-gt-63-s-e-performance-2025-quando-843cv-redefinem-o-conceito-de-torque',
        destination: '/blog/mercedes-amg-gt-63-s-e-performance-2025-quando-843cv-redefinem-o-conceito-de-torque',
        permanent: true,
      },
      {
        source: '/land-rover-defender-110d-hse-lendaria-capacidade-off-road-em-versao-premium',
        destination: '/blog/land-rover-defender-110d-hse-lendaria-capacidade-off-road-em-versao-premium',
        permanent: true,
      },
      {
        source: '/audi-r8-v10-vs-ferrari-812-gts-o-duelo-dos-titas',
        destination: '/blog/audi-r8-v10-vs-ferrari-812-gts-o-duelo-dos-titas',
        permanent: true,
      },
      {
        source: '/lamborghini-aventador-roadster-a-furia-italiana-em-sua-forma-mais-pura',
        destination: '/blog/lamborghini-aventador-roadster-a-furia-italiana-em-sua-forma-mais-pura',
        permanent: true,
      },
      {
        source: '/mercedes-benz-e-300-exclusive-a-expressao-do-luxo-alemao',
        destination: '/blog/mercedes-benz-e-300-exclusive-a-expressao-do-luxo-alemao',
        permanent: true,
      },
      {
        source: '/hummer-h1-1985-um-icone-militar-para-colecionadores',
        destination: '/blog/hummer-h1-1985-um-icone-militar-para-colecionadores',
        permanent: true,
      },
      {
        source: '/duas-faces-da-liberdade-bmw-z4-30i-e-430i-cabriolet',
        destination: '/blog/duas-faces-da-liberdade-bmw-z4-30i-e-430i-cabriolet',
        permanent: true,
      },
      {
        source: '/porsche-911-targa-4-gts-a-perfeita-fusao-entre-design-iconico-e-performance-extraordinaria',
        destination: '/blog/porsche-911-targa-4-gts-a-perfeita-fusao-entre-design-iconico-e-performance-extraordinaria',
        permanent: true,
      },
      {
        source: '/bmw-m2-a-revolucao-da-nova-geracao-g87',
        destination: '/blog/bmw-m2-a-revolucao-da-nova-geracao-g87',
        permanent: true,
      },
      // Old vehicle URLs with specific slugs → vehicles (vehicles may have been sold)
      {
        source: '/veiculo/ferrari-sf90-spider-2024-0km',
        destination: '/veiculos?marca=Ferrari',
        permanent: true,
      },
      {
        source: '/veiculo/porsche-718-boxster-2023-scp-8a88',
        destination: '/veiculos?marca=Porsche',
        permanent: true,
      },
      {
        source: '/veiculo/lamborghini-aventador-roadster-2015-bsy-2122',
        destination: '/veiculos?marca=Lamborghini',
        permanent: true,
      },
    ]
  },

  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: '**',
      },
    ],
    // Higher quality settings for vehicle images
    qualities: [60, 75, 85, 90, 100],
    // Até 1920: é a largura das fotos da AutoConf. 2048 e 3840 só gastavam
    // conversão no servidor (o robô do Muse pedia w=3840) sem mais detalhe.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    // Image sizes for thumbnails and smaller images
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // Increase default quality
    minimumCacheTTL: 60 * 60 * 24, // 24 hours cache
  },
  // Apply security headers to all routes
  async headers() {
    return [
      {
        // Apply to all routes
        source: '/:path*',
        headers: securityHeaders,
      },
      {
        // Vídeos do hero: o nome leva a versão (hero-computador-v1.mp4), então
        // ficam um ano no cache do navegador; vídeo novo entra com nome novo.
        source: '/videos/:arquivo*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        // Extra strict headers for admin routes
        source: '/admin/:path*',
        headers: [
          ...securityHeaders,
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate, proxy-revalidate'
          },
          {
            key: 'Pragma',
            value: 'no-cache'
          },
          {
            key: 'Expires',
            value: '0'
          },
        ],
      },
      {
        // A busca responde a qualquer `q`, então cada termo é uma URL nova. O
        // robots.txt libera a rota para os assistentes que a leem pelo
        // llms.txt; o noindex impede que essas respostas virem um número sem
        // fim de páginas indexadas.
        source: '/api/vehicles/search',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex' }],
      },
      {
        // Prevent caching of API responses with sensitive data
        source: '/api/admin/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate'
          },
        ],
      },
    ];
  },
};

export default nextConfig;
