'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type { CaminhoLido, LeituraDoCaminho, PainelRobosIa, TotalRobo } from '@/lib/robos-ia-db'
import { descricaoDoRobo, seriesPorRobo } from '@/lib/robos-ia-log'
import { Secao } from '../visitors-tabelas'
import { fmtNum } from '../visitors-metrics'
import { BarraControles, CANAL_HEX, ConteudoVolume, Erro, TD, TH, Vazio, diaCurto } from '../visitors-ui'
import { TabelaOrdenavel, type ColunaTabela } from '../visitors-tabela'
import { useDias, useVisitantesApi } from '../visitantes-api'

/**
 * Aba "Robôs de IA" (handoff de AEO, 06/12/2026, M1). Os números vêm da tabela
 * robos_ia_por_dia, que o cron attra-robos-ia preenche toda madrugada a partir
 * do log do nginx. A pergunta principal é a da caixa do topo: a página nova já
 * foi lida?
 */

interface Dados extends PainelRobosIa {
	periodo: { dias: number }
}

/** Os dois exemplos do handoff: o arquivo para assistentes e a página nova. */
const EXEMPLOS = ['/llms.txt', '/comprar-a-distancia']

/** A mesma cor do canal "Assistente de IA" nas outras abas. */
const COR_IA = CANAL_HEX.assistente_ia

function textoDoPeriodo(dias: number): string {
	if (dias === 0) return 'em todo o histórico guardado'
	if (dias === 1) return 'desde ontem'
	return `nos últimos ${dias} dias`
}

export function RobosIaPainel() {
	const { api } = useVisitantesApi()
	const [dias, setDias] = useDias()
	const [caminho, setCaminho] = useState(EXEMPLOS[1])
	const [dados, setDados] = useState<Dados | null>(null)
	const [carregando, setCarregando] = useState(true)
	const [erro, setErro] = useState<string | null>(null)

	const carregar = useCallback(async () => {
		setCarregando(true)
		setErro(null)
		try {
			const r = await fetch(api('robos-ia', { dias, caminho }))
			if (!r.ok) throw new Error(`HTTP ${r.status}`)
			setDados(await r.json())
		} catch (e) {
			console.error('[Robôs de IA] falha ao carregar:', e)
			setErro('Não foi possível carregar a contagem dos robôs de IA.')
		} finally {
			setCarregando(false)
		}
	}, [dias, caminho, api])

	useEffect(() => {
		carregar()
	}, [carregar])

	return (
		<div className="space-y-6">
			<BarraControles
				dias={dias}
				onDias={setDias}
				carregando={carregando}
				onAtualizar={carregar}
				extra={
					dados && (
						<span className="text-sm text-foreground-secondary">
							{dados.ultimo_dia_gravado ? (
								<>
									Contado até <strong className="text-foreground">{diaCurto(dados.ultimo_dia_gravado)}</strong>. A
									contagem de cada dia sai na madrugada seguinte.
								</>
							) : (
								'Nenhum dia contado ainda.'
							)}
						</span>
					)
				}
			/>

			{erro && <Erro>{erro}</Erro>}

			{dados && !dados.ultimo_dia_gravado && (
				<div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-foreground">
					A tabela ainda está vazia. A primeira contagem aparece na manhã seguinte ao deploy, quando a
					rotina diária lê o log do servidor do dia anterior.
				</div>
			)}

			<div id="foi-lida" className="scroll-mt-4">
				<FoiLida caminho={caminho} onCaminho={setCaminho} dados={dados} dias={dias} />
			</div>

			{dados && (
				<>
					<PorRobo robos={dados.robos} porDia={dados.por_dia} />
					<PaginasMaisLidas caminhos={dados.caminhos} onConferir={setCaminho} />
				</>
			)}
		</div>
	)
}

// ─────────────────────────── Esta página foi lida? ───────────────────────────

function FoiLida({
	caminho,
	onCaminho,
	dados,
	dias,
}: {
	caminho: string
	onCaminho: (c: string) => void
	dados: Dados | null
	dias: number
}) {
	const [texto, setTexto] = useState(caminho)
	// A caixa acompanha o caminho escolhido fora dela (clique numa linha da tabela).
	const [anterior, setAnterior] = useState(caminho)
	if (anterior !== caminho) {
		setAnterior(caminho)
		setTexto(caminho)
	}

	const enviar = (e: FormEvent) => {
		e.preventDefault()
		const c = texto.trim()
		if (c) onCaminho(c)
	}

	const consulta = dados?.consulta ?? null

	return (
		<Secao
			titulo="Esta página foi lida?"
			dica="Digite o caminho (ou cole o endereço inteiro) de uma página do site. A resposta diz quais robôs de IA pediram essa página no período, quantas vezes e se ela chegou (resposta 2xx ou 3xx) ou deu erro. A query string não conta: /veiculos?marca=x é contado como /veiculos."
		>
			<div className="space-y-4 p-4">
				<form onSubmit={enviar} className="flex flex-wrap items-center gap-2">
					<input
						type="text"
						value={texto}
						onChange={e => setTexto(e.target.value)}
						placeholder="/comprar-a-distancia"
						aria-label="Caminho da página"
						className="min-w-[240px] flex-1 rounded-lg border border-border bg-background-card px-3 py-2 font-mono text-sm text-foreground"
					/>
					<button
						type="submit"
						className="rounded-lg border border-border px-3 py-2 text-sm text-foreground hover:bg-background-soft"
					>
						Conferir
					</button>
					{EXEMPLOS.map(ex => (
						<button
							key={ex}
							type="button"
							onClick={() => onCaminho(ex)}
							className="rounded-full border border-border px-3 py-1 font-mono text-xs text-foreground-secondary hover:text-foreground"
						>
							{ex}
						</button>
					))}
				</form>

				{consulta && <RespostaFoiLida caminho={consulta.caminho} leituras={consulta.por_robo} dias={dias} />}
				{dados && !consulta && caminho.trim() && (
					<p className="text-sm text-foreground-secondary">
						Isso não parece um caminho do site. Comece com / (por exemplo /llms.txt) ou cole o endereço inteiro.
					</p>
				)}
			</div>
		</Secao>
	)
}

function RespostaFoiLida({ caminho, leituras, dias }: { caminho: string; leituras: LeituraDoCaminho[]; dias: number }) {
	if (leituras.length === 0) {
		return (
			<p className="text-sm text-foreground">
				<strong>Não.</strong> Nenhum robô de IA pediu <code className="font-mono">{caminho}</code> {textoDoPeriodo(dias)}.
			</p>
		)
	}

	const pedidos = leituras.reduce((s, l) => s + l.pedidos, 0)
	const sucesso = leituras.reduce((s, l) => s + l.sucesso, 0)
	const ultimo = leituras.reduce((u, l) => (l.ultimo_dia > u ? l.ultimo_dia : u), '')

	return (
		<div className="space-y-3">
			<p className="text-sm text-foreground">
				{sucesso > 0 ? (
					<>
						<strong>Sim.</strong> {fmtNum(pedidos)} {pedidos === 1 ? 'pedido' : 'pedidos'} de {leituras.length}{' '}
						{leituras.length === 1 ? 'robô' : 'robôs'} {textoDoPeriodo(dias)}, {fmtNum(sucesso)} com a página entregue. A
						última leitura foi em {diaCurto(ultimo)}.
					</>
				) : (
					<>
						<strong>Pedida, mas não entregue.</strong> {fmtNum(pedidos)} {pedidos === 1 ? 'pedido' : 'pedidos'}{' '}
						{textoDoPeriodo(dias)}, todos com erro. Vale abrir a página e conferir se ela existe nesse endereço.
					</>
				)}
			</p>
			<div className="overflow-x-auto rounded-lg border border-border">
				<table className="w-full">
					<thead className="bg-background-soft">
						<tr>
							<th className={`${TH} text-left`}>Robô</th>
							<th className={`${TH} text-right`}>Pedidos</th>
							<th className={`${TH} text-right`}>Entregue</th>
							<th className={`${TH} text-right`}>Com erro</th>
							<th className={`${TH} text-right`}>Primeira</th>
							<th className={`${TH} text-right`}>Última</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-border">
						{leituras.map(l => (
							<tr key={l.robo}>
								<td className={TD}>
									<NomeDoRobo nome={l.robo} />
								</td>
								<td className={`${TD} text-right tabular-nums`}>{fmtNum(l.pedidos)}</td>
								<td className={`${TD} text-right tabular-nums`}>{fmtNum(l.sucesso)}</td>
								<td className={`${TD} text-right tabular-nums ${l.erros ? 'text-red-500' : ''}`}>{fmtNum(l.erros)}</td>
								<td className={`${TD} text-right tabular-nums`}>{diaCurto(l.primeiro_dia)}</td>
								<td className={`${TD} text-right tabular-nums`}>{diaCurto(l.ultimo_dia)}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</div>
	)
}

function NomeDoRobo({ nome }: { nome: string }) {
	const { empresa, papel } = descricaoDoRobo(nome)
	return (
		<div className="min-w-0">
			<div className="font-medium">{nome}</div>
			{empresa && (
				<div className="truncate text-xs text-foreground-secondary" title={papel}>
					{empresa} · {papel}
				</div>
			)}
		</div>
	)
}

// ─────────────────────────── Por robô ───────────────────────────

/** Uma barra por dia; o título de cada barra traz o número exato. */
function BarrasPorDia({ serie, dias }: { serie: number[]; dias: string[] }) {
	const maior = Math.max(1, ...serie)
	const largura = Math.max(serie.length * 4, 4)
	return (
		<svg width={largura} height={24} viewBox={`0 0 ${largura} 24`} className="block" aria-hidden="true">
			{serie.map((v, i) => {
				const h = v ? Math.max(2, Math.round((v / maior) * 24)) : 1
				return (
					<rect key={dias[i]} x={i * 4} y={24 - h} width={3} height={h} fill={v ? COR_IA : 'currentColor'} opacity={v ? 1 : 0.15}>
						<title>{`${diaCurto(dias[i])}: ${v.toLocaleString('pt-BR')} ${v === 1 ? 'pedido' : 'pedidos'}`}</title>
					</rect>
				)
			})}
		</svg>
	)
}

function PorRobo({ robos, porDia }: { robos: TotalRobo[]; porDia: PainelRobosIa['por_dia'] }) {
	const { dias, series } = useMemo(() => seriesPorRobo(porDia), [porDia])
	const maior = Math.max(0, ...robos.map(r => r.pedidos))
	const total = robos.reduce((s, r) => s + r.pedidos, 0)

	const colunas: ColunaTabela<TotalRobo>[] = [
		{
			chave: 'robo',
			titulo: 'Robô',
			filtro: 'texto',
			valor: r => `${r.robo} ${descricaoDoRobo(r.robo).empresa}`,
			classe: 'max-w-[280px]',
			render: r => <NomeDoRobo nome={r.robo} />,
		},
		{
			chave: 'pedidos',
			titulo: 'Pedidos',
			filtro: 'numero',
			valor: r => r.pedidos,
			classe: 'min-w-[140px]',
			render: r => <ConteudoVolume valor={r.pedidos} maximo={maior} total={total} />,
		},
		{
			chave: 'dia_a_dia',
			titulo: 'Dia a dia',
			render: r => <BarrasPorDia serie={series.get(r.robo) ?? []} dias={dias} />,
		},
		{
			chave: 'paginas',
			titulo: 'Páginas',
			filtro: 'numero',
			valor: r => r.paginas,
			alinhar: 'dir',
			classe: 'tabular-nums',
			render: r => fmtNum(r.paginas),
		},
		{
			chave: 'erros',
			titulo: 'Erros',
			filtro: 'numero',
			valor: r => r.s4xx + r.s5xx,
			alinhar: 'dir',
			classe: 'tabular-nums',
			render: r => (
				<span
					className={r.s4xx + r.s5xx ? 'text-red-500' : ''}
					title={`${fmtNum(r.s4xx)} com 4xx (404, 403, 429) e ${fmtNum(r.s5xx)} com 5xx`}
				>
					{fmtNum(r.s4xx + r.s5xx)}
				</span>
			),
		},
		{
			chave: 'ultimo',
			titulo: 'Último dia',
			valor: r => r.ultimo_dia,
			alinhar: 'dir',
			classe: 'tabular-nums',
			render: r => diaCurto(r.ultimo_dia),
		},
	]

	return (
		<Secao
			titulo="Pedidos por robô"
			dica="Cada linha é um robô de IA liberado no robots.txt (mais os da Meta que leem para o Muse). 'Páginas' conta endereços distintos, sem imagens, scripts e arquivos do build. A barrinha mostra os pedidos de cada dia; passe o mouse para ver o número. O dia é o do servidor, que fica 4 a 5 horas à frente de Brasília."
		>
			<TabelaOrdenavel
				colunas={colunas}
				linhas={robos}
				chaveLinha={r => r.robo}
				vazio="Nenhum robô de IA no período."
			/>
			{dias.length > 0 && <NumerosPorDia porDia={porDia} dias={dias} robos={robos.map(r => r.robo)} />}
		</Secao>
	)
}

function NumerosPorDia({ porDia, dias, robos }: { porDia: PainelRobosIa['por_dia']; dias: string[]; robos: string[] }) {
	const valor = useMemo(() => {
		const m = new Map<string, number>()
		for (const l of porDia) m.set(`${l.dia}|${l.robo}`, l.pedidos)
		return m
	}, [porDia])

	return (
		<details className="border-t border-border">
			<summary className="cursor-pointer px-4 py-2.5 text-sm text-foreground-secondary hover:text-foreground">
				Ver os números dia a dia
			</summary>
			<div className="overflow-x-auto">
				<table className="w-full">
					<thead className="bg-background-soft">
						<tr>
							<th className={`${TH} text-left`}>Dia</th>
							{robos.map(r => (
								<th key={r} className={`${TH} text-right`}>
									{r}
								</th>
							))}
						</tr>
					</thead>
					<tbody className="divide-y divide-border">
						{[...dias].reverse().map(d => (
							<tr key={d}>
								<td className={`${TD} tabular-nums`}>{diaCurto(d)}</td>
								{robos.map(r => {
									const v = valor.get(`${d}|${r}`) ?? 0
									return (
										<td key={r} className={`${TD} text-right tabular-nums ${v ? '' : 'text-foreground-secondary'}`}>
											{v ? fmtNum(v) : '0'}
										</td>
									)
								})}
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</details>
	)
}

// ─────────────────────────── Páginas mais lidas ───────────────────────────

function PaginasMaisLidas({ caminhos, onConferir }: { caminhos: CaminhoLido[]; onConferir: (c: string) => void }) {
	const maior = Math.max(0, ...caminhos.map(c => c.pedidos))
	const total = caminhos.reduce((s, c) => s + c.pedidos, 0)

	const colunas: ColunaTabela<CaminhoLido>[] = [
		{
			chave: 'caminho',
			titulo: 'Página',
			filtro: 'texto',
			valor: c => c.caminho,
			classe: 'max-w-[360px]',
			render: c => (
				<button
					type="button"
					onClick={() => {
						onConferir(c.caminho)
						document.getElementById('foi-lida')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
					}}
					className="block max-w-full truncate text-left font-mono text-xs hover:underline"
					title={`Conferir ${c.caminho} na caixa acima`}
				>
					{c.caminho}
				</button>
			),
		},
		{
			chave: 'pedidos',
			titulo: 'Pedidos',
			filtro: 'numero',
			valor: c => c.pedidos,
			classe: 'min-w-[140px]',
			render: c => <ConteudoVolume valor={c.pedidos} maximo={maior} total={total} />,
		},
		{
			chave: 'robos',
			titulo: 'Robôs',
			filtro: 'texto',
			valor: c => c.robos.join(' '),
			classe: 'text-xs text-foreground-secondary whitespace-normal',
			render: c => c.robos.join(', '),
		},
		{
			chave: 'erros',
			titulo: 'Erros',
			filtro: 'numero',
			valor: c => c.erros,
			alinhar: 'dir',
			classe: 'tabular-nums',
			render: c => <span className={c.erros ? 'text-red-500' : ''}>{fmtNum(c.erros)}</span>,
		},
		{
			chave: 'ultimo',
			titulo: 'Último dia',
			valor: c => c.ultimo_dia,
			alinhar: 'dir',
			classe: 'tabular-nums',
			render: c => diaCurto(c.ultimo_dia),
		},
	]

	return (
		<Secao
			titulo="Páginas mais lidas pelos robôs"
			dica="As 100 páginas com mais pedidos de robôs de IA no período, somando todos os robôs. Imagens, scripts e arquivos do build ficam de fora. Clique numa página para ver, na caixa do topo, quem a leu."
		>
			{caminhos.length === 0 ? (
				<Vazio>Nenhuma página lida por robôs de IA no período.</Vazio>
			) : (
				<TabelaOrdenavel colunas={colunas} linhas={caminhos} chaveLinha={c => c.caminho} />
			)}
		</Secao>
	)
}
