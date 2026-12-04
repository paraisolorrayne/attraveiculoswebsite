'use client'

/**
 * Tela de /comparar: até 3 carros do estoque lado a lado (pedido de
 * 03/12/2026, "igual à da Shift", com 3 colunas, que é como ela gosta).
 *
 * - Cada escolha troca o link (`router.replace`), e o servidor monta a página
 *   de novo com a ficha dos carros. O link é o que o consultor manda pronto.
 * - Embaixo de cada carro, "Escolher este"; embaixo de todos, "Quero falar
 *   desses carros". Os dois abrem o WhatsApp com a referência dos carros
 *   (texto montado em comparar-veiculos.ts). Só o "Escolher este" leva
 *   `data-vehicle-id`: o ouvinte global de cliques usa o atributo para
 *   gravar o clique no carro certo, e o botão de todos não é de um carro só.
 * - No celular a tabela rola para o lado com duas colunas de carro visíveis.
 *   O rótulo vem numa linha própria acima dos valores e fica parado à
 *   esquerda ao rolar: como coluna, "Quilometragem" tomava um terço da tela,
 *   cabia só uma coluna e meia de carro e o "Escolher este" quebrava em duas
 *   linhas (conferido no Chrome a 390 px em 04/12/2026). O cabeçalho de linha
 *   de verdade continua lá para o leitor de tela.
 */

import { Fragment, useEffect, useMemo, useOptimistic, useRef, useTransition } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { MessageCircle, Plus } from 'lucide-react'
import { getWhatsAppUrl } from '@/lib/constants'
import { trackComparacao } from '@/lib/analytics-tracking'
import { MAX_CARROS, comEscolha, linkDaComparacao, semCarro, type CarroNaTela, type Comparacao } from '@/lib/comparar-veiculos'
import { escolhaParaGuardar, type CarroGuardado } from '@/lib/comparacao-guardada'
import { guardarComparacao, lerComparacaoGuardada } from '@/hooks/use-comparacao-guardada'
import { cn } from '@/lib/utils'
import { BuscaDeVeiculo } from './busca-de-veiculo'

const POSICOES = Array.from({ length: MAX_CARROS }, (_, i) => i)

// Celular: a coluna do rótulo some (o rótulo vai numa linha própria) e cada
// carro ocupa meia largura útil (100vw menos o respiro de 1rem de cada lado).
// A tabela tem a largura de três colunas, para o terceiro carro ficar a uma
// arrastada. Do sm (tablet, respiro de 1,5rem) os três cabem lado a lado: com
// meia largura, o iPad cortava o segundo "Escolher este". Do lg para cima,
// rótulo de 12rem e os carros dividem o resto.
const COLUNA_ROTULO = 'w-0 lg:w-48'
const COLUNA_CARRO = 'w-[calc((100vw_-_2rem)/2)] sm:w-[calc((100vw_-_3rem)/3)] lg:w-auto'
const LARGURA_DA_TABELA = 'w-[calc(150vw_-_3rem)] sm:w-[calc(100vw_-_3rem)] lg:w-full'
const CANTO = 'p-0 lg:sticky lg:left-0 lg:z-10 lg:bg-background'

function avisoForaDoEstoque(quantos: number): string {
	return quantos === 1
		? 'Um carro deste link já não está no estoque.'
		: `${quantos} carros deste link já não estão no estoque.`
}

interface ComparadorDeVeiculosProps extends Comparacao {
	/** Os carros da tela no formato da barra do estoque (ver `comparacao-guardada.ts`). */
	mostrados: CarroGuardado[]
	/** Os slugs do link, para saber se a pessoa chegou pela barra do estoque. */
	pedidos: string[]
}

export function ComparadorDeVeiculos({ opcoes, carros, linhas, mensagemDosCarros, foraDoEstoque, mostrados, pedidos }: ComparadorDeVeiculosProps) {
	const router = useRouter()
	const [trocando, startTransition] = useTransition()
	const slugs = carros.map((c) => c.slug)
	const chave = slugs.join(',')
	// A escolha vale na hora, sem esperar o servidor: antes, escolher o segundo
	// carro enquanto o primeiro ainda carregava partia da lista velha e apagava
	// o primeiro (revisão de 04/12/2026). Os seletores leem daqui; a tabela,
	// da resposta do servidor.
	const [escolhidos, escolherNaTela] = useOptimistic(slugs, (_atual: string[], novos: string[]) => novos)
	const nomePorSlug = useMemo(() => new Map(opcoes.map((o) => [o.slug, o.nome])), [opcoes])

	useEffect(() => {
		const quantos = chave ? chave.split(',').length : 0
		if (quantos >= 2) trackComparacao(quantos)
	}, [chave])

	// A escolha do estoque (a barra de /veiculos) só muda pelo que a pessoa faz
	// aqui ou quando ela chega pela própria barra: ver `escolhaParaGuardar`.
	// Chegar pela ficha ou pelo rodapé não desfaz o que ela marcou no estoque.
	const pedidoDaTela = useRef<string | null>(null)
	useEffect(() => {
		const lista = escolhaParaGuardar({ mostrados, pedidos, naBarra: lerComparacaoGuardada(), pedidoDaTela: pedidoDaTela.current })
		if (lista) guardarComparacao(lista)
	}, [mostrados, pedidos])

	function irPara(novos: string[]) {
		pedidoDaTela.current = novos.join(',')
		startTransition(() => {
			escolherNaTela(novos)
			router.replace(linkDaComparacao(novos), { scroll: false })
		})
	}

	return (
		<div className="space-y-8">
			{foraDoEstoque > 0 && (
				<p role="status" className="rounded-xl border border-border bg-background-card px-4 py-3 text-foreground-secondary">
					{avisoForaDoEstoque(foraDoEstoque)}
				</p>
			)}

			<div className="grid gap-4 lg:grid-cols-[12rem_repeat(3,minmax(0,1fr))] lg:gap-0">
				<div className="hidden lg:block" aria-hidden="true" />
				{POSICOES.map((i) => {
					const slug = escolhidos[i]
					const nome = slug ? (nomePorSlug.get(slug) ?? '') : ''
					return (
						<div key={i} className="lg:px-3">
							<BuscaDeVeiculo
								rotulo={`Carro ${i + 1}`}
								opcoes={opcoes}
								excluir={escolhidos}
								valorAtual={nome}
								onEscolher={(novo) => irPara(comEscolha(escolhidos, i, novo))}
							/>
							{slug && (
								<button
									type="button"
									onClick={() => irPara(semCarro(escolhidos, slug))}
									aria-label={`Tirar ${nome} da comparação`}
									className="mt-2 text-sm text-foreground-secondary underline-offset-4 hover:text-foreground hover:underline"
								>
									Tirar
								</button>
							)}
						</div>
					)
				})}
			</div>

			<div className={cn('transition-opacity', trocando && 'opacity-60')} aria-busy={trocando || undefined}>
				<div className="overflow-x-auto [scrollbar-width:thin]">
					<table className={cn('table-fixed border-separate border-spacing-0', LARGURA_DA_TABELA)}>
						<caption className="sr-only">Carros escolhidos, lado a lado</caption>
						<colgroup>
							<col className={COLUNA_ROTULO} />
							{POSICOES.map((i) => (
								<col key={i} className={COLUNA_CARRO} />
							))}
						</colgroup>
						<thead>
							<tr>
								<td className={CANTO} />
								{POSICOES.map((i) => (
									<th key={i} scope="col" className="px-2 pb-3 text-left align-top font-normal lg:px-3">
										{carros[i] ? <CabecaDoCarro carro={carros[i]} /> : <ColunaVazia />}
									</th>
								))}
							</tr>
							{carros.length > 0 && (
								<tr>
									<td className={CANTO} />
									{POSICOES.map((i) => (
										<td key={i} className="px-2 pb-5 align-top lg:px-3">
											{carros[i] && <BotaoEscolher carro={carros[i]} />}
										</td>
									))}
								</tr>
							)}
						</thead>
						{linhas.length > 0 && (
							<tbody>
								{linhas.map((linha) => (
									<Fragment key={linha.chave}>
										<tr aria-hidden="true" className="lg:hidden">
											<td colSpan={MAX_CARROS + 1} className="border-t border-border px-0 pb-1 pt-3">
												<span className="sticky left-0 inline-block px-2 text-xs font-semibold uppercase tracking-wider text-foreground-secondary">
													{linha.rotulo}
												</span>
											</td>
										</tr>
										<tr>
											<th
												scope="row"
												className="p-0 text-left align-top text-sm font-medium text-foreground-secondary lg:sticky lg:left-0 lg:z-10 lg:border-t lg:border-border lg:bg-background lg:py-3 lg:pr-2"
											><span className="sr-only lg:not-sr-only">{linha.rotulo}</span></th>
											{POSICOES.map((i) => (
												<td key={i} className="px-2 pb-3 pt-1 align-top lg:border-t lg:border-border lg:px-3 lg:py-3">
													{carros[i] && <Valor valor={linha.valores[i] ?? null} destaque={linha.destaques[i] ?? null} />}
												</td>
											))}
										</tr>
									</Fragment>
								))}
							</tbody>
						)}
					</table>
				</div>
				{carros.length > 0 && <p className="mt-4 text-sm text-foreground-secondary">Os dados vêm do anúncio de cada carro.</p>}
			</div>

			{mensagemDosCarros && (
				<div className="flex justify-center">
					<a
						href={getWhatsAppUrl(mensagemDosCarros)}
						target="_blank"
						rel="noopener noreferrer"
						className="inline-flex h-12 items-center gap-2 rounded-lg border border-foreground px-6 font-medium text-foreground transition-colors hover:bg-foreground hover:text-background active:scale-[0.98]"
					>
						<MessageCircle className="h-5 w-5" aria-hidden="true" />
						Quero falar desses carros
					</a>
				</div>
			)}
		</div>
	)
}

function CabecaDoCarro({ carro }: { carro: CarroNaTela }) {
	return (
		<Link href={`/veiculo/${carro.slug}`} className="group block">
			<span className="relative block aspect-[4/3] overflow-hidden rounded-lg bg-background-soft">
				{carro.foto && (
					<Image src={carro.foto} alt={carro.nome} fill sizes="(min-width: 1024px) 25vw, 45vw" className="object-cover" />
				)}
			</span>
			<span className="mt-3 block font-semibold leading-snug text-foreground underline-offset-4 group-hover:underline">{carro.nome}</span>
			<span className="block text-sm text-foreground-secondary">{carro.ano}</span>
		</Link>
	)
}

function BotaoEscolher({ carro }: { carro: CarroNaTela }) {
	return (
		<a
			href={getWhatsAppUrl(carro.mensagem)}
			target="_blank"
			rel="noopener noreferrer"
			data-vehicle-id={carro.id}
			data-vehicle-slug={carro.slug}
			className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-white transition-colors hover:bg-primary-hover active:scale-[0.98]"
		>
			<MessageCircle className="h-4 w-4" aria-hidden="true" />
			Escolher este
		</a>
	)
}

function ColunaVazia() {
	return (
		<span className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border px-3 text-center text-sm text-foreground-secondary">
			<Plus className="h-6 w-6" aria-hidden="true" />
			Escolha um carro para comparar
		</span>
	)
}

function Valor({ valor, destaque }: { valor: string | null; destaque: string | null }) {
	if (valor === null) return <span className="text-sm text-foreground-secondary">não informado</span>
	return (
		<>
			<span className="block text-foreground">{valor}</span>
			{destaque && (
				<span className="mt-1 inline-block rounded-full bg-background-soft px-2 py-0.5 text-xs font-medium text-foreground">{destaque}</span>
			)}
		</>
	)
}
