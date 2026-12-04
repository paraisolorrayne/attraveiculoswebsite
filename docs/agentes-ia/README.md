# Agentes de IA: o que está pronto e como colocar no ar

Plano e estudo: `docs/superpowers/plans/2026-12-04-integracao-agentes-ia-muse-chatgpt-grok.md`.

## O que este pacote entrega

| Peça | Onde | Para quem |
|---|---|---|
| Servidor MCP com 5 ferramentas | `src/app/api/mcp/route.ts`, `src/lib/mcp/` | Muse, ChatGPT (plugin), Claude, qualquer cliente MCP |
| Documentação pública do MCP | `GET /api/mcp/docs` (gerada das próprias ferramentas) | Revisão da Meta e da OpenAI |
| `poppy.json` | `public/.well-known/poppy.json` | Muse (Personal Agent Protocol) |
| Medição do canal | tabela `mcp_requests` (sem dado pessoal, 180 dias) | Attra |
| Robots | `meta-externalfetcher`, `meta-webindexer`, `/.well-known/`, `/api/mcp/docs` liberados | Robôs da Meta |
| Links com UTM | `utm_source=<cliente>&utm_medium=mcp` → canal "Assistente de IA" no painel | Attra |
| llms.txt | linha do servidor MCP | Assistentes que leem llms.txt |
| Pacote OpenAI | `docs/agentes-ia/pacote-openai.md` | Lorrayne (submissão) |
| Pacote Muse | `docs/agentes-ia/pacote-muse.md` | Lorrayne (submissão) |

Já existia e não mudou: feed TSV da OpenAI (`/api/feed/produtos`), JSON-LD por ficha, sitemaps.

## As 5 ferramentas

- `buscar_veiculos`: leitura. A mesma busca do `/api/vehicles/search` (extraída para `src/lib/busca-veiculos.ts`).
- `detalhar_veiculo`: leitura. Lê o anúncio na hora (`getVehicleBySlug`, cache de 5 min da AutoConf).
- `criterios_da_attra`: leitura. O que a Attra reprova e confere (fonte única com a página `/criterios-de-selecao`).
- `registrar_interesse`: escrita. Pedido de contato. Vai pelo mesmo caminho do formulário do site
  (`src/lib/entrega-de-lead.ts`: e-mail, WhatsApp da loja e Fykos), com origem "Assistente de IA (<cliente>)".
- `pedir_visita`: escrita. PEDIDO de visita com data desejada. Nunca é dado como confirmado:
  a equipe confirma com a pessoa pelo WhatsApp.

## Como colocar no ar (cada passo com ordem da Lorrayne)

1. **Merge** do PR.
2. **Migration** no Postgres do site, ANTES do deploy (idempotente):
   `sudo -u postgres psql -d attra -v ON_ERROR_STOP=1 -f - < supabase/migrations/20261204_mcp_requests.sql`
   Sem a tabela o MCP funciona, mas a medição falha (o erro só vai para o log).
3. **Deploy** do site (`deploy/deploy-vps.sh`).
4. **Prova em produção:**
   - `curl -s https://attraveiculos.com.br/.well-known/poppy.json`
   - `curl -s https://attraveiculos.com.br/api/mcp/docs | head`
   - `initialize` + `tools/list` + `buscar_veiculos` por `curl` (comandos abaixo).
   - Conector "Attra" do claude.ai: as 5 ferramentas aparecem no lugar do `ping`.
   - Um `registrar_interesse` de teste com dado da própria equipe, conferindo que chega no e-mail, no WhatsApp da loja e no Fykos.
5. **Submissões:** pacotes da OpenAI e do Muse. Quem submete é a Lorrayne.

```bash
U=https://attraveiculos.com.br/api/mcp
curl -s -D- -H 'Content-Type: application/json' $U \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","clientInfo":{"name":"teste"},"capabilities":{}}}'
curl -s -H 'Content-Type: application/json' -H 'Mcp-Session-Id: <da resposta acima>' $U \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"buscar_veiculos","arguments":{"pergunta":"SUV até 600 mil"}}}'
```

## Medir

```sql
select date_trunc('week', criado_em) semana, cliente, ferramenta, count(*), sum(case when sucesso then 1 else 0 end) ok
from mcp_requests group by 1,2,3 order by 1 desc, 4 desc;
```

## Fora deste pacote

- **Grok (xAI):** não construído. Ver a seção da Fase 5 no plano.
- **Cancelar pedido de visita pelo assistente:** não existe. O pedido não guarda estado: a equipe recebe e
  confirma pelo WhatsApp, e é ali que a pessoa remarca ou desiste.
