import { describe, it, expect } from 'vitest'
import contornos from '../../../public/creative/vendido/ufs.json'
import {
  ENTREGAS_EM,
  ENTREGAS_EM_CURTO,
  ESTADOS,
  ESTADOS_COM_ENTREGA,
  ESTADOS_SEM_ENTREGA,
  QUANTOS_ESTADOS,
  UFS_SEM_ENTREGA,
  porExtenso,
} from '@/lib/entregas-attra'
import { homepageFAQs } from '@/lib/faq-data'

describe('Estados com entrega da Attra (lista da Cris, 24/11/2026)', () => {
  it('seis estados ainda sem entrega; o resto e o DF já receberam carro', () => {
    expect([...UFS_SEM_ENTREGA].sort()).toEqual(['AC', 'AL', 'AP', 'PB', 'PI', 'RR'])
    expect(ESTADOS_COM_ENTREGA).toHaveLength(21)
    expect(ESTADOS_COM_ENTREGA.map((e) => e.uf)).toContain('DF')
    expect(QUANTOS_ESTADOS).toBe(20)
  })

  it('a lista cobre as 27 UFs do contorno do mapa, sem repetir', () => {
    const doMapa = (contornos as { ufs: { uf: string }[] }).ufs.map((u) => u.uf).sort()
    expect(ESTADOS.map((e) => e.uf).sort()).toEqual(doMapa)
    expect(ESTADOS_COM_ENTREGA.length + ESTADOS_SEM_ENTREGA.length).toBe(27)
  })

  it('em ordem alfabética do nome, que é a ordem das listas do site', () => {
    const nomes = ESTADOS.map((e) => e.nome)
    expect(nomes).toEqual([...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR')))
  })

  it('textos prontos para as frases do site', () => {
    expect(ENTREGAS_EM).toBe('20 estados e no Distrito Federal')
    expect(ENTREGAS_EM_CURTO).toBe('20 estados e no DF')
  })

  it('lista por extenso com "e" antes do último', () => {
    expect(porExtenso([])).toBe('')
    expect(porExtenso(['Acre'])).toBe('Acre')
    expect(porExtenso(['Acre', 'Alagoas'])).toBe('Acre e Alagoas')
    expect(porExtenso(['Acre', 'Alagoas', 'Amapá'])).toBe('Acre, Alagoas e Amapá')
  })

  it('o FAQ da home diz quantos estados já receberam carro, não "27 estados"', () => {
    const entrega = homepageFAQs.find((f) => f.question.includes('entrega'))
    expect(entrega?.answer).toContain('Já entregamos em 20 estados e no Distrito Federal.')
    expect(homepageFAQs.map((f) => f.answer).join(' ')).not.toMatch(/27 estados/i)
  })
})
