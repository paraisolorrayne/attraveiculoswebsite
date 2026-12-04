import type { Metadata } from 'next'
import { Breadcrumb } from '@/components/ui/breadcrumb'
import { ComparadorDeVeiculos } from '@/components/comparar/comparador-de-veiculos'
import { getVehicleBySlug, getVehicles } from '@/lib/autoconf-api'
import { lerCarrosDoLink, montarComparacao, resolverEscolha, todasAsPaginas } from '@/lib/comparar-veiculos'
import { carroGuardado } from '@/lib/comparacao-guardada'
import { metadadosDaPagina } from '@/lib/seo/page-metadata'

/**
 * /comparar: até 3 carros do estoque lado a lado (pedido de 03/12/2026, a
 * partir da página da Shift). A escolha vive no link (`?carros=`), então a
 * página é montada a cada escolha com a ficha completa dos carros.
 *
 * Fora do Google (noindex): é uma ferramenta, e cada combinação de carros
 * seria uma página rala que some quando um deles é vendido. Também não entra
 * nos sitemaps.
 */
export const metadata: Metadata = {
	...metadadosDaPagina('/comparar', {
		titulo: 'Comparar veículos',
		descricao: 'Compare até 3 carros do estoque da Attra lado a lado: preço, ano, quilometragem, motor e potência, com os dados de cada anúncio.',
	}),
	robots: { index: false, follow: true },
}

interface CompararPageProps {
	searchParams: Promise<{ carros?: string | string[] }>
}

export default async function CompararPage({ searchParams }: CompararPageProps) {
	const slugs = lerCarrosDoLink((await searchParams).carros)
	const estoque = await todasAsPaginas((pagina) => getVehicles({ tipo: 'carros', registros_por_pagina: 100, pagina }))
	const escolha = resolverEscolha(estoque, slugs)
	// Ficha completa só de carro que está no estoque: link velho ou inventado
	// não gasta busca na AutoConf.
	const detalhes = await Promise.all(escolha.escolhidos.map((c) => getVehicleBySlug(c.slug)))
	const comparacao = montarComparacao(estoque, escolha, detalhes)

	return (
		<>
			<section className="bg-gradient-to-b from-background-soft to-background pb-6 pt-28">
				<div className="mx-auto w-full px-4 sm:px-6 lg:w-[82%] lg:px-8">
					<Breadcrumb items={[{ label: 'Veículos', href: '/veiculos' }, { label: 'Comparar', href: '/comparar' }]} />
					<h1 className="mt-4 text-2xl font-bold text-foreground lg:text-3xl">Comparar veículos</h1>
					<p className="mt-2 text-foreground-secondary">Escolha até 3 carros do estoque e veja os dados do anúncio lado a lado.</p>
				</div>
			</section>
			<section className="pb-20">
				<div className="mx-auto w-full px-4 sm:px-6 lg:w-[82%] lg:px-8">
					<ComparadorDeVeiculos {...comparacao} mostrados={escolha.escolhidos.map(carroGuardado)} pedidos={slugs} />
				</div>
			</section>
		</>
	)
}
