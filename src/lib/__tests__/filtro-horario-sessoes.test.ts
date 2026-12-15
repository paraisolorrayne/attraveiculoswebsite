import { describe, expect, it } from 'vitest'
import {
	DummyDriver,
	Kysely,
	PostgresAdapter,
	PostgresIntrospector,
	PostgresQueryCompiler,
} from 'kysely'
import {
	descreverFiltroHorario,
	diaAnterior,
	diaEmBrasilia,
	faixaDoRelogio,
	filtroHorarioDaUrl,
	instanteEmBrasilia,
	intervaloDoDia,
	lerDia,
	lerHora,
} from '@/lib/visitors/filtro-horario'
import { sqlDoHorario } from '@/lib/visitors/filtro-horario-sql'

// Só compila SQL: nenhum banco por trás.
const compilador = new Kysely<unknown>({
	dialect: {
		createAdapter: () => new PostgresAdapter(),
		createDriver: () => new DummyDriver(),
		createIntrospector: db => new PostgresIntrospector(db),
		createQueryCompiler: () => new PostgresQueryCompiler(),
	},
})

const url = (q: string) => new URLSearchParams(q)

describe('lerDia e lerHora: quem digita não precisa de formato', () => {
	it('o dia vem do campo de data (AAAA-MM-DD) ou escrito à brasileira', () => {
		expect(lerDia('2026-12-15')).toBe('2026-12-15')
		expect(lerDia('15/12/2026')).toBe('2026-12-15')
		expect(lerDia('5/1/2026')).toBe('2026-01-05')
		expect(lerDia(' 2026-1-5 ')).toBe('2026-01-05')
	})

	it('recusa dia que não existe em vez de rolar para o mês seguinte', () => {
		expect(lerDia('2026-02-30')).toBeUndefined()
		expect(lerDia('31/04/2026')).toBeUndefined()
		expect(lerDia('ontem')).toBeUndefined()
		expect(lerDia('')).toBeUndefined()
		expect(lerDia(null)).toBeUndefined()
	})

	it('o horário aceita 14, 14h, 14h30, 14:30 e 9:05', () => {
		expect(lerHora('14')).toBe('14:00')
		expect(lerHora('14h')).toBe('14:00')
		expect(lerHora('14h30')).toBe('14:30')
		expect(lerHora('14:30')).toBe('14:30')
		expect(lerHora('9:05')).toBe('09:05')
		expect(lerHora('14H')).toBe('14:00')
	})

	it('recusa horário fora do relógio', () => {
		expect(lerHora('24:00')).toBeUndefined()
		expect(lerHora('14:60')).toBeUndefined()
		expect(lerHora('14:7')).toBeUndefined()
		expect(lerHora('tarde')).toBeUndefined()
	})
})

describe('filtroHorarioDaUrl', () => {
	it('lê dia, hora_de e hora_ate, já normalizados', () => {
		expect(filtroHorarioDaUrl(url('dia=15/12/2026&hora_de=14&hora_ate=15h30&canal=meta'))).toEqual({
			dia: '2026-12-15',
			de: '14:00',
			ate: '15:30',
		})
	})

	it('sem nenhum dos três (ou só com lixo), não filtra', () => {
		expect(filtroHorarioDaUrl(url('dias=7&canal=meta'))).toBeNull()
		expect(filtroHorarioDaUrl(url('dia=amanha&hora_de=99'))).toBeNull()
	})

	it('o que vier inválido cai sozinho, sem derrubar o resto', () => {
		expect(filtroHorarioDaUrl(url('dia=2026-02-30&hora_de=14'))).toEqual({ de: '14:00' })
	})
})

describe('instanteEmBrasilia: do relógio de Brasília para UTC', () => {
	it('dezembro de 2026 é UTC-3', () => {
		expect(instanteEmBrasilia('2026-12-15', '14:00').toISOString()).toBe('2026-12-15T17:00:00.000Z')
		expect(instanteEmBrasilia('2026-12-15', '00:00').toISOString()).toBe('2026-12-15T03:00:00.000Z')
	})

	it('a noite de Brasília já é o dia seguinte em UTC', () => {
		expect(instanteEmBrasilia('2026-12-15', '22:30').toISOString()).toBe('2026-12-16T01:30:00.000Z')
	})

	it('pelo fuso e não por -3 h fixo: dezembro de 2018 tinha horário de verão (UTC-2)', () => {
		expect(instanteEmBrasilia('2018-12-01', '14:00').toISOString()).toBe('2018-12-01T16:00:00.000Z')
	})
})

describe('intervaloDoDia', () => {
	it('só o dia: da meia-noite à meia-noite seguinte, no relógio de Brasília', () => {
		const i = intervaloDoDia({ dia: '2026-12-15' })!
		expect(i.inicio.toISOString()).toBe('2026-12-15T03:00:00.000Z')
		expect(i.fim.toISOString()).toBe('2026-12-16T03:00:00.000Z')
	})

	it('"até 15:00" inclui o minuto 15:00 inteiro', () => {
		const i = intervaloDoDia({ dia: '2026-12-15', de: '14:00', ate: '15:00' })!
		expect(i.inicio.toISOString()).toBe('2026-12-15T17:00:00.000Z')
		expect(i.fim.toISOString()).toBe('2026-12-15T18:01:00.000Z')
	})

	it('"até 23:59" fecha na meia-noite seguinte', () => {
		const i = intervaloDoDia({ dia: '2026-12-15', ate: '23:59' })!
		expect(i.inicio.toISOString()).toBe('2026-12-15T03:00:00.000Z')
		expect(i.fim.toISOString()).toBe('2026-12-16T03:00:00.000Z')
	})

	it('de 22:00 até 02:00 vira a madrugada seguinte, não um intervalo vazio', () => {
		const i = intervaloDoDia({ dia: '2026-12-15', de: '22:00', ate: '02:00' })!
		expect(i.inicio.toISOString()).toBe('2026-12-16T01:00:00.000Z')
		expect(i.fim.toISOString()).toBe('2026-12-16T05:01:00.000Z')
	})

	it('a virada do mês e do ano', () => {
		const i = intervaloDoDia({ dia: '2026-12-31' })!
		expect(i.fim.toISOString()).toBe('2027-01-01T03:00:00.000Z')
	})

	it('sem dia não há intervalo (a faixa vale para cada dia do período)', () => {
		expect(intervaloDoDia({ de: '14:00' })).toBeNull()
		expect(intervaloDoDia(null)).toBeNull()
	})
})

describe('faixaDoRelogio (sem dia)', () => {
	it('de 14:00 até 15:00 em qualquer dia', () => {
		expect(faixaDoRelogio({ de: '14:00', ate: '15:00' })).toEqual({ de: '14:00', ateExclusivo: '15:01', vira: false })
	})

	it('só "a partir de" vai até o fim do dia; só "até" começa à meia-noite', () => {
		expect(faixaDoRelogio({ de: '20:00' })).toEqual({ de: '20:00', ateExclusivo: '24:00', vira: false })
		expect(faixaDoRelogio({ ate: '08:00' })).toEqual({ de: '00:00', ateExclusivo: '08:01', vira: false })
	})

	it('passando da meia-noite', () => {
		expect(faixaDoRelogio({ de: '22:00', ate: '02:00' })).toEqual({ de: '22:00', ateExclusivo: '02:01', vira: true })
	})

	it('com dia, quem manda é o intervalo', () => {
		expect(faixaDoRelogio({ dia: '2026-12-15', de: '14:00' })).toBeNull()
	})
})

describe('sqlDoHorario: o filtro vai para o banco', () => {
	it('com dia, compara started_at com o intervalo em UTC', () => {
		const c = sqlDoHorario({ dia: '2026-12-15', de: '14:00', ate: '15:00' }).compile(compilador)
		expect(c.sql).toBe('(s.started_at >= $1 and s.started_at < $2)')
		expect((c.parameters as Date[]).map(d => d.toISOString())).toEqual([
			'2026-12-15T17:00:00.000Z',
			'2026-12-15T18:01:00.000Z',
		])
	})

	it('sem dia, compara a hora do relógio de Brasília', () => {
		const c = sqlDoHorario({ de: '14:00', ate: '15:00' }).compile(compilador)
		expect(c.sql).toBe(
			'((s.started_at at time zone $1)::time >= $2::time and (s.started_at at time zone $3)::time < $4::time)',
		)
		expect(c.parameters).toEqual(['America/Sao_Paulo', '14:00', 'America/Sao_Paulo', '15:01'])
	})

	it('passando da meia-noite, a condição é "ou"', () => {
		expect(sqlDoHorario({ de: '22:00', ate: '02:00' }).compile(compilador).sql).toContain(' or ')
	})

	it('sem filtro, não corta nada', () => {
		expect(sqlDoHorario(null).compile(compilador).sql).toBe('true')
	})
})

describe('diaEmBrasilia, diaAnterior e a descrição', () => {
	it('"Hoje" é o dia de Brasília, não o de UTC', () => {
		// 16/12 01:30 em UTC ainda é 15/12 22:30 em Brasília.
		expect(diaEmBrasilia(new Date('2026-12-16T01:30:00Z'))).toBe('2026-12-15')
		expect(diaAnterior('2026-01-01')).toBe('2025-12-31')
	})

	it('mostra como entendeu', () => {
		expect(descreverFiltroHorario({ dia: '2026-12-15', de: '14:00', ate: '15:00' })).toBe(
			'15/12/2026, das 14:00 às 15:00',
		)
		expect(descreverFiltroHorario({ dia: '2026-12-15' })).toBe('15/12/2026, o dia inteiro')
		expect(descreverFiltroHorario({ dia: '2026-12-15', de: '22:00', ate: '02:00' })).toBe(
			'15/12/2026, das 22:00 às 02:00 do dia seguinte',
		)
		expect(descreverFiltroHorario({ de: '01:00' })).toBe('a partir da 01:00, em cada dia do período')
		expect(descreverFiltroHorario({ ate: '15:00' })).toBe('até as 15:00, em cada dia do período')
	})
})
