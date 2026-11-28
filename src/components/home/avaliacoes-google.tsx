'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Star } from 'lucide-react'
import { Container } from '@/components/ui/container'
import { CabecalhoSecao } from '@/components/ui/cabecalho-secao'
import { MAPA_URL } from '@/lib/constants'
import { cn } from '@/lib/utils'
import type { AvaliacoesGoogle } from '@/lib/avaliacoes-google'

type Estado =
  | { fase: 'esperando' }
  | { fase: 'ok'; dados: AvaliacoesGoogle }
  | { fase: 'indisponivel' }

const nota1 = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function Estrelas({ nota, tamanho = 'h-4 w-4' }: { nota: number; tamanho?: string }) {
  const cheias = Math.round(nota)
  return (
    <span className="inline-flex gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn(tamanho, i <= cheias ? 'fill-amber-500 text-amber-500' : 'text-foreground-secondary/40')} />
      ))}
    </span>
  )
}

/**
 * "Google Maps", como o Google exige quando o conteúdo dele aparece sem mapa:
 * sem traduzir, sem quebrar linha, 12 a 16 px, peso normal, cinza #5E5E5E (ou
 * branco no tema escuro), dentro do mesmo bloco das avaliações.
 */
function AtribuicaoGoogleMaps() {
  return (
    <span
      className="whitespace-nowrap text-[14px] font-normal text-[#5E5E5E] dark:text-white"
      style={{ fontFamily: 'Roboto, Arial, sans-serif' }}
    >
      Google Maps
    </span>
  )
}

/**
 * Nota e avaliações da Attra no Google (melhorias de 27/11/2026). A home só
 * monta esta seção quando a chave da Places API existe (ver
 * avaliacoes-google.ts).
 *
 * A consulta sai quando a seção está perto de entrar na tela, não no
 * carregamento da página: o Google não deixa guardar avaliação, então cada
 * exibição é uma consulta paga depois das 1.000 grátis do mês. Quem não rola
 * até aqui não gasta nada.
 */
export function AvaliacoesGoogleSecao() {
  const secao = useRef<HTMLElement>(null)
  const [estado, setEstado] = useState<Estado>({ fase: 'esperando' })

  useEffect(() => {
    const el = secao.current
    if (!el) return
    let desistiu = false
    const carregar = async () => {
      try {
        const resposta = await fetch('/api/avaliacoes-google', { cache: 'no-store' })
        const json = await resposta.json()
        if (!desistiu) setEstado(json?.disponivel ? { fase: 'ok', dados: json as AvaliacoesGoogle } : { fase: 'indisponivel' })
      } catch {
        if (!desistiu) setEstado({ fase: 'indisponivel' })
      }
    }
    const observador = new IntersectionObserver(
      ([entrada]) => {
        if (!entrada.isIntersecting) return
        observador.disconnect()
        void carregar()
      },
      { rootMargin: '300px 0px' },
    )
    observador.observe(el)
    return () => {
      desistiu = true
      observador.disconnect()
    }
  }, [])

  if (estado.fase !== 'ok') {
    // Esperando ou sem dados (teto do dia, erro do Google): o link para a
    // ficha no Google, sem número nenhum. Nota só aparece se veio do Google.
    return (
      <section ref={secao} id="avaliacoes" className="bg-background py-14 lg:py-16" aria-busy={estado.fase === 'esperando'}>
        <Container className="max-w-[max(80%,1280px)]">
          <a
            href={MAPA_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="alvo-toque inline-flex items-center gap-2 text-[17px] font-medium text-foreground hover:text-primary"
          >
            Ver as avaliações dos clientes da Attra no Google <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </Container>
      </section>
    )
  }

  const { nota, total, linkGoogle, avaliacoes } = estado.dados
  return (
    <section ref={secao} id="avaliacoes" className="bg-background py-20 lg:py-28">
      <Container className="max-w-[max(80%,1280px)]">
        <div className="rounded-2xl border border-border p-6 md:p-10">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <CabecalhoSecao
              rotulo="Avaliações no Google"
              titulo={<>{nota1(nota)} de 5 <span className="text-foreground/65">no Google.</span></>}
            />
            <div className="flex flex-col gap-2 lg:items-end">
              <span className="flex items-center gap-2">
                <Estrelas nota={nota} tamanho="h-5 w-5" />
                <span className="sr-only">Nota {nota1(nota)} de 5.</span>
                <span className="text-[15px] text-foreground-secondary">{total.toLocaleString('pt-BR')} avaliações</span>
              </span>
              <a
                href={linkGoogle}
                target="_blank"
                rel="noopener noreferrer"
                className="alvo-toque inline-flex items-center gap-2 text-[15px] font-medium text-foreground hover:text-primary"
              >
                Ver todas no Google <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>

          {avaliacoes.length > 0 && (
            <ul className="mt-10 grid gap-6 md:grid-cols-3">
              {avaliacoes.map((avaliacao, i) => (
                <li key={`${avaliacao.autor}-${i}`} className="flex flex-col gap-4 rounded-xl bg-background-soft p-5">
                  <div className="flex items-center gap-3">
                    {avaliacao.foto && (
                      // eslint-disable-next-line @next/next/no-img-element -- foto do autor servida pelo Google; o Google exige mostrá-la
                      <img
                        src={avaliacao.foto}
                        alt=""
                        width={40}
                        height={40}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-full"
                      />
                    )}
                    <div className="min-w-0">
                      {avaliacao.perfil ? (
                        <a href={avaliacao.perfil} target="_blank" rel="noopener noreferrer" className="font-medium text-foreground hover:text-primary">
                          {avaliacao.autor}
                        </a>
                      ) : (
                        <span className="font-medium text-foreground">{avaliacao.autor}</span>
                      )}
                      <span className="flex items-center gap-2 text-[13px] text-foreground-secondary">
                        <Estrelas nota={avaliacao.nota} tamanho="h-3.5 w-3.5" />
                        <span className="sr-only">Nota {avaliacao.nota} de 5.</span>
                        {avaliacao.quando}
                      </span>
                    </div>
                  </div>
                  <p className="line-clamp-6 text-[15px] leading-relaxed text-foreground">{avaliacao.texto}</p>
                  {avaliacao.link && (
                    <a
                      href={avaliacao.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="alvo-toque mt-auto text-[13px] font-medium text-foreground-secondary underline underline-offset-4 hover:text-foreground"
                    >
                      Ver no Google Maps
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-8 flex flex-col gap-2 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[13px] text-foreground-secondary">
              As mais relevantes segundo o Google, na ordem dele, e só as que têm texto. A Attra não escolhe quais aparecem.
            </p>
            <AtribuicaoGoogleMaps />
          </div>
        </div>
      </Container>
    </section>
  )
}
