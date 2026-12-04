'use client'

/**
 * Campo de busca do estoque em cada coluna de /comparar (a Shift usa uma
 * lista com busca; aqui é um combobox de texto). Ao ganhar foco, o campo
 * esvazia e lista o estoque; digitar filtra por todas as palavras, sem
 * acento. Com carro escolhido, mostra o nome dele até ganhar foco.
 *
 * Teclado como o do `sort-dropdown`: setas andam, Enter escolhe, Escape fecha.
 * A fonte é de 16 px (`text-base`): menor que isso, o iPhone dá zoom
 * (campos-no-celular.test.ts).
 */

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { filtrarOpcoes, type OpcaoDoEstoque } from '@/lib/comparar-veiculos'
import { cn } from '@/lib/utils'

interface BuscaDeVeiculoProps {
	rotulo: string
	opcoes: OpcaoDoEstoque[]
	excluir: string[]
	valorAtual: string
	onEscolher: (slug: string) => void
}

export function BuscaDeVeiculo({ rotulo, opcoes, excluir, valorAtual, onEscolher }: BuscaDeVeiculoProps) {
	const id = useId()
	const campo = useRef<HTMLInputElement>(null)
	const [termo, setTermo] = useState('')
	const [aberto, setAberto] = useState(false)
	const [foco, setFoco] = useState(0)

	const filtradas = useMemo(() => filtrarOpcoes(opcoes, termo, excluir), [opcoes, termo, excluir])

	// A opção marcada pelas setas fica à vista: a lista mostra umas seis de
	// sessenta e tantas, e o Enter escolhia um carro que não aparecia.
	useEffect(() => {
		if (aberto) document.getElementById(`${id}-${foco}`)?.scrollIntoView({ block: 'nearest' })
	}, [aberto, foco, id])

	function fechar() {
		setAberto(false)
		setTermo('')
		setFoco(0)
	}

	function escolher(opcao: OpcaoDoEstoque) {
		onEscolher(opcao.slug)
		fechar()
	}

	function tecla(e: KeyboardEvent<HTMLInputElement>) {
		if (e.key === 'ArrowDown') {
			e.preventDefault()
			setAberto(true)
			setFoco((f) => Math.min(f + 1, Math.max(filtradas.length - 1, 0)))
		} else if (e.key === 'ArrowUp') {
			e.preventDefault()
			setFoco((f) => Math.max(f - 1, 0))
		} else if (e.key === 'Enter') {
			if (aberto && filtradas[foco]) {
				e.preventDefault()
				escolher(filtradas[foco])
			}
		} else if (e.key === 'Escape') {
			fechar()
		}
	}

	return (
		<div className="relative">
			<label htmlFor={`${id}-campo`} className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-foreground-secondary">
				{rotulo}
			</label>
			<input
				ref={campo}
				id={`${id}-campo`}
				type="text"
				role="combobox"
				aria-expanded={aberto}
				aria-controls={aberto ? `${id}-lista` : undefined}
				aria-autocomplete="list"
				aria-activedescendant={aberto && filtradas[foco] ? `${id}-${foco}` : undefined}
				autoComplete="off"
				placeholder="Buscar no estoque"
				value={aberto ? termo : valorAtual}
				onFocus={() => {
					setTermo('')
					setFoco(0)
					setAberto(true)
				}}
				onChange={(e) => {
					setTermo(e.target.value)
					setFoco(0)
					setAberto(true)
				}}
				onBlur={fechar}
				onKeyDown={tecla}
				className="h-12 w-full truncate rounded-xl border border-border/50 bg-background-card px-4 text-base text-foreground transition-all placeholder:text-foreground-secondary/70 hover:border-border focus:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/10"
			/>
			{aberto && (
				<ul
					id={`${id}-lista`}
					role="listbox"
					aria-label={`Carros do estoque para o ${rotulo}`}
					className="absolute left-0 right-0 top-full z-30 mt-2 max-h-80 overflow-y-auto rounded-xl border border-border bg-background-card py-1.5 shadow-[0_8px_40px_rgba(0,0,0,0.12)]"
				>
					{filtradas.length === 0 ? (
						<li className="px-4 py-3 text-sm text-foreground-secondary">Nenhum carro do estoque com esse nome.</li>
					) : (
						filtradas.map((opcao, i) => (
							<li
								key={opcao.slug}
								id={`${id}-${i}`}
								role="option"
								aria-selected={i === foco}
								// Sem isto, o campo perde o foco (e fecha a lista) antes do clique.
								onMouseDown={(e) => e.preventDefault()}
								// Escolha com o dedo ou o mouse solta o campo: no celular, o
								// teclado fechava só com outro toque e cobria a tabela. Pelo
								// teclado (Enter), o foco fica onde está.
								onClick={() => {
									escolher(opcao)
									campo.current?.blur()
								}}
								onMouseEnter={() => setFoco(i)}
								className={cn('cursor-pointer px-4 py-2.5', i === foco && 'bg-background-soft')}
							>
								<span className="block text-sm font-medium text-foreground">{opcao.nome}</span>
								<span className="block text-xs text-foreground-secondary">{opcao.detalhe}</span>
							</li>
						))
					)}
				</ul>
			)}
		</div>
	)
}
