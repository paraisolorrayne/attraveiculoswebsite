# Grok (xAI): como entrar depois, usando o mesmo MCP

Levantamento de 04/12/2026 em docs.grok.com (a documentação da xAI mudou de docs.x.ai para lá):
`/developers/quickstart`, `/developers/tools/overview`, `/developers/tools/function-calling`,
`/developers/tools/advanced-usage`, `/developers/pricing` e `/console/billing`.

## Princípio

O servidor MCP (`/api/mcp`) é a porta única. Muse, ChatGPT, Claude e o Grok usam as mesmas ferramentas e
o mesmo caminho de lead, e tudo isso já está pronto e é testado uma vez só:

- estoque e preço vêm da mesma fonte do site;
- o lead segue para e-mail, WhatsApp da loja e Fykos;
- valem as mesmas travas: limite de taxa, repetição que colapsa e agendamento só como pedido.

Para o Grok entrar, falta só ligá-lo a essa porta. O nome que ele declara vira `utm_source` e aparece em
`mcp_requests` (por exemplo, `grok`), então o canal fica medido sem código novo.

## Caminho A: MCP remoto (zero código do nosso lado)

- A página de preços da xAI lista "Remote MCP Tools", com a descrição "Connect and use custom MCP tool
  servers" e cobrança por token, sem custo por chamada de ferramenta.
- **O que não achei em 04/12:** a página que explica como usar. Faltam o endpoint, os parâmetros, o
  transporte, a autenticação e os modelos aceitos. Só aparece o tipo de item `mcp_call` na página de uso
  avançado.
- **Quando a xAI documentar:** a configuração é apontar o servidor para `https://attraveiculos.com.br/api/mcp`,
  sem autenticação. Nada muda no site.

## Caminho B: function calling (documentado hoje)

- A API da xAI fica em `https://api.x.ai/v1` e funciona com o SDK da OpenAI (`base_url`).
- A página de function calling diz: "Define custom tools that the model can invoke during a conversation."
- As definições das ferramentas já existem no formato que function calling pede: nome, descrição e
  JSON Schema em `DEFINICOES` (`src/lib/mcp/protocolo.ts`).
- O adaptador é pequeno (1 arquivo):
  1. converter `DEFINICOES` para a lista `tools` da chamada;
  2. quando o Grok pedir uma ferramenta, executar a mesma função de `src/lib/mcp/ferramentas.ts`
     (ou repassar a chamada ao `/api/mcp`);
  3. devolver o resultado ao modelo.
- O que esse caminho exige e o A não exige: **um lugar onde o assistente Grok mora.** Opções:
  - **Chat no site:** tela nova no attraveiculos.com.br. É o caminho mais simples de isolar.
  - **WhatsApp:** já é atendido pelos agentes do Fykos (Claude). Pôr o Grok ali duplicaria o atendimento e
    conflitaria com a regra em vigor de LLM novo no Claude, com GPT de reserva.

## O que o Grok não tem (em 04/12)

- **Vitrine de lojas no app** (grok.com ou X): não achei documentação de diretório de conectores ou de
  conector próprio no app de consumo. Por isso o plano trata o Grok como atendimento próprio, não como
  canal de descoberta.
- **Nome de robô publicado:** não há user-agent da xAI documentado. O `robots.txt` já libera qualquer robô
  pelo grupo `*`, então não há o que acrescentar.

## Custo e limite de gasto

- `grok-4.7`: US$ 2 por 1M tokens de entrada e US$ 6 por 1M de saída, abaixo de 200k tokens de prompt. Acima
  disso, US$ 4 e US$ 12.
- Créditos pré-pagos: com o limite de fatura no padrão (US$ 0), "Your API requests will be automatically
  rejected once your prepaid credits are depleted". O crédito é o teto natural.
- A recarga automática tem teto mensal configurável e avisa em 80% do limite.
- A página não diz se dá para limitar por chave ou por projeto.

## Para ligar (quando a Lorrayne decidir)

1. **Escolher o caminho:**
   - A, se a xAI já tiver documentado o MCP remoto;
   - B, se a decisão for um chat próprio no site.
2. **Criar a conta e a chave** no console da xAI, com crédito pré-pago e sem fatura. 🔒 Lorrayne.
3. **Guardar a chave** como `XAI_API_KEY` no `.env` da VPS, nunca no repositório.
4. **Só no caminho B:** o adaptador e a tela do chat, com prompt em pt-BR. Ele nunca inventa preço ou
   estoque (vem das ferramentas) e passa ao vendedor pelo `registrar_interesse` ou pelo `agendar_contato`.
