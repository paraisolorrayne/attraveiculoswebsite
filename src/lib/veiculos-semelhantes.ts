/**
 * Veículos semelhantes a um que saiu do estoque.
 *
 * O carro é peça única: quando vende, a URL fica. E ela continua circulando —
 * um assistente recomendou `/veiculo/porsche-911-2019-950539` com
 * `utm_source=chatgpt.com` depois de o carro ter sido vendido, e quem clicou
 * encontrou um 404 sem um único link para outro carro.
 *
 * O 404 está certo e fica: quando isso virava redirecionamento, a resposta saía
 * com HTTP 200 durante o streaming e QUALQUER slug inventado passava a ser uma
 * página válida. O que muda é o que a página de 404 mostra.
 *
 * A única informação disponível é o próprio endereço — daí sair tudo do slug.
 */

import { chaveDeComparacao, marcaCasaComFiltro } from './taxonomia-veiculo'
import type { Vehicle } from '@/types'

export interface PedidoDoSlug {
  /** Prefixo de marca+modelo, ainda em forma de slug. */
  prefixo: string
  ano: number | null
  id: string | null
}

/**
 * Extrai o que dá do slug `marca-modelo-ano-id`.
 *
 * Lido de trás para frente, que é a única parte com formato garantido: o id é
 * numérico e vem por último, o ano tem quatro dígitos. O começo é marca e
 * modelo grudados, e separá-los por regra não funciona — "land-rover-defender"
 * e "porsche-911" quebram a mesma regra em pontos diferentes. Por isso a
 * separação é feita depois, comparando com o estoque real.
 */
export function lerSlug(slug: string): PedidoDoSlug {
  const partes = slug.split('-').filter(Boolean)
  let id: string | null = null
  let ano: number | null = null

  if (partes.length && /^\d+$/.test(partes[partes.length - 1])) {
    id = partes.pop()!
  }
  if (partes.length && /^(19|20)\d{2}$/.test(partes[partes.length - 1])) {
    ano = Number(partes.pop())
  }

  return { prefixo: partes.join('-'), ano, id }
}

function slugificar(texto: string | null | undefined): string {
  return (texto ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

/** Quanto um veículo do estoque se parece com o que foi pedido. */
interface Pontuado {
  veiculo: Vehicle
  pontos: number
}

/**
 * Ordena o estoque pela semelhança com o veículo pedido.
 *
 * A escala é deliberadamente grosseira, com degraus largos: mesmo modelo vale
 * muito mais que mesma marca, e mesma marca vale mais que qualquer aproximação
 * por preço. Quem procurava um 911 aceita outro 911 antes de aceitar um Cayenne,
 * e aceita um Cayenne antes de aceitar um BMW da mesma faixa.
 *
 * Preço só desempata. Não é filtro: eliminar por faixa devolveria lista vazia
 * justamente nos casos raros, que é quando a página mais precisa mostrar algo.
 */
export function ordenarPorSemelhanca(
  estoque: Vehicle[],
  pedido: PedidoDoSlug,
): Vehicle[] {
  const prefixo = chaveDeComparacao(pedido.prefixo)

  const pontuados: Pontuado[] = estoque.map(veiculo => {
    const marcaSlug = slugificar(veiculo.brand)
    const modeloSlug = slugificar(veiculo.model)
    const marcaChave = chaveDeComparacao(marcaSlug)
    const modeloChave = chaveDeComparacao(modeloSlug)

    let pontos = 0

    // Marca: o prefixo do slug começa com ela.
    const mesmaMarca =
      marcaChave.length >= 2 && prefixo.startsWith(marcaChave)
    if (mesmaMarca) pontos += 100

    // Modelo: aparece no prefixo, depois da marca. Sem exigir posição exata —
    // "mercedes-glc" e "mercedes-benz-glc" devem casar com o mesmo carro.
    const mesmoModelo =
      modeloChave.length >= 2 && prefixo.includes(modeloChave)
    if (mesmoModelo) pontos += 400

    // Sem marca nem modelo, ainda vale como opção da mesma categoria.
    if (!mesmaMarca && !mesmoModelo) pontos += 10

    // Ano próximo desempata dentro do mesmo degrau.
    if (pedido.ano && veiculo.year_model) {
      pontos += Math.max(0, 20 - Math.abs(veiculo.year_model - pedido.ano) * 4)
    }

    return { veiculo, pontos }
  })

  return pontuados
    .sort((a, b) => b.pontos - a.pontos || b.veiculo.price - a.veiculo.price)
    .map(p => p.veiculo)
}

/**
 * Só os da mesma marca ou do mesmo modelo, do mais parecido ao menos.
 *
 * Para o bloco de estoque dos posts: sem nenhum Hummer à venda, o post do
 * Hummer H1 mostrava Ferrari 812 e Lamborghini Temerário (handoff de SEO de
 * 02/11/2026). Vazio, o bloco fica com o convite para encomendar.
 */
export function daMesmaMarcaOuModelo(estoque: Vehicle[], pedido: PedidoDoSlug): Vehicle[] {
  const prefixo = chaveDeComparacao(pedido.prefixo)
  const parente = (veiculo: Vehicle) => {
    const marca = chaveDeComparacao(slugificar(veiculo.brand))
    const modelo = chaveDeComparacao(slugificar(veiculo.model))
    return (marca.length >= 2 && prefixo.startsWith(marca)) || (modelo.length >= 2 && prefixo.includes(modelo))
  }
  return ordenarPorSemelhanca(estoque.filter(parente), pedido)
}

export interface Semelhantes {
  /** Os veículos a exibir, do mais parecido ao menos. */
  veiculos: Vehicle[]
  /** Marca reconhecida no slug, quando houve — usada no texto da página. */
  marca: string | null
  /** Modelo reconhecido, quando houve. */
  modelo: string | null
}

/**
 * Encontra semelhantes a partir do slug pedido.
 *
 * Devolve marca e modelo reconhecidos para a página poder dizer "não temos mais
 * ESTE Porsche 911, mas temos estes" — que é diferente, para quem chegou de uma
 * recomendação, de um "veículo indisponível" genérico.
 */
export function semelhantesDoSlug(
  estoque: Vehicle[],
  slug: string,
  limite = 4,
): Semelhantes {
  const pedido = lerSlug(slug)
  const prefixo = chaveDeComparacao(pedido.prefixo)

  const marca =
    estoque.find(v => marcaCasaComFiltro(v.brand, pedido.prefixo))?.brand ??
    estoque.find(v => {
      const chave = chaveDeComparacao(v.brand)
      return chave.length >= 2 && prefixo.startsWith(chave)
    })?.brand ??
    null

  const modelo =
    estoque.find(v => {
      const chave = chaveDeComparacao(v.model)
      return chave.length >= 2 && prefixo.includes(chave)
    })?.model ?? null

  return {
    veiculos: ordenarPorSemelhanca(estoque, pedido).slice(0, limite),
    marca,
    modelo,
  }
}

/**
 * "Mesma faixa de preço" dos similares da ficha: até 30% abaixo ou acima do
 * preço do carro. Com 25%, 11 dos 78 carros do estoque de 27/11/2026 ficavam
 * com menos de quatro vizinhos; com 30%, 6.
 */
export const FAIXA_DOS_SIMILARES = 0.3

export interface FaixaDePreco {
  de: number
  ate: number
}

/**
 * A faixa de um preço, arredondada para fora (a 100 mil a partir de 1 milhão,
 * a 10 mil abaixo disso). Arredondada porque é ela que aparece escrita no
 * bloco e vai no filtro do "Ver todos": "R$ 1,1 milhão a R$ 2,2 milhões", não
 * "R$ 1.183.000 a R$ 2.197.000". Sem preço, não há faixa.
 */
export function faixaDePreco(preco: number): FaixaDePreco | null {
  if (!Number.isFinite(preco) || preco <= 0) return null
  const degrau = (valor: number) => (valor >= 1_000_000 ? 100_000 : 10_000)
  const de = preco * (1 - FAIXA_DOS_SIMILARES)
  const ate = preco * (1 + FAIXA_DOS_SIMILARES)
  return {
    de: Math.floor(de / degrau(de)) * degrau(de),
    ate: Math.ceil(ate / degrau(ate)) * degrau(ate),
  }
}

const naFaixa = (faixa: FaixaDePreco | null, veiculo: Vehicle) =>
  !!faixa && veiculo.price >= faixa.de && veiculo.price <= faixa.ate

/**
 * Semelhantes a um veículo que está no estoque: o bloco "Veículos Similares"
 * da ficha.
 *
 * Até 23/10/2026 o bloco usava as `sugestoes` da AutoConf e, sem elas, os
 * primeiros carros da lista. As sugestões vêm vazias, então toda ficha mostrava
 * os mesmos quatro carros mais recentes: o Mercedes S 63 sugeria Porsche 911,
 * Ferrari 812 e GWM Tank com outros seis Mercedes no estoque.
 *
 * Desde 27/11/2026 ("mostrar similares na mesma faixa de preço") a faixa vem
 * primeiro. Dentro dela valem os degraus do 404: mesmo modelo, depois mesma
 * marca, depois o resto, e em cada degrau o de preço mais próximo. Se a faixa
 * tem menos carros que o limite, completam os de preço mais próximo, de
 * qualquer marca: um Portofino de R$ 1,2 milhão não é similar a uma 812 de
 * R$ 6,3 milhões só por ser Ferrari. Carro sem preço fica com os degraus.
 */
export function semelhantesDoVeiculo(
  estoque: Vehicle[],
  atual: Vehicle,
  limite = 4,
): Vehicle[] {
  const faixa = faixaDePreco(atual.price)
  const modelo = chaveDeComparacao(atual.model)
  const degrau = (veiculo: Vehicle) => {
    if (!marcaCasaComFiltro(veiculo.brand, atual.brand)) return 0
    return modelo.length >= 2 && chaveDeComparacao(veiculo.model) === modelo ? 2 : 1
  }
  const distancia = (veiculo: Vehicle) => Math.abs(veiculo.price - atual.price)

  const ordem = (a: Vehicle, b: Vehicle) => {
    const aDentro = naFaixa(faixa, a)
    const bDentro = naFaixa(faixa, b)
    if (aDentro !== bDentro) return aDentro ? -1 : 1
    if (aDentro || !faixa) return degrau(b) - degrau(a) || distancia(a) - distancia(b)
    return distancia(a) - distancia(b)
  }

  return estoque
    .filter(veiculo => veiculo.id !== atual.id)
    .sort(ordem)
    .slice(0, limite)
}

/**
 * O que o bloco pode dizer dos similares escolhidos: a faixa só é anunciada
 * ("na mesma faixa de preço, de X a Y") quando todos os mostrados estão nela.
 */
export function descreverSimilares(
  atual: Vehicle,
  similares: Vehicle[],
): { faixa: FaixaDePreco | null; todosNaFaixa: boolean } {
  const faixa = faixaDePreco(atual.price)
  return {
    faixa,
    todosNaFaixa: similares.length > 0 && similares.every(veiculo => naFaixa(faixa, veiculo)),
  }
}

/** "R$ 1,1 milhão", "R$ 2 milhões", "R$ 620 mil". */
export function valorCurto(valor: number): string {
  if (valor >= 1_000_000) {
    const milhoes = Math.round(valor / 100_000) / 10
    const numero = milhoes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
    return `R$ ${numero} ${milhoes < 2 ? 'milhão' : 'milhões'}`
  }
  return `R$ ${Math.round(valor / 1_000).toLocaleString('pt-BR')} mil`
}

const mediana = (valores: number[]): number => {
  const ordenados = [...valores].sort((a, b) => a - b)
  if (ordenados.length === 0) return 0
  const meio = Math.floor(ordenados.length / 2)
  return ordenados.length % 2 ? ordenados[meio] : (ordenados[meio - 1] + ordenados[meio]) / 2
}

/**
 * Similares para a página de um modelo sem unidade no estoque (handoff de AEO,
 * 06/12/2026, T2): /comprar/ferrari/sf90 respondia à pergunta e não levava a
 * ficha nenhuma.
 *
 * Primeiro a mesma marca, do mais caro ao mais barato. Se a marca não enche o
 * bloco, completam os da mesma faixa de preço dos carros dela que estão no
 * estoque (a mediana, com a faixa de ±30% da ficha). Sem nenhum carro da marca
 * não há preço de referência: vêm primeiro os que o chamador prefere (a
 * carroceria da categoria do modelo), do mais caro ao mais barato, e depois o
 * resto na mesma ordem. Sempre devolve algo quando há estoque.
 */
export function similaresDoModeloSemEstoque(
  estoque: Vehicle[],
  { marca, preferir }: { marca: string; preferir?: (veiculo: Vehicle) => boolean },
  limite = 4,
): Vehicle[] {
  const maisCaroPrimeiro = (a: Vehicle, b: Vehicle) => b.price - a.price
  const daMarca = estoque.filter(v => marcaCasaComFiltro(v.brand, marca)).sort(maisCaroPrimeiro)
  if (daMarca.length >= limite) return daMarca.slice(0, limite)

  const resto = estoque.filter(v => !daMarca.includes(v))
  const precosDaMarca = daMarca.map(v => v.price).filter(p => p > 0)

  let vizinhos: Vehicle[]
  if (precosDaMarca.length > 0) {
    const referencia = mediana(precosDaMarca)
    const faixa = faixaDePreco(referencia)
    vizinhos = [...resto].sort((a, b) => {
      const dentro = Number(naFaixa(faixa, b)) - Number(naFaixa(faixa, a))
      return dentro || Math.abs(a.price - referencia) - Math.abs(b.price - referencia)
    })
  } else {
    const preferidos = preferir ? resto.filter(preferir).sort(maisCaroPrimeiro) : []
    vizinhos = [...preferidos, ...resto.filter(v => !preferidos.includes(v)).sort(maisCaroPrimeiro)]
  }

  return [...daMarca, ...vizinhos].slice(0, limite)
}
