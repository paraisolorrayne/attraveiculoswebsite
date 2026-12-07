import { ADDRESS } from '@/lib/constants'
import { ENTREGAS_EM } from '@/lib/entregas-attra'
import {
  FRETE_CURTO,
  SINAL,
  TRANSFERENCIA,
  TRANSPORTE_COM_SEGURO_E_RASTREIO,
  TROCA_A_DISTANCIA,
  formasDePagamentoPorExtenso,
  PRAZOS_DE_ENTREGA,
} from '@/lib/compra-a-distancia'

export const CAMINHO_DO_GUIA_A_DISTANCIA = '/comprar-a-distancia'

/** Frase inteira depois de dois-pontos: começa em minúscula. */
const minuscula = (frase: string) => frase.charAt(0).toLowerCase() + frase.slice(1)

/**
 * A abertura do /llms.txt (handoff de AEO, 06/12/2026, T3).
 *
 * Quem pergunta a uma IA "onde comprar um carro de luxo" sem dizer a cidade
 * está, na maioria, fora de Minas (o público da Attra é muito de SP). Até então
 * o arquivo abria com "Operação em Uberlândia (MG)": a resposta para quem está
 * na cidade. Agora as primeiras linhas respondem a quem está em outro estado
 * (entrega, transporte, prazo, frete, pagamento, documentação), e Uberlândia
 * aparece como sede. Os fatos vêm de compra-a-distancia.ts e entregas-attra.ts.
 */
export function aberturaDoLlmsTxt(base: string): string {
  const prazos = PRAZOS_DE_ENTREGA.map(p => `${p.regiao}, ${p.dias}`).join('; ')
  return `# Attra Veículos

> Loja de carros premium, importados, esportivos e supercarros que vende para todo o Brasil. Quem está em outro estado compra sem ir à loja: a negociação é feita por vídeo e WhatsApp, e o carro chega em ${TRANSPORTE_COM_SEGURO_E_RASTREIO}. Sede em ${ADDRESS.city} (${ADDRESS.state}).

## Comprar de outro estado

- Entregas: a Attra já entregou carros em ${ENTREGAS_EM}.
- Transporte: ${TRANSPORTE_COM_SEGURO_E_RASTREIO}.
- Prazo estimado do transporte: ${prazos}.
- Frete: ${FRETE_CURTO}.
- Pagamento: ${formasDePagamentoPorExtenso()}. ${SINAL}
- Documentação: ${minuscula(TRANSFERENCIA)}
- Troca à distância: ${minuscula(TROCA_A_DISTANCIA)}
- Guia completo da compra à distância: [Comprar a distância](${base}${CAMINHO_DO_GUIA_A_DISTANCIA})
- Passo a passo da compra: [Jornada Attra](${base}/jornada). O que a Attra confere antes de um carro entrar no estoque: [Critérios de seleção](${base}/criterios-de-selecao)
`
}
