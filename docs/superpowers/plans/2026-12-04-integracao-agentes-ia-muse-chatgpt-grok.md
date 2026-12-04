# Integração com agentes de IA: Muse (Meta), ChatGPT/Dots (OpenAI) e Grok (xAI)

**Data:** 04/12/2026
**Status (04/12, depois da ordem "pode implementar tudo de ponta a ponta"):**
Fases 1, 2 e 4 implementadas; pacotes de submissão da Fase 3 e da Fase 4 prontos em
`docs/agentes-ia/`. Nada cadastrado nem submetido. Grok (Fase 5) não construído.
Como colocar no ar: `docs/agentes-ia/README.md`.

Decisões tomadas na implementação (a Lorrayne pode reverter):
- `agendar_visita` virou `agendar_contato` (decisão da Lorrayne, 04/12): o público é majoritariamente de fora
  de Uberlândia (muito em SP) e compra online, então a modalidade é `videochamada` ou `visita` (para quem está
  ou vai estar na cidade). É pedido com protocolo, nunca confirmado pelo conector.
- Cancelamento: `solicitar_cancelamento` (pedido da Lorrayne, 04/12), pelo protocolo ou pela data.
- Grok: caminho de entrada em `docs/agentes-ia/grok.md`.
- `falar_com_vendedor` virou `registrar_interesse` (nome do spec de 16/08, com `prazo_de_compra`).
- `buscar_veiculos` aceita pergunta e filtros. Sem índice semântico, cai na busca léxica sobre o estoque
  vivo (como o `/api/vehicles/search` já fazia) em vez de erro: o léxico é a fonte de verdade.
- Limite de taxa por conexão (IP + sessão) com teto por IP, porque os assistentes chamam de poucos IPs.

Este arquivo tem duas partes:

1. **Estudo (04/12):** o plano confrontado com o que este repositório já tem
   e com as páginas oficiais citadas nele.
2. **Plano original:** o texto recebido, sem alterações.

---

## Parte 1. Estudo (04/12/2026)

### Resumo

- Boa parte das Fases 0, 1 e 3 já existe neste repositório. O plano não sabia
  disso e pede para criar de novo coisas que já estão no ar.
- A Fase 2 (MCP público de estoque) já tem desenho aprovado:
  `docs/superpowers/specs/2026-08-16-mcp-estoque-para-agentes-design.md`.
  - Passo 1 (transporte) e passo 2 (camada semântica) estão feitos.
  - Faltam as ferramentas (passo 3) e o lead com atribuição (passo 4).
  - O plano novo pede duas ferramentas que o spec deixou de fora.
- O que é novo de verdade:
  - a reivindicação no Business Hub do ChatGPT;
  - o plugin para o Dots;
  - o conector e o `poppy.json` para o Muse;
  - o atendimento com Grok.

### Links do plano conferidos

Páginas abertas em 04/12:

- **OpenAI Commerce** (`developers.openai.com/commerce`): existe. Confirmado:
  > "Claim your business and manage how it appears in ChatGPT."
- **Spec do feed** (`.../specs/file-upload/products`): existe. Pede
  `item_id`, `title`, `description`, `url`, `brand`, `seller_name`,
  `image_url`, `availability`, `price`, `target_countries` e `store_country`.
  - O plano chama esses campos de "seller" e "image". Os nomes certos são
    `seller_name` e `image_url`, e o feed daqui já usa esses.
- **Plugin** (`.../guides/build-a-plugin`): existe. Confirmado:
  > "Build a headless plugin (iframe-based MCP UI is not supported in Dots...)"
  - `continue_url` é o retorno da ferramenta de início de checkout
    (`create_checkout`), ou seja, é feito para fluxo de compra.
- **Business Hub** (`chatgpt.com/business-hub/`): existe. Confirmado:
  > "Claim your business in ChatGPT"
- **Muse** (`platform.muse.ai`): existe, com rodapé "© 2026 Meta".
  - Confirmado: "Muse Connector Platform".
  - As regras do conector pedem documentação da API/MCP.
  - O acesso de teste não pode depender de "SMS or email codes, magic links,
    interactive multifactor authentication".
- **Poppy** (`personalagentprotocol.org`): existe. Confirmado:
  > "A document at `/.well-known/poppy.json` identifies the organization..."
  - A página não diz quem mantém o protocolo.
- **xAI**:
  - A documentação mudou para `docs.grok.com`.
  - Base `https://api.x.ai/v1`, usada com o SDK da OpenAI.
  - Modelo `grok-4.7` a US$ 2 de entrada e US$ 6 de saída por 1M tokens
    abaixo de 200k. Confere com o plano.
  - Function calling: existe.
- **Robôs da Meta** (`developers.facebook.com/.../web-crawlers`):
  `meta-externalagent`, `meta-externalfetcher` (busca a pedido do usuário e
  "may bypass robots.txt rules"), `meta-webindexer` e `meta-externalads`.
- **Robô da xAI:** não foi encontrado nome de robô publicado.

### Fase por fase

#### Fase 0. Modelo de dados do estoque

**Já existe. Não criar `estoque.json` paralelo.**

- O estoque vem ao vivo da AutoConf: `src/lib/autoconf-api.ts`, lido por
  `loadListedInventory` em `src/app/api/llm/_inventory.ts`.
- `veiculos_publicados` guarda `ultimo_visto`.
- O feed, o sitemap e o endpoint de LLM leem a mesma fonte, de propósito.
  - O feed antigo, que lia `list_vehicle.json` empacotado, publicava 15 carros
    com o site tendo 71, e anunciava carro vendido. Ver o cabeçalho de
    `src/app/api/feed/estoque/route.ts`.
- Um adaptador novo gerando `estoque.json` de hora em hora repetiria esse erro.
- Se um schema formal for útil para os pacotes de submissão, ele deve ser
  derivado do tipo `Vehicle` (`src/types`), não de uma fonte nova.

#### Fase 1. Site legível por agentes

**Quase tudo pronto:**

- Página por carro: `/veiculo/[slug]`, com JSON-LD `Vehicle` + `Offer`
  (`src/lib/vehicle-schema.ts`).
- `sitemap.xml` com o sub-sitemap `sitemap-estoque.xml`, além de `llms.txt`.
- `robots.ts` (`src/lib/seo/regras-robots.ts`, com teste) libera
  `OAI-SearchBot`, `ChatGPT-User`, `GPTBot` (política `liberado`),
  `meta-externalagent`, ClaudeBot, Perplexity, Google-Extended e outros.
- NAP já levantado: `docs/nap-enderecos-levantamento.md` e
  `docs/nap-guia-de-execucao.md`.

**Faltas pequenas:**

- Incluir `meta-externalfetcher` e `meta-webindexer` em `OUTROS_ROBOS_DE_IA`.
  Hoje já entram pelo grupo `*`, mas a regra do arquivo é deixar a liberação
  escrita.
- Conferir WAF/CDN na VPS: não verificado neste estudo.
- xAI: não há nome de robô publicado, então não há o que liberar por nome.

#### Fase 2. Servidor MCP de estoque

**Desenho aprovado em 16/08. Seguir o spec, não começar outro.**

| Passo do spec | Estado |
|---|---|
| 1. Transporte (`/api/mcp`, `ping`) | Feito. Testado com o claude.ai em 21/11. |
| 2. Camada semântica | Feita: `src/lib/mcp/*` e tabela `vehicle_semantic_labels`. |
| 3. Leitura: `buscar_veiculos`, `detalhar_veiculo`, `criterios_da_attra` | Falta. |
| 4. Escrita e atribuição: `registrar_interesse`, limite de taxa, links com UTM, `mcp_requests` | Falta. |

Diferenças entre o plano novo e o spec, que precisam de decisão:

- **`buscar_veiculos`:** o plano pede filtros (marca, modelo, preço, ano, km,
  carroceria). O spec pede pergunta em linguagem natural, com preço e
  disponibilidade aplicados depois da busca vetorial.
  - Proposta: aceitar os dois. Os filtros são opcionais e a pergunta é o
    principal.
- **`falar_com_vendedor`:** é o `registrar_interesse` do spec.
  - Proposta: manter o nome do spec e o campo `prazo_de_compra`, que só vai
    preenchido quando a pessoa respondeu.
- **`agendar_visita`:** o spec deixou de fora.
  - O plano novo pede, e o roteiro de QA do Muse inclui "agendar e cancelar
    agendamento".
  - Hoje não existe agenda de visitas no site nem no Fykos.
  - Proposta: começar como pedido de visita, que vira lead com data
    desejada. Não seria agendamento confirmado.
- **Destino do lead:** `/api/contact` com `sourcePage: 'mcp'`. A partir daí ele
  segue para o webhook do CRM e para o atendimento no WhatsApp, como os leads
  do site.
- **Fora deste repositório:** não confundir com o MCP autenticado do Fykos
  (`app.fykos.com.br/mcp`). Aquele é interno (leads por região, estoque,
  anúncios), com chave por pessoa.
- **Exigências da Meta:**
  - documentação da API/MCP (README + OpenAPI);
  - acesso de teste sem código por SMS ou e-mail.
  - O MCP público não tem login, então a segunda já está atendida.

#### Fase 3. ChatGPT / Dots

**O feed está pronto:**

- `GET /api/feed/produtos`, em TSV, no formato da spec da OpenAI
  (`src/lib/feed-produtos.ts`).
- `is_eligible_checkout` vai como `false`.
- Revalida a cada hora.

**Falta, e depende da Lorrayne:**

- Reivindicar a Attra no Business Hub e cadastrar o feed lá. Não foi
  confirmado se isso já foi feito.

**Plugin:**

- O guia é voltado a checkout (`create_checkout` devolve `continue_url`).
- Carro de R$ 500 mil a R$ 5 milhões não fecha em checkout. O spec de 16/08
  já tinha deixado a app no ChatGPT fora de escopo por isso.
- Se fizer, o plugin usa as ferramentas da Fase 2, e o `continue_url` aponta
  para a ficha ou para o WhatsApp com UTM. É preciso conferir no guia se dá
  para ter plugin sem a ferramenta de checkout.

#### Fase 4. Muse (Meta)

Nada existe. Depende da Fase 2 completa.

- Publicar `/.well-known/poppy.json` apontando para o site e para o `/api/mcp`.
- Montar o pacote de submissão: descrição, ferramentas, documentação, acesso
  de teste e roteiro de QA.
- A submissão é da Lorrayne e exige verificação da empresa.

#### Fase 5. Grok (xAI)

**Recomendação: não fazer agora.**

- A Attra já tem atendimento próprio no WhatsApp: os agentes do Fykos, com
  fila de vendedores e cards.
- A decisão em vigor no Fykos é LLM novo no Claude, com GPT de reserva.
  Um terceiro provedor só para isso duplica o atendimento e o custo.
- O Grok não tem vitrine de lojas, então não traz cliente novo. O próprio
  plano diz isso.

### Ordem proposta

1. Fase 1: incluir os dois robôs da Meta. É pequeno e não precisa de cadastro.
2. Fase 2, passo 3: ferramentas de leitura.
3. Fase 2, passo 4: lead, limite de taxa e `mcp_requests`, mais o pedido de
   visita se aprovado.
4. Documentação do MCP (README + OpenAPI), que serve à Meta e à OpenAI.
5. `poppy.json` e o pacote do Muse. Parar antes de submeter.
6. Business Hub: preparar e parar antes de reivindicar.

### Decisões que são da Lorrayne

- [ ] O `agendar_visita` entra? Se entrar, como pedido de visita que vira lead.
- [ ] O plugin do ChatGPT entra, mesmo o fluxo deles sendo de checkout?
- [ ] Grok: confirmar que fica fora.
- [ ] O Business Hub já foi reivindicado e o feed já foi cadastrado?
- [ ] Autorização para os cadastros (Business Hub, Muse, console xAI), na
      hora de cada um.

### Dado que enquadra o retorno

- Em 16/08, o ChatGPT trazia 0,09% das sessões do site (cerca de 7 por mês).
  Esse número não foi medido de novo neste estudo.
- O spec de 16/08 trata o projeto como aposta em canal que ainda está
  começando. A tabela `mcp_requests` existe para medir isso.

---

## Parte 2. Plano original (recebido em 04/12/2026, sem alterações)

# Plano: integrar a Attra Veículos ao Muse (Meta), Dots/ChatGPT (OpenAI) e Grok (xAI)

Cliente: Attra Veículos (revenda de seminovos premium, Uberlândia-MG). Executor: Dexi Digital.
Data do levantamento: 04/12/2026. Idioma de tudo que for público: pt-BR.

## Contexto para o agente
- Objetivo: quando um cliente pedir um carro a um agente de IA (Muse, Dots/ChatGPT, Grok), a Attra aparecer com estoque real, e o lead chegar à equipe.
- Não existe API "do agente" Muse nem "do Dots". A integração é: (1) publicar estoque em formatos que esses agentes leem e (2) expor um servidor MCP/API de estoque que eles chamam.
- O Grok não tem vitrine de lojas. A API da xAI serve para a Attra ter atendimento próprio (site/WhatsApp/CRM).

## Regras para o agente desenvolvedor
1. NÃO criar contas, reivindicar perfis, submeter conectores nem publicar em produção sem aprovação explícita da Lorrayne. Prepare tudo e pare no ponto de submissão.
2. NÃO colocar chaves no repositório. Use `.env` (no `.gitignore`): `XAI_API_KEY`, `ATTRA_ESTOQUE_URL` etc.
3. NÃO inventar dados de estoque. Se a fonte não existir, gerar só o schema e um arquivo de exemplo marcado como EXEMPLO.
4. Não mexer em campanhas, orçamento de anúncios ou Instagram da Attra.
5. Prazos em horas: entregar cada fase no mesmo dia quando não houver bloqueio.

## Bloqueios a confirmar com a Lorrayne (antes da Fase 1)
- [ ] Muse = Meta e Dots = OpenAI (confirmado pela pesquisa como mais provável).
- [ ] Objetivo: vitrine para o cliente (padrão deste plano) e/ou uso interno.
- [ ] Fonte do estoque: sistema/DMS, planilha ou site com página por carro? URL/arquivo e frequência de atualização.
- [ ] Acesso ao domínio/hospedagem/CDN do site da Attra (para `/.well-known` e liberar bots).
- [ ] Autorização para os cadastros (ChatGPT Business Hub, Muse Connector Platform, console xAI).

## Fase 0 — Modelo de dados do estoque (base de tudo)
Criar `estoque/schema.json` e um adaptador que lê a fonte real e produz `estoque.json` normalizado:
- `id` (estável; VIN/chassi se possível, senão placa hash ou ID do sistema)
- `marca`, `modelo`, `versao`, `ano_fabricacao`, `ano_modelo`, `km`, `cor`, `cambio`, `combustivel`
- `preco` (BRL, número) e `preco_sob_consulta` (bool)
- `fotos` (URLs públicas HTTPS), `url_ficha` (página do carro no site)
- `disponibilidade` (`em_estoque` | `reservado` | `vendido`), `atualizado_em` (ISO 8601)
- `loja`: nome, endereço, cidade Uberlândia, UF MG, telefone/WhatsApp
Entrega: adaptador + testes + job que regenera em intervalo (meta: a cada 1h).

## Fase 1 — Site legível por agentes (baixo esforço, fazer primeiro)
- Uma página pública por carro com preço, fotos e disponibilidade; dados estruturados schema.org (`Car`/`Vehicle` + `Offer`) em JSON-LD.
- `sitemap.xml` com todas as fichas; `robots.txt` permitindo os navegadores dos agentes (OpenAI/ChatGPT, Meta, xAI). Conferir regras de WAF/CDN para não bloquear.
- Página "Sobre/Contato" com NAP (nome, endereço, telefone) consistente.

## Fase 2 — Servidor MCP + API de estoque (usado por Muse, ChatGPT e Grok)
Serviço único (ex.: TypeScript ou Python), HTTPS, com:
- Tools MCP: `buscar_veiculos` (marca, modelo, faixa de preço, ano, km, carroceria), `detalhe_veiculo(id)`, `agendar_visita(id, nome, telefone, data_hora)`, `falar_com_vendedor(id, nome, telefone, mensagem)`.
- As tools de escrita só criam LEAD (não vendem, não cobram) e pedem confirmação do usuário. Lead vai para o CRM/WhatsApp da equipe (definir destino com a Lorrayne).
- Rate limit, logs, sem dados pessoais em log aberto, conta de teste SEM 2FA (exigência da Meta).
- Documentação da API/MCP (README + OpenAPI) — exigida na revisão da Meta.

## Fase 3 — ChatGPT / Dots (OpenAI)
Docs: https://developers.openai.com/commerce
1. Preparar o claim no Business Hub (https://chatgpt.com/business-hub/): dados da empresa, domínio, e-mail e telefone de verificação. PARAR e pedir para a Lorrayne concluir/autorizar.
2. Gerar product feed (CSV ou URL HTTPS) a partir de `estoque.json` seguindo https://developers.openai.com/commerce/specs/file-upload/products: um carro por linha, `item_id` estável, título, descrição, URL, marca, seller "Attra Veículos", imagem, disponibilidade, preço em BRL, país `BR`. Atualização ao menos diária.
3. Plugin MCP (Fase 2) conforme https://developers.openai.com/commerce/guides/build-a-plugin (modo headless, usado pelo Dots), com `continue_url` para a ficha/WhatsApp.

## Fase 4 — Muse (Meta)
Docs: https://muse.ai/platform, https://platform.muse.ai/docs, https://personalagentprotocol.org
1. Publicar `/.well-known/poppy.json` no site apontando para o site e o servidor MCP (Fase 2), seguindo o protocolo Poppy 1.0.
2. Montar o pacote de submissão do conector: descrição, tools, documentação, conta de teste, roteiro de QA ponta a ponta (buscar, ver ficha, agendar visita, cancelar agendamento).
3. PARAR antes de submeter; Lorrayne aprova e submete (exige verificação da empresa).

## Fase 5 — Grok (xAI), atendimento próprio (opcional)
Docs: https://docs.x.ai/developers/quickstart, https://docs.x.ai/developers/tools/function-calling
- Base `https://api.x.ai/v1`, compatível com SDK da OpenAI. Modelo Grok 4.7 (US$ 2 / 1M tokens entrada, US$ 6 / 1M saída abaixo de 200k).
- Assistente com function calling nas mesmas funções da Fase 2 (ou MCP remoto), para site/WhatsApp. Prompt em pt-BR, tom da Attra, nunca inventar preço/estoque, encaminhar para vendedor.
- Limite de gasto configurado no console xAI.

## Critérios de pronto
- `estoque.json` reflete a fonte real e atualiza sozinho.
- Fichas públicas com JSON-LD válido (testar no validador schema.org).
- MCP responde às 4 tools com testes automatizados; leads de teste chegam ao destino combinado.
- Feed OpenAI válido segundo o spec; `poppy.json` publicado e acessível.
- Pacotes de submissão (OpenAI e Meta) prontos, aguardando aprovação da Lorrayne.

## O que reportar de volta
Ao fim de cada fase: o que foi feito, links/arquivos, testes rodados, bloqueios e o que precisa de aprovação da Lorrayne.
