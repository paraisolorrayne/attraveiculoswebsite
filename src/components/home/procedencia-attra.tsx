import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { Container } from '@/components/ui/container'
import { CabecalhoSecao } from '@/components/ui/cabecalho-secao'
import { VERIFICACOES_DA_ATTRA } from '@/lib/procedencia-attra'

/**
 * Procedência na home (melhorias de 27/11/2026: "destacar a procedência dos
 * carros, que é o diferencial que nenhum concorrente comunica").
 *
 * Até então a home só dizia "Procedência antes de pressa", um dos três
 * princípios da seção "Por que a Attra", sem dizer o que é verificado. Aqui
 * vão as cinco verificações de /garantia-e-procedencia (mesma lista do bloco
 * da ficha) e o que a pessoa pode pedir: o laudo e o histórico do carro, pela
 * ficha de cada um.
 */
export function ProcedenciaAttra() {
  return (
    <section id="procedencia" className="border-t border-border bg-background py-20 lg:py-28">
      <Container className="max-w-[max(80%,1280px)]">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div data-revelar>
            <CabecalhoSecao
              rotulo="Procedência"
              titulo={<>O que a Attra verifica <span className="text-foreground/65">antes de vender cada carro.</span></>}
              texto="A mesma verificação vale para todo carro do estoque. Na página de cada um, você pede o laudo e o histórico daquele carro."
            />
            <Link
              href="/garantia-e-procedencia"
              className="alvo-toque mt-6 inline-flex items-center gap-2 text-[15px] font-medium text-foreground hover:text-primary"
            >
              Como a Attra verifica cada carro <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <ul data-revelar className="self-end border-t border-border">
            {VERIFICACOES_DA_ATTRA.map((item) => (
              <li key={item} className="flex items-start gap-4 border-b border-border py-5 text-[17px] leading-relaxed text-foreground">
                <Check className="mt-1 h-5 w-5 flex-shrink-0 text-primary" aria-hidden="true" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  )
}
