// Gera os ícones do plugin a partir de public/android-chrome-512x512.png:
// 512x512, fundo branco e o "A" a 72% do lado, centrado. O original tem fundo
// transparente e o "A" preto encostado nas bordas: no tema escuro do ChatGPT ele
// some, e um recorte redondo cortaria as pontas. A 72%, o desenho inteiro cabe no
// círculo inscrito. Rodar da raiz do repositório: node docs/agentes-ia/plugin-chatgpt/gerar-icones.mjs
import sharp from 'sharp'

const LADO = 512
const ARTE = Math.round(LADO * 0.72)
const arte = await sharp('public/android-chrome-512x512.png').resize(ARTE, ARTE).png().toBuffer()
const icone = await sharp({ create: { width: LADO, height: LADO, channels: 4, background: '#ffffff' } })
  .composite([{ input: arte, left: Math.round((LADO - ARTE) / 2), top: Math.round((LADO - ARTE) / 2) }])
  .flatten({ background: '#ffffff' })
  .png()
  .toBuffer()
for (const nome of ['logo.png', 'icon.png']) {
  await sharp(icone).toFile(`docs/agentes-ia/plugin-chatgpt/assets/${nome}`)
}
console.log('ok', LADO, ARTE)
