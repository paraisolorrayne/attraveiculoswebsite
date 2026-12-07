import { VehicleRequestForm } from '@/components/forms/vehicle-request-form'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { Container } from '@/components/ui/container'
import { Breadcrumb } from '@/components/ui/breadcrumb'
import { findSEOBrand, findSEOModel } from '@/lib/seo-brands'
import { acharModeloDoEstoque, veiculosDoModelo } from '@/lib/seo/modelos-do-estoque'
import { porPrecoDecrescente } from '@/lib/ordenacao-veiculos'
import { getVehicles } from '@/lib/autoconf-api'
import { findVehicleDatasheet } from '@/lib/vehicle-datasheet'
import { formatPrice, formatMileage } from '@/lib/utils'
import { SITE_URL } from '@/lib/constants'
import { itemDaListaDeVeiculos } from '@/lib/vehicle-schema'
import { similaresDoModeloSemEstoque } from '@/lib/veiculos-semelhantes'
import { carroceriaEhEsportiva } from '@/lib/estoque-superesportivo'
import { enderecoDoCarHunter } from '@/lib/car-hunter'
import type { SEOModel } from '@/lib/seo-brands'
import type { Vehicle } from '@/types'
import { organizationRef } from '@/lib/schema-entity'
import { ArrowRight, Calendar, Gauge, Zap, RotateCw, Shield, Check } from 'lucide-react'
import { MarcaAnalytics } from '@/components/analytics/marca-analytics'

/**
 * Página de modelo — compartilhada por /comprar/[brand]/[model] e /[brand]/[model].
 *
 * Mesmo desenho da página de marca: `basePath` mantém navegação, breadcrumb,
 * origem do lead e schema coerentes com a rota que está renderizando. Sem isso,
 * quem entra por /ferrari/roma é jogado para /comprar/* no primeiro clique.
 */
/**
 * Modelo da URL → modelo curado OU derivado do estoque.
 *
 * Exportado porque as duas rotas (/comprar/[brand]/[model] e /[brand]/[model])
 * precisam dele no generateMetadata e na verificação de 404. Era um helper
 * local da rota antiga; ao extrair a página para componente compartilhado ele
 * ficou para trás e quebrou a compilação — nem todo modelo está no catálogo,
 * alguns só existem no estoque.
 */
export async function resolverModelo(brandSlug: string, modelSlug: string) {
	const curado = findSEOModel(brandSlug, modelSlug)
	if (curado) return curado
	const { vehicles } = await getVehicles({ tipo: 'carros', registros_por_pagina: 100 })
	const derivado = acharModeloDoEstoque(vehicles, brandSlug, modelSlug)
	const brand = findSEOBrand(brandSlug)
	return derivado && brand ? { brand, model: derivado.model } : undefined
}

/**
 * A carroceria que combina com a categoria do modelo: completa os similares
 * quando não há nenhum carro da marca no estoque (ver similaresDoModeloSemEstoque).
 */
function carroceriaDaCategoria(categoria: SEOModel['category']): ((v: Vehicle) => boolean) | undefined {
	if (categoria === 'supercar' || categoria === 'sports' || categoria === 'gt' || categoria === 'coupe') {
		return v => carroceriaEhEsportiva(v.body_type)
	}
	if (categoria === 'suv') return v => /suv|utilit/i.test(v.body_type ?? '')
	if (categoria === 'sedan') return v => /sed/i.test(v.body_type ?? '')
	return undefined
}

/** O cartão de um carro do estoque nas listas da página de modelo. */
function CartaoDoVeiculo({ vehicle }: { vehicle: Vehicle }) {
	return (
		<Link
			href={`/veiculo/${vehicle.slug}`}
			// Lidos por <MarcaAnalytics> na delegação de clique.
			data-veiculo-id={vehicle.id}
			data-veiculo-marca={vehicle.brand}
			data-veiculo-modelo={vehicle.model}
			data-veiculo-slug={vehicle.slug}
			className="group bg-background border border-border rounded-xl overflow-hidden hover:border-primary/40 transition-all hover:shadow-lg"
		>
			{vehicle.photos?.[0] && (
				<div className="relative aspect-[16/10] bg-background">
					<Image
						src={vehicle.photos[0]}
						alt={`${vehicle.brand} ${vehicle.model} ${vehicle.year_model}`}
						fill
						className="object-cover group-hover:scale-105 transition-transform duration-500"
						sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
					/>
					{vehicle.is_new && (
						<span className="absolute top-3 left-3 px-2 py-1 bg-primary text-primary-foreground text-xs font-medium rounded">
							0 km
						</span>
					)}
				</div>
			)}
			<div className="p-5">
				<h3 className="text-lg font-semibold text-foreground group-hover:text-primary transition-colors mb-1">
					{vehicle.brand} {vehicle.model}
				</h3>
				{vehicle.version && (
					<p className="text-sm text-foreground-secondary mb-2">{vehicle.version}</p>
				)}
				<div className="flex flex-wrap gap-2 mb-3 text-xs text-foreground-secondary">
					{vehicle.year_model && (
						<span className="flex items-center gap-1">
							<Calendar className="w-3 h-3" />{vehicle.year_model}
						</span>
					)}
					{vehicle.mileage != null && (
						<span className="flex items-center gap-1">
							<Gauge className="w-3 h-3" />{formatMileage(vehicle.mileage)}
						</span>
					)}
				</div>
				<p className="text-lg font-bold text-primary">
					{vehicle.price > 0 ? formatPrice(vehicle.price) : 'Sob consulta'}
				</p>
			</div>
		</Link>
	)
}

export async function ModelLandingPage({ brandSlug, modelSlug, basePath }: { brandSlug: string; modelSlug: string; basePath: string }) {
	const { vehicles: allVehicles } = await getVehicles({
		tipo: 'carros',
		registros_por_pagina: 100,
	})

	const curado = findSEOModel(brandSlug, modelSlug)
	const derivado = curado ? undefined : acharModeloDoEstoque(allVehicles, brandSlug, modelSlug)

	// Modelo sem página curada e sem estoque: manda para a marca em vez de 404.
	// A URL pode ter sido indexada enquanto havia unidade, e um redirecionamento
	// para onde há carro da mesma marca serve melhor a quem chegou do que um
	// erro — para o buscador também.
	if (!curado && !derivado) {
		if (findSEOBrand(brandSlug)) redirect(`${basePath}/${brandSlug}`)
		notFound()
	}

	const brand = curado ? curado.brand : findSEOBrand(brandSlug)!
	const model = curado ? curado.model : derivado!.model

	// Filtra o estoque deste modelo.
	//
	// A comparação literal que havia aqui — `vBrand === brand.name` — nunca casava
	// para a Mercedes: a página se chama "Mercedes-Benz" e o estoque diz
	// "Mercedes". TODA página de modelo Mercedes mostrava zero carro, com nove
	// deles no pátio. O nome do modelo tinha o mesmo problema, em outro eixo:
	// "AMG GT" contra "GT", "G 63 AMG" contra "G-63".
	// Do mais caro para o mais barato, como nas demais listagens do site.
	const modelVehicles = porPrecoDecrescente(
		veiculosDoModelo(allVehicles, brand.name, model.name),
	)

	// Sem unidade do modelo, a página mostra os mais próximos do estoque e leva
	// a uma ficha (handoff de AEO, 06/12/2026, T2). Antes respondia à pergunta e
	// não levava a lugar nenhum. A página continua no ar e indexável.
	const similares = modelVehicles.length === 0
		? similaresDoModeloSemEstoque(allVehicles, { marca: brand.name, preferir: carroceriaDaCategoria(model.category) }, 4)
		: []
	const pedidoDoModelo = enderecoDoCarHunter({ marca: brand.displayName, modelo: model.name })

	// Get technical datasheet if available
	const datasheet = findVehicleDatasheet(brand.name, model.name, '')

	const categoryLabel = model.category === 'supercar' ? 'Supercarro' :
		model.category === 'sports' ? 'Esportivo' :
		model.category === 'luxury' ? 'Luxo' :
		model.category === 'suv' ? 'SUV Premium' :
		model.category === 'sedan' ? 'Sedan Esportivo' :
		model.category === 'gt' ? 'Gran Turismo' :
		model.category === 'coupe' ? 'Coupé' : model.category

	// Other models from same brand
	const otherModels = brand.models.filter(m => m.slug !== modelSlug)

	const breadcrumbItems = [
		...(basePath === '/comprar' ? [{ label: 'Comprar', href: '/comprar' }] : []),
		{ label: brand.displayName, href: `${basePath}/${brandSlug}` },
		{ label: model.name },
	]

	return (
		<main>
			<MarcaAnalytics
				tipo="modelo"
				marca={brand.displayName}
				modelo={model.name}
				categoria={brand.categoriaEditorial}
			/>

			{/* Hero */}
			<section className="relative py-16 lg:py-24 bg-gradient-to-b from-background to-background-card">
				<Container>
					<Breadcrumb items={breadcrumbItems} className="mb-8" />
					<div className="max-w-3xl">
						<div className="flex items-center gap-3 mb-3">
							<span className="px-2 py-1 bg-primary/10 text-primary text-xs font-medium rounded">
								{categoryLabel}
							</span>
							<span className="text-sm text-foreground-secondary">{brand.country}</span>
						</div>
						<h1 className="text-3xl lg:text-5xl font-bold text-foreground mb-4 tracking-tight">
							{model.fullName} à Venda no Brasil
						</h1>
						<p className="text-lg text-foreground-secondary leading-relaxed">
							{model.description}
						</p>
						{modelVehicles.length > 0 && (
							<p className="mt-4 text-sm text-foreground-secondary">
								<strong className="text-foreground">{modelVehicles.length}</strong>{' '}
								{modelVehicles.length === 1 ? 'unidade disponível' : 'unidades disponíveis'} agora na Attra
							</p>
						)}
					</div>
				</Container>
			</section>

			{/* Model Highlights */}
			<section className="py-8 border-b border-border">
				<Container>
					<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
						{model.highlights.map(h => (
							<div key={h} className="flex items-start gap-2 text-sm text-foreground-secondary">
								<Check className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
								{h}
							</div>
						))}
					</div>
				</Container>
			</section>

			{/* Technical Specs (from datasheet) */}
			{datasheet && (
				<section className="py-12 lg:py-16">
					<Container>
						<h2 className="text-2xl font-bold text-foreground mb-8">
							Ficha técnica: {model.fullName}
						</h2>
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
							{[
								{ icon: Zap, label: 'Motor', value: datasheet.engine },
								{ icon: Zap, label: 'Potência', value: datasheet.power },
								{ icon: RotateCw, label: 'Torque', value: datasheet.torque },
								{ icon: Gauge, label: '0–100 km/h', value: datasheet.acceleration.replace(/\s*\(0\s*[\u2013-]\s*100\s*km\/h\)/, '') },
								{ icon: ArrowRight, label: 'Velocidade máxima', value: datasheet.topSpeed },
								{ icon: Shield, label: 'Transmissão', value: datasheet.transmission },
								{ icon: Shield, label: 'Tração', value: datasheet.drivetrain },
								{ icon: Shield, label: 'Peso', value: datasheet.weight },
							].filter(s => s.value).map(spec => (
								<div key={spec.label} className="bg-background-card border border-border rounded-lg p-4">
									<div className="flex items-center gap-2 mb-1">
										<spec.icon className="w-4 h-4 text-primary" />
										<span className="text-xs text-foreground-secondary uppercase tracking-wider">{spec.label}</span>
									</div>
									<p className="font-semibold text-foreground">{spec.value}</p>
								</div>
							))}
						</div>
					</Container>
				</section>
			)}

			{/* Available Vehicles */}
			{modelVehicles.length > 0 ? (
				<section className="py-12 lg:py-16 bg-background-card border-y border-border">
					<Container>
						<h2 className="text-2xl font-bold text-foreground mb-8">
							{model.fullName} Disponíveis
						</h2>
						<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
							{modelVehicles.map(vehicle => (
								<CartaoDoVeiculo key={vehicle.id} vehicle={vehicle} />
							))}
						</div>
					</Container>
				</section>
			) : (
				<section className="py-12 lg:py-16 bg-background-card border-y border-border">
					<Container>
						<div className="text-center max-w-lg mx-auto py-8">
							<h2 className="text-xl font-bold text-foreground mb-3">
								Nenhum {model.fullName} disponível no momento
							</h2>
							<p className="text-foreground-secondary mb-6">
								Nosso estoque é atualizado diariamente. Cadastre-se para ser notificado quando
								um {model.fullName} estiver disponível ou solicite uma busca personalizada.
							</p>
							<div className="flex flex-wrap justify-center gap-4">
								<Link
									href="#solicitar"
									className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-lg font-medium hover:bg-primary/90 transition-colors"
								>
									Solicitar {model.name}
								</Link>
								<Link
									href={`${basePath}/${brandSlug}`}
									className="inline-flex items-center gap-2 px-6 py-3 bg-background border border-border text-foreground rounded-lg font-medium hover:border-primary/40 transition-colors"
								>
									Ver outros {brand.displayName}
								</Link>
							</div>
						</div>

						{similares.length > 0 && (
							<div className="mt-10 border-t border-border pt-10" aria-labelledby="similares-no-estoque">
								<h2 id="similares-no-estoque" className="text-2xl font-bold text-foreground mb-2">
									Similares no estoque
								</h2>
								<p className="text-foreground-secondary mb-8">
									Os mais próximos de um {model.fullName} disponíveis agora na Attra, com entrega para outros estados.
								</p>
								<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
									{similares.map(vehicle => (
										<CartaoDoVeiculo key={vehicle.id} vehicle={vehicle} />
									))}
								</div>
								<p className="mt-8 text-foreground-secondary">
									Quer exatamente um {model.fullName}?{' '}
									<Link href={pedidoDoModelo} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
										Peça para a Attra encontrar <ArrowRight className="w-4 h-4" />
									</Link>
								</p>
							</div>
						)}
					</Container>
				</section>
			)}

			{/* FAQ */}
			<section className="py-12 lg:py-16">
				<Container>
					<h2 className="text-2xl font-bold text-foreground mb-8">
						Perguntas sobre o {model.fullName}
					</h2>
					<div className="max-w-3xl space-y-6">
						<div className="border border-border rounded-lg p-5">
							<h3 className="font-semibold text-foreground mb-2">
								Qual o preço do {model.fullName} no Brasil?
							</h3>
							<p className="text-sm text-foreground-secondary">
								{modelVehicles.length > 0
									? `Temos ${modelVehicles.length} unidade(s) de ${model.fullName} disponíveis. Os preços variam de acordo com ano, quilometragem e versão. Entre em contato para valores atualizados e condições de financiamento.`
									: `O preço do ${model.fullName} varia conforme ano, versão e quilometragem. A Attra trabalha com busca personalizada: solicite o modelo desejado e enviaremos opções disponíveis.`
								}
							</p>
						</div>
						<div className="border border-border rounded-lg p-5">
							<h3 className="font-semibold text-foreground mb-2">
								A Attra entrega {model.fullName} em todo o Brasil?
							</h3>
							<p className="text-sm text-foreground-secondary">
								Sim. A Attra realiza entrega nacional com logística especializada para veículos de alto valor.
								O transporte é feito em caminhão fechado, com seguro completo e rastreamento em tempo real.{' '}
								{/* Handoff de AEO (06/12/2026), C1: o guia é linkado em toda página de modelo. */}
								<Link href="/comprar-a-distancia" className="font-medium text-primary hover:underline">
									Veja como funciona a compra de outro estado
								</Link>.
							</p>
						</div>
						<div className="border border-border rounded-lg p-5">
							<h3 className="font-semibold text-foreground mb-2">
								Os veículos da Attra possuem garantia?
							</h3>
							<p className="text-sm text-foreground-secondary">
								Todos os veículos passam por inspeção rigorosa antes de serem disponibilizados.
								Veículos 0 km possuem garantia de fábrica integral. Seminovos contam com garantia Attra
								e documentação verificada.
							</p>
						</div>
					</div>
				</Container>
			</section>

			{/* Other Models */}
			{otherModels.length > 0 && (
				<section className="py-12 lg:py-16 bg-background-card border-t border-border">
					<Container>
						<h2 className="text-xl font-bold text-foreground mb-6">
							Outros modelos {brand.displayName}
						</h2>
						<div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
							{otherModels.map(m => (
								<Link
									key={m.slug}
									href={`${basePath}/${brandSlug}/${m.slug}`}
									className="group p-4 border border-border rounded-lg hover:border-primary/40 transition-all"
								>
									<h3 className="font-semibold text-foreground group-hover:text-primary transition-colors text-sm">
										{m.fullName}
									</h3>
									<p className="text-xs text-foreground-secondary mt-1">{m.tagline}</p>
								</Link>
							))}
						</div>
					</Container>
				</section>
			)}

			{/* JSON-LD */}
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{
					__html: JSON.stringify({
						'@context': 'https://schema.org',
						'@type': 'WebPage',
						name: `${model.fullName} à Venda no Brasil`,
						description: model.metaDescription,
						url: `${SITE_URL}${basePath}/${brandSlug}/${modelSlug}`,
						breadcrumb: {
							'@type': 'BreadcrumbList',
							itemListElement: [
								// O nível "Comprar" só existe na rota /comprar — em /ferrari/roma o
								// breadcrumb começa na marca, e um item apontando para /comprar
								// mandaria o rastreador para fora do ramo que ele está lendo.
								...(basePath === '/comprar'
									? [{ '@type': 'ListItem', position: 1, item: { '@id': `${SITE_URL}/comprar`, name: 'Comprar' } }]
									: []),
								{ '@type': 'ListItem', position: 2, item: { '@id': `${SITE_URL}${basePath}/${brandSlug}`, name: brand.displayName } },
								{ '@type': 'ListItem', position: 3, item: { '@id': `${SITE_URL}${basePath}/${brandSlug}/${modelSlug}`, name: model.name } },
							],
						},
						mainEntity: modelVehicles.length > 0 ? {
							'@type': 'ItemList',
							name: `${model.fullName} à venda na Attra`,
							numberOfItems: modelVehicles.length,
							itemListElement: modelVehicles.map((v, i) => itemDaListaDeVeiculos(v, i + 1)),
						} : undefined,
						// `Thing`, não `Vehicle`: o Google lê Vehicle como produto e exige
						// offers/review/aggregateRating — eram 24 dos 32 erros críticos de
						// Snippets do produto (out/2026). Os carros à venda, com oferta,
						// estão no ItemList acima; a ficha técnica segue como texto.
						about: {
							'@type': 'Thing',
							name: model.fullName,
							...(datasheet && {
								description: [datasheet.engine, datasheet.power, datasheet.transmission, datasheet.drivetrain]
									.filter(Boolean)
									.join(', '),
							}),
						},
						// Referencia a entidade canônica do layout raiz.
						provider: organizationRef(),
					}),
				}}
			/>
			<script
				type="application/ld+json"
				dangerouslySetInnerHTML={{
					__html: JSON.stringify({
						'@context': 'https://schema.org',
						'@type': 'FAQPage',
						mainEntity: [
							{
								'@type': 'Question',
								name: `Qual o preço do ${model.fullName} no Brasil?`,
								acceptedAnswer: {
									'@type': 'Answer',
									text: `O preço do ${model.fullName} varia conforme ano, versão e quilometragem. A Attra Veículos oferece condições de financiamento e aceita veículos na troca.`,
								},
							},
							{
								'@type': 'Question',
								name: `A Attra entrega ${model.fullName} em todo o Brasil?`,
								acceptedAnswer: {
									'@type': 'Answer',
									text: 'Sim. A Attra realiza entrega nacional com logística especializada, transporte em caminhão fechado, seguro completo e rastreamento em tempo real.',
								},
							},
						],
					}),
				}}
			/>
			{similares.length > 0 && (
				<script
					type="application/ld+json"
					dangerouslySetInnerHTML={{
						__html: JSON.stringify({
							'@context': 'https://schema.org',
							'@type': 'ItemList',
							name: `Similares ao ${model.fullName} no estoque da Attra`,
							numberOfItems: similares.length,
							itemListElement: similares.map((v, i) => itemDaListaDeVeiculos(v, i + 1)),
						}),
					}}
				/>
			)}
		{/* Solicitação — na PRÓPRIA página, com marca e modelo preenchidos.
			    Antes havia só um link para /solicitar-veiculo, que jogava fora o
			    contexto exatamente onde a intenção é mais forte: quem está em
			    /ferrari/296-gtb já disse o que quer, e chegava ao comercial um
			    pedido em branco. */}
			<section id="solicitar" className="py-12 lg:py-16 bg-background-card border-t border-border">
				<Container>
					<div className="mx-auto max-w-2xl">
						<h2 className="text-2xl font-bold text-foreground mb-3 text-center">
							Solicitar {model.fullName}
						</h2>
						<p className="text-center text-foreground-secondary mb-8">
							Não encontrou a configuração que procura? A Attra localiza no mercado
							nacional e no exterior, com a mesma verificação de procedência.
						</p>
						<VehicleRequestForm
							origem={`${basePath}/${brandSlug}/${modelSlug}`}
							marcaInicial={brand.displayName}
							modeloInicial={model.name}
							categoria={brand.categoriaEditorial}
						/>
					</div>
				</Container>
			</section>

		</main>
	)
}
