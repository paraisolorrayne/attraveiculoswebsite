/**
 * Integração da tabela robos_ia_por_dia (migration 20261206; handoff de AEO,
 * 06/12/2026, M1) contra um Postgres real: a gravação por cima, o filtro de
 * página no SQL (o mesmo PADRAO_RECURSO do Node) e o período só o banco provam.
 *
 * Opt-in: sem TEST_DATABASE_URL é pulado.
 *   TEST_DATABASE_URL=postgres://user@127.0.0.1:5432/attra_visitors_dev \
 *     ./node_modules/.bin/vitest run src/lib/db/__tests__/robos-ia.integration.test.ts
 *
 * Só mexe nas linhas dos robôs de teste, nunca na tabela inteira.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Kysely, PostgresDialect, sql } from 'kysely'
import { Pool } from 'pg'
import type { Database } from '../types'
import { apagarAntigos, gravarContagens, lerPainelRobosIa } from '../../robos-ia-db'
import type { ContagemRoboIa } from '../../robos-ia-log'

const TEST_DB = process.env.TEST_DATABASE_URL
const MIGRATION = readFileSync(resolve(__dirname, '../../../../supabase/migrations/20261206_robos_ia_por_dia.sql'), 'utf8')

const ROBO = 'teste-integracao-bot'
const OUTRO = 'teste-integracao-outro'

function contagem(dia: string, robo: string, caminho: string, pedidos: number, extra: Partial<ContagemRoboIa> = {}): ContagemRoboIa {
	return { dia, robo, caminho, pedidos, s2xx: pedidos, s3xx: 0, s4xx: 0, s5xx: 0, s404: 0, ...extra }
}

describe.skipIf(!TEST_DB)('robos_ia_por_dia: migration, gravação e painel', () => {
	let db: Kysely<Database>
	const dia = { ontem: '', anteontem: '', ha40: '', ha500: '' }

	const limpar = () => db.deleteFrom('robos_ia_por_dia').where('robo', 'in', [ROBO, OUTRO]).execute()

	beforeAll(async () => {
		db = new Kysely<Database>({
			dialect: new PostgresDialect({ pool: new Pool({ connectionString: TEST_DB, max: 2 }) }),
		})
		// Idempotente: rodar duas vezes não pode quebrar.
		await sql.raw(MIGRATION).execute(db)
		await sql.raw(MIGRATION).execute(db)
		// As datas vêm do banco: o período do painel é calculado com o current_date dele.
		const r = await sql<typeof dia>`
			select to_char(current_date - 1, 'YYYY-MM-DD') as ontem,
				to_char(current_date - 2, 'YYYY-MM-DD') as anteontem,
				to_char(current_date - 40, 'YYYY-MM-DD') as ha40,
				to_char(current_date - 500, 'YYYY-MM-DD') as ha500
		`.execute(db)
		Object.assign(dia, r.rows[0])
		await limpar()
	})

	afterAll(async () => {
		await limpar()
		await db.destroy()
	})

	it('gravar de novo o mesmo dia substitui, não soma', async () => {
		await gravarContagens(db, [contagem(dia.ontem, ROBO, '/teste-integracao/a', 3)])
		await gravarContagens(db, [contagem(dia.ontem, ROBO, '/teste-integracao/a', 5, { s2xx: 4, s4xx: 1 })])
		const linhas = await db
			.selectFrom('robos_ia_por_dia')
			.select(['pedidos', 's2xx', 's4xx'])
			.where('robo', '=', ROBO)
			.where('caminho', '=', '/teste-integracao/a')
			.execute()
		expect(linhas).toEqual([{ pedidos: 5, s2xx: 4, s4xx: 1 }])
	})

	it('o painel soma por robô, conta páginas sem os arquivos do build e respeita o período', async () => {
		await gravarContagens(db, [
			contagem(dia.anteontem, ROBO, '/teste-integracao/a', 2),
			contagem(dia.anteontem, ROBO, '/_next/static/*', 10),
			contagem(dia.anteontem, ROBO, '/teste-integracao/foto.webp', 4),
			contagem(dia.ontem, OUTRO, '/teste-integracao/b', 1, { s2xx: 0, s5xx: 1 }),
			contagem(dia.ha40, ROBO, '/teste-integracao/velha', 7),
		])

		const p = await lerPainelRobosIa(db, { dias: 30, caminho: null })
		const robo = p.robos.find(r => r.robo === ROBO)
		// 5 (ontem) + 2 + 10 + 4 (anteontem); a de 40 dias fica fora.
		expect(robo).toMatchObject({ pedidos: 21, paginas: 1, ultimo_dia: dia.ontem })
		expect(p.robos.find(r => r.robo === OUTRO)).toMatchObject({ pedidos: 1, s5xx: 1 })

		expect(p.por_dia.filter(l => l.robo === ROBO)).toEqual([
			{ dia: dia.anteontem, robo: ROBO, pedidos: 16 },
			{ dia: dia.ontem, robo: ROBO, pedidos: 5 },
		])

		const caminhos = p.caminhos.filter(c => c.caminho.startsWith('/teste-integracao/')).map(c => c.caminho)
		expect(caminhos).toEqual(['/teste-integracao/a', '/teste-integracao/b'])
		expect(p.caminhos.some(c => c.caminho === '/_next/static/*' && c.robos.includes(ROBO))).toBe(false)
		expect(p.caminhos.find(c => c.caminho === '/teste-integracao/a')).toMatchObject({ pedidos: 7, robos: [ROBO] })

		const tudo = await lerPainelRobosIa(db, { dias: 0, caminho: null })
		expect(tudo.robos.find(r => r.robo === ROBO)?.pedidos).toBe(28)
		expect(tudo.ultimo_dia_gravado).not.toBeNull()
	})

	it('esta página foi lida?', async () => {
		const sim = await lerPainelRobosIa(db, { dias: 30, caminho: '/teste-integracao/a' })
		expect(sim.consulta).toEqual({
			caminho: '/teste-integracao/a',
			por_robo: [{ robo: ROBO, pedidos: 7, sucesso: 6, erros: 1, primeiro_dia: dia.anteontem, ultimo_dia: dia.ontem }],
		})
		const nao = await lerPainelRobosIa(db, { dias: 30, caminho: '/teste-integracao/nunca' })
		expect(nao.consulta).toEqual({ caminho: '/teste-integracao/nunca', por_robo: [] })
	})

	it('apaga o que passou da retenção e deixa o resto', async () => {
		await gravarContagens(db, [contagem(dia.ha500, ROBO, '/teste-integracao/antiquissima', 1)])
		await apagarAntigos(db)
		const restantes = await db
			.selectFrom('robos_ia_por_dia')
			.select('caminho')
			.where('robo', '=', ROBO)
			.where('caminho', 'in', ['/teste-integracao/antiquissima', '/teste-integracao/velha'])
			.execute()
		expect(restantes.map(r => r.caminho)).toEqual(['/teste-integracao/velha'])
	})
})
