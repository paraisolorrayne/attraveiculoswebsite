/**
 * Onde a Attra já entregou carro, por estado.
 *
 * Fonte: a Cris, da Attra, em 24/11/2026: "não mandamos ainda pra Roraima,
 * Acre, Amapá, Piauí, Paraíba e Alagoas; o resto já foi pra todos os estados,
 * + DF". Até então o site dizia "entrega em 27 estados". O Brasil tem 26
 * estados e o Distrito Federal, e seis deles ainda não tinham recebido carro.
 *
 * Quando um desses estados receber o primeiro carro, basta tirá-lo de
 * UFS_SEM_ENTREGA. O mapa, a contagem e os textos do site acompanham.
 */

export type UF =
  | 'AC' | 'AL' | 'AM' | 'AP' | 'BA' | 'CE' | 'DF' | 'ES' | 'GO'
  | 'MA' | 'MG' | 'MS' | 'MT' | 'PA' | 'PB' | 'PE' | 'PI' | 'PR'
  | 'RJ' | 'RN' | 'RO' | 'RR' | 'RS' | 'SC' | 'SE' | 'SP' | 'TO'

export interface Estado {
  uf: UF
  nome: string
  /**
   * Só o ponto onde o traço termina no mapa. A informação da Attra é por
   * estado, então o mapa não nomeia a cidade. Coordenadas: centroide do IBGE,
   * as mesmas de public/creative/vendido/municipios.json.
   */
  capital: { lon: number; lat: number }
}

/** Em ordem alfabética do nome: é a ordem das listas do site. */
export const ESTADOS: readonly Estado[] = [
  { uf: 'AC', nome: 'Acre', capital: { lon: -68.37, lat: -10.07 } },
  { uf: 'AL', nome: 'Alagoas', capital: { lon: -35.71, lat: -9.52 } },
  { uf: 'AP', nome: 'Amapá', capital: { lon: -50.69, lat: 0.56 } },
  { uf: 'AM', nome: 'Amazonas', capital: { lon: -60.26, lat: -2.63 } },
  { uf: 'BA', nome: 'Bahia', capital: { lon: -38.51, lat: -12.87 } },
  { uf: 'CE', nome: 'Ceará', capital: { lon: -38.53, lat: -3.79 } },
  { uf: 'DF', nome: 'Distrito Federal', capital: { lon: -47.8, lat: -15.78 } },
  { uf: 'ES', nome: 'Espírito Santo', capital: { lon: -40.3, lat: -20.28 } },
  { uf: 'GO', nome: 'Goiás', capital: { lon: -49.27, lat: -16.64 } },
  { uf: 'MA', nome: 'Maranhão', capital: { lon: -44.28, lat: -2.63 } },
  { uf: 'MT', nome: 'Mato Grosso', capital: { lon: -55.88, lat: -15.51 } },
  { uf: 'MS', nome: 'Mato Grosso do Sul', capital: { lon: -54.25, lat: -20.91 } },
  { uf: 'MG', nome: 'Minas Gerais', capital: { lon: -43.96, lat: -19.9 } },
  { uf: 'PA', nome: 'Pará', capital: { lon: -48.46, lat: -1.24 } },
  { uf: 'PB', nome: 'Paraíba', capital: { lon: -34.87, lat: -7.17 } },
  { uf: 'PR', nome: 'Paraná', capital: { lon: -49.29, lat: -25.48 } },
  { uf: 'PE', nome: 'Pernambuco', capital: { lon: -34.93, lat: -8.04 } },
  { uf: 'PI', nome: 'Piauí', capital: { lon: -42.74, lat: -5.1 } },
  { uf: 'RJ', nome: 'Rio de Janeiro', capital: { lon: -43.46, lat: -22.93 } },
  { uf: 'RN', nome: 'Rio Grande do Norte', capital: { lon: -35.23, lat: -5.8 } },
  { uf: 'RS', nome: 'Rio Grande do Sul', capital: { lon: -51.16, lat: -30.1 } },
  { uf: 'RO', nome: 'Rondônia', capital: { lon: -64.31, lat: -9.15 } },
  { uf: 'RR', nome: 'Roraima', capital: { lon: -60.72, lat: 3.12 } },
  { uf: 'SC', nome: 'Santa Catarina', capital: { lon: -48.51, lat: -27.58 } },
  { uf: 'SP', nome: 'São Paulo', capital: { lon: -46.65, lat: -23.65 } },
  { uf: 'SE', nome: 'Sergipe', capital: { lon: -37.09, lat: -10.99 } },
  { uf: 'TO', nome: 'Tocantins', capital: { lon: -48.15, lat: -10.22 } },
]

/** Os estados que ainda não receberam carro da Attra (Cris, 24/11/2026). */
export const UFS_SEM_ENTREGA: readonly UF[] = ['RR', 'AC', 'AP', 'PI', 'PB', 'AL']

const semEntrega = new Set<UF>(UFS_SEM_ENTREGA)

export const ESTADOS_COM_ENTREGA = ESTADOS.filter((e) => !semEntrega.has(e.uf))
export const ESTADOS_SEM_ENTREGA = ESTADOS.filter((e) => semEntrega.has(e.uf))

/** Quantos estados já receberam carro, sem contar o Distrito Federal (hoje, 20). */
export const QUANTOS_ESTADOS = ESTADOS_COM_ENTREGA.filter((e) => e.uf !== 'DF').length

/** "20 estados e no Distrito Federal", para "Já entregamos em …". */
export const ENTREGAS_EM = `${QUANTOS_ESTADOS} estados e no Distrito Federal`

/** "20 estados e no DF", onde o espaço é curto. */
export const ENTREGAS_EM_CURTO = `${QUANTOS_ESTADOS} estados e no DF`

/** "Acre, Alagoas e Amapá": lista por extenso, com "e" antes do último. */
export function porExtenso(nomes: readonly string[]): string {
  if (nomes.length <= 1) return nomes.join('')
  return `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`
}
