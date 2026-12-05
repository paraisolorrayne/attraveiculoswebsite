import { describe, expect, it } from 'vitest'
import nextConfig from '../../../next.config'

/**
 * Largura máxima das fotos que o `next/image` gera.
 *
 * As fotos do estoque vêm da AutoConf com 1920 px de largura. Com o padrão do
 * Next (até 3840), o `srcset` oferecia 2048 e 3840, e quem escolhe a maior
 * opção baixava uma foto que não tem mais detalhe que a de 1920: em 04/12/2026
 * o robô de prévia do Muse (HatchFeed) pedia 4 ou 5 fotos da galeria com
 * w=3840 por cartão, e cada tamanho novo é uma conversão a mais no servidor.
 */
describe('tamanho máximo das imagens', () => {
  it('não oferece largura acima de 1920 px', () => {
    const larguras = [...(nextConfig.images?.deviceSizes ?? []), ...(nextConfig.images?.imageSizes ?? [])]
    expect(larguras.length).toBeGreaterThan(0)
    expect(Math.max(...larguras)).toBe(1920)
  })

  it('mantém as larguras de celular e de computador até 1920', () => {
    expect(nextConfig.images?.deviceSizes).toEqual([640, 750, 828, 1080, 1200, 1920])
  })
})
