/**
 * Banco da contagem diária dos robôs de IA (tabela `robos_ia_por_dia`,
 * migration 20261206; handoff de AEO, 06/12/2026, M1).
 *
 * Recebe o Kysely por parâmetro em vez de importar `@/lib/db`: quem grava é o
 * script do cron (scripts/robos-ia-por-dia.ts), que abre a própria conexão, e
 * quem lê é a rota do painel, com o pool do app. Os imports são relativos pelo
 * mesmo motivo: o script roda com tsx, fora do Next.
 */
import { sql, type Kysely } from 'kysely'
import type { Database } from './db/types'
import { PADRAO_RECURSO, type ContagemRoboIa } from './robos-ia-log'

/** Quanto a tabela guarda. Um ano e um mês: dá para comparar com o mesmo mês do ano anterior. */
export const RETENCAO_DIAS = 400

const LOTE = 500

/**
 * Grava as contagens de um ou mais dias por cima do que existir. O cron relê o
 * dia inteiro a cada rodada, então substituir (e não somar) é o que torna a
 * segunda rodada inofensiva.
 */
export async function gravarContagens(db: Kysely<Database>, contagens: ContagemRoboIa[]): Promise<number> {
	for (let i = 0; i < contagens.length; i += LOTE) {
		const lote = contagens.slice(i, i + LOTE).map(c => ({
			dia: c.dia,
			robo: c.robo,
			caminho: c.caminho,
			pedidos: c.pedidos,
			s2xx: c.s2xx,
			s3xx: c.s3xx,
			s4xx: c.s4xx,
			s5xx: c.s5xx,
		}))
		await db
			.insertInto('robos_ia_por_dia')
			.values(lote)
			.onConflict(oc =>
				oc.columns(['dia', 'robo', 'caminho']).doUpdateSet(eb => ({
					pedidos: eb.ref('excluded.pedidos'),
					s2xx: eb.ref('excluded.s2xx'),
					s3xx: eb.ref('excluded.s3xx'),
					s4xx: eb.ref('excluded.s4xx'),
					s5xx: eb.ref('excluded.s5xx'),
					atualizado_em: sql`now()`,
				})),
			)
			.execute()
	}
	return contagens.length
}

export async function apagarAntigos(db: Kysely<Database>, dias = RETENCAO_DIAS): Promise<number> {
	const r = await db
		.deleteFrom('robos_ia_por_dia')
		.where(sql<boolean>`dia < current_date - ${dias}::int`)
		.executeTakeFirst()
	return Number(r.numDeletedRows ?? 0)
}

// ─────────────────────────── Leitura (painel) ───────────────────────────

export interface TotalRobo {
	robo: string
	pedidos: number
	/** Páginas distintas no período, sem arquivos do build, imagens e fontes. */
	paginas: number
	s2xx: number
	s3xx: number
	s4xx: number
	s5xx: number
	ultimo_dia: string
}

export interface PedidosNoDia {
	dia: string
	robo: string
	pedidos: number
}

export interface CaminhoLido {
	caminho: string
	pedidos: number
	robos: string[]
	erros: number
	ultimo_dia: string
}

export interface LeituraDoCaminho {
	robo: string
	pedidos: number
	/** 2xx e 3xx: a página chegou (304 é "não mudou desde a última leitura"). */
	sucesso: number
	erros: number
	primeiro_dia: string
	ultimo_dia: string
}

export interface PainelRobosIa {
	/** Último dia gravado na tabela inteira: diz se o cron está rodando. */
	ultimo_dia_gravado: string | null
	robos: TotalRobo[]
	por_dia: PedidosNoDia[]
	caminhos: CaminhoLido[]
	consulta: { caminho: string; por_robo: LeituraDoCaminho[] } | null
}

const LIMITE_CAMINHOS = 100

/**
 * Tudo que a aba "Robôs de IA" mostra, numa ida ao banco por bloco. `dias = 0`
 * é o histórico inteiro, como o "Tudo" das outras abas de Visitantes.
 *
 * O período conta a partir de ONTEM: o cron só grava o dia depois que ele
 * fecha, então "30 dias" são os 30 dias completos mais o de hoje (vazio). Com
 * `dia > hoje - N`, o "Últimas 24 h" do seletor mostraria só hoje, sempre vazio.
 */
export async function lerPainelRobosIa(
	db: Kysely<Database>,
	{ dias, caminho }: { dias: number; caminho: string | null },
): Promise<PainelRobosIa> {
	const noPeriodo = dias > 0 ? sql`dia >= current_date - ${dias}::int` : sql`true`
	const ehPagina = sql`caminho !~* ${PADRAO_RECURSO}`

	const [ultimo, robos, porDia, caminhos, consulta] = await Promise.all([
		sql<{ dia: string | null }>`
			select to_char(max(dia), 'YYYY-MM-DD') as dia from robos_ia_por_dia
		`.execute(db),
		sql<TotalRobo>`
			select robo,
				sum(pedidos)::int as pedidos,
				(count(distinct caminho) filter (where ${ehPagina}))::int as paginas,
				sum(s2xx)::int as s2xx, sum(s3xx)::int as s3xx,
				sum(s4xx)::int as s4xx, sum(s5xx)::int as s5xx,
				to_char(max(dia), 'YYYY-MM-DD') as ultimo_dia
			from robos_ia_por_dia
			where ${noPeriodo}
			group by robo
			order by pedidos desc, robo
		`.execute(db),
		sql<PedidosNoDia>`
			select to_char(dia, 'YYYY-MM-DD') as dia, robo, sum(pedidos)::int as pedidos
			from robos_ia_por_dia
			where ${noPeriodo}
			group by dia, robo
			order by dia, robo
		`.execute(db),
		sql<CaminhoLido>`
			select caminho,
				sum(pedidos)::int as pedidos,
				array_agg(distinct robo order by robo) as robos,
				(sum(s4xx) + sum(s5xx))::int as erros,
				to_char(max(dia), 'YYYY-MM-DD') as ultimo_dia
			from robos_ia_por_dia
			where ${noPeriodo} and ${ehPagina}
			group by caminho
			order by pedidos desc, caminho
			limit ${LIMITE_CAMINHOS}
		`.execute(db),
		caminho
			? sql<LeituraDoCaminho>`
				select robo,
					sum(pedidos)::int as pedidos,
					(sum(s2xx) + sum(s3xx))::int as sucesso,
					(sum(s4xx) + sum(s5xx))::int as erros,
					to_char(min(dia), 'YYYY-MM-DD') as primeiro_dia,
					to_char(max(dia), 'YYYY-MM-DD') as ultimo_dia
				from robos_ia_por_dia
				where ${noPeriodo} and caminho = ${caminho}
				group by robo
				order by pedidos desc, robo
			`.execute(db)
			: Promise.resolve(null),
	])

	return {
		ultimo_dia_gravado: ultimo.rows[0]?.dia ?? null,
		robos: robos.rows,
		por_dia: porDia.rows,
		caminhos: caminhos.rows,
		consulta: caminho && consulta ? { caminho, por_robo: consulta.rows } : null,
	}
}
