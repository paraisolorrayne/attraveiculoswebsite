/**
 * Filtro de dia e horário da lista de sessões (pedido de 15/12/2026: "a
 * listagem tá muito grande e às vezes não consigo buscar quando ainda não
 * tenho o id da sessão"). Quem procura uma visita costuma saber QUANDO ela
 * aconteceu ("o cliente disse que entrou hoje, lá pelas 14h"), não o id.
 *
 * Tudo no relógio de Brasília, que é o relógio de quem usa o painel e o que a
 * coluna "Quando" mostra. O banco guarda `started_at` em UTC (timestamptz):
 * o dia e o horário escolhidos viram um intervalo em UTC aqui, e a consulta
 * filtra no banco, com o índice de `started_at` (o SQL fica em
 * filtro-horario-sql.ts, para a tela importar este arquivo sem levar o Kysely).
 *
 * Parâmetros da URL, como os outros filtros do painel:
 * - `dia`: o dia (o campo de data manda `2026-12-15`; `15/12/2026` também vale);
 * - `hora_de` e `hora_ate`: a faixa de horário (`14:00`, `14`, `14h`, `14h30`).
 *   O `hora_ate` inclui o minuto escrito: "até 15:00" pega 15:00:59.
 *
 * Com `dia`, o dia escolhido vale no lugar do período de N dias (um dia de
 * dois meses atrás não pode sumir porque o período padrão é 30 dias). Sem
 * `dia`, a faixa de horário vale para cada dia do período.
 */

export const FUSO_DA_ATTRA = 'America/Sao_Paulo'

export interface FiltroHorario {
	/** `AAAA-MM-DD`, no calendário de Brasília. */
	dia?: string
	/** `HH:MM`. */
	de?: string
	/** `HH:MM`, inclusive. */
	ate?: string
}

const DIA_ISO = /^(\d{4})-(\d{1,2})-(\d{1,2})$/
const DIA_BR = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/
const HORA = /^(\d{1,2})(?:\s*[:h.]\s*(\d{2})?)?\s*h?$/

function doisDigitos(n: number): string {
	return String(n).padStart(2, '0')
}

/** O dia em `AAAA-MM-DD`, ou `undefined` se não for uma data que existe. */
export function lerDia(valor: string | null | undefined): string | undefined {
	const t = (valor ?? '').trim()
	if (!t) return undefined
	const iso = t.match(DIA_ISO)
	const br = iso ? null : t.match(DIA_BR)
	if (!iso && !br) return undefined
	const ano = Number(iso ? iso[1] : br![3])
	const mes = Number(iso ? iso[2] : br![2])
	const dia = Number(iso ? iso[3] : br![1])
	if (ano < 2000 || ano > 2100) return undefined
	// 31/02 vira 03/03 no Date: conferir na volta recusa o que não existe.
	const d = new Date(Date.UTC(ano, mes - 1, dia))
	if (d.getUTCFullYear() !== ano || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return undefined
	return `${ano}-${doisDigitos(mes)}-${doisDigitos(dia)}`
}

/** O horário em `HH:MM`, ou `undefined` se não for um horário do relógio. */
export function lerHora(valor: string | null | undefined): string | undefined {
	const t = (valor ?? '').trim().toLowerCase()
	if (!t) return undefined
	const m = t.match(HORA)
	if (!m) return undefined
	const h = Number(m[1])
	const min = m[2] === undefined ? 0 : Number(m[2])
	if (h > 23 || min > 59) return undefined
	return `${doisDigitos(h)}:${doisDigitos(min)}`
}

/** Lê `dia`, `hora_de` e `hora_ate`. Sem nenhum válido, `null`. */
export function filtroHorarioDaUrl(q: URLSearchParams): FiltroHorario | null {
	const f: FiltroHorario = {}
	const dia = lerDia(q.get('dia'))
	const de = lerHora(q.get('hora_de'))
	const ate = lerHora(q.get('hora_ate'))
	if (dia) f.dia = dia
	if (de) f.de = de
	if (ate) f.ate = ate
	return dia || de || ate ? f : null
}

/** Diferença, em ms, entre o relógio de Brasília e o UTC num instante. */
function deslocamento(instante: number): number {
	const partes = new Intl.DateTimeFormat('en-US', {
		timeZone: FUSO_DA_ATTRA,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit',
	}).formatToParts(new Date(instante))
	const v = (tipo: Intl.DateTimeFormatPartTypes) => Number(partes.find(p => p.type === tipo)?.value)
	const relogio = Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute'), v('second'))
	return relogio - Math.floor(instante / 1000) * 1000
}

/**
 * O instante (UTC) em que o relógio de Brasília marca `dia` às `hora`.
 *
 * Pelo fuso, e não por "-3 h" fixo: o Brasil teve horário de verão até
 * fevereiro de 2019, e um dia de dezembro de 2018 é UTC-2.
 */
export function instanteEmBrasilia(dia: string, hora: string): Date {
	const [ano, mes, d] = dia.split('-').map(Number)
	const [h, min] = hora.split(':').map(Number)
	const relogio = Date.UTC(ano, mes - 1, d, h, min)
	// Duas passadas: o deslocamento certo é o do instante de chegada, não o
	// do relógio lido como se fosse UTC (diferem perto da troca de horário).
	const primeira = relogio - deslocamento(relogio)
	return new Date(relogio - deslocamento(primeira))
}

/** O dia seguinte, em `AAAA-MM-DD`. */
export function diaSeguinte(dia: string): string {
	const [ano, mes, d] = dia.split('-').map(Number)
	return new Date(Date.UTC(ano, mes - 1, d + 1)).toISOString().slice(0, 10)
}

/** O dia anterior, em `AAAA-MM-DD`. */
export function diaAnterior(dia: string): string {
	const [ano, mes, d] = dia.split('-').map(Number)
	return new Date(Date.UTC(ano, mes - 1, d - 1)).toISOString().slice(0, 10)
}

/** Que dia é no calendário de Brasília num instante (padrão: agora). */
export function diaEmBrasilia(agora: Date = new Date()): string {
	// en-CA formata como AAAA-MM-DD.
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: FUSO_DA_ATTRA,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).format(agora)
}

/** `15:00` → `15:01`; `23:59` → `24:00` (o fim do dia, que o `time` do Postgres aceita). */
function minutoSeguinte(hora: string): string {
	const [h, min] = hora.split(':').map(Number)
	const total = h * 60 + min + 1
	return `${doisDigitos(Math.floor(total / 60))}:${doisDigitos(total % 60)}`
}

/**
 * Com `dia`: o intervalo `[inicio, fim)` em UTC.
 *
 * "De 22:00 até 02:00" num dia vira a madrugada seguinte: ninguém escreve uma
 * faixa que termina antes de começar querendo o vazio.
 */
export function intervaloDoDia(f: FiltroHorario | null): { inicio: Date; fim: Date } | null {
	if (!f?.dia) return null
	const inicio = instanteEmBrasilia(f.dia, f.de ?? '00:00')
	if (!f.ate) return { inicio, fim: instanteEmBrasilia(diaSeguinte(f.dia), '00:00') }
	const ateExclusivo = minutoSeguinte(f.ate)
	const fimNoDia =
		ateExclusivo === '24:00'
			? instanteEmBrasilia(diaSeguinte(f.dia), '00:00')
			: instanteEmBrasilia(f.dia, ateExclusivo)
	if (fimNoDia > inicio) return { inicio, fim: fimNoDia }
	// Só chega aqui com `ate` antes de `de` (o 23:59 sempre fecha no mesmo dia).
	return { inicio, fim: instanteEmBrasilia(diaSeguinte(f.dia), ateExclusivo) }
}

/**
 * Sem `dia`: a faixa do relógio que vale em cada dia do período.
 * `vira` = a faixa passa da meia-noite (de 22:00 até 02:00).
 */
export function faixaDoRelogio(
	f: FiltroHorario | null,
): { de: string; ateExclusivo: string; vira: boolean } | null {
	if (!f || f.dia || (!f.de && !f.ate)) return null
	const de = f.de ?? '00:00'
	const ateExclusivo = f.ate ? minutoSeguinte(f.ate) : '24:00'
	return { de, ateExclusivo, vira: ateExclusivo <= de }
}

/** `2026-12-15` → `15/12/2026`, sem passar por Date (nada de fuso no meio). */
export function diaPorExtenso(dia: string): string {
	const [ano, mes, d] = dia.split('-')
	return `${d}/${mes}/${ano}`
}

const das = (h: string) => (h.startsWith('01:') ? `da ${h}` : `das ${h}`)
const as = (h: string) => (h.startsWith('01:') ? `à ${h}` : `às ${h}`)

/** Como o painel entendeu o filtro, para mostrar na tela. */
export function descreverFiltroHorario(f: FiltroHorario): string {
	let faixa: string
	if (f.de && f.ate) faixa = `${das(f.de)} ${as(f.ate)}`
	else if (f.de) faixa = `a partir ${das(f.de)}`
	else if (f.ate) faixa = `até ${f.ate.startsWith('01:') ? 'a' : 'as'} ${f.ate}`
	else faixa = ''

	if (f.dia) {
		const vira = !!(f.de && f.ate && minutoSeguinte(f.ate) <= f.de)
		if (!faixa) return `${diaPorExtenso(f.dia)}, o dia inteiro`
		return `${diaPorExtenso(f.dia)}, ${faixa}${vira ? ' do dia seguinte' : ''}`
	}
	return `${faixa}, em cada dia do período`
}
