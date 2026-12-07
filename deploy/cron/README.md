# Kit de cron — rotinas automáticas da Attra (VPS)

Fonte da verdade versionada dos crons nativos do Linux que rodam na VPS. Antes
disso, wrappers e crontabs existiam **só na VPS** e sumiam em silêncio (o
`attra-news-ingestion.sh` desapareceu 2x, deixando `/news` sem ciclo novo por
semanas). Agora o estado desejado vive no repo e o `install-crons.sh` o aplica.

> Por que cron nativo e não pg_cron: o pg_cron do Supabase managed **agenda mas
> não executa** (pg_net não dispara). Diagnóstico e troubleshooting em
> [`../../docs/CRON_TROUBLESHOOTING.md`](../../docs/CRON_TROUBLESHOOTING.md).

## Conteúdo

```
deploy/cron/
  wrappers/                     # -> /usr/local/bin/ (0755)
    attra-blog-ai.sh            # curl /api/cron/blog-ai
    attra-news-ingestion.sh     # curl /api/cron/news-ingestion
    attra-hero-preprocess.sh    # npm run hero:preprocess (tsx, sem HTTP)
    attra-cleanup-tracking.sh   # curl /api/cron/cleanup-tracking (retenção 60d)
    attra-indexnow-sync.sh      # curl /api/indexnow/sync (avisa Bing/Copilot/ChatGPT do que mudou; precisa de INDEXNOW_KEY)
    attra-robos-ia.sh           # tsx scripts/robos-ia-por-dia.ts (lê /var/log/nginx, sem HTTP; robôs de IA do dia anterior)
  cron.d/                       # -> /etc/cron.d/ (0644, root)
    attra-blog-ai               # 0 10 * * 1,3,5  (seg, qua e sex 10:00 VPS = 05-06h Brasília; post do Instagram ou, sem token da Meta, do estoque)
    attra-news-ingestion        # 0 3 * * *   (diário 03:00 — no-op se o ciclo tem <6 dias; auto-cura quando o domingo falha)
    attra-hero-preprocess       # 0 */6 * * * (a cada 6h)
    attra-cleanup-tracking      # 30 3 * * *  (diário 03:30)
    attra-indexnow-sync         # 40 * * * *  (de hora em hora, :40)
    attra-robos-ia              # 20 4 * * *  (diário 04:20; resumo em /var/log/attra-robos-ia.log)
  install-crons.sh              # aplica tudo, idempotente, valida com ls
```

Todos os horários são **hora local da VPS** (atualmente UTC+2). Cada job loga em
`/var/log/attra-<job>.log`.

## Instalar / atualizar na VPS

```bash
cd /var/www/attra
git pull --ff-only origin master
sudo bash deploy/cron/install-crons.sh
```

O script copia os wrappers (chmod +x), instala os crontabs com permissão correta,
recarrega o cron e **valida com `ls` que os wrappers existem e são
executáveis** — se algum sumir de novo, o erro aparece aqui em vez de falhar
silenciosamente no domingo seguinte.

## Disparar manualmente (testar agora)

```bash
/usr/local/bin/attra-news-ingestion.sh
/usr/local/bin/attra-blog-ai.sh          # aceita force via endpoint: &force=1
/usr/local/bin/attra-hero-preprocess.sh
/usr/local/bin/attra-cleanup-tracking.sh # retenção: apaga tracking/caches >60d
/usr/local/bin/attra-robos-ia.sh         # robôs de IA de ontem; aceita --dia=AAAA-MM-DD e --sem-banco
```

## Robôs de IA por dia (attra-robos-ia)

Handoff de AEO (06/12/2026, M1): saber se os robôs de IA liberados no
`robots.txt` (mais os da Meta: HatchFeed e o navegador do app do Muse) estão
lendo as páginas novas. Todo dia às 04:20 da VPS o script lê o dia anterior nos
logs do nginx (o atual e os rotacionados, `.gz` inclusive) e:

- escreve uma linha por robô em `/var/log/attra-robos-ia.log`, por exemplo
  `2026-12-06 GPTBot 312 pedidos, 140 páginas, 12 x 404`, e uma linha
  `sem pedidos:` com os robôs que não vieram;
- grava pedidos por dia, robô e caminho (com 2xx/3xx/4xx/5xx) na tabela
  `robos_ia_por_dia` (migration `20261206_robos_ia_por_dia.sql`), por cima do
  que existir: rodar de novo não soma. Guarda 400 dias.

O painel fica em `/admin/visitors/robos-ia` (aba "Robôs de IA"), com a caixa
"esta página foi lida?". O "dia" é a data da linha do log, na hora da VPS. A
lista de robôs vem de `src/lib/seo/regras-robots.ts`: robô novo liberado lá
passa a ser contado sozinho. Nada de IP é guardado e o user agent não é
conferido contra as faixas oficiais (para isso há
`scripts/robos-openai-nos-logs.mjs`).

Para recontar um dia que ainda está nos logs:

```bash
/usr/local/bin/attra-robos-ia.sh --dia=2026-12-05
```

## Regra de retenção de dados (attra-cleanup-tracking)

Executa diariamente a função SQL `cleanup_old_tracking_data(60)` (migration
`20260506_data_retention_cleanup.sql`) via `/api/cron/cleanup-tracking`. O
pg_cron do Supabase nunca a executou — este cron nativo é quem garante a regra.

- **Apaga (>60 dias):** `visitor_page_views`, `visitor_sessions`,
  `identity_events`, `ip_geolocation_cache`, `ip_company_cache`.
- **NUNCA apaga (dado de negócio):** leads, CRM, `conversion_events`, blog,
  notícias, marketing, newsletter.
- Janela ajustável por chamada (`?days=N`, mínimo 30); o cron usa o padrão 60.
- A regra continua válida após a migração do banco para a VPS
  ([`../../docs/MIGRACAO_SUPABASE_VPS.md`](../../docs/MIGRACAO_SUPABASE_VPS.md)) —
  o endpoint fala com o banco que estiver configurado no `.env.production`.
