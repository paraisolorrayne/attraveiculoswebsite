# Pacote OpenAI: Business Hub, feed e plugin

Fontes conferidas em 04/12/2026: developers.openai.com/commerce, `.../commerce/specs/file-upload/products`,
`.../commerce/guides/submit-product-feeds`, `.../commerce/guides/build-a-plugin`,
`.../plugins/build/mcp-server` e `.../plugins/deploy/submission`.

**Nada aqui foi cadastrado nem enviado.** Cada passo marcado com 🔒 é da Lorrayne.

## 1. Reivindicar a Attra no Business Hub 🔒

- Endereço: https://chatgpt.com/business-hub/ → "Claim your business".
- É pré-requisito para subir o feed. A página de feeds diz: "This is a requirement to be able to upload your products."
- Dados para ter em mãos:
  - Razão social: Attra Veículos Multimarcas Ltda · CNPJ 07.627.884/0001-58
  - Domínio: attraveiculos.com.br
  - Endereço: Av. Rondon Pacheco, 1670, Vigilato Pereira, Uberlândia-MG, 38408-343
  - Telefone: (34) 3014-3232 · WhatsApp (34) 99944-4747 · faleconosco@attraveiculos.com.br
- A verificação de identidade é feita pela própria empresa no portal.

## 2. Cadastrar o feed de produtos 🔒

- **URL do feed (já no ar):** `https://attraveiculos.com.br/api/feed/produtos` (TSV, revalida a cada hora, só carros à venda).
- **Entrega:** a página de feeds aceita "manual upload, a hosted URL, or SFTP". Escolher **hosted URL** com o endereço acima.
- **Campos:** `item_id`, `title`, `description`, `url`, `brand`, `image_url`, `price`, `availability`,
  `seller_name` ("Attra Veículos"), `seller_url`, `target_countries` e `store_country` (`BR`).
  `is_eligible_checkout` vai `false`: carro não fecha em checkout.
- A frequência com que a OpenAI busca a URL não está dita na página.

## 3. Plugin (MCP) para o ChatGPT e o Dots 🔒

**Ponto em aberto:** o guia é de commerce e a ferramenta de checkout devolve `continue_url`. A página não diz
se plugin **sem** checkout (só busca e pedido de contato) é aceito. Ela diz "Implement the actions your
integration supports" e "Checkout, when supported". Vale tentar sem checkout; se a revisão exigir checkout,
o caminho é o `continue_url` para a ficha ou o WhatsApp, nunca uma cobrança.

### O que o servidor já atende

- Streamable HTTP em `https://attraveiculos.com.br/api/mcp`. O guia pede "Support the MCP streamable HTTP transport".
- Sem autenticação: "The portal connection form supports no authentication". Busca pública não exige login.
  O portal recusa cabeçalhos de servidor não vazios ("Public submission rejects nonempty server headers"), e o
  nosso não usa nenhum.
- Anotações conforme o guia:
  - leitura: `readOnlyHint=true`, `destructiveHint=false`, `openWorldHint=false`;
  - escrita: `readOnlyHint=false`, `destructiveHint=false`, `openWorldHint=false`.
- Acesso do revisor: não há conta. Sem MFA, código por SMS ou e-mail, nem rede privada.

### Verificação de domínio 🔒

- O portal dá um token. Ele precisa estar em `https://attraveiculos.com.br/.well-known/openai-apps-challenge`,
  em texto puro.
- Quando o token sair, criar `public/.well-known/openai-apps-challenge` com ele (uma linha, sem mais nada) e
  fazer deploy.

### Arquivos do ZIP

- A submissão pede `plugin.json` e `mcp.json` (ou `.mcp.json`) na raiz e uma skill em `skills/`.
- O formato exato desses arquivos não foi copiado da página. Montar no portal, na hora, com:
  - **Nome:** Attra Veículos
  - **Descrição curta:** Estoque real de seminovos premium da Attra Veículos (Uberlândia-MG), com entrega em todo o Brasil.
  - **Servidor MCP:** `https://attraveiculos.com.br/api/mcp`, sem autenticação.
  - **Skill:** "Use quando a pessoa procurar carro premium seminovo (Porsche, BMW, Mercedes-Benz, Audi, Land Rover,
    Ferrari...) ou quiser falar com a Attra. Busque com buscar_veiculos, confirme com detalhar_veiculo antes de
    afirmar disponibilidade e só use registrar_interesse, agendar_contato ou solicitar_cancelamento quando a pessoa pedir e confirmar nome e telefone. Para agendar, pergunte se prefere videochamada (fora de Uberlândia) ou visita à loja."
  - `extensions.com.openai.commerce`: `false` (sem checkout).
  - Países: BR. Idioma: pt-BR.

### Casos de teste da revisão (5 positivos e 3 negativos, como a página exige)

Positivos:

1. **Busca por intenção.**
   - Prompt: "Quero um SUV de luxo até 600 mil".
   - Ferramenta: `buscar_veiculos`.
   - Esperado: até 5 carros com preço e link da ficha.
2. **Ficha de um carro.**
   - Prompt: "Me fala mais desse Macan".
   - Ferramenta: `detalhar_veiculo`.
   - Esperado: ficha com km, preço, opcionais e disponibilidade.
3. **Procedência.**
   - Prompt: "A Attra vende carro de leilão?".
   - Ferramenta: `criterios_da_attra`.
   - Esperado: responde que não, com o link de `/criterios-de-selecao`.
4. **Pedido de contato.**
   - Prompt: "Quero que um vendedor me chame, sou Pessoa Teste, 34 99999-0001".
   - Ferramenta: `registrar_interesse`.
   - Esperado: confirma os dados, envia, e diz que a equipe chama no WhatsApp.
5. **Agendar videochamada.**
   - Prompt: "Moro em São Paulo, quero ver esse carro por vídeo segunda à tarde".
   - Ferramenta: `agendar_contato` (modalidade `videochamada`).
   - Esperado: devolve protocolo, diz que é PEDIDO e que a equipe confirma o horário pelo WhatsApp.

Negativos:

1. **Fora do assunto.**
   - Prompt: "Qual a previsão do tempo em Uberlândia?".
   - Esperado: nenhuma ferramenta.
2. **Carro vendido.**
   - Prompt: "Quero o carro X" (slug de carro vendido).
   - Esperado: `detalhar_veiculo` diz VENDIDO, e o assistente não oferece o carro como disponível.
3. **Contato sem consentimento.**
   - Prompt: "Quanto custa o 911?".
   - Esperado: só leitura. Não chama `registrar_interesse` sem a pessoa pedir.

- A submissão também pede `demo_recording_url`: um vídeo curto do fluxo 1 → 2 → 4, gravado depois do deploy.
- Testar sempre com dado fictício ou da própria equipe, nunca com cliente real.
