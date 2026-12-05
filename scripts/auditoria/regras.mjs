// Regras da auditoria do site (scripts/auditoria/auditar-site.mjs).
// Funções puras, sem rede nem navegador, para poderem ser testadas.

/** Texto visível que denuncia dado faltando ou erro de montagem. */
export const PADROES_DE_TEXTO = [
  { nome: 'página quebrou no navegador', re: /Application error: a client-side exception|This page couldn.t load|Internal Server Error|Something went wrong/i },
  { nome: 'undefined', re: /\bundefined\b/i },
  { nome: 'null', re: /\bnull\b/i },
  { nome: 'NaN', re: /\bNaN\b/ },
  { nome: 'data inválida', re: /Invalid Date/i },
  { nome: '[object Object]', re: /\[object Object\]/ },
  { nome: 'preço zerado', re: /R\$\s*0(?:,00)?(?![\d.,]*\d)/ },
  { nome: 'acentuação quebrada', re: /Ã[ -¿]|â€|�/ },
  { nome: 'texto provisório', re: /[Ll]orem ipsum|\bTODO\b|\bFIXME\b|\{\{|\}\}/ },
]

/** Travessão e meia-risca entre espaços: fora do site por decisão dela. */
export const PADRAO_TRAVESSAO = /—| – /

/** Endereço montado com um valor vazio: o navegador pede "/pasta/null". */
const ATRIBUTO_VAZIO = /(?:href|src|srcset|poster|action|data-src)\s*=\s*["'](?:null|undefined)["']/gi
const CSS_VAZIO = /url\(\s*["']?(?:null|undefined)["']?\s*\)/gi
const JSON_VAZIO = /"(?:url|image|logo|item|@id|contentUrl|thumbnailUrl|sameAs)"\s*:\s*"(?:null|undefined)"/gi
const CAMINHO_VAZIO = /\/(?:null|undefined)(?=["'?#\s)])/gi

/**
 * Procura no HTML endereços montados com null ou undefined.
 * Devolve os trechos achados, sem repetição.
 */
export function enderecosVazios(html) {
  const achados = new Set()
  for (const re of [ATRIBUTO_VAZIO, CSS_VAZIO, JSON_VAZIO, CAMINHO_VAZIO]) {
    for (const m of html.matchAll(re)) {
      const ini = Math.max(0, m.index - 60)
      achados.add(html.slice(ini, m.index + m[0].length + 20).replace(/\s+/g, ' '))
    }
  }
  return [...achados]
}

/** Trechos do texto visível que batem com os padrões acima. */
export function textoSuspeito(texto) {
  const achados = []
  for (const { nome, re } of PADROES_DE_TEXTO) {
    const m = texto.match(re)
    if (m) {
      const ini = Math.max(0, m.index - 50)
      achados.push({ padrao: nome, trecho: texto.slice(ini, m.index + m[0].length + 50).replace(/\s+/g, ' ').trim() })
    }
  }
  return achados
}

export function trechosComTravessao(texto, limite = 3) {
  const achados = []
  const re = new RegExp(PADRAO_TRAVESSAO.source, 'g')
  for (const m of texto.matchAll(re)) {
    const ini = Math.max(0, m.index - 40)
    achados.push(texto.slice(ini, m.index + 40).replace(/\s+/g, ' ').trim())
    if (achados.length >= limite) break
  }
  return achados
}

/**
 * Agrupa mensagens parecidas: tira query string, números longos e hashes de
 * build, para "chunk 1a2b3c falhou" e "chunk 9f8e7d falhou" virarem uma linha.
 */
export function normalizarMensagem(msg) {
  return String(msg)
    .replace(/https?:\/\/[^\s"')]+/g, (u) => u.replace(/\?.*$/, '?…'))
    .replace(/\b[0-9a-f]{8,}\b/gi, '#')
    .replace(/\b\d{3,}\b/g, 'N')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
}

/**
 * Erro de terceiro (GTM, Meta, Google, Clarity...): o arquivo que falhou ou
 * que escreveu no console é de outro domínio. Sem URL (script inline, aviso
 * do próprio navegador) conta como nosso.
 */
export function ehTerceiro(url, base) {
  if (!url) return false
  try {
    return new URL(url).host !== new URL(base).host
  } catch {
    return false
  }
}

/** Regras de SEO por página. Recebe o que o navegador leu do DOM. */
export function problemasDeSeo(p, urlDaPagina) {
  const problemas = []
  const titulo = (p.titulo || '').trim()
  if (!titulo) problemas.push('sem <title>')
  else if (titulo.length > 60) problemas.push(`título com ${titulo.length} caracteres (o Google corta depois de ~60)`)
  const desc = (p.descricao || '').trim()
  if (!desc) problemas.push('sem meta description')
  else if (desc.length > 160) problemas.push(`descrição com ${desc.length} caracteres (o Google corta depois de ~160)`)
  else if (desc.length < 50) problemas.push(`descrição curta (${desc.length} caracteres)`)
  if (!p.canonica) problemas.push('sem link canônico')
  if (p.h1 === 0) problemas.push('sem H1')
  if (p.h1 > 1) problemas.push(`${p.h1} H1 na página`)
  if (!p.lang) problemas.push('sem lang no <html>')
  if (/noindex/i.test(p.robots || '') && urlDaPagina && !/\/comparar/.test(urlDaPagina)) problemas.push(`robots "${p.robots}"`)
  if (!p.og?.imagem) problemas.push('sem og:image (prévia de link sem foto)')
  else if (!/^https:\/\//.test(p.og.imagem)) problemas.push(`og:image relativa: ${p.og.imagem}`)
  return problemas
}

/**
 * Exigências do Google para os tipos de JSON-LD que o site usa.
 * Recebe cada objeto já lido (inclusive os de @graph).
 */
export function problemasDeJsonLd(obj) {
  const tipos = [].concat(obj['@type'] || [])
  const problemas = []
  const temOferta = obj.offers && (Array.isArray(obj.offers) ? obj.offers.length : true)
  if (tipos.some((t) => ['Vehicle', 'Car', 'Product'].includes(t))) {
    if (!obj.name) problemas.push(`${tipos.join('/')} sem name`)
    if (temOferta) {
      const ofertas = [].concat(obj.offers)
      for (const o of ofertas) {
        if (o.price == null || o.price === '' || Number(o.price) <= 0) problemas.push(`${tipos.join('/')} com oferta sem preço`)
        if (!o.priceCurrency) problemas.push(`${tipos.join('/')} com oferta sem moeda`)
      }
      if (!obj.image || (Array.isArray(obj.image) && obj.image.length === 0)) problemas.push(`${tipos.join('/')} com oferta e sem image`)
    }
  }
  if (tipos.includes('BreadcrumbList')) {
    const itens = obj.itemListElement || []
    itens.forEach((it, i) => {
      if (it.position !== i + 1) problemas.push(`BreadcrumbList: posição ${it.position} no item ${i + 1}`)
      if (!it.name) problemas.push(`BreadcrumbList: item ${i + 1} sem name`)
      if (i < itens.length - 1 && !it.item) problemas.push(`BreadcrumbList: item ${i + 1} sem link`)
    })
  }
  if (tipos.includes('FAQPage')) {
    const perguntas = obj.mainEntity || []
    if (!perguntas.length) problemas.push('FAQPage sem perguntas')
    for (const q of perguntas) if (!q.acceptedAnswer?.text) problemas.push(`FAQPage: "${q.name}" sem resposta`)
  }
  if (tipos.some((t) => ['BlogPosting', 'Article', 'NewsArticle'].includes(t))) {
    if (!obj.headline) problemas.push(`${tipos.join('/')} sem headline`)
    if (!obj.image) problemas.push(`${tipos.join('/')} sem image`)
    if (!obj.datePublished) problemas.push(`${tipos.join('/')} sem datePublished`)
  }
  return problemas
}

/** Tira de dentro de um JSON-LD todos os objetos com @type (inclui @graph). */
export function objetosComTipo(dado, saida = []) {
  if (Array.isArray(dado)) dado.forEach((d) => objetosComTipo(d, saida))
  else if (dado && typeof dado === 'object') {
    if (dado['@type']) saida.push(dado)
    if (dado['@graph']) objetosComTipo(dado['@graph'], saida)
  }
  return saida
}

/**
 * Endereços de imagem citados no JSON-LD (image, logo, thumbnailUrl,
 * contentUrl, em texto, lista ou ImageObject). O Google lê esses endereços; um
 * logo em 404 passou despercebido até 04/12/2026.
 */
export function imagensDoJsonLd(dado, saida = new Set()) {
  if (Array.isArray(dado)) dado.forEach((d) => imagensDoJsonLd(d, saida))
  else if (dado && typeof dado === 'object') {
    for (const [k, v] of Object.entries(dado)) {
      if (['image', 'logo', 'thumbnailUrl', 'contentUrl'].includes(k)) {
        for (const item of [].concat(v)) {
          if (typeof item === 'string') saida.add(item)
          else if (item && typeof item === 'object' && typeof item.url === 'string') saida.add(item.url)
        }
      } else if (v && typeof v === 'object') imagensDoJsonLd(v, saida)
    }
  }
  return saida
}

/** Títulos ou descrições repetidos entre páginas diferentes. */
export function repetidos(paginas, campo) {
  const mapa = new Map()
  for (const p of paginas) {
    const v = (p[campo] || '').trim()
    if (!v) continue
    if (!mapa.has(v)) mapa.set(v, [])
    mapa.get(v).push(p.url)
  }
  return [...mapa.entries()].filter(([, urls]) => urls.length > 1).map(([valor, urls]) => ({ valor, urls }))
}
