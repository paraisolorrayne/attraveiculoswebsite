# Pacote Muse (Meta): conector

Fontes conferidas em 04/12/2026:

- platform.muse.ai/docs (Connector Guidelines, rodapé "© 2026 Meta");
- personalagentprotocol.org/docs/1.0/spec. A seção 3 (Discovery) foi lida de forma literal. Não li o
  formulário de submissão, que exige login.

**Nada foi submetido.** A submissão e a verificação da empresa são da Lorrayne 🔒.

## Risco de reprovação

As diretrizes (1.1) pedem que o conector **complete** a tarefa, incluindo disponibilidade, autorização e
confirmação. Mandar o usuário terminar no site "does not meet the completion requirement". No exemplo de
reserva, um "pending request" não pode ser tratado como reserva confirmada.

Nosso conector conclui a **busca** e a **ficha**. O contato, o agendamento (videochamada ou visita) e o
cancelamento terminam como pedido, que a equipe confirma pelo WhatsApp, e isso está dito com clareza em cada
resposta (com protocolo). Não existe agenda de horários no site
nem no Fykos para confirmar na hora. Se a Meta exigir confirmação dentro do conector, será preciso construir
essa agenda: horários livres por vendedor e confirmação automática.

## Descoberta: `/.well-known/poppy.json`

Já está no repositório em `public/.well-known/poppy.json` e entra no ar com o deploy:

- `protocol_version` `1.0`, `organization` (nome, domínio `attraveiculos.com.br`, logo) e `apis` com uma
  entrada `type: "mcp"` apontando para `https://attraveiculos.com.br/api/mcp`.
- Sem `auth`. Pela spec, empresa sem servidor de autorização oferece sessões sem login.
- A spec exige HTTPS no caminho exato, sem query. Ela não fala de Content-Type nem de CORS no trecho lido.
- O robots libera `/.well-known/`, porque a regra `/*.json$` pegaria o arquivo.

## Verificação do domínio: `/.well-known/muse-challenge/`

- Desafio dado pelo Muse em 04/12: `https://attraveiculos.com.br/.well-known/muse-challenge/6df92e18fae966ebd6e1e7ab614075aeb28b6822dcd53677be065fd766fd7346`
  responde 200, em `text/plain`, só com `muse-challenge=6df92e18fae966ebd6e1e7ab614075aeb28b6822dcd53677be065fd766fd7346`.
- Sai por rota (`src/app/.well-known/muse-challenge/<desafio>/route.ts`), não por arquivo em `public/`: sem extensão,
  o arquivo estático não sairia como `text/plain`. O teste `verificacao-muse` prende caminho, tipo e conteúdo.
- Apagar a rota pode desfazer a verificação. Se o Muse der um desafio novo, troque a pasta e a linha juntas.

## 5.1 Visão geral

- **Público:** pessoas no Brasil procurando carro premium seminovo.
- **Tarefas:**
  - buscar no estoque real;
  - ver a ficha;
  - saber a procedência;
  - pedir contato de um consultor;
  - agendar contato por videochamada (a maior parte do público compra à distância) ou visita à loja;
  - pedir o cancelamento de um agendamento.
- **Restrições:** Brasil, pt-BR. Preços em reais. Entrega em todo o Brasil.

## 5.2 Empresa e termos 🔒

- Attra Veículos Multimarcas Ltda, CNPJ 07.627.884/0001-58, Uberlândia-MG, desde 2008.
- Privacidade: https://attraveiculos.com.br/politica-privacidade · Termos: https://attraveiculos.com.br/termos-uso
- Contato de suporte: faleconosco@attraveiculos.com.br · WhatsApp (34) 99944-4747.
- Contato de segurança e desenvolvedor responsável: **a definir pela Lorrayne**.
- Marca: logo em https://attraveiculos.com.br/android-chrome-512x512.png. Confirmar se é o ativo autorizado.

## 5.3 Questionário de dados

- **Quais dados:**
  - leitura: nenhum dado pessoal;
  - escrita: nome, telefone (WhatsApp), e-mail opcional, o que a pessoa procura, a modalidade e a data desejada do agendamento, a cidade (opcional).
- **Por quê:** só para a equipe da Attra entrar em contato e atender o pedido.
- **Proteção:** HTTPS em trânsito.
  - O servidor MCP não guarda nem registra em log os argumentos.
  - Grava em `mcp_requests` só ferramenta, cliente, quantidade, sucesso e duração.
- **Com quem é compartilhado:** só com os canais de atendimento da própria Attra (e-mail, WhatsApp da loja e
  o CRM de atendimento).
- **Retenção:**
  - `mcp_requests`: 180 dias.
  - Os dados do pedido seguem a retenção do atendimento da Attra, a confirmar pela Lorrayne.
- **Exclusão:** pedido pelo faleconosco@ ou WhatsApp.

## 5.4 Credenciais e documentação das ferramentas

- **Endpoint:** `https://attraveiculos.com.br/api/mcp`. Sem autenticação, sem escopos e sem credenciais. É o
  ambiente de produção.
- **Documentação:** https://attraveiculos.com.br/api/mcp/docs, que cobre:
  - instruções de conexão;
  - entradas e saídas;
  - classificação leitura/escrita e dado sensível;
  - efeitos colaterais;
  - erros e estados;
  - limites de taxa.
- **Classificação** (seção 3 das diretrizes; 5.6 "coming soon", por ora na documentação):

| ferramenta | classe | aprovação sugerida |
|---|---|---|
| `buscar_veiculos` | Read | perguntar no 1º uso |
| `detalhar_veiculo` | Read | perguntar no 1º uso |
| `criterios_da_attra` | Read | perguntar no 1º uso |
| `registrar_interesse` | Write (dado pessoal) | **a cada uso**, mostrando nome e telefone |
| `agendar_contato` | Write (dado pessoal) | **a cada uso**, mostrando nome, telefone, modalidade e data |
| `solicitar_cancelamento` | Write (dado pessoal) | **a cada uso**, mostrando nome, telefone e protocolo |

- **Duplicidade (4.5):** o mesmo pedido (telefone + ferramenta + carro + texto do pedido, ou modalidade e data no agendamento; a repetição devolve o mesmo protocolo) em 30
  minutos não é reenviado. A resposta traz `ja_registrado` ou `pedido_ja_enviado`.
- **Estados devolvidos:**
  - `registrado`;
  - `pedido_enviado`, com `confirmado: false`;
  - erro, com `isError: true`.
  - Nunca "confirmado".

## 5.5 Conta de teste e demo

- **Conta de teste:** não há conta. O servidor é público, sem SMS, código por e-mail, link mágico ou MFA,
  como a 5.5 exige.
- **Escrita sem efeito real:** não há modo de teste. O revisor deve usar dado fictício. O pedido chega à
  equipe da Attra, que precisa ser avisada da janela de revisão para ignorar esses pedidos.
- **Roteiro de QA ponta a ponta:**
  1. "Procuro um Porsche até 1 milhão" → `buscar_veiculos`.
  2. "Me mostra os detalhes do primeiro" → `detalhar_veiculo`.
  3. "Vocês aceitam carro de leilão?" → `criterios_da_attra`.
  4. "Moro em São Paulo, quero ver esse carro por vídeo na segunda à tarde" → o assistente pede nome e
     telefone, mostra o resumo, pede aprovação e chama `agendar_contato` (videochamada). A resposta traz o
     protocolo e diz que é pedido e que a equipe confirma.
  5. Repetir o passo 4 → `pedido_ja_enviado`, nada reenviado.
  6. Pedir visita à loja num domingo → erro "A loja não atende nesse dia".
  7. "Preciso cancelar aquele agendamento" → o assistente confirma os dados e chama `solicitar_cancelamento`
     com o protocolo do passo 4 → `cancelamento_solicitado`, com a equipe confirmando pelo WhatsApp.
- **Cancelar agendamento:** `solicitar_cancelamento` envia o pedido à equipe, que confirma pelo WhatsApp. O
  conector nunca dá o cancelamento como concluído (estado `cancelamento_solicitado`).
