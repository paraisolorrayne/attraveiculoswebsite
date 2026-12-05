#!/usr/bin/env node
// Auditoria do site no ar: abre cada página dos sitemaps no Chrome, como
// celular e como computador, e anota o que um visitante (ou alguém de fora
// "procurando erro") veria: página que não abre, arquivo que falha, erro no
// console, aviso do navegador, "null" ou "undefined" na tela, foto quebrada,
// rolagem lateral no celular, SEO, JSON-LD e links quebrados.
//
// Uso (na pasta do site):
//   node scripts/auditoria/auditar-site.mjs
//   node scripts/auditoria/auditar-site.mjs --base http://localhost:3000 --saida /tmp/auditoria
//   node scripts/auditoria/auditar-site.mjs --limite 20 --so-celular
//
// Só lê. Não envia formulário. Para não virar visita no admin, no GA4 nem
// nas campanhas, bloqueia o rastreio de visitas do site, a consulta de
// avaliações do Google (tem teto diário) e os scripts de medição (GTM, Meta,
// Google Ads, Clarity, OpenAI). Os erros desses scripts aparecem no
// Lighthouse, que roda à parte.
//
// Sai com código 1 quando acha erro.

import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, rmSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  enderecosVazios,
  textoSuspeito,
  trechosComTravessao,
  normalizarMensagem,
  ehTerceiro,
  problemasDeSeo,
  problemasDeJsonLd,
  objetosComTipo,
  repetidos,
  imagensDoJsonLd,
} from './regras.mjs'

// ---------------------------------------------------------------- opções
const args = process.argv.slice(2)
const opcao = (nome, padrao) => {
  const i = args.indexOf(nome)
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : padrao
}
const BASE = opcao('--base', 'https://attraveiculos.com.br').replace(/\/$/, '')
const SAIDA = opcao('--saida', join(tmpdir(), `auditoria-site-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`))
const ABAS = Number(opcao('--abas', '3'))
const LIMITE = Number(opcao('--limite', '0'))
const ARQUIVO_URLS = opcao('--urls', '')
const SO_CELULAR = args.includes('--so-celular')
const SEM_LINKS_EXTERNOS = args.includes('--sem-links-externos')
// Como o Safari com "Bloquear todos os cookies": localStorage e sessionStorage
// lançam SecurityError só de serem lidos.
const COOKIES_BLOQUEADOS = args.includes('--cookies-bloqueados')
const CHROME = opcao('--chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
const PORTA = Number(opcao('--porta', String(9300 + Math.floor(Math.random() * 500))))

if (typeof WebSocket === 'undefined') {
  console.error('Precisa do Node 22 ou mais novo (ou: node --experimental-websocket ...).')
  process.exit(2)
}

mkdirSync(SAIDA, { recursive: true })

const BLOQUEADOS = [
  '*/api/tracking/*',
  '*/api/geolocation*',
  '*/api/avaliacoes-google*',
  '*googletagmanager.com*',
  '*google-analytics.com*',
  '*analytics.google.com*',
  '*googleadservices.com*',
  '*doubleclick.net*',
  '*google.com/ccm*',
  '*google.com/pagead*',
  '*google.com/rmkt*',
  '*connect.facebook.net*',
  '*facebook.com/tr*',
  '*clarity.ms*',
  '*bat.bing.com*',
  '*openai.com*',
]

// ---------------------------------------------------------------- utilidades
const dormir = (ms) => new Promise((r) => setTimeout(r, ms))
const agora = () => Date.now()
async function esperar(cond, max) {
  const ini = agora()
  while (!cond()) {
    if (agora() - ini > max) return false
    await dormir(100)
  }
  return true
}

// ---------------------------------------------------------------- CDP
class Cdp {
  constructor(ws) {
    this.ws = ws
    this.id = 0
    this.pendentes = new Map()
    this.ouvintes = new Map()
    ws.addEventListener('message', (ev) => this.mensagem(JSON.parse(ev.data)))
  }
  mensagem(m) {
    if (m.id != null) {
      const p = this.pendentes.get(m.id)
      if (!p) return
      this.pendentes.delete(m.id)
      if (m.error) p.reject(new Error(`${p.metodo}: ${m.error.message}`))
      else p.resolve(m.result)
    } else if (m.sessionId) {
      this.ouvintes.get(m.sessionId)?.(m.method, m.params)
    }
  }
  enviar(metodo, params = {}, sessionId) {
    const id = ++this.id
    const msg = { id, method: metodo, params }
    if (sessionId) msg.sessionId = sessionId
    this.ws.send(JSON.stringify(msg))
    return new Promise((resolve, reject) => {
      this.pendentes.set(id, { resolve, reject, metodo })
      setTimeout(() => {
        if (this.pendentes.has(id)) {
          this.pendentes.delete(id)
          reject(new Error(`${metodo}: sem resposta em 45 s`))
        }
      }, 45000)
    })
  }
}

async function abrirChrome() {
  const perfil = mkdtempSync(join(tmpdir(), 'chrome-auditoria-'))
  if (COOKIES_BLOQUEADOS) {
    mkdirSync(join(perfil, 'Default'), { recursive: true })
    writeFileSync(join(perfil, 'Default', 'Preferences'), JSON.stringify({ profile: { default_content_setting_values: { cookies: 2 } } }))
  }
  const proc = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${PORTA}`,
      `--user-data-dir=${perfil}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--mute-audio',
      '--hide-scrollbars',
      '--no-sandbox',
      // Aba em segundo plano tem o setTimeout freado e a rolagem não acaba.
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      '--disable-renderer-backgrounding',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'ignore'] },
  )
  let versao
  const ini = agora()
  while (!versao && agora() - ini < 20000) {
    try {
      versao = await (await fetch(`http://127.0.0.1:${PORTA}/json/version`)).json()
    } catch {
      await dormir(250)
    }
  }
  if (!versao) throw new Error('O Chrome não abriu a porta de depuração.')
  const ws = new WebSocket(versao.webSocketDebuggerUrl)
  await new Promise((ok, erro) => {
    ws.addEventListener('open', ok, { once: true })
    ws.addEventListener('error', erro, { once: true })
  })
  const fechar = () => {
    try { ws.close() } catch { /* já fechou */ }
    proc.kill('SIGKILL')
    try { rmSync(perfil, { recursive: true, force: true }) } catch { /* fica no tmp */ }
  }
  const numero = (versao.Browser.match(/\/([\d.]+)/) || [])[1] || '140.0.0.0'
  return { cdp: new Cdp(ws), fechar, numero }
}

function perfis(numero) {
  const celular = {
    nome: 'celular',
    ua: `Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${numero} Mobile Safari/537.36`,
    metricas: { width: 390, height: 844, deviceScaleFactor: 3, mobile: true },
  }
  const computador = {
    nome: 'computador',
    ua: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${numero} Safari/537.36`,
    metricas: { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false },
  }
  return SO_CELULAR ? [celular] : [celular, computador]
}

async function novaAba(cdp, perfil) {
  const { targetId } = await cdp.enviar('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await cdp.enviar('Target.attachToTarget', { targetId, flatten: true })
  const s = (m, p) => cdp.enviar(m, p, sessionId)
  const aba = { targetId, sessionId, s, coletor: null }
  cdp.ouvintes.set(sessionId, (metodo, params) => {
    if (metodo === 'Page.javascriptDialogOpening') {
      s('Page.handleJavaScriptDialog', { accept: true }).catch(() => {})
      aba.coletor?.console.push({ nivel: 'diálogo', texto: params.message })
      return
    }
    if (aba.coletor) registrarEvento(aba.coletor, metodo, params, aba.quadro)
  })
  await s('Page.enable')
  aba.quadro = (await s('Page.getFrameTree')).frameTree.frame.id
  await s('Network.enable', { maxTotalBufferSize: 100e6, maxResourceBufferSize: 20e6 })
  await s('Runtime.enable')
  await s('Log.enable')
  await s('Audits.enable')
  try {
    await s('Network.setBlockedURLs', { urls: BLOQUEADOS })
  } catch {
    await s('Network.setBlockedURLs', { urlPatterns: BLOQUEADOS.map((p) => ({ urlPattern: p, block: true })) })
  }
  await s('Emulation.setDeviceMetricsOverride', perfil.metricas)
  if (perfil.metricas.mobile) await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await s('Network.setUserAgentOverride', { userAgent: perfil.ua })
  return aba
}

// ---------------------------------------------------------------- coleta
const TIPOS_SEM_ESPERA = new Set(['Media', 'WebSocket', 'EventSource', 'Ping', 'Prefetch'])

function resumoIniciador(ini) {
  if (!ini) return ''
  const quadro = ini.stack?.callFrames?.[0] || ini.stack?.parent?.callFrames?.[0]
  if (quadro) return `${quadro.url}:${quadro.lineNumber + 1}:${quadro.columnNumber + 1}${quadro.functionName ? ` (${quadro.functionName})` : ''}`
  if (ini.url) return `${ini.url}${ini.lineNumber != null ? `:${ini.lineNumber + 1}` : ''} [${ini.type}]`
  return ini.type || ''
}

function resumoIssue(issue) {
  const d = issue.details || {}
  switch (issue.code) {
    case 'ContentSecurityPolicyIssue': {
      const c = d.contentSecurityPolicyIssueDetails || {}
      return { codigo: 'CSP', texto: `${c.violatedDirective}: ${c.blockedURL || c.contentSecurityPolicyViolationType}`, url: c.sourceCodeLocation?.url }
    }
    case 'MixedContentIssue':
      return { codigo: 'conteúdo misto', texto: d.mixedContentIssueDetails?.insecureURL }
    case 'CookieIssue': {
      const c = d.cookieIssueDetails || {}
      const nome = c.cookie ? `${c.cookie.name} @ ${c.cookie.domain}` : c.rawCookieLine?.slice(0, 60)
      return { codigo: 'cookie', texto: `${[...(c.cookieWarningReasons || []), ...(c.cookieExclusionReasons || [])].join(', ')}: ${nome}`, url: c.request?.url, dominio: c.cookie?.domain }
    }
    case 'GenericIssue':
      return { codigo: 'formulário/genérico', texto: d.genericIssueDetails?.errorType, no: d.genericIssueDetails?.violatingNodeId }
    case 'DeprecationIssue':
      return { codigo: 'recurso obsoleto', texto: d.deprecationIssueDetails?.type, url: d.deprecationIssueDetails?.sourceCodeLocation?.url }
    case 'CorsIssue':
      return { codigo: 'CORS', texto: `${d.corsIssueDetails?.corsErrorStatus?.corsError}: ${d.corsIssueDetails?.request?.url}` }
    case 'PerformanceIssue':
      return { codigo: 'desempenho', texto: d.performanceIssueDetails?.performanceIssueType, url: d.performanceIssueDetails?.sourceCodeLocation?.url, nivel: 'aviso' }
    case 'LazyLoadImageIssue':
      return { codigo: 'imagem lazy na primeira tela', texto: d.lazyLoadImageIssueDetails?.url, nivel: 'aviso' }
    case 'QuirksModeIssue':
      return { codigo: 'modo quirks', texto: d.quirksModeIssueDetails?.url }
    default:
      return { codigo: issue.code, texto: JSON.stringify(d).slice(0, 300) }
  }
}

function novoColetor(url, perfil) {
  return {
    url,
    perfil: perfil.nome,
    pedidos: new Map(),
    emVoo: new Set(),
    ultimoMovimento: agora(),
    carregou: false,
    loaderId: null,
    statusDocumento: null,
    cabecalhosDocumento: null,
    redirecionamentos: [],
    respostasRuins: [],
    falhas: [],
    console: [],
    excecoes: [],
    avisos: [],
    issues: [],
  }
}

function registrarEvento(c, metodo, p, quadro) {
  switch (metodo) {
    case 'Network.requestWillBeSent': {
      if (p.type === 'Document' && p.frameId === quadro && !p.redirectResponse) c.loaderId = p.requestId
      if (p.redirectResponse && p.requestId === c.loaderId) {
        c.redirecionamentos.push({ de: p.redirectResponse.url, status: p.redirectResponse.status, para: p.request.url })
      }
      c.pedidos.set(p.requestId, { url: p.request.url, tipo: p.type, iniciador: resumoIniciador(p.initiator) })
      if (!TIPOS_SEM_ESPERA.has(p.type)) c.emVoo.add(p.requestId)
      c.ultimoMovimento = agora()
      break
    }
    case 'Network.responseReceived': {
      if (p.requestId === c.loaderId) {
        c.statusDocumento = p.response.status
        c.cabecalhosDocumento = p.response.headers
      }
      if (p.response.status >= 400) {
        c.respostasRuins.push({
          url: p.response.url,
          status: p.response.status,
          tipo: p.type,
          iniciador: c.pedidos.get(p.requestId)?.iniciador || '',
        })
      }
      break
    }
    case 'Network.loadingFinished':
      c.emVoo.delete(p.requestId)
      c.ultimoMovimento = agora()
      break
    case 'Network.loadingFailed': {
      c.emVoo.delete(p.requestId)
      c.ultimoMovimento = agora()
      if (p.blockedReason === 'inspector') break // bloqueio da própria auditoria
      const pedido = c.pedidos.get(p.requestId) || {}
      if (p.canceled && (p.type === 'Media' || pedido.tipo === 'Media')) break // vídeo cancela pedaço ao avançar
      c.falhas.push({
        url: pedido.url,
        erro: p.errorText,
        motivo: p.blockedReason || p.corsErrorStatus?.corsError || '',
        cancelado: !!p.canceled,
        tipo: p.type,
        iniciador: pedido.iniciador || '',
      })
      break
    }
    case 'Runtime.consoleAPICalled':
      if (['error', 'warning', 'assert'].includes(p.type)) {
        c.console.push({
          nivel: p.type === 'warning' ? 'aviso' : 'erro',
          texto: p.args.map((a) => a.value ?? a.description ?? a.unserializableValue ?? '').join(' ').slice(0, 600),
          origem: p.stackTrace?.callFrames?.[0]?.url || '',
        })
      }
      break
    case 'Runtime.exceptionThrown': {
      const e = p.exceptionDetails
      c.excecoes.push({
        texto: (e.exception?.description || e.text || '').slice(0, 600),
        origem: e.url || e.stackTrace?.callFrames?.[0]?.url || '',
      })
      break
    }
    case 'Log.entryAdded': {
      const e = p.entry
      // As falhas de rede já entram por Network.loadingFailed/responseReceived.
      if (['error', 'warning'].includes(e.level) && e.source !== 'network') {
        c.avisos.push({ nivel: e.level === 'warning' ? 'aviso' : 'erro', fonte: e.source, texto: (e.text || '').slice(0, 600), origem: e.url || '' })
      }
      break
    }
    case 'Audits.issueAdded':
      c.issues.push(resumoIssue(p.issue))
      break
    case 'Page.loadEventFired':
      c.carregou = true
      break
  }
}

async function redeQuieta(c, quieto, maximo) {
  const ini = agora()
  while (agora() - ini < maximo) {
    if (c.emVoo.size === 0 && agora() - c.ultimoMovimento >= quieto) return true
    await dormir(100)
  }
  return false
}

async function avaliar(aba, fn) {
  const r = await aba.s('Runtime.evaluate', { expression: `(${fn.toString()})()`, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
  return r.result.value
}

// Roda dentro da página.
async function rolarAteOFim() {
  const passo = Math.max(300, Math.floor(window.innerHeight * 0.8))
  for (let i = 0; i < 80; i++) {
    window.scrollBy(0, passo)
    await new Promise((r) => setTimeout(r, 120))
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) break
  }
  await new Promise((r) => setTimeout(r, 300))
}

// Roda dentro da página.
function lerPagina() {
  const q = (s) => document.querySelector(s)
  const meta = (s) => q(s)?.getAttribute('content') || null
  const visivel = (e) => {
    const r = e.getBoundingClientRect()
    const st = getComputedStyle(e)
    return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'
  }
  const imgs = [...document.images]
  const quebradas = imgs
    .filter((i) => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.getAttribute('src')) && visivel(i))
    .map((i) => i.currentSrc || i.getAttribute('src'))
  const semAlt = imgs.filter((i) => !i.hasAttribute('alt')).map((i) => (i.currentSrc || i.getAttribute('src') || '').slice(0, 200))
  const links = [...document.querySelectorAll('a[href]')].map((a) => ({
    href: a.href,
    bruto: a.getAttribute('href'),
    texto: (a.innerText || a.getAttribute('aria-label') || a.title || '').trim().replace(/\s+/g, ' ').slice(0, 80),
  }))
  const ids = {}
  document.querySelectorAll('[id]').forEach((e) => { if (e.id) ids[e.id] = (ids[e.id] || 0) + 1 })
  const semNome = [...document.querySelectorAll('button, a[href], [role="button"]')]
    .filter((e) => {
      if (!visivel(e)) return false
      const img = e.querySelector('img[alt]:not([alt=""])')
      const nome = (e.innerText || '').trim() || e.getAttribute('aria-label') || e.getAttribute('title') || e.getAttribute('aria-labelledby') || img?.alt
      return !nome
    })
    .map((e) => e.outerHTML.replace(/\s+/g, ' ').slice(0, 180))
  const largura = document.documentElement.clientWidth
  const larguraRolavel = document.documentElement.scrollWidth
  let culpados = []
  if (larguraRolavel > largura + 1) {
    culpados = [...document.body.querySelectorAll('*')]
      .filter((e) => {
        const r = e.getBoundingClientRect()
        return r.right > largura + 1 && r.width > 0 && getComputedStyle(e).position !== 'fixed'
      })
      .map((e) => ({
        el: e.tagName.toLowerCase() + (e.id ? `#${e.id}` : '') + (typeof e.className === 'string' && e.className.trim() ? `.${e.className.trim().split(/\s+/).slice(0, 4).join('.')}` : ''),
        direita: Math.round(e.getBoundingClientRect().right),
      }))
      .sort((a, b) => b.direita - a.direita)
      .slice(0, 6)
  }
  const jsonld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => {
    try {
      return { ok: true, dado: JSON.parse(s.textContent) }
    } catch (e) {
      return { ok: false, erro: String(e.message).slice(0, 200), trecho: s.textContent.slice(0, 160) }
    }
  })
  const camposSemRotulo = [...document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]), select, textarea')]
    .filter((e) => visivel(e))
    .filter((e) => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.getAttribute('title'))
    .map((e) => e.outerHTML.replace(/\s+/g, ' ').slice(0, 160))
  let armazenamentoBloqueado = false
  try {
    void window.localStorage
  } catch {
    armazenamentoBloqueado = true
  }
  return {
    urlFinal: location.href,
    armazenamentoBloqueado,
    titulo: document.title,
    descricao: meta('meta[name="description"]'),
    canonica: q('link[rel="canonical"]')?.href || null,
    robots: meta('meta[name="robots"]'),
    lang: document.documentElement.lang,
    h1: document.querySelectorAll('h1').length,
    og: {
      titulo: meta('meta[property="og:title"]'),
      descricao: meta('meta[property="og:description"]'),
      imagem: meta('meta[property="og:image"]'),
      url: meta('meta[property="og:url"]'),
    },
    texto: (document.body?.innerText || '').slice(0, 300000),
    quebradas,
    semAlt,
    links,
    idsDuplicados: Object.entries(ids).filter(([, n]) => n > 1).map(([id, n]) => `${id} (${n}x)`),
    semNome: semNome.slice(0, 10),
    camposSemRotulo: camposSemRotulo.slice(0, 10),
    rolagemLateral: larguraRolavel > largura + 1 ? { larguraRolavel, largura, culpados } : null,
    jsonld,
    htmlDom: document.documentElement.outerHTML.slice(0, 4e6),
  }
}

async function auditarPagina(aba, url, perfil) {
  const c = novoColetor(url, perfil)
  aba.coletor = c
  const ini = agora()
  let pagina = null
  let htmlServidor = ''
  try {
    const nav = await aba.s('Page.navigate', { url })
    c.loaderId = c.loaderId || nav.loaderId
    if (nav.errorText) c.falhas.push({ url, erro: nav.errorText, motivo: 'navegação', tipo: 'Document', iniciador: '' })
    await esperar(() => c.carregou, 30000)
    await redeQuieta(c, 1200, 10000)
    await avaliar(aba, rolarAteOFim)
    await redeQuieta(c, 1200, 8000)
    pagina = await avaliar(aba, lerPagina)
    try {
      const corpo = await aba.s('Network.getResponseBody', { requestId: c.loaderId })
      htmlServidor = corpo.base64Encoded ? Buffer.from(corpo.body, 'base64').toString('utf8') : corpo.body
    } catch { /* corpo descartado pelo Chrome */ }
  } catch (e) {
    c.falhas.push({ url, erro: String(e.message || e), motivo: 'auditoria', tipo: 'Document', iniciador: '' })
  }
  aba.coletor = null
  const nulosServidor = htmlServidor ? enderecosVazios(htmlServidor) : []
  const nulosDom = pagina?.htmlDom ? enderecosVazios(pagina.htmlDom).filter((t) => !nulosServidor.includes(t)) : []
  if (pagina) delete pagina.htmlDom
  return {
    url,
    perfil: perfil.nome,
    ms: agora() - ini,
    status: c.statusDocumento,
    cabecalhos: c.cabecalhosDocumento,
    redirecionamentos: c.redirecionamentos,
    respostasRuins: c.respostasRuins,
    falhas: c.falhas,
    console: c.console,
    excecoes: c.excecoes,
    avisos: c.avisos,
    issues: c.issues,
    nulosServidor,
    nulosDom,
    pagina,
  }
}

// ---------------------------------------------------------------- URLs
const problemasGerais = []

async function urlsDosSitemaps() {
  const vistos = new Set()
  const urls = new Set()
  async function ler(u) {
    if (vistos.has(u)) return
    vistos.add(u)
    let r
    try {
      r = await fetch(u, { redirect: 'manual' })
    } catch (e) {
      problemasGerais.push({ tipo: 'sitemap', texto: `${u} não abriu: ${e.message}` })
      return
    }
    if (r.status !== 200) {
      problemasGerais.push({ tipo: 'sitemap', texto: `${u} respondeu ${r.status}` })
      return
    }
    const xml = await r.text()
    const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'))
    if (/<sitemapindex/i.test(xml)) {
      for (const l of locs) await ler(l)
    } else {
      locs.forEach((l) => urls.add(l))
    }
  }
  // O robots.txt diz ao Google onde estão os sitemaps: todos têm de abrir.
  try {
    const robots = await (await fetch(`${BASE}/robots.txt`)).text()
    for (const m of robots.matchAll(/^sitemap:\s*(\S+)/gim)) await ler(m[1])
  } catch (e) {
    problemasGerais.push({ tipo: 'robots.txt', texto: `não abriu: ${e.message}` })
  }
  await ler(`${BASE}/sitemap.xml`)
  // Em teste local, os sitemaps apontam para o domínio de produção.
  const host = new URL(BASE)
  return [...urls].map((u) => {
    const x = new URL(u)
    x.protocol = host.protocol
    x.host = host.host
    return x.toString()
  })
}

// ---------------------------------------------------------------- links
async function seguir(url, max = 6) {
  const cadeia = []
  let atual = url
  for (let i = 0; i < max; i++) {
    let r
    try {
      r = await fetch(atual, {
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
        headers: { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', accept: 'text/html,*/*' },
      })
    } catch (e) {
      return { url, cadeia, status: null, erro: String(e.cause?.code || e.message) }
    }
    try { await r.body?.cancel() } catch { /* sem corpo */ }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      const prox = new URL(r.headers.get('location'), atual).toString()
      cadeia.push({ status: r.status, para: prox })
      atual = prox
      continue
    }
    return { url, cadeia, status: r.status, final: atual }
  }
  return { url, cadeia, status: null, erro: 'redirecionamentos demais' }
}

async function emParalelo(itens, n, fn) {
  const saida = []
  let i = 0
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < itens.length) {
        const meu = i++
        saida[meu] = await fn(itens[meu], meu)
      }
    }),
  )
  return saida
}

// ---------------------------------------------------------------- principal
async function principal() {
  console.log(`Auditoria de ${BASE}`)
  let urls
  if (ARQUIVO_URLS) {
    urls = readFileSync(ARQUIVO_URLS, 'utf8').split(/\s+/).filter(Boolean)
  } else {
    urls = await urlsDosSitemaps()
    urls.push(`${BASE}/comparar`, `${BASE}/links`, `${BASE}/veiculos?pagina=2`)
  }
  urls = [...new Set(urls)]
  if (LIMITE) urls = urls.slice(0, LIMITE)
  const paginaInexistente = `${BASE}/pagina-que-nao-existe-auditoria`
  urls.push(paginaInexistente)
  console.log(`${urls.length} endereços. Resultado em ${SAIDA}`)

  const { cdp, fechar, numero } = await abrirChrome()
  const resultados = []
  try {
    await Promise.all(perfis(numero).map(async (perfil) => {
      const fila = [...urls]
      let feitos = 0
      await Promise.all(
        Array.from({ length: ABAS }, async () => {
          const aba = await novaAba(cdp, perfil)
          while (fila.length) {
            const url = fila.shift()
            const r = await auditarPagina(aba, url, perfil)
            resultados.push(r)
            feitos++
            if (feitos % 25 === 0) console.log(`  ${perfil.nome}: ${feitos}/${urls.length}`)
          }
          await cdp.enviar('Target.closeTarget', { targetId: aba.targetId }).catch(() => {})
        }),
      )
    }))
  } finally {
    fechar()
  }
  writeFileSync(join(SAIDA, 'paginas.json'), JSON.stringify(resultados, null, 1))

  // ---------------- links internos e externos
  const auditadas = new Set(resultados.flatMap((r) => [r.url, r.pagina?.urlFinal].filter(Boolean)))
  const internos = new Map()
  const externos = new Map()
  const telefones = new Map()
  for (const r of resultados) {
    for (const l of r.pagina?.links || []) {
      let u
      try { u = new URL(l.href) } catch { continue }
      if (/^(?:tel|mailto|sms|javascript):/.test(u.protocol)) continue
      const tel = (u.host.endsWith('wa.me') ? u.pathname.replace(/\D/g, '') : '') || (u.host.includes('whatsapp.com') ? (u.searchParams.get('phone') || '').replace(/\D/g, '') : '')
      if (tel) telefones.set(tel, (telefones.get(tel) || 0) + 1)
      u.hash = ''
      const chave = u.toString()
      const alvo = u.host === new URL(BASE).host ? internos : externos
      if (!alvo.has(chave)) alvo.set(chave, new Set())
      alvo.get(chave).add(r.url)
    }
  }
  const aConferir = [...internos.keys()].filter((u) => !auditadas.has(u)).slice(0, 3000)
  console.log(`Conferindo ${aConferir.length} links internos e ${SEM_LINKS_EXTERNOS ? 0 : externos.size} externos...`)
  const linksInternos = (await emParalelo(aConferir, 6, (u) => seguir(u))).map((x) => ({ ...x, em: [...internos.get(x.url)].slice(0, 5) }))

  // Imagens que o Google e as prévias de link leem: og:image e JSON-LD.
  const imagens = new Map()
  for (const r of resultados) {
    const p = r.pagina
    if (!p) continue
    const achadas = new Set([p.og?.imagem].filter(Boolean))
    for (const j of p.jsonld) if (j.ok) imagensDoJsonLd(j.dado, achadas)
    for (const u of achadas) {
      let abs
      try { abs = new URL(u, r.url).toString() } catch { continue }
      if (!imagens.has(abs)) imagens.set(abs, new Set())
      imagens.get(abs).add(r.url)
    }
  }
  console.log(`Conferindo ${imagens.size} imagens de og:image e JSON-LD...`)
  const imagensDeMetadados = (await emParalelo([...imagens.keys()], 6, (u) => seguir(u))).map((x) => ({ ...x, em: [...imagens.get(x.url)].slice(0, 5) }))
  const ehSocial = (u) => /instagram\.com|facebook\.com|linkedin\.com|tiktok\.com|wa\.me|whatsapp\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|google\.[a-z.]+\/maps|maps\.app\.goo\.gl|g\.page/i.test(u)
  const linksExternos = SEM_LINKS_EXTERNOS
    ? []
    : (await emParalelo([...externos.keys()], 6, (u) => seguir(u))).map((x) => ({ ...x, em: [...externos.get(x.url)].slice(0, 5), social: ehSocial(x.url) }))

  // ---------------- consolidação
  const rel = consolidar(resultados, { linksInternos, linksExternos, imagensDeMetadados, telefones, paginaInexistente })
  writeFileSync(join(SAIDA, 'achados.json'), JSON.stringify(rel, null, 1))
  const md = relatorio(rel, resultados)
  writeFileSync(join(SAIDA, 'relatorio.md'), md)
  console.log(`\n${rel.totalErros} erro(s), ${rel.totalAvisos} aviso(s).`)
  console.log(`Relatório: ${join(SAIDA, 'relatorio.md')}`)
  process.exitCode = rel.totalErros > 0 ? 1 : 0
}

function agrupar(lista, chave) {
  const mapa = new Map()
  for (const item of lista) {
    const k = chave(item)
    if (!mapa.has(k)) mapa.set(k, { chave: k, vezes: 0, paginas: new Set(), exemplo: item })
    const g = mapa.get(k)
    g.vezes++
    g.paginas.add(`${item.pagina} (${item.perfil})`)
  }
  return [...mapa.values()]
    .map((g) => ({ ...g, paginas: [...g.paginas].slice(0, 4), totalPaginas: g.paginas.size }))
    .sort((a, b) => b.totalPaginas - a.totalPaginas)
}

function consolidar(resultados, extra) {
  const nosso = []
  const terceiros = []
  const seo = []
  const jsonld = []
  const telas = []
  const sitemap = []
  for (const r of resultados) {
    const base = { pagina: r.url, perfil: r.perfil }
    const esperado = r.url === extra.paginaInexistente ? 404 : 200
    if (r.status !== esperado) sitemap.push({ ...base, tipo: 'status', texto: `respondeu ${r.status ?? 'nada'} (esperado ${esperado})` })
    if (r.redirecionamentos.length && r.url !== extra.paginaInexistente) {
      sitemap.push({ ...base, tipo: 'redirecionamento', texto: r.redirecionamentos.map((x) => `${x.status} → ${x.para}`).join(' | ') })
    }
    for (const x of r.respostasRuins) {
      if (r.url === extra.paginaInexistente && x.url === r.url && x.status === 404) continue
      ;(ehTerceiro(x.url, BASE) ? terceiros : nosso).push({ ...base, tipo: `arquivo com ${x.status}`, texto: x.url, detalhe: `${x.tipo}; pedido por ${x.iniciador || '?'}` })
    }
    for (const x of r.falhas) {
      if (x.cancelado && !x.motivo) continue
      ;(ehTerceiro(x.url, BASE) ? terceiros : nosso).push({ ...base, tipo: `falha de rede${x.motivo ? ` (${x.motivo})` : ''}`, texto: `${x.erro}: ${x.url}`, detalhe: `${x.tipo}; pedido por ${x.iniciador || '?'}` })
    }
    for (const x of r.console) {
      ;(ehTerceiro(x.origem, BASE) ? terceiros : nosso).push({ ...base, tipo: `console (${x.nivel})`, texto: normalizarMensagem(x.texto), detalhe: x.origem, nivel: x.nivel })
    }
    for (const x of r.excecoes) {
      ;(ehTerceiro(x.origem, BASE) ? terceiros : nosso).push({ ...base, tipo: 'erro de JavaScript', texto: normalizarMensagem(x.texto), detalhe: x.origem })
    }
    for (const x of r.avisos) {
      ;(ehTerceiro(x.origem, BASE) ? terceiros : nosso).push({ ...base, tipo: `navegador (${x.fonte}, ${x.nivel})`, texto: normalizarMensagem(x.texto), detalhe: x.origem, nivel: x.nivel })
    }
    for (const x of r.issues) {
      const deles = x.dominio ? !new URL(BASE).host.endsWith(x.dominio.replace(/^\./, '')) : ehTerceiro(x.url, BASE)
      ;(deles ? terceiros : nosso).push({ ...base, tipo: `aviso do Chrome: ${x.codigo}`, texto: normalizarMensagem(String(x.texto || '').replace(/^https?:\/\/[^/]+/, '')), detalhe: x.url || '', nivel: x.nivel || (x.codigo === 'cookie' ? 'aviso' : undefined) })
    }
    for (const t of r.nulosServidor) nosso.push({ ...base, tipo: 'endereço com null no HTML do servidor', texto: t })
    for (const t of r.nulosDom) nosso.push({ ...base, tipo: 'endereço com null depois do JavaScript', texto: t })
    const p = r.pagina
    if (!p) continue
    for (const s of textoSuspeito(p.texto)) telas.push({ ...base, tipo: `texto na tela: ${s.padrao}`, texto: s.trecho })
    for (const t of trechosComTravessao(p.texto)) telas.push({ ...base, tipo: 'travessão no texto', texto: t, nivel: 'aviso' })
    for (const src of p.quebradas) telas.push({ ...base, tipo: 'foto quebrada', texto: src })
    if (p.rolagemLateral) telas.push({ ...base, tipo: 'rolagem lateral', texto: `${p.rolagemLateral.larguraRolavel}px numa tela de ${p.rolagemLateral.largura}px: ${p.rolagemLateral.culpados.map((x) => `${x.el}→${x.direita}`).join(', ')}` })
    for (const h of p.semNome) telas.push({ ...base, tipo: 'botão ou link sem nome (leitor de tela)', texto: h, nivel: 'aviso' })
    for (const h of p.camposSemRotulo) telas.push({ ...base, tipo: 'campo sem rótulo', texto: h, nivel: 'aviso' })
    for (const id of p.idsDuplicados) telas.push({ ...base, tipo: 'id repetido no HTML', texto: id, nivel: 'aviso' })
    if (p.semAlt.length) telas.push({ ...base, tipo: 'imagem sem alt', texto: `${p.semAlt.length}: ${p.semAlt.slice(0, 2).join(' ')}`, nivel: 'aviso' })
    for (const l of p.links) {
      if (/^(?:null|undefined)?\s*$/.test(l.bruto || '') || /\/(?:null|undefined)(?:$|[?#/])/.test(l.bruto || '')) telas.push({ ...base, tipo: 'link vazio ou com null', texto: `"${l.bruto}" (${l.texto})` })
    }
    if (r.perfil === 'celular' && r.url !== extra.paginaInexistente) {
      for (const s of problemasDeSeo(p, r.url)) seo.push({ ...base, tipo: s.replace(/\d+/g, 'N'), texto: s })
      for (const j of p.jsonld) {
        if (!j.ok) {
          jsonld.push({ ...base, tipo: 'JSON-LD que não abre', texto: `${j.erro}: ${j.trecho}` })
          continue
        }
        for (const obj of objetosComTipo(j.dado)) for (const prob of problemasDeJsonLd(obj)) jsonld.push({ ...base, tipo: prob, texto: prob })
      }
    }
  }
  const paginasCelular = resultados.filter((r) => r.perfil === 'celular' && r.pagina && r.url !== extra.paginaInexistente).map((r) => ({ url: r.url, titulo: r.pagina.titulo, descricao: r.pagina.descricao }))
  const titulosRepetidos = repetidos(paginasCelular, 'titulo')
  const descricoesRepetidas = repetidos(paginasCelular, 'descricao')
  const internosRuins = extra.linksInternos.filter((l) => l.status !== 200 || l.cadeia.length > 1)
  const imagensRuins = (extra.imagensDeMetadados || []).filter((l) => l.status !== 200)
  // Rede social recusa robô (o Facebook responde 400 até com cabeçalho de
  // navegador; a página existe): não dá para verificar daqui.
  const externosRuins = extra.linksExternos.filter((l) => l.erro || (l.status >= 400 && !(l.social && [400, 403, 429, 999].includes(l.status))))
  const ehErro = (x) => x.nivel !== 'aviso'
  const grupos = {
    sitemap: agrupar(sitemap, (x) => `${x.tipo}: ${x.texto}`),
    nosso: agrupar(nosso, (x) => `${x.tipo} | ${x.texto}`),
    terceiros: agrupar(terceiros, (x) => `${x.tipo} | ${x.texto}`),
    telas: agrupar(telas, (x) => `${x.tipo} | ${x.texto}`),
    seo: agrupar(seo, (x) => x.tipo),
    jsonld: agrupar(jsonld, (x) => x.tipo),
  }
  const totalErros =
    sitemap.length + nosso.filter(ehErro).length + telas.filter(ehErro).length + jsonld.length + internosRuins.filter((l) => l.status !== 200).length + externosRuins.length + imagensRuins.length + problemasGerais.length
  const totalAvisos = terceiros.length + telas.filter((x) => !ehErro(x)).length + seo.length + titulosRepetidos.length + descricoesRepetidas.length + internosRuins.filter((l) => l.status === 200).length
  return {
    base: BASE,
    data: new Date().toISOString(),
    paginas: new Set(resultados.map((r) => r.url)).size,
    visitas: resultados.length,
    problemasGerais,
    grupos,
    titulosRepetidos,
    descricoesRepetidas,
    internosRuins,
    externosRuins,
    imagensRuins,
    telefones: [...extra.telefones.entries()].sort((a, b) => b[1] - a[1]),
    cabecalhos: resultados.find((r) => r.url === `${BASE}/` || r.url === BASE)?.cabecalhos || resultados[0]?.cabecalhos,
    // Com --cookies-bloqueados, prova de que o Chrome bloqueou mesmo.
    armazenamentoBloqueado: resultados.filter((r) => r.pagina).every((r) => r.pagina.armazenamentoBloqueado),
    totalErros,
    totalAvisos,
  }
}

function relatorio(rel) {
  const l = []
  const secao = (titulo, grupos, max = 40) => {
    l.push(`\n## ${titulo} (${grupos.length})\n`)
    if (!grupos.length) {
      l.push('Nada encontrado.')
      return
    }
    for (const g of grupos.slice(0, max)) {
      const ex = g.exemplo
      l.push(`- **${g.chave}** em ${g.totalPaginas} página(s), ${g.vezes} vez(es). Ex.: ${g.paginas.join(', ')}${ex.detalhe ? `\n  - ${ex.detalhe}` : ''}`)
    }
    if (grupos.length > max) l.push(`- ... e mais ${grupos.length - max}`)
  }
  l.push(`# Auditoria de ${rel.base}`)
  l.push(`\n${rel.data}. ${rel.paginas} endereços, ${rel.visitas} visitas (celular e computador). **${rel.totalErros} erro(s), ${rel.totalAvisos} aviso(s).**`)
  if (rel.problemasGerais.length) {
    l.push('\n## Problemas gerais\n')
    for (const p of rel.problemasGerais) l.push(`- ${p.tipo}: ${p.texto}`)
  }
  secao('Páginas que não abrem direto', rel.grupos.sitemap)
  secao('Erros nossos (rede, console, avisos do Chrome)', rel.grupos.nosso)
  secao('Na tela', rel.grupos.telas)
  secao('JSON-LD (dados estruturados)', rel.grupos.jsonld)
  secao('SEO', rel.grupos.seo)
  l.push(`\n## Títulos repetidos (${rel.titulosRepetidos.length})\n`)
  for (const t of rel.titulosRepetidos.slice(0, 30)) l.push(`- "${t.valor}": ${t.urls.slice(0, 4).join(', ')}${t.urls.length > 4 ? ` e mais ${t.urls.length - 4}` : ''}`)
  l.push(`\n## Descrições repetidas (${rel.descricoesRepetidas.length})\n`)
  for (const t of rel.descricoesRepetidas.slice(0, 30)) l.push(`- "${t.valor.slice(0, 90)}...": ${t.urls.slice(0, 4).join(', ')}${t.urls.length > 4 ? ` e mais ${t.urls.length - 4}` : ''}`)
  l.push(`\n## Links internos com problema (${rel.internosRuins.length})\n`)
  for (const x of rel.internosRuins.slice(0, 60)) l.push(`- ${x.url}: ${x.status ?? x.erro}${x.cadeia.length ? ` depois de ${x.cadeia.map((c) => `${c.status}→${c.para}`).join(' | ')}` : ''}. Em: ${x.em.slice(0, 3).join(', ')}`)
  l.push(`\n## Imagens de og:image e JSON-LD que não abrem (${rel.imagensRuins.length})\n`)
  for (const x of rel.imagensRuins.slice(0, 40)) l.push(`- ${x.url}: ${x.status ?? x.erro}. Em: ${x.em.slice(0, 3).join(', ')}`)
  l.push(`\n## Links externos com problema (${rel.externosRuins.length})\n`)
  for (const x of rel.externosRuins.slice(0, 60)) l.push(`- ${x.url}: ${x.status ?? x.erro}. Em: ${x.em.slice(0, 3).join(', ')}`)
  secao('Terceiros (GTM, Meta, Google...) com os scripts de medição bloqueados', rel.grupos.terceiros, 25)
  l.push('\n## Números de WhatsApp nos links\n')
  for (const [tel, n] of rel.telefones) l.push(`- ${tel}: ${n} link(s)`)
  l.push('\n## Cabeçalhos da home\n')
  l.push('```')
  for (const [k, v] of Object.entries(rel.cabecalhos || {})) l.push(`${k}: ${String(v).slice(0, 300)}`)
  l.push('```')
  return l.join('\n') + '\n'
}

principal().catch((e) => {
  console.error(e)
  process.exitCode = 2
})
