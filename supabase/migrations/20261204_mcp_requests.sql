-- Chamadas ao servidor MCP público (/api/mcp), 04/12/2026.
--
-- Responde uma pergunta só: o canal de assistentes de IA está crescendo?
-- Em 16/08/2026 o ChatGPT trazia ~7 visitas por mês; é esta tabela que mostra
-- se isso muda, para a decisão seguinte ser tomada com dado.
--
-- SEM DADO PESSOAL: nem argumentos, nem nome, nem telefone, nem IP. O lead
-- segue o caminho de sempre (e-mail, WhatsApp da loja e Fykos).
-- Retenção de 180 dias, pela faxina de /api/cron/cleanup-tracking.
--
-- Idempotente. Na VPS: sudo -u postgres psql -d attra -v ON_ERROR_STOP=1 -f -

CREATE TABLE IF NOT EXISTS mcp_requests (
  id          bigserial PRIMARY KEY,
  criado_em   timestamptz NOT NULL DEFAULT now(),
  -- tools/call, initialize...
  metodo      text NOT NULL,
  ferramenta  text,
  -- Nome que o cliente declarou no handshake, em slug (chatgpt, claude-ai,
  -- muse...). Autodeclarado: pista, não prova.
  cliente     text NOT NULL,
  resultados  integer,
  sucesso     boolean NOT NULL,
  -- Mensagem de erro devolvida ao assistente (nunca dado pessoal) ou
  -- 'limite_de_taxa' / 'erro_interno'.
  erro        text,
  duracao_ms  integer
);

CREATE INDEX IF NOT EXISTS idx_mcp_requests_criado_em ON mcp_requests (criado_em);
CREATE INDEX IF NOT EXISTS idx_mcp_requests_ferramenta ON mcp_requests (ferramenta, criado_em);
