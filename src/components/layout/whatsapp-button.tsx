'use client'

import { useState, useEffect, useMemo } from 'react'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { IconeWhatsApp } from '@/components/ui/icone-whatsapp'
import { getGeoLocation, generateVehicleMessage } from '@/lib/webhook'
import { WHATSAPP_NUMBER, isSeoPage } from '@/lib/constants'
import { GeoLocation } from '@/types'
import { useVehicleContext } from '@/contexts/vehicle-context'
import { useAnalytics } from '@/hooks/use-analytics'
import { useVisitorTracking } from '@/components/providers/visitor-tracking-provider'

interface WhatsAppButtonProps {
  sourcePage?: string // Optional - will auto-detect from pathname if not provided
}

// Build a human-readable label from the SEO page path for tracking
const getSeoPageLabel = (path: string): string => {
  const slug = path.split('/').filter(Boolean).pop() || path
  return slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

// Context-aware title/subtitle/message based on page and vehicle context.
// Exportada para a aba do WhatsApp da barra do celular mandar o mesmo texto.
export function getContextMessage(sourcePage: string, vehicleBrand?: string, vehicleModel?: string) {
  if (vehicleBrand && vehicleModel) {
    return {
      title: `Interesse no ${vehicleBrand} ${vehicleModel}?`,
      subtitle: 'Fale com um consultor especializado',
      message: `Olá! Tenho interesse no ${vehicleBrand} ${vehicleModel}. Gostaria de mais informações.`,
      buttonText: 'Tenho interesse',
    }
  }

  if (isSeoPage(sourcePage)) {
    const label = getSeoPageLabel(sourcePage)
    return {
      title: 'Falar com especialista',
      subtitle: 'Atendimento direto via WhatsApp',
      message: `Olá! Vim da página "${label}" e gostaria de mais informações.`,
      buttonText: 'Abrir WhatsApp',
    }
  }

  return {
    title: 'Fale conosco',
    subtitle: 'Atendimento direto via WhatsApp',
    message: 'Olá! Gostaria de mais informações sobre os veículos disponíveis.',
    buttonText: 'Abrir WhatsApp',
  }
}

// O botão só aparece (e só aceita toque) depois deste tempo na página de entrada.
const ATRASO_BOTAO_MS = 2500

/**
 * Botão flutuante do WhatsApp.
 *
 * Desde 27/11/2026 é só o botão. O balão que abria sozinho no computador (40 s
 * depois da chegada ou na metade da página) saiu: "Tirar o popup de WhatsApp
 * que abre sozinho. O botão flutuante já cumpre esse papel." O balão não abria
 * de outro jeito; ele só existia para abrir sozinho.
 */
export function WhatsAppButton({ sourcePage }: WhatsAppButtonProps) {
  const pathname = usePathname()
  const { vehicle } = useVehicleContext()
  const { trackWhatsAppClick } = useAnalytics()
  const { getVisitorContext } = useVisitorTracking()
  const [hasInteracted, setHasInteracted] = useState(false)
  const [geoLocation, setGeoLocation] = useState<GeoLocation | null>(null)
  const [pronto, setPronto] = useState(false)

  const vehicleId = vehicle?.vehicleId
  const vehicleBrand = vehicle?.vehicleBrand
  const vehicleModel = vehicle?.vehicleModel
  const vehicleYear = vehicle?.vehicleYear

  const currentPage = sourcePage && sourcePage !== 'global' ? sourcePage : pathname

  const context = getContextMessage(currentPage, vehicleBrand, vehicleModel)

  // O botão só aparece (e só aceita toque) depois de ATRASO_BOTAO_MS da chegada.
  //
  // Medido em 02/10/2026: ~23% dos cliques no WhatsApp vinham em menos de 3 s
  // da chegada, quase todos neste botão, na página inicial, no celular — o
  // toque seguinte ao do anúncio caía onde o botão aparece. Como o componente
  // fica no layout, o atraso vale só para a página de entrada, não a cada
  // navegação interna.
  useEffect(() => {
    const timer = window.setTimeout(() => setPronto(true), ATRASO_BOTAO_MS)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    const fetchGeoLocation = async () => {
      const location = await getGeoLocation()
      if (location) setGeoLocation(location)
    }
    fetchGeoLocation()
  }, [])

  // URL wa.me memoizada — calculada de forma síncrona pra ser usada como
  // href do anchor (preserva o user-gesture do clique).
  const whatsAppUrl = useMemo(() => {
    const baseMessage =
      isSeoPage(currentPage) && !vehicleBrand
        ? context.message
        : generateVehicleMessage(vehicleBrand, vehicleModel, vehicleYear, geoLocation)
    // SEM [ref: ...] na mensagem (decisão de 05/08, reconfirmada em 05/10/2026):
    // o código aparecia no texto do cliente. A ligação conversa↔clique vai pelo
    // aviso de clique à Fykos, que leva este mesmo texto (aviso-clique-fykos.ts).
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(baseMessage)}`
  }, [currentPage, vehicleBrand, vehicleModel, vehicleYear, geoLocation, context.message])

  // Disparado pelo clique no anchor — fire-and-forget de analytics e
  // webhook. Nada aqui pode aguardar promise, senão o navegador descarta
  // o user-gesture e o popup blocker entra.
  const handleAnchorClick = () => {
    setHasInteracted(true)

    const visitorContext = getVisitorContext()

    // Analytics — síncrono (gtag/dataLayer push)
    trackWhatsAppClick(
      currentPage,
      vehicleId
        ? {
            id: vehicleId,
            name: `${vehicleBrand} ${vehicleModel}`,
            brand: vehicleBrand || '',
            price: 0,
          }
        : undefined,
      visitorContext,
    )

    // A conversão do OpenAI Ads NÃO é medida aqui. Quem mede é o ouvinte
    // delegado em openai-pixel.tsx, que cobre os 37 pontos de WhatsApp do site
    // — inclusive os 7 da ficha de veículo, que este handler não alcança.
    // Medir também aqui contaria este botão duas vezes.

    // A marcação interna (whatsapp_clicks, aviso ao CRM) NÃO é feita aqui: o
    // ouvinte global do visitor-tracking-provider já registra todo clique em
    // wa.me. Chamar trackInteraction aqui também gravava cada clique DUAS vezes
    // (117 "cliques" em 24h eram ~58 em 29/09). O veículo chega a ele pelo
    // `data-vehicle-id` do anchor.

    // O navegador segue com a navegação nativa do <a target="_blank">
  }

  // bottom respeita a safe-area (notch e barra do iPhone).
  return (
    <a
      href={whatsAppUrl}
      target="_blank"
      rel="noopener noreferrer"
      data-vehicle-id={vehicleId || undefined}
      // Alvo da regra que esconde o círculo enquanto a barra de preço da
      // ficha está na tela (celular). Ver barra-preco-ficha.tsx.
      data-whatsapp-flutuante=""
      onClick={handleAnchorClick}
      aria-hidden={!pronto}
      tabIndex={pronto ? undefined : -1}
      style={{
        bottom: 'calc(1.5rem + env(safe-area-inset-bottom))',
      }}
      className={cn(
        // Escuro nos dois temas, com o glifo do WhatsApp: o verde brigava
        // com o preto e vermelho da Attra.
        'fixed right-4 sm:right-6 z-50 flex items-center justify-center w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-neutral-950 hover:bg-neutral-800 text-white ring-1 ring-white/15 shadow-lg shadow-black/30 transition-all duration-300 hover:scale-105',
        // Invisível e sem receber toque até `pronto` — o toque não "atravessa"
        // para o WhatsApp; cai no que estiver por baixo, como se o botão não existisse.
        pronto ? 'opacity-100' : 'opacity-0 pointer-events-none',
        // Pulse-glow limitado a ~4 ciclos (8s) pra não drenar bateria
        !hasInteracted && 'animate-pulse-glow [animation-iteration-count:4]',
      )}
      aria-label="Falar pelo WhatsApp"
    >
      <IconeWhatsApp className="w-6 h-6 sm:w-7 sm:h-7" />
    </a>
  )
}
