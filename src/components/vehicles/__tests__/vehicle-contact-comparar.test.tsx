import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Vehicle } from '@/types'
import { VehicleContact } from '../vehicle-contact'

// Carro de ficção (o repositório é público).
const carro = {
	id: '900001', slug: 'porsche-911-carrera-2024-900001', brand: 'Porsche', model: '911',
	version: 'Carrera', year_manufacture: 2023, year_model: 2024, price: 900000, mileage: 10000,
	color: 'Preto', fuel_type: 'Gasolina', transmission: 'Automático', body_type: 'Cupê',
	photos: [], status: 'available',
} as unknown as Vehicle

describe('VehicleContact: comparar com outro carro', () => {
	it('carro à venda leva à comparação já com ele escolhido, nas duas versões do bloco', () => {
		for (const html of [renderToStaticMarkup(<VehicleContact vehicle={carro} />), renderToStaticMarkup(<VehicleContact vehicle={carro} compact />)]) {
			expect(html).toContain(`href="/comparar?carros=${carro.slug}"`)
			expect(html).toContain('Comparar com outro carro')
		}
	})

	it('carro vendido não tem o link: ele não está mais no estoque', () => {
		const vendido = { ...carro, status: 'sold' } as Vehicle
		for (const html of [renderToStaticMarkup(<VehicleContact vehicle={vendido} />), renderToStaticMarkup(<VehicleContact vehicle={vendido} compact />)]) {
			expect(html).not.toContain('Comparar com outro carro')
		}
	})
})
