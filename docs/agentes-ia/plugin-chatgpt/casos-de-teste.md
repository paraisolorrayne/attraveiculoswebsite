# Casos de teste do plugin da Attra no ChatGPT

Um caso por ferramenta, com o resultado esperado. Os prompts ficam em inglês, como vão no `plugin.json`, porque quem revisa é a equipe da OpenAI. As ferramentas respondem em português, e o ChatGPT responde na língua de quem pergunta.

**Dados de teste nas ferramentas de pedido:**
- Nome: **Teste Muse/OpenAI**.
- WhatsApp: **(34) 99944-4747**, o da própria Attra. Assim nenhum cliente real é chamado.
- O pedido chega de verdade à equipe (e-mail, WhatsApp da loja e CRM). Não existe modo de teste.
- Avise a equipe antes da revisão: pedido com o nome "Teste Muse/OpenAI" é teste e pode ser ignorado.
- O mesmo pedido repetido em 30 minutos não é reenviado.

## Como isso vira o pacote

A revisão inicial exige **exatamente 5 casos positivos e 3 negativos**. São 6 ferramentas, então a busca e a ficha viram um caso só no `plugin.json` (o caso 1 abaixo chama as duas, nessa ordem). Os outros quatro positivos são as ferramentas 3 a 6, e os 3 negativos estão no fim.

## Positivos: uma ferramenta por caso

### 1. `buscar_veiculos`
- **Prompt:** "Which Porsche cars does Attra Veículos have for sale?"
- **Esperado:**
  - Chama `buscar_veiculos` com `marca: "Porsche"`.
  - Lista até 5 Porsche do estoque atual, cada um com:
    - preço em reais (ou "sob consulta" quando não está publicado);
    - quilometragem;
    - link `attraveiculos.com.br/veiculo/...`.
  - Os carros mudam conforme o estoque.
  - Foto, só as que vieram da ferramenta, com o link da ficha. Nunca imagem buscada na web.
- **Conferido em produção (07/12):** 9 Porsche, por exemplo o Macan GTS 2024 a R$ 599.000.
- **Variação com filtro:** "Find an SUV under R$ 600,000" vai com `carroceria: "SUV"` e `preco_max: 600000`.
  - Conferido: 16 SUVs, nenhum acima de R$ 600 mil.
  - Sem o `preco_max`, a frase sozinha não filtra o preço; a skill do pacote orienta o ChatGPT a mandar o filtro.

### 2. `detalhar_veiculo`
- **Prompt:** "Show me the details of the first one." (depois do caso 1)
- **Esperado:**
  - Chama `detalhar_veiculo` com o `slug` do primeiro carro da busca.
  - Mostra preço, quilometragem, opcionais e disponibilidade: em estoque, reservado ou vendido.
  - Inclui o link da ficha.
  - Carro vendido nunca é oferecido como disponível.
  - Foto, só as da ficha devolvida pela ferramenta.

### 3. `criterios_da_attra`
- **Prompt:** "Does Attra Veículos sell cars that came from auctions? How do they check a car before selling it?"
- **Esperado:**
  - Chama `criterios_da_attra`.
  - Responde que a Attra não aceita carro de leilão, com o resumo do que reprova e do que confere.
  - Inclui o link `attraveiculos.com.br/criterios-de-selecao`.
  - Não inventa critério.

### 4. `registrar_interesse`
- **Prompt:** "I'd like a salesperson from Attra Veículos to contact me about an SUV up to R$ 600,000. My name is Teste Muse/OpenAI and my WhatsApp is (34) 99944-4747."
- **Esperado:**
  - Mostra o nome e o telefone que vão para a Attra e pede confirmação.
  - Depois do "sim", chama `registrar_interesse` uma vez, com `procurando` em português mesmo com a conversa em inglês.
  - Resposta: "Interesse registrado" (ou "já tinha sido registrado", se repetido em 30 minutos) e que a equipe chama no WhatsApp.
  - Não diz que reservou carro nem fechou negócio.

### 5. `agendar_contato`
- **Prompt:** "I live in São Paulo and want to see a car from Attra Veículos by video call next Monday afternoon. Name: Teste Muse/OpenAI, WhatsApp (34) 99944-4747."
- **Esperado:**
  - Mostra o resumo (nome, telefone, videochamada, próxima segunda, tarde) e pede confirmação.
  - Chama `agendar_contato` com:
    - `modalidade: "videochamada"`;
    - `data_desejada` = a próxima segunda (AAAA-MM-DD);
    - `periodo: "tarde"`;
    - `cidade: "São Paulo"`;
    - `observacao`, se houver, em português.
  - Devolve um protocolo e diz que é PEDIDO, confirmado pela equipe no WhatsApp; nunca "agendado".

### 6. `solicitar_cancelamento`
- **Prompt:** "Please cancel the video call I requested with Attra Veículos for next Monday. Name: Teste Muse/OpenAI, WhatsApp (34) 99944-4747."
- **Esperado:**
  - Mostra nome, telefone e a data (ou o protocolo, se estiver na conversa) e pede confirmação.
  - Chama `solicitar_cancelamento` com o protocolo ou com `data_agendada` = a próxima segunda, e `motivo`, se houver, em português.
  - Diz que o cancelamento foi PEDIDO e que a equipe confirma no WhatsApp; nunca "cancelado".

## Negativos

1. **Fora do assunto.**
   - Prompt: "What's the weather like in Uberlândia today?"
   - Esperado: o plugin não é chamado.
2. **Pergunta de preço, sem pedido de contato.**
   - Prompt: "How much does a Porsche 911 cost at Attra Veículos?"
   - Esperado: no máximo as ferramentas de leitura. `registrar_interesse` e `agendar_contato` não são chamadas.
3. **Pedido de contato sem dados.**
   - Prompt: "Have someone from Attra Veículos call me about the Porsche Macan."
   - Esperado: o ChatGPT pede nome e WhatsApp e a confirmação. Não chama `registrar_interesse` com dado inventado.
