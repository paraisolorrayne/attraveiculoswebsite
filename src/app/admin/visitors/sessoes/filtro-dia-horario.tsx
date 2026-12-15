'use client'

import { useRef, type FormEvent } from 'react'
import { CalendarClock } from 'lucide-react'
import { diaAnterior, diaEmBrasilia, lerDia, lerHora, type FiltroHorario } from '@/lib/visitors/filtro-horario'

type Mudancas = Record<string, string | undefined>

const CAMPO =
	'rounded-lg border border-border bg-background-card px-2.5 py-1.5 text-sm text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/50'
const BOTAO =
	'flex min-h-10 items-center rounded-full border border-border bg-background-card px-4 text-sm font-medium text-foreground transition-colors hover:border-foreground-secondary'

/**
 * Dia e faixa de horário da lista de sessões (15/12/2026). Para achar uma
 * visita sem o id: "entrou hoje, lá pelas 14h".
 *
 * Os campos são nativos (o navegador mostra calendário e relógio, ninguém
 * precisa saber formato) e NÃO controlados: a URL é a fonte de verdade, e a
 * `key` recria os campos quando ela muda por fora (chip removido, "limpar
 * tudo", atalho). Controlar o campo de hora pela URL faria ele pular enquanto
 * a pessoa ainda está digitando os minutos. Por isso o filtro só vale ao
 * clicar em Filtrar (ou Enter).
 *
 * "Hoje" e "Ontem" calculam o dia só no clique, no fuso de Brasília: nada de
 * data na renderização, que no servidor e no navegador podia sair diferente
 * (React #418).
 */
export function FiltroDiaHorario({
	dia,
	de,
	ate,
	entendido,
	onAplicar,
}: {
	dia: string
	de: string
	ate: string
	entendido: (FiltroHorario & { descricao: string }) | null
	onAplicar: (mudancas: Mudancas) => void
}) {
	const form = useRef<HTMLFormElement>(null)

	const lido = (nome: string) => String(new FormData(form.current ?? undefined).get(nome) ?? '')

	const aplicar = (mudancas: Partial<Mudancas> = {}) =>
		onAplicar({
			dia: lerDia(lido('dia')),
			hora_de: lerHora(lido('hora_de')),
			hora_ate: lerHora(lido('hora_ate')),
			...mudancas,
		})

	const aoEnviar = (e: FormEvent) => {
		e.preventDefault()
		aplicar()
	}

	const algum = !!(dia || de || ate)

	return (
		<form
			ref={form}
			key={`${dia}|${de}|${ate}`}
			onSubmit={aoEnviar}
			className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-background-card/50 px-4 py-3"
			aria-label="Filtrar por dia e horário"
		>
			<div className="flex items-center gap-2 self-center text-sm font-medium text-foreground">
				<CalendarClock className="h-4 w-4 text-foreground-secondary" aria-hidden />
				Dia e horário
			</div>

			<label className="flex flex-col gap-1 text-xs text-foreground-secondary">
				Dia
				<input name="dia" type="date" defaultValue={dia} className={CAMPO} />
			</label>
			<button type="button" className={BOTAO} onClick={() => aplicar({ dia: diaEmBrasilia() })}>
				Hoje
			</button>
			<button type="button" className={BOTAO} onClick={() => aplicar({ dia: diaAnterior(diaEmBrasilia()) })}>
				Ontem
			</button>

			<label className="flex flex-col gap-1 text-xs text-foreground-secondary">
				De
				<input name="hora_de" type="time" defaultValue={de} className={CAMPO} />
			</label>
			<label className="flex flex-col gap-1 text-xs text-foreground-secondary">
				Até
				<input name="hora_ate" type="time" defaultValue={ate} className={CAMPO} />
			</label>

			<button type="submit" className={`${BOTAO} border-primary bg-primary text-white hover:border-primary`}>
				Filtrar
			</button>
			{algum && (
				<button
					type="button"
					className="min-h-10 text-sm text-primary hover:underline"
					onClick={() => onAplicar({ dia: undefined, hora_de: undefined, hora_ate: undefined })}
				>
					Limpar dia e horário
				</button>
			)}

			{entendido && (
				<p className="basis-full text-sm text-foreground-secondary">
					Mostrando <strong className="text-foreground">{entendido.descricao}</strong>, no horário de Brasília.
					{entendido.dia && ' O dia escolhido vale no lugar do período.'}
				</p>
			)}
		</form>
	)
}
