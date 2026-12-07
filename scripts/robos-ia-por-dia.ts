/**
 * Robôs de IA por dia: lê o log de acesso do nginx, escreve uma linha de resumo
 * por robô e grava as contagens por caminho na tabela `robos_ia_por_dia`.
 *
 * Handoff de AEO, 06/12/2026, M1: "registrar no log do servidor, por dia, as
 * visitas dos crawlers de IA liberados no robots.txt, para saber se as páginas
 * novas estão sendo lidas". Quem roda é o cron diário attra-robos-ia
 * (deploy/cron), que manda a saída para /var/log/attra-robos-ia.log:
 *
 *   2026-12-06 GPTBot 312 pedidos, 140 páginas, 12 x 404
 *
 * A contagem em si é pura e testada em src/lib/robos-ia-log.ts; aqui só se lê
 * arquivo e se fala com o banco.
 *
 * Uso (na VPS, em /var/www/attra, com o .env.production carregado):
 *   node_modules/.bin/tsx scripts/robos-ia-por-dia.ts                   # ontem
 *   node_modules/.bin/tsx scripts/robos-ia-por-dia.ts --dia=2026-12-05  # outro dia, se ainda estiver nos logs
 *   node_modules/.bin/tsx scripts/robos-ia-por-dia.ts --sem-banco /var/log/nginx/access.log.1
 *
 * Sem arquivos na linha de comando, lê /var/log/nginx/*access*.log* (o atual e
 * os rotacionados, .gz inclusive), pulando os que pararam de ser escritos antes
 * do dia pedido: não podem ter linha dele.
 *
 * Rodar de novo para o mesmo dia grava por cima, sem somar.
 */
import { createReadStream, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { createGunzip } from 'node:zlib'
import { Kysely, PostgresDialect } from 'kysely'
import { Pool } from 'pg'
import type { Database } from '../src/lib/db/types'
import {
	ContadorRobosIa,
	ROBOS_IA,
	diaAnterior,
	diaValido,
	linhaDeResumo,
	resumirPorRobo,
} from '../src/lib/robos-ia-log'
import { apagarAntigos, gravarContagens } from '../src/lib/robos-ia-db'

const PASTA_NGINX = '/var/log/nginx'

function argumento(nome: string): string | undefined {
	const prefixo = `--${nome}=`
	return process.argv.find(a => a.startsWith(prefixo))?.slice(prefixo.length)
}

function logsPadrao(desde: Date): string[] {
	let nomes: string[]
	try {
		nomes = readdirSync(PASTA_NGINX)
	} catch (erro) {
		throw new Error(`não consegui listar ${PASTA_NGINX}: ${(erro as Error).message}`)
	}
	return nomes
		// O mesmo `*access*.log*` dos scripts de leitura do Muse (04/12/2026).
		.filter(n => n.includes('access') && n.includes('.log'))
		.map(n => join(PASTA_NGINX, n))
		.filter(caminho => statSync(caminho).mtime >= desde)
}

async function lerArquivo(arquivo: string, contador: ContadorRobosIa): Promise<void> {
	const bruto = createReadStream(arquivo)
	let fluxo: NodeJS.ReadableStream = bruto
	if (arquivo.endsWith('.gz')) {
		const gunzip = createGunzip()
		// O pipe não repassa o erro de leitura do arquivo: sem isto, um .gz sem
		// permissão derrubava o processo em vez de cair no aviso de main().
		bruto.on('error', erro => gunzip.destroy(erro))
		fluxo = bruto.pipe(gunzip)
	}
	for await (const linha of createInterface({ input: fluxo, crlfDelay: Infinity })) {
		contador.adicionar(linha)
	}
}

async function main(): Promise<number> {
	const dia = argumento('dia') ?? diaAnterior(new Date())
	if (!diaValido(dia)) {
		console.error(`ERRO: dia inválido "${dia}" (use --dia=AAAA-MM-DD)`)
		return 2
	}
	const semBanco = process.argv.includes('--sem-banco')
	const [a, m, d] = dia.split('-').map(Number)
	const inicioDoDia = new Date(a, m - 1, d)

	const informados = process.argv.slice(2).filter(x => !x.startsWith('--'))
	const arquivos = informados.length ? informados : logsPadrao(inicioDoDia)

	const contador = new ContadorRobosIa({ dia })
	for (const arquivo of arquivos) {
		try {
			await lerArquivo(arquivo, contador)
		} catch (erro) {
			// Um .gz corrompido não pode apagar o dia inteiro: segue com os outros.
			console.error(`${dia} AVISO: falha ao ler ${arquivo}: ${(erro as Error).message}`)
		}
	}

	// Nenhuma linha do dia em lugar nenhum é log que sumiu ou mudou de formato,
	// não "nenhum robô veio". Sai com erro para não parecer um dia vazio.
	if (contador.linhasDoDia === 0) {
		console.error(
			`${dia} ERRO: nenhuma linha do dia nos logs do nginx (${arquivos.length} arquivo(s), ${contador.linhasLidas} linha(s) lidas)`,
		)
		return 1
	}

	const contagens = contador.contagens()
	const resumos = resumirPorRobo(contagens)
	for (const r of resumos) console.log(linhaDeResumo(r))
	const vieram = new Set(resumos.map(r => r.robo))
	const ausentes = ROBOS_IA.map(r => r.nome).filter(n => !vieram.has(n))
	if (ausentes.length) console.log(`${dia} sem pedidos: ${ausentes.join(', ')}`)

	if (semBanco) return 0

	if (!process.env.DATABASE_URL) {
		console.error(`${dia} ERRO: DATABASE_URL ausente; contagens não gravadas`)
		return 1
	}
	// Conexão própria, e não `@/lib/db`: aquele módulo escreve o host do pool na
	// saída padrão, e a saída deste script é o arquivo de resumo.
	const db = new Kysely<Database>({
		dialect: new PostgresDialect({ pool: new Pool({ connectionString: process.env.DATABASE_URL, max: 2 }) }),
	})
	try {
		const gravadas = await gravarContagens(db, contagens)
		const apagadas = await apagarAntigos(db)
		console.log(
			`${dia} gravado: ${gravadas} linha(s) em robos_ia_por_dia${apagadas ? `, ${apagadas} antiga(s) apagada(s)` : ''}`,
		)
	} finally {
		await db.destroy()
	}
	return 0
}

main()
	.then(codigo => process.exit(codigo))
	.catch(erro => {
		console.error(`ERRO: ${(erro as Error).stack ?? erro}`)
		process.exit(1)
	})
