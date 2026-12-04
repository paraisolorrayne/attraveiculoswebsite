'use client'

import { alternarGuardado, type CarroGuardado } from '@/lib/comparacao-guardada'
import { avisarLimite, guardarComparacao, lerComparacaoGuardada, useComparacaoGuardada } from '@/hooks/use-comparacao-guardada'
import { cn } from '@/lib/utils'

/**
 * Caixa "Comparar" do card de /veiculos (avaliação de UX de 04/12/2026).
 *
 * Cinza e sem fundo, na ponta da linha "ano · km · combustível", longe do
 * preço e do "Falar com consultor", que continua sendo o único vermelho do
 * card. Caixa nativa, com o nome do carro para o leitor de tela. O alvo de
 * toque tem 44 px de altura pelo respiro (`min-h-11` com `-my-3`), sem crescer
 * a linha. Com 3 carros escolhidos, a caixa não marca e a barra avisa.
 */
export function MarcarParaComparar({ carro }: { carro: CarroGuardado }) {
	const guardados = useComparacaoGuardada()
	const marcado = guardados.some((c) => c.id === carro.id)

	function alternar() {
		const { lista, cheia } = alternarGuardado(lerComparacaoGuardada(), carro)
		if (cheia) avisarLimite()
		else guardarComparacao(lista)
	}

	return (
		<label
			className={cn(
				'relative -my-3 -mr-1 ml-auto inline-flex min-h-11 cursor-pointer select-none items-center gap-2 whitespace-nowrap px-1 text-sm transition-colors',
				marcado ? 'text-foreground' : 'text-foreground-secondary hover:text-foreground',
			)}
		>
			<input
				type="checkbox"
				checked={marcado}
				onChange={alternar}
				className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-foreground"
			/>
			Comparar<span className="sr-only">{` ${carro.nome}`}</span>
		</label>
	)
}
