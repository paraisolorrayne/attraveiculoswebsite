'use client'

import { useEffect, useRef, useSyncExternalStore, type Ref } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { X } from 'lucide-react'
import { VehicleImage } from '@/components/ui/vehicle-image'
import { MAX_CARROS, linkDaComparacao } from '@/lib/comparar-veiculos'
import { semGuardado, type CarroGuardado } from '@/lib/comparacao-guardada'
import { guardarComparacao, lerComparacaoGuardada, useAvisoDeLimite, useComparacaoGuardada } from '@/hooks/use-comparacao-guardada'

const semInscricao = () => () => {}
const AVISO_DE_LIMITE = 'Já há 3 carros. Tire um para incluir este.'
// Abaixo de 390 px (iPhone SE e mini, muitos Android) as miniaturas encolhem
// para a barra caber numa linha com "Comparar 2 carros" (revisão de 04/12/2026).
const MINIATURA = 'h-[33px] w-11 min-[390px]:h-[39px] min-[390px]:w-[52px] lg:h-12 lg:w-16'

/**
 * Barra de comparação de /veiculos (avaliação de UX de 04/12/2026): aparece
 * quando a pessoa marca o primeiro carro e abre /comparar com os escolhidos.
 *
 * - No celular, fica 8 px acima da barra de abas; no computador, flutua no pé
 *   da tela, centralizada, longe do círculo do WhatsApp.
 * - Contorno escuro, nunca vermelha: a ação de venda continua sendo o
 *   WhatsApp, e o "Escolher este" de /comparar é que é vermelho.
 * - Enquanto existe, `data-barra-comparar` no <html> dá folga ao fim do rodapé
 *   e ao foco do teclado (`scroll-padding-bottom`), em motion.css. A folga
 *   segue a altura medida da barra (`--altura-barra-comparar`): com o aviso
 *   do 4º carro ela cresce, e com números fixos cobria a linha do CNPJ.
 * - Vai por portal para o <body>, como a barra de preço da ficha: um transform
 *   num ancestral faria o `position: fixed` valer para ele, e não para a tela.
 */
export function BarraDeComparacao() {
	const carros = useComparacaoGuardada()
	const aviso = useAvisoDeLimite()
	// false no servidor e na hidratação, true depois: o portal precisa do document.
	const montado = useSyncExternalStore(semInscricao, () => true, () => false)
	const visivel = montado && carros.length > 0
	const painel = useRef<HTMLDivElement>(null)

	useEffect(() => {
		if (!visivel) return
		const raiz = document.documentElement
		const barra = painel.current
		raiz.dataset.barraComparar = '1'
		const medir = () => {
			if (barra) raiz.style.setProperty('--altura-barra-comparar', `${Math.ceil(barra.getBoundingClientRect().height)}px`)
		}
		medir()
		const observador = barra && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(medir) : null
		if (barra) observador?.observe(barra)
		return () => {
			observador?.disconnect()
			delete raiz.dataset.barraComparar
			raiz.style.removeProperty('--altura-barra-comparar')
		}
	}, [visivel])

	if (!visivel) return null

	return createPortal(
		<PainelDaComparacao
			ref={painel}
			carros={carros}
			aviso={aviso}
			onTirar={(id) => guardarComparacao(semGuardado(lerComparacaoGuardada(), id))}
		/>,
		document.body,
	)
}

interface PainelDaComparacaoProps {
	carros: CarroGuardado[]
	aviso: boolean
	onTirar: (id: string) => void
	ref?: Ref<HTMLDivElement>
}

export function PainelDaComparacao({ carros, aviso, onTirar, ref }: PainelDaComparacaoProps) {
	const quantos = carros.length
	const vagas = Array.from({ length: MAX_CARROS }, (_, i) => carros[i] ?? null)

	return (
		<div
			ref={ref}
			role="region"
			aria-label="Comparação"
			className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-1/2 z-40 flex w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center gap-2 rounded-[14px] border border-border bg-background-card p-2 shadow-[0_10px_30px_rgba(0,0,0,0.18)] lg:bottom-6 lg:w-[min(640px,calc(100vw-2rem))] lg:gap-3 lg:px-3 lg:py-2.5"
		>
			<ul className="flex gap-1.5">
				{vagas.map((carro, i) =>
					carro ? (
						<li key={carro.id}>
							<button
								type="button"
								onClick={() => onTirar(carro.id)}
								aria-label={`Tirar ${carro.nome} da comparação`}
								className={`relative block overflow-hidden rounded-lg bg-background-soft ${MINIATURA}`}
							>
								<VehicleImage src={carro.foto} alt="" fill sizes="64px" className="object-cover" />
								<span
									aria-hidden="true"
									className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
								>
									<X className="h-3 w-3" />
								</span>
							</button>
						</li>
					) : (
						<li
							key={`vaga-${i}`}
							data-vaga-vazia=""
							aria-hidden="true"
							className={`rounded-lg border-[1.5px] border-dashed border-border ${MINIATURA}`}
						/>
					),
				)}
			</ul>

			{quantos >= 2 && (
				<p className="hidden flex-1 text-sm text-foreground-secondary lg:block">{`${quantos} de ${MAX_CARROS} carros`}</p>
			)}

			{/* Com 1 carro, o texto ocupa o resto da linha e quebra dentro dela, em vez de pular para outra linha. */}
			<div className={quantos >= 2 ? 'ml-auto' : 'min-w-0 flex-1 text-right'}>
				{quantos >= 2 ? (
					<Link
						href={linkDaComparacao(carros.map((c) => c.slug))}
						className="inline-flex h-11 items-center whitespace-nowrap rounded-lg border border-foreground px-3.5 text-[15px] font-medium text-foreground transition-colors hover:bg-foreground hover:text-background lg:px-5"
					>
						{/* Um trecho só: filho direto do botão flex perde o espaço do começo ("Comparar3 carros"). */}
						<span>
							Comparar<span className="hidden min-[360px]:inline">{` ${quantos} carros`}</span>
						</span>
					</Link>
				) : (
					<p className="text-sm leading-snug text-foreground-secondary">Escolha mais um carro para comparar.</p>
				)}
			</div>

			{/* Visível para quem vê; o leitor de tela ouve pela região abaixo. */}
			{aviso && (
				<p aria-hidden="true" className="basis-full text-[13px] text-foreground">
					{AVISO_DE_LIMITE}
				</p>
			)}
			<p className="sr-only" aria-live="polite">
				{aviso ? AVISO_DE_LIMITE : `${quantos} de ${MAX_CARROS} carros para comparar`}
			</p>
		</div>
	)
}
