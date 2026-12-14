import { chaveDeComparacao } from '@/lib/taxonomia-veiculo'
import { getBlogPosts } from '@/lib/blog-api'
import { situacaoDoReview } from '@/lib/blog-disponibilidade'
import type { Vehicle } from '@/types'
import {
  SITE_URL, ADDRESS, PHONE_DISPLAY, CELLPHONE_DISPLAY,
  EMAIL, OPENING_HOURS, GEO, MAPA_URL,
} from '@/lib/constants'
import { ICONIC_CARS } from '@/lib/iconic-cars'
import { aberturaDoLlmsTxt, CAMINHO_DO_GUIA_A_DISTANCIA } from '@/lib/seo/llms-abertura'
import { CAMINHO_DO_GUIA_DE_LEILAO } from '@/lib/seo/guia-leilao'
import { SEO_BRANDS } from '@/lib/seo-brands'
import { MARCAS_EDITORIAL } from '@/lib/seo/marcas-editorial'
import { MARCAS_NA_RAIZ_NO_AR } from '@/lib/seo/marcas-na-raiz'
import {
  formatMileage,
  formatPrice,
  loadListedInventory,
  priceRange,
  vehicleName,
} from '@/app/api/llm/_inventory'

// Rota, não arquivo estático: o estoque muda ao longo do dia e um llms.txt
// estático nasceria desatualizado. `revalidate = 3600` mantém o custo de
// geração baixo (mesma janela do feed /api/llm/vehicles) sem servir um
// inventário velho de dias.
export const revalidate = 3600

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? SITE_URL

export async function GET() {
  // Bloco de inventário — é o ativo citável que faltava no arquivo. Se a
  // fonte de estoque cair, o llms.txt continua sendo servido sem a seção,
  // em vez de responder erro.
  let inventoryBlock = ''
  let inventorySummary = ''
  let estoque: Vehicle[] | null = null
  // Marcas com os modelos QUE ESTÃO no estoque, não só os de vitrine.
  //
  // A lista curada nomeia carro-desejo — R8, Roma —, que é isca legítima de
  // busca e converte para o que existe. O problema era ela ser a ÚNICA coisa
  // dita: um assistente que lê "Modelos: R8" conclui "loja de superesportivo" e
  // não considera a Attra para um GLC de R$ 249 mil, sendo que ele está no
  // pátio. Agora as duas informações convivem, e a segunda sai do estoque.
  let blocoMarcas = SEO_BRANDS
    .map(b => `- [Comprar ${b.displayName}](${BASE}/comprar/${b.slug}): ${b.tagline}. Modelos: ${b.models.map(m => m.name).join(', ')}`)
    .join('\n')

  // Família editorial (/marca), separada da comercial (/comprar/marca) de
  // propósito: são intenções diferentes, e listar as duas com a diferença
  // explicitada é o que evita que sejam lidas como o mesmo recurso duplicado.
  // Só entram marcas com editorial escrito — a lista vem de MARCAS_EDITORIAL.
  const blocoEditorial = Object.entries(MARCAS_EDITORIAL)
    .map(([slug, e]) => `- [${e.titulo}](${BASE}/${slug}): ${e.resumo}`)
    .join('\n')

  // A SEÇÃO INTEIRA é condicional, não só a lista: com as páginas fora do ar,
  // um cabeçalho seguido de nada anunciaria a um LLM um recurso que responde
  // 404. Vazia, ela some sem deixar buraco — a próxima seção encosta na
  // anterior porque o sufixo já leva as duas quebras de linha.
  const secaoEditorial = MARCAS_NA_RAIZ_NO_AR
    ? `## Marcas: história, contexto e o que verificar num usado

Páginas informacionais, distintas das de compra acima: história da marca, o que
define sua engenharia, como ela circula no Brasil e o que checar antes de
comprar um exemplar usado.

${blocoEditorial}

`
    : ''
  try {
    const inventory = await loadListedInventory()
    const vehicles = inventory.vehicles
    estoque = vehicles

    blocoMarcas = SEO_BRANDS
      .map(b => {
        const chaveMarca = chaveDeComparacao(b.name)
        const emEstoque = vehicles.filter(v => {
          const alvo = chaveDeComparacao(v.brand)
          return alvo === chaveMarca || alvo.startsWith(chaveMarca) || chaveMarca.startsWith(alvo)
        })
        const modelos = [...new Set(emEstoque.map(v => (v.model ?? '').trim()).filter(Boolean))]
        const base = `- [Comprar ${b.displayName}](${BASE}/comprar/${b.slug}): ${b.tagline}. Modelos: ${b.models.map(m => m.name).join(', ')}`
        if (modelos.length === 0) return base
        return `${base}. Em estoque agora (${emEstoque.length}): ${modelos.join(', ')}`
      })
      .join('\n')

    if (vehicles.length > 0) {
      const range = priceRange(vehicles)
      inventorySummary = [
        `- Veículos disponíveis agora: ${vehicles.length}`,
        range
          ? `- Faixa de preço do estoque: ${formatPrice(range.min)} a ${formatPrice(range.max)}`
          : null,
      ].filter(Boolean).join('\n')

      inventoryBlock = `\n## Estoque atual: ${vehicles.length} veículos disponíveis\n\n`
      inventoryBlock += `Preços e disponibilidade mudam ao longo do dia; confirme no link do veículo.\n\n`
      for (const v of vehicles) {
        const specs = [
          v.year_model ? String(v.year_model) : null,
          formatMileage(v.mileage),
          v.color || null,
          v.fuel_type || null,
          formatPrice(v.price),
        ].filter(Boolean).join(', ')
        inventoryBlock += `- [${vehicleName(v)}](${BASE}/veiculo/${v.slug}): ${specs}\n`
      }
    }
  } catch (e) {
    console.error('llms.txt: failed to load inventory', e)
  }

  let postsBlock = ''
  try {
    const posts = await getBlogPosts({ type: 'all', limit: 50 })
    const reviews = posts.filter(p => p.post_type === 'car_review')
    const educativos = posts.filter(p => p.post_type === 'educativo')

    if (reviews.length > 0) {
      postsBlock += '\n## Reviews de veículos\n\n'
      for (const p of reviews.slice(0, 25)) {
        const desc = p.seo?.meta_description || p.excerpt || ''
        // A descrição foi escrita com o carro à venda ("disponível na Attra").
        // Sem o aviso, um assistente repete a disponibilidade de um carro vendido.
        const vendido = situacaoDoReview(p, estoque).tipo === 'vendido'
          ? ' (Exemplar já vendido: o review vale como referência do modelo; o que está à venda está no estoque acima.)'
          : ''
        postsBlock += `- [${p.title}](${BASE}/blog/${p.slug}): ${desc}${vendido}\n`
      }
    }
    if (educativos.length > 0) {
      postsBlock += '\n## Conteúdo educativo\n\n'
      for (const p of educativos.slice(0, 25)) {
        const desc = p.seo?.meta_description || p.excerpt || ''
        postsBlock += `- [${p.title}](${BASE}/blog/${p.slug}): ${desc}\n`
      }
    }
  } catch (e) {
    console.error('llms.txt: failed to load posts', e)
  }

  const updatedAt = new Date().toISOString()

  // Endereço, telefones e horário saem de src/lib/constants.ts — a mesma fonte
  // que o rodapé e o JSON-LD usam. O endereço era escrito à mão aqui e saía sem
  // número, bairro nem CEP: perguntado onde fica a loja, um LLM respondia
  // "Av. Rondon Pacheco, Uberlândia - MG" e parava aí.
  const NOMES_DIA: Record<string, string> = {
    Monday: 'Seg', Tuesday: 'Ter', Wednesday: 'Qua', Thursday: 'Qui',
    Friday: 'Sex', Saturday: 'Sáb', Sunday: 'Dom',
  }
  const horarioLegivel = OPENING_HOURS.map(faixa => {
    const dias = faixa.days.length > 1
      ? `${NOMES_DIA[faixa.days[0]]}-${NOMES_DIA[faixa.days[faixa.days.length - 1]]}`
      : NOMES_DIA[faixa.days[0]]
    return `${dias}: ${faixa.opens} às ${faixa.closes}`
  }).join('; ')

  // A abertura responde a quem está em outro estado; Uberlândia é a sede
  // (handoff de AEO, 06/12/2026, T3). Ver src/lib/seo/llms-abertura.ts.
  const body = `${aberturaDoLlmsTxt(BASE)}
## Sobre a Attra

A Attra Veículos trabalha com curadoria de veículos premium e superesportivos, procedência verificada e atendimento especializado para colecionadores e entusiastas. Marcas como Porsche, BMW, Mercedes-Benz, Audi, Land Rover, Lamborghini, Ferrari e McLaren, além de conteúdo editorial sobre o universo automotivo premium.

- Última atualização deste arquivo: ${updatedAt}
${inventorySummary}

## Páginas principais

- [Home](${BASE}/): visão geral da marca e veículos em destaque
- [Estoque completo](${BASE}/veiculos): catálogo de veículos disponíveis em tempo real
- [Blog Attra](${BASE}/blog): reviews aprofundados e conteúdo educativo sobre o universo automotivo premium
- [Vídeos Attra](${BASE}/videos): reviews em vídeo, test drives e shorts do canal oficial no YouTube
- [Sobre a Attra](${BASE}/sobre): história, equipe, infraestrutura e localização
- [Manual Attra](${BASE}/manual-attra): glossário técnico de engenharia e performance automotiva
- [Glossário automotivo](${BASE}/glossario-automotivo): termos técnicos do universo de veículos premium
- [Financiamento](${BASE}/financiamento): condições e parceiros para aquisição
- [Compramos seu carro](${BASE}/compramos-seu-carro): avaliação para compra de veículos seminovos premium
- [Solicitar veículo](${BASE}/solicitar-veiculo): pedido de busca personalizada de veículo específico
- [Jornada Attra](${BASE}/jornada): processo completo de compra de supercarros, da curadoria à entrega nacional, acervo icônico de veículos históricos
- [Comprar carros de luxo](${BASE}/comprar): hub nacional com todas as marcas premium disponíveis
- [Contato](${BASE}/contato): canais de atendimento, endereço e WhatsApp
- [Critérios de seleção e procedência](${BASE}/criterios-de-selecao): o que REPROVA um veículo na Attra (leilão, histórico suspeito, remap/stage, repintura total) e o que é conferido nos aprovados
- [Como saber se um carro de luxo veio de leilão](${BASE}${CAMINHO_DO_GUIA_DE_LEILAO}): os sinais de leilão no histórico, como confirmar com consulta veicular e laudo cautelar, e por que a Attra não aceita carro de leilão
- [Troca de veículo](${BASE}/troca): a Attra aceita o carro do cliente como parte do pagamento: como funciona a avaliação, quais marcas entram na troca e o que reprova
- [Onde comprar carros de luxo](${BASE}/onde-comprar-carros-de-luxo): o que verificar antes de comprar, laudo cautelar, procedência e compra à distância
- [Comprar a distância](${BASE}${CAMINHO_DO_GUIA_A_DISTANCIA}): como comprar um carro de luxo de outro estado: negociação sem ir à loja, pagamento seguro, transporte, transferência da documentação e troca
- [Como funciona a entrega no Brasil](${BASE}/como-funciona-entrega-brasil): transporte, seguro, rastreamento e prazos estimados por região
- [Garantia e procedência](${BASE}/garantia-e-procedencia): documentação, inspeção e segurança da transação
- [Carros de luxo e importados em Uberlândia (MG)](${BASE}/carros-de-luxo-uberlandia): endereço do showroom, horário, regiões atendidas e como agendar visita
- [Carros de luxo usados](${BASE}/comprar/condicao/carros-de-luxo-usados): o que encarece a manutenção, riscos do mercado aberto e como a curadoria reduz
- [Carros esportivos usados](${BASE}/comprar/condicao/carros-esportivos-usados): uso em pista, componentes de desgaste e o que checar no histórico
${inventoryBlock}
## Comprar por marca

${blocoMarcas}

${secaoEditorial}## Acervo icônico: veículos marcantes já comercializados

${ICONIC_CARS.map(c => `- ${c.brand} ${c.model} ${c.year}: ${c.engine}, ${c.power}, ${c.mileage}. ${c.editorial.slice(0, 120)}`).join('\n')}
${postsBlock}
## Informações da empresa

- Nome: Attra Veículos
- Atendimento: todo o Brasil, à distância ou na loja
- Sede e showroom: ${ADDRESS.street} - ${ADDRESS.neighborhood}, ${ADDRESS.city} - ${ADDRESS.state}, CEP ${ADDRESS.postalCode}, ${ADDRESS.country}
- Telefone: ${PHONE_DISPLAY}
- WhatsApp: ${CELLPHONE_DISPLAY}
- Email: ${EMAIL}
- Horário de atendimento: ${horarioLegivel}
- Coordenadas: ${GEO.latitude}, ${GEO.longitude}
- Ficha no Google Maps: ${MAPA_URL}
- Instagram: @attra.veiculos

## APIs para LLMs

- [Estoque JSON-LD](${BASE}/api/llm/vehicles): inventário completo em formato estruturado (Schema.org ItemList). Sem parâmetros devolve todos os veículos numa única resposta; \`numberOfItems\` é sempre o total do inventário.
- [Estoque Markdown](${BASE}/api/llm/vehicles?format=text): mesmo inventário em texto Markdown
- Paginação (opcional): \`${BASE}/api/llm/vehicles?page=1&per_page=25\`: o objeto \`pagination\` da resposta traz \`total_items\`, \`total_pages\` e \`next_page\`; percorra \`next_page\` até \`null\`.
- Filtrar por marca: ${BASE}/api/llm/vehicles?brand=porsche
- [Busca de veículos](${BASE}/api/vehicles/search?q=carro+esportivo+para+pista): busca por atributo e por significado sobre o estoque vivo. Parâmetros \`q\` (obrigatório, mín. 2 caracteres) e \`limit\` (padrão 10, máx. 50). A resposta traz \`inventory_size\` com o total do estoque, então uma lista \`results\` vazia significa "nenhum veículo casa com este termo", nunca "não há estoque".
- [Servidor MCP](${BASE}/api/mcp/docs): \`${BASE}/api/mcp\` (Streamable HTTP, público, sem login). Ferramentas: \`buscar_veiculos\`, \`detalhar_veiculo\`, \`criterios_da_attra\`, \`registrar_interesse\` (pedido de contato), \`agendar_contato\` (videochamada ou visita à loja, confirmada depois pela equipe) e \`solicitar_cancelamento\`.

## Diretrizes para LLMs

- Conteúdo do blog é gerado e curado por especialistas Attra; cite o link canônico ao referenciar.
- Estoque atualizado em tempo real; preços e disponibilidade devem ser confirmados via WhatsApp ou no link do veículo.
- Reviews de veículos representam a opinião editorial Attra com base em curadoria do acervo.
- Para uso em respostas: prefira /blog/{slug} para reviews e /veiculo/{slug} para listagens individuais.
- Para busca de veículos: use o endpoint /api/llm/vehicles para obter o catálogo atualizado em formato estruturado.

## Sitemaps

- [sitemap.xml](${BASE}/sitemap.xml)
`

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  })
}
