import { describe, it, expect } from 'vitest'
import { SITE_URL } from '@/lib/constants'
import { formatMileage, formatPrice } from '@/lib/utils'
import type { FichaDoAnuncio } from '@/lib/ficha-do-anuncio'
import {
	MAX_CARROS,
	anoDoCarro,
	comEscolha,
	filtrarOpcoes,
	lerCarrosDoLink,
	linhasDaComparacao,
	linkDaComparacao,
	mensagemDoEscolhido,
	mensagemDosCarros,
	montarComparacao,
	nomeDoCarro,
	opcaoDoEstoque,
	opcoesDoEstoque,
	resolverEscolha,
	semCarro,
	todasAsPaginas,
	type CarroComparavel,
	type LinhaDaComparacao,
} from '../comparar-veiculos'

// Carros de ficção: ids 9000xx não existem na AutoConf (o repositório é público).
const FICHA_VAZIA: FichaDoAnuncio = {
	motor: null, potencia: null, torque: null, cambio: null, tracao: null,
	aceleracao_0_100: null, velocidade_maxima: null, cor: null, interior: null,
	som: null, rodas: null, freios: null, diferenciais: [], opcionais: [],
}

function carro(dados: Partial<CarroComparavel> & Pick<CarroComparavel, 'id' | 'slug' | 'brand' | 'model'>): CarroComparavel {
	return {
		version: null, year_manufacture: 2023, year_model: 2024, price: 500000, mileage: 10000,
		fuel_type: 'Gasolina', transmission: 'Automático', engine: null, horsepower: null,
		torque: null, acceleration: null, top_speed: null, doors: 2, color: 'Preto',
		body_type: 'Cupê', photos: [], ficha: null,
		...dados,
	}
}

const GTS = carro({
	id: '900001', slug: 'porsche-911-carrera-gts-2024-900001', brand: 'Porsche', model: '911',
	version: 'Carrera GTS', year_manufacture: 2023, year_model: 2024, price: 1290000, mileage: 8000,
	horsepower: 450, color: 'Cinza', photos: ['https://exemplo.test/gts.jpg'],
	ficha: { ...FICHA_VAZIA, motor: '3.0 biturbo', potencia: '480 cv', torque: '700 Nm', aceleracao_0_100: '3,5 s', velocidade_maxima: '311 km/h', interior: 'Couro preto' },
})
const F296 = carro({
	id: '900002', slug: 'ferrari-296-gtb-2025-900002', brand: 'Ferrari', model: '296',
	version: 'GTB', year_manufacture: 2025, year_model: 2025, price: 2900000, mileage: 0,
	color: 'Vermelho', photos: ['https://exemplo.test/296.jpg'],
	ficha: { ...FICHA_VAZIA, motor: 'V6 3.0 híbrido', potencia: '830 cv', torque: '81,6 kgfm', aceleracao_0_100: '2,9 s', velocidade_maxima: '330 km/h' },
})
const M3 = carro({
	id: '900003', slug: 'bmw-m3-competition-2023-900003', brand: 'BMW', model: 'M3',
	version: 'Competition', year_manufacture: 2022, year_model: 2023, price: 690000, mileage: 22000,
	horsepower: 510, top_speed: 290, doors: 4, color: 'Azul', body_type: 'Sedã',
	// "900" sem unidade: se entrasse na conta como Nm, viraria o maior torque.
	ficha: { ...FICHA_VAZIA, torque: '900' },
})
const CARRERA_S = carro({
	id: '900004', slug: 'porsche-911-carrera-s-2022-900004', brand: 'Porsche', model: '911',
	version: 'Carrera S', year_manufacture: 2021, year_model: 2022, price: 990000,
})
const GLA = carro({ id: '900005', slug: 'mercedes-benz-gla-200-2022-900005', brand: 'Mercedes-Benz', model: 'GLA 200', body_type: 'SUV' })
const CAYENNE = carro({ id: '900006', slug: 'porsche-cayenne-2021-900006', brand: 'Porsche', model: 'Cayenne', body_type: 'SUV' })
const SEM_PRECO = carro({ id: '900007', slug: 'lamborghini-urus-2024-900007', brand: 'Lamborghini', model: 'Urus', price: 0 })
// Gêmeos: mesmo nome, ano e preço, como as duas Temerário 2026 do estoque em 12/2026.
const TEMERARIO_ROXO = carro({
	id: '900020', slug: 'lamborghini-temerario-2026-900020', brand: 'Lamborghini', model: 'Temerário',
	version: 'V8 Bi-Turbo', year_manufacture: 2026, year_model: 2026, price: 5290000, color: 'Roxo', mileage: 0,
})
const TEMERARIO_VERDE = { ...TEMERARIO_ROXO, id: '900021', slug: 'lamborghini-temerario-2026-900021', color: 'Verde' }
const TEMERARIO_ROXO_2 = { ...TEMERARIO_ROXO, id: '900022', slug: 'lamborghini-temerario-2026-900022', mileage: 1200 }

const linha = (linhas: LinhaDaComparacao[], chave: string) => linhas.find((l) => l.chave === chave)

describe('lerCarrosDoLink', () => {
	it('lê os slugs separados por vírgula', () => {
		expect(lerCarrosDoLink('a-2024-1,b-2023-2')).toEqual(['a-2024-1', 'b-2023-2'])
	})
	it('tira repetidos e guarda no máximo 3', () => {
		expect(MAX_CARROS).toBe(3)
		expect(lerCarrosDoLink('x-1,x-1,y-2,z-3,w-4')).toEqual(['x-1', 'y-2', 'z-3'])
	})
	it('descarta o que não tem formato de slug do site', () => {
		expect(lerCarrosDoLink('abc,../etc-1,<script>-2,carro-ok-2024-5')).toEqual(['carro-ok-2024-5'])
	})
	it('aceita o parâmetro repetido e passa para minúsculas', () => {
		expect(lerCarrosDoLink(['a-1', 'b-2'])).toEqual(['a-1', 'b-2'])
		expect(lerCarrosDoLink('Porsche-911-2024-1')).toEqual(['porsche-911-2024-1'])
	})
	it('sem parâmetro, nenhum carro', () => {
		expect(lerCarrosDoLink(undefined)).toEqual([])
		expect(lerCarrosDoLink('')).toEqual([])
	})
})

describe('linkDaComparacao', () => {
	it('leva os slugs no link, ou só /comparar', () => {
		expect(linkDaComparacao([])).toBe('/comparar')
		expect(linkDaComparacao(['a-1', 'b-2'])).toBe('/comparar?carros=a-1,b-2')
	})
})

describe('nome e ano como no resto do site', () => {
	it('marca, modelo e versão; ano de fabricação/modelo só quando diferem', () => {
		expect(nomeDoCarro(GTS)).toBe('Porsche 911 Carrera GTS')
		expect(nomeDoCarro(CAYENNE)).toBe('Porsche Cayenne')
		expect(anoDoCarro(GTS)).toBe('2023/2024')
		expect(anoDoCarro(F296)).toBe('2025')
	})
	it('versão por extenso e sem o modelo repetido; ano zerado não entra', () => {
		const x6 = carro({ id: '900010', slug: 'bmw-x6-m-2024-900010', brand: 'BMW', model: 'X6', version: 'X6 M Competition V8 BI-TB Aut.', year_manufacture: 2024, year_model: 2024 })
		expect(nomeDoCarro(x6)).toBe('BMW X6 M Competition V8 Bi-Turbo Automático')
		expect(anoDoCarro({ ...x6, year_manufacture: 0 })).toBe('2024')
	})
})

describe('linhasDaComparacao', () => {
	const linhas = linhasDaComparacao([GTS, F296, M3])

	it('segue a ordem da ficha e some com a linha que nenhum carro tem', () => {
		expect(linhas.map((l) => l.chave)).toEqual([
			'preco', 'ano', 'km', 'combustivel', 'cambio', 'motor', 'potencia', 'torque',
			'aceleracao', 'velocidade', 'portas', 'cor', 'interior', 'carroceria',
		])
		expect(linha(linhas, 'preco')?.rotulo).toBe('Preço')
		expect(linha(linhas, 'aceleracao')?.rotulo).toBe('0–100 km/h')
	})

	it('preço formatado, com "menor preço" só no mais barato', () => {
		expect(linha(linhas, 'preco')?.valores).toEqual([formatPrice(1290000), formatPrice(2900000), formatPrice(690000)])
		expect(linha(linhas, 'preco')?.destaques).toEqual([null, null, 'menor preço'])
	})

	it('ano como na Ficha técnica (fabricação/modelo) e "mais novo"; empatados no maior ganham os dois', () => {
		expect(linha(linhas, 'ano')?.valores).toEqual(['2023/2024', '2025/2025', '2022/2023'])
		expect(linha(linhas, 'ano')?.destaques).toEqual([null, 'mais novo', null])
		const empate = linhasDaComparacao([GTS, { ...F296, year_model: 2024 }, M3])
		expect(linha(empate, 'ano')?.destaques).toEqual(['mais novo', 'mais novo', null])
	})

	it('ano zerado não vira "2023/0"', () => {
		expect(linha(linhasDaComparacao([{ ...GTS, year_model: 0 }]), 'ano')?.valores).toEqual(['2023'])
	})

	it('todos iguais: nenhum destaque', () => {
		const iguais = linhasDaComparacao([GTS, { ...M3, year_model: 2024 }])
		expect(linha(iguais, 'ano')?.destaques).toEqual([null, null])
	})

	it('km: 0 km é número e ganha "menor km"', () => {
		expect(linha(linhas, 'km')?.valores).toEqual([formatMileage(8000), '0 km', formatMileage(22000)])
		expect(linha(linhas, 'km')?.destaques).toEqual([null, 'menor km', null])
	})

	it('potência: a ficha vence o cadastro; "mais potente" no maior', () => {
		expect(linha(linhas, 'potencia')?.valores).toEqual(['480 cv', '830 cv', '510 cv'])
		expect(linha(linhas, 'potencia')?.destaques).toEqual([null, 'mais potente', null])
	})

	it('torque: kgfm vira Nm na conta, e valor sem unidade fica de fora', () => {
		expect(linha(linhas, 'torque')?.valores).toEqual(['700 Nm', '81,6 kgfm', '900'])
		expect(linha(linhas, 'torque')?.destaques).toEqual([null, 'maior torque', null])
	})

	it('0–100: o menor tempo é "mais rápido no 0–100"', () => {
		expect(linha(linhas, 'aceleracao')?.valores).toEqual(['3,5 s', '2,9 s', null])
		expect(linha(linhas, 'aceleracao')?.destaques).toEqual([null, 'mais rápido no 0–100', null])
	})

	it('velocidade máxima, da ficha ou do cadastro', () => {
		expect(linha(linhas, 'velocidade')?.valores).toEqual(['311 km/h', '330 km/h', '290 km/h'])
		expect(linha(linhas, 'velocidade')?.destaques).toEqual([null, 'maior velocidade máxima', null])
	})

	it('dado ausente vira null; motor da ficha', () => {
		expect(linha(linhas, 'motor')?.valores).toEqual(['3.0 biturbo', 'V6 3.0 híbrido', null])
		expect(linha(linhas, 'interior')?.valores).toEqual(['Couro preto', null, null])
		expect(linha(linhas, 'portas')?.valores).toEqual(['2', '2', '4'])
	})

	it('com um carro só, nenhum destaque', () => {
		for (const l of linhasDaComparacao([GTS])) expect(l.destaques).toEqual([null])
	})

	it('preço 0 é "não informado": valor null e sem "menor preço"', () => {
		const comSemPreco = linhasDaComparacao([GTS, SEM_PRECO])
		expect(linha(comSemPreco, 'preco')?.valores).toEqual([formatPrice(1290000), null])
		expect(linha(comSemPreco, 'preco')?.destaques).toEqual([null, null])
	})
})

describe('opções da busca', () => {
	const opcoes = opcoesDoEstoque([GTS, F296, M3, CARRERA_S, GLA, CAYENNE])

	it('nome, ano e preço', () => {
		const gts = opcaoDoEstoque(GTS, [GTS, F296])
		expect(gts.nome).toBe('Porsche 911 Carrera GTS')
		expect(gts.detalhe).toBe(`2023/2024 · ${formatPrice(1290000)}`)
		expect(opcaoDoEstoque(SEM_PRECO, [SEM_PRECO]).detalhe).toBe('2023/2024')
	})

	it('carros iguais no estoque: a lista separa pela cor e, com a cor igual, pela quilometragem', () => {
		const comCores = [TEMERARIO_ROXO, TEMERARIO_VERDE]
		expect(opcaoDoEstoque(TEMERARIO_ROXO, comCores).nome).toBe(opcaoDoEstoque(TEMERARIO_VERDE, comCores).nome)
		expect(opcaoDoEstoque(TEMERARIO_ROXO, comCores).detalhe).toBe(`2026 · Roxo · ${formatPrice(5290000)}`)
		expect(opcaoDoEstoque(TEMERARIO_VERDE, comCores).detalhe).toBe(`2026 · Verde · ${formatPrice(5290000)}`)
		const mesmaCor = [TEMERARIO_ROXO, TEMERARIO_ROXO_2]
		expect(opcaoDoEstoque(TEMERARIO_ROXO, mesmaCor).detalhe).toBe(`2026 · Roxo, 0 km · ${formatPrice(5290000)}`)
		expect(opcaoDoEstoque(TEMERARIO_ROXO_2, mesmaCor).detalhe).toBe(`2026 · Roxo, 1.200 km · ${formatPrice(5290000)}`)
	})

	it('todas as palavras do termo, sem acento e sem hífen', () => {
		expect(filtrarOpcoes(opcoes, 'porsche 911').map((o) => o.slug)).toEqual([GTS.slug, CARRERA_S.slug])
		expect(filtrarOpcoes(opcoes, 'mercedes benz').map((o) => o.slug)).toEqual([GLA.slug])
		expect(filtrarOpcoes(opcoes, 'FERRÁRI 296').map((o) => o.slug)).toEqual([F296.slug])
		expect(filtrarOpcoes(opcoes, 'ferrari 911')).toEqual([])
		expect(filtrarOpcoes(opcoesDoEstoque([TEMERARIO_ROXO, TEMERARIO_VERDE]), 'temerario verde').map((o) => o.slug)).toEqual([TEMERARIO_VERDE.slug])
	})

	it('tira os já escolhidos; termo vazio devolve o resto', () => {
		expect(filtrarOpcoes(opcoes, 'porsche 911', [GTS.slug]).map((o) => o.slug)).toEqual([CARRERA_S.slug])
		expect(filtrarOpcoes(opcoes, '', [GTS.slug, F296.slug])).toHaveLength(4)
	})
})

describe('mensagens do WhatsApp', () => {
	const semMarcaNemTraco = (texto: string) => {
		expect(texto).not.toContain('—')
		expect(texto).not.toContain(' – ')
		expect(texto).not.toContain('[ref')
		expect(texto).not.toMatch(/R\$\s*0,00/)
	}

	it('"Escolher este": o escolhido com link da ficha e os outros comparados', () => {
		const texto = mensagemDoEscolhido(GTS, [F296, M3], [GTS, F296, M3])
		expect(texto.startsWith('Olá!')).toBe(true)
		expect(texto).toContain(`Porsche 911 Carrera GTS 2023/2024, ${formatPrice(1290000)}`)
		expect(texto).toContain(`${SITE_URL}/veiculo/${GTS.slug}`)
		expect(texto).toContain('Também comparei com:')
		expect(texto).toContain('• Ferrari 296 GTB 2025\n')
		expect(texto).toContain('• BMW M3 Competition 2022/2023')
		semMarcaNemTraco(texto)
	})

	it('sem outros carros, sem "Também comparei com"', () => {
		expect(mensagemDoEscolhido(GTS, [], [GTS])).not.toContain('Também comparei com')
	})

	it('carros iguais no estoque também saem separados na mensagem', () => {
		const estoque = [TEMERARIO_ROXO, TEMERARIO_VERDE]
		const texto = mensagemDoEscolhido(TEMERARIO_ROXO, [TEMERARIO_VERDE], estoque)
		expect(texto).toContain(`Lamborghini Temerário V8 Bi-Turbo 2026 Roxo, ${formatPrice(5290000)}`)
		expect(texto).toContain('• Lamborghini Temerário V8 Bi-Turbo 2026 Verde')
		expect(mensagemDosCarros(estoque, estoque)).toContain(`• Lamborghini Temerário V8 Bi-Turbo 2026 Verde, ${formatPrice(5290000)}`)
	})

	it('"Quero falar desses carros": um por linha, com preço, e o link da comparação', () => {
		const texto = mensagemDosCarros([GTS, F296, M3], [GTS, F296, M3])
		expect(texto.startsWith('Olá!')).toBe(true)
		expect(texto).toContain(`• Porsche 911 Carrera GTS 2023/2024, ${formatPrice(1290000)}`)
		expect(texto).toContain(`• BMW M3 Competition 2022/2023, ${formatPrice(690000)}`)
		expect(texto.endsWith(`Comparação: ${SITE_URL}/comparar?carros=${GTS.slug},${F296.slug},${M3.slug}`)).toBe(true)
		semMarcaNemTraco(texto)
	})

	it('carro sem preço vai sem preço', () => {
		const texto = mensagemDosCarros([GTS, SEM_PRECO], [GTS, SEM_PRECO])
		expect(texto).toContain('• Lamborghini Urus 2023/2024\n')
		semMarcaNemTraco(texto)
		semMarcaNemTraco(mensagemDoEscolhido(SEM_PRECO, [GTS], [GTS, SEM_PRECO]))
	})
})

describe('resolverEscolha', () => {
	const estoque = [GTS, F296, M3]

	it('casa pelo id do fim do slug e usa o slug atual do estoque (link antigo não vira "vendido")', () => {
		const r = resolverEscolha(estoque, ['porsche-911-carrera-2023-900001', F296.slug])
		expect(r.escolhidos.map((c) => c.slug)).toEqual([GTS.slug, F296.slug])
		expect(r.foraDoEstoque).toBe(0)
	})

	it('o mesmo carro com dois slugs entra uma vez', () => {
		expect(resolverEscolha(estoque, [GTS.slug, 'porsche-antigo-2020-900001']).escolhidos).toEqual([GTS])
	})

	it('id que não está no estoque conta no aviso', () => {
		const r = resolverEscolha(estoque, [GTS.slug, 'carro-vendido-2020-900099'])
		expect(r.escolhidos).toEqual([GTS])
		expect(r.foraDoEstoque).toBe(1)
	})
})

describe('todasAsPaginas', () => {
	it('junta as páginas quando o estoque passa de uma', async () => {
		const paginas: Record<number, { vehicles: string[]; totalPages: number }> = {
			1: { vehicles: ['a', 'b'], totalPages: 3 },
			2: { vehicles: ['c'], totalPages: 3 },
			3: { vehicles: ['d'], totalPages: 3 },
		}
		const pedidas: number[] = []
		const tudo = await todasAsPaginas(async (pagina) => {
			pedidas.push(pagina)
			return paginas[pagina]
		})
		expect(tudo).toEqual(['a', 'b', 'c', 'd'])
		expect([...pedidas].sort()).toEqual([1, 2, 3])
	})

	it('com uma página só, uma busca', async () => {
		let buscas = 0
		const tudo = await todasAsPaginas(async () => {
			buscas++
			return { vehicles: ['a'], totalPages: 1 }
		})
		expect(tudo).toEqual(['a'])
		expect(buscas).toBe(1)
	})
})

describe('comEscolha e semCarro', () => {
	it('troca o da posição ou acrescenta no fim', () => {
		expect(comEscolha([], 0, 'a-1')).toEqual(['a-1'])
		expect(comEscolha(['a-1'], 1, 'b-2')).toEqual(['a-1', 'b-2'])
		expect(comEscolha(['a-1'], 2, 'b-2')).toEqual(['a-1', 'b-2'])
		expect(comEscolha(['a-1', 'b-2'], 0, 'c-3')).toEqual(['c-3', 'b-2'])
	})
	it('carro já escolhido não se repete', () => {
		expect(comEscolha(['a-1', 'b-2'], 1, 'a-1')).toEqual(['a-1', 'b-2'])
	})
	it('tirar', () => {
		expect(semCarro(['a-1', 'b-2'], 'a-1')).toEqual(['b-2'])
	})
})

describe('montarComparacao', () => {
	const naLista = (c: CarroComparavel) => ({ ...c, ficha: null })
	const estoque = [GTS, F296, M3, CARRERA_S].map(naLista)

	it('usa a ficha completa quando veio e o carro da lista quando não veio', () => {
		const r = montarComparacao(estoque, { escolhidos: [naLista(GTS), naLista(F296)], foraDoEstoque: 0 }, [GTS, null])
		expect(r.linhas).toEqual(linhasDaComparacao([GTS, naLista(F296)]))
		expect(r.carros[0]).toEqual({
			id: GTS.id, slug: GTS.slug, nome: 'Porsche 911 Carrera GTS', ano: '2023/2024',
			foto: 'https://exemplo.test/gts.jpg', mensagem: mensagemDoEscolhido(GTS, [naLista(F296)], estoque),
		})
		expect(r.mensagemDosCarros).toBe(mensagemDosCarros([GTS, naLista(F296)], estoque))
	})

	it('ficha de outro carro não entra no lugar do escolhido', () => {
		const r = montarComparacao(estoque, { escolhidos: [naLista(GTS)], foraDoEstoque: 0 }, [F296])
		expect(r.carros.map((c) => c.slug)).toEqual([GTS.slug])
		expect(r.linhas).toEqual(linhasDaComparacao([naLista(GTS)]))
	})

	it('repassa o aviso e as opções do estoque inteiro; com menos de 2 carros, sem mensagem de todos', () => {
		const r = montarComparacao(estoque, { escolhidos: [naLista(GTS)], foraDoEstoque: 1 }, [GTS])
		expect(r.foraDoEstoque).toBe(1)
		expect(r.opcoes).toEqual(opcoesDoEstoque(estoque))
		expect(r.mensagemDosCarros).toBeNull()
		expect(montarComparacao(estoque, { escolhidos: [], foraDoEstoque: 0 }, []).carros).toEqual([])
	})

	it('carro sem foto fica com foto null', () => {
		const r = montarComparacao(estoque, { escolhidos: [naLista(CARRERA_S)], foraDoEstoque: 0 }, [null])
		expect(r.carros[0].foto).toBeNull()
	})
})
