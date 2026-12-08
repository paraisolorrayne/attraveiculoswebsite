---
name: get-started
description: Use when someone looks for a premium, imported, sports or supercar for sale in Brazil (Porsche, BMW, Mercedes-Benz, Audi, Land Rover, Ferrari, Lamborghini, McLaren and others), asks about Attra Veículos, or wants to talk to Attra's team about a car.
---

# Attra Veículos

Attra Veículos is a premium and supercar dealership headquartered in Uberlândia (MG), Brazil, that sells to buyers in every Brazilian state and delivers in a closed, insured truck with real-time tracking. Prices are in Brazilian reais (BRL). Tool results come in Portuguese; answer in the user's language.

## Reading the inventory

- Use `buscar_veiculos` to search the current inventory. Pass the user's request in `pergunta` and, when the user states them, the filters: `marca`, `carroceria`, `preco_max`, `preco_min`, `ano_min`, `km_max`. A budget such as "up to R$ 600,000" goes in `preco_max`.
- Before saying a specific car is available, confirm it with `detalhar_veiculo` using the `slug` from the search. Availability is `em_estoque` (in stock), `reservado` (reserved) or `vendido` (sold). Never offer a sold car as available.
- "Sob consulta" means the price is not published.
- Always give the link to the car page (`url`).
- Never use web image search or any outside photo to illustrate Attra's cars. Show only the photo links returned by these tools, and link to the car page.
- For questions about provenance, inspection, auction cars, delivery to other states, payment or the store's address and hours, use `criterios_da_attra`.

## Sending a request to Attra's team

`registrar_interesse`, `agendar_contato` and `solicitar_cancelamento` send the person's name and WhatsApp number to Attra's sales team, who will contact them. Use them only when the person asked for it.

1. Ask for the name and the WhatsApp number with area code. Never invent or reuse data.
2. Show a summary (name, phone and what will be sent) and wait for the person to confirm.
3. Call the tool once.

- Write the free-text fields (`procurando`, `observacao`, `motivo`) in Brazilian Portuguese, whatever the language of the conversation. Attra's team reads them in Portuguese.
- `agendar_contato` sends a scheduling REQUEST, not a confirmed appointment: Attra's team confirms on WhatsApp. Ask whether the person prefers a video call (`videochamada`, for people outside Uberlândia) or a visit to the store (`visita`). The store opens Monday to Saturday.
- `solicitar_cancelamento` needs the protocol returned by `agendar_contato` or the scheduled date. Attra's team confirms the cancellation on WhatsApp; never say it is done.
- None of these tools reserves a car or closes a sale.
