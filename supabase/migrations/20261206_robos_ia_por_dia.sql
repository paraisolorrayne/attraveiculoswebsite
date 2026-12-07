-- Robôs de IA por dia, lidos do log do nginx (handoff de AEO, 06/12/2026, M1).
--
-- Responde "as páginas novas estão sendo lidas pelos robôs de IA liberados no
-- robots.txt?". Quem escreve é o cron diário attra-robos-ia
-- (scripts/robos-ia-por-dia.ts), que relê o dia anterior nos logs e grava por
-- cima: rodar duas vezes no mesmo dia dá o mesmo resultado. Quem lê é a aba
-- "Robôs de IA" de /admin/visitors.
--
-- `dia` é a data escrita na linha do log, na hora da VPS (Brasília + 4 h ou
-- + 5 h). `caminho` vai sem query string. SEM DADO PESSOAL: nem IP, nem user
-- agent inteiro, só o nome do robô. O próprio cron apaga o que passa de 400 dias.
--
-- Idempotente. Na VPS: sudo -u postgres psql -d attra -v ON_ERROR_STOP=1 -f supabase/migrations/20261206_robos_ia_por_dia.sql

CREATE TABLE IF NOT EXISTS robos_ia_por_dia (
  dia           date        NOT NULL,
  robo          text        NOT NULL,
  caminho       text        NOT NULL,
  pedidos       integer     NOT NULL DEFAULT 0,
  s2xx          integer     NOT NULL DEFAULT 0,
  s3xx          integer     NOT NULL DEFAULT 0,
  s4xx          integer     NOT NULL DEFAULT 0,
  s5xx          integer     NOT NULL DEFAULT 0,
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (dia, robo, caminho)
);

-- "Esta página foi lida?" procura pelo caminho dentro de um período.
CREATE INDEX IF NOT EXISTS idx_robos_ia_por_dia_caminho ON robos_ia_por_dia (caminho, dia);

-- Na VPS a migration roda como postgres e o app conecta como attra. Sem isto a
-- tabela ficaria do postgres e nem o cron nem o painel conseguiriam usá-la.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'attra') THEN
    ALTER TABLE robos_ia_por_dia OWNER TO attra;
  END IF;
END $$;
