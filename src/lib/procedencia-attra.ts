/**
 * O que a Attra verifica em todo carro antes de vender. É o resumo de
 * /garantia-e-procedencia (src/lib/seo/confianca.ts: "Processo de validação",
 * "Histórico de manutenção" e "Garantia Attra") e fica igual em todo lugar
 * porque é regra da loja, não dado do carro.
 *
 * Fonte única do bloco "Procedência" da ficha (ProcedenciaDoVeiculo) e da
 * seção da home (ProcedenciaAttra). Frase nova aqui precisa estar antes na
 * página de garantia e procedência.
 */
export const VERIFICACOES_DA_ATTRA = [
  'Documentação consultada no Detran: multas, sinistros e alienação.',
  'Laudo cautelar feito por empresa independente.',
  'Pintura medida com medidor de espessura e desgaste comparado à quilometragem declarada.',
  'Histórico de manutenção: quando é parcial, a Attra informa quais registros existem.',
  'Garantia: as condições de cada carro são apresentadas antes da compra.',
] as const
