# Plugin da Attra no diretório do ChatGPT

Pacote para o portal de plugins da OpenAI (platform.openai.com/plugins). Montado em 07/12/2026 a partir de:
- developers.openai.com/apps-sdk/app-submission-guidelines
- developers.openai.com/plugins/deploy/app-review
- developers.openai.com/plugins/deploy/submission
- developers.openai.com/plugins/deploy/submission-errors
- developers.openai.com/plugins/build/plugins
- developers.openai.com/plugins/guides/security-privacy
- os schemas de agent-plugins.org/schemas/1.0.0

**Nada foi enviado ao portal.** O que é dela está marcado com 🔒.

## O pacote

| arquivo | o que é |
|---|---|
| `plugin.json` | Manifesto. Ficha do diretório, casos de teste da revisão, país (BR) e tradução pt-BR. |
| `mcp.json` | O servidor: `https://attraveiculos.com.br/api/mcp`, streamable HTTP, sem cabeçalho, com `auth.type` "none" declarado. |
| `skills/get-started/SKILL.md` | Como o ChatGPT deve usar as ferramentas. Confirma nome e telefone antes de enviar e nunca diz "agendado" nem "cancelado". Só mostra as fotos que as ferramentas devolvem e escreve o texto livre do pedido em português. |
| `assets/logo.png`, `assets/icon.png` | 512x512, feitos de `public/android-chrome-512x512.png` por `gerar-icones.mjs`: fundo branco e o "A" a 72%, para não sumir no tema escuro nem perder as pontas num recorte redondo. |
| `casos-de-teste.md` | Um caso por ferramenta, com o resultado esperado. |
| `montar-zip.sh` | `bash docs/agentes-ia/plugin-chatgpt/montar-zip.sh <saida.zip>`. |

O teste `src/lib/__tests__/plugin-chatgpt.test.ts` prende as regras: limites da submissão final, schema publicado, ícones, 5+3 casos, nomes de ferramenta reais e dados de teste.

Escolhas que dependem da documentação de hoje:
- **Textos da ficha em inglês.** A regra é "Keep English text in the base listing fields". O pt-BR vai em `publication.translations`, que o portal guarda mas, por enquanto, "doesn't yet change the text shown in the Plugins Directory".
- **Categoria "Other".** A lista do portal não tem automóveis nem compras.
- **"Sem autenticação" declarado no `mcp.json`.** O servidor leva `"extensions": { "com.openai": { "auth": { "type": "none" } } }`.
  - O schema publicado do `mcp.json` recusa qualquer campo além de `type`, `url` e `headers`, mas o portal exige esse campo: em 07/12 pediu "Declare extensions.com.openai.auth.type for the MCP server". Vale o portal.
  - No portal, a escolha na hora de conectar continua "No authentication" (passo 3).
- **`developerName` "Attra Veículos".** Precisa bater com o nome verificado da organização (passo 1). Se a verificação sair como "Attra Veículos Multimarcas Ltda", trocar aqui e remontar o ZIP.
- **`demo_recording_url` fora do ZIP.** O vídeo ainda não existe; o campo é preenchido no portal (passo 6).

## Anotações das ferramentas (diretriz 6.3)

As três dicas são explícitas em toda ferramenta. A conferência mudou as de escrita:

| ferramenta | em produção até agora | pela regra | por quê |
|---|---|---|---|
| `buscar_veiculos`, `detalhar_veiculo`, `criterios_da_attra` | readOnly true, destructive false, openWorld false | igual | Só leem o estoque e os critérios da própria Attra, um catálogo fechado ("bounded ... catalog" pode ser false). |
| `registrar_interesse`, `agendar_contato`, `solicitar_cancelamento` | readOnly false, destructive **false**, openWorld **false** | readOnly false, destructive **true**, openWorld **true** | Enviam nome e telefone à equipe da Attra, que chama a pessoa no WhatsApp. A diretriz põe "irreversible sends" e "cancellation" entre os destrutivos, e "poder desfazer" não justifica false. A revisão de MCP põe "send messages to external recipients" e "submit forms" entre os de mundo aberto. |

`idempotentHint`: true na leitura e false na escrita. A escrita repetida em 30 minutos não reenvia, mas depois disso reenvia.

O portal importa as anotações do servidor no scan: o valor novo só aparece depois do deploy (passo 0). A página de erros ainda pede uma justificativa por anotação, embora a diretriz diga que não é mais obrigatória. Se o portal pedir, os textos são estes:

- **Read tools** (`buscar_veiculos`, `detalhar_veiculo`, `criterios_da_attra`):
  - readOnlyHint=true: "Only looks up Attra's own inventory and published criteria; it changes nothing."
  - destructiveHint=false: "Read-only: no data is created, changed or deleted."
  - openWorldHint=false: "Confined to Attra Veículos' own catalog and pages; it does not search the web or reach arbitrary destinations."
- **Write tools** (`registrar_interesse`, `agendar_contato`, `solicitar_cancelamento`):
  - readOnlyHint=false: "Sends a request to Attra's sales team."
  - destructiveHint=true: "It sends the person's name and phone number to Attra's team, who will contact them; the send cannot be undone (and solicitar_cancelamento asks to cancel a scheduling request)."
  - openWorldHint=true: "It submits the person's details to recipients outside the conversation (Attra's sales team, by e-mail, WhatsApp and CRM)."

## Antes de submeter

0. **Deploy deste PR.** Leva as anotações novas e a rota `/.well-known/openai-apps-challenge`. 🔒 merge e deploy.
1. **Política de privacidade com os assistentes de IA.** 🔒 Falta o prazo de retenção.
   - A diretriz 4.1 exige na política as categorias de dados, as finalidades, quem recebe, os **prazos de retenção** e o que a pessoa pode fazer.
   - "Dado do usuário não informado na política" é um dos motivos de recusa listados.
   - Hoje `/politica-privacidade` não fala de assistentes de IA nem de prazo. Rascunho da seção nova, falta só o prazo:

   > **Assistentes de IA (ChatGPT, Meta AI e outros).** Você pode consultar o estoque da Attra por um assistente de IA sem informar nenhum dado pessoal. Quando você pede, pelo assistente, que a Attra entre em contato, agende uma videochamada ou visita, ou cancele um agendamento, recebemos o seu nome, o seu WhatsApp, o seu e-mail (se você informar), o que você procura, a data e a modalidade desejadas e a sua cidade (se você informar). Usamos esses dados só para atender o pedido, e eles chegam à nossa equipe de vendas pelo e-mail, pelo WhatsApp da loja e pelo nosso sistema de atendimento. Os registros técnicos das chamadas, sem nome nem telefone, ficam 180 dias. Os dados do pedido ficam **[prazo]**. Para corrigir ou apagar os seus dados, fale com faleconosco@attraveiculos.com.br ou pelo WhatsApp (34) 99944-4747.

2. **Vídeo de demonstração** (`demo_recording_url`, obrigatório). 🔒
   - Grave o fluxo no ChatGPT com o servidor conectado: casos 1, 3 e 5 de `casos-de-teste.md`, com o nome "Teste Muse/OpenAI".
   - Suba como vídeo não listado ou com link aberto (YouTube, Drive). Quem revisa precisa abrir sem login.
3. **Avisar a equipe.** 🔒 Durante a revisão chegam pedidos de verdade com o nome "Teste Muse/OpenAI" e o WhatsApp da própria loja. Podem ser ignorados.

## No portal 🔒

1. **Verificar a organização.**
   - Onde: https://platform.openai.com/settings/organization/general → verificação.
   - Business verification publica com o nome da empresa (Attra Veículos Multimarcas Ltda, CNPJ 07.627.884/0001-58). Individual verification publica com o seu nome.
   - A revisão confere isso, e nome não verificado é recusa.
   - Quem submete precisa ser Owner da organização (ou ter "Apps Management Write").
   - O projeto precisa ter residência de dados global, não da UE.
2. **Subir o ZIP.**
   - Caminho: Plugins → "Upload new or existing plugin" → "Upload plugin" → `attra-veiculos-plugin.zip`.
   - Se aparecer erro em "Metadata & Skills", me manda o texto: corrijo e remonto o ZIP.
3. **Conectar o MCP.**
   - Caminho: MCPs → Connect.
   - URL: `https://attraveiculos.com.br/api/mcp`.
   - Authentication: **No authentication**.
   - Não preencher cabeçalho: a submissão pública recusa cabeçalho preenchido.
4. **Verificar o domínio.** O portal gera um token, que precisa responder em `https://attraveiculos.com.br/.well-known/openai-apps-challenge`, só ele, em texto puro.
   - A rota já está no código (passo 0) e lê o token da variável `OPENAI_APPS_CHALLENGE`. Troque `TOKEN` pelo valor do portal:

     ```
     ssh attra-vps "cd /var/www/attra && printf '\nOPENAI_APPS_CHALLENGE=%s\n' 'TOKEN' >> .env.production && bash deploy/deploy-vps.sh" && curl -s https://attraveiculos.com.br/.well-known/openai-apps-challenge
     ```

   - O `curl` do fim deve imprimir só o token. Depois clique em Verify Domain.
   - Não apague a variável nem a rota depois: a verificação depende delas.
5. **Esperar o scan das ferramentas.**
   - Confira que as 6 aparecem e que as de escrita vêm com destructive e openWorld true.
   - Se vierem false, o deploy do passo 0 ainda não chegou: clique em Rescan depois do deploy.
   - Se o portal pedir justificativa das anotações, os textos estão acima.
6. **Review details.**
   - Link do vídeo (item 2 de "Antes de submeter").
   - Sem credenciais: o servidor é público.
   - Os casos de teste já vêm do ZIP. Confira que são 5 positivos e 3 negativos e rode os positivos uma vez antes de enviar.
7. **Submit for review.** Aceitar as declarações de política. Só uma revisão por vez por plugin.
8. **Depois de aprovado: Publish plugin.**
   - O portal reescaneia o servidor todo dia.
   - Mudar a URL do MCP (domínio ou porta) exige plugin novo.
