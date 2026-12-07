#!/usr/bin/env bash
# Robôs de IA por dia (handoff de AEO, 06/12/2026, M1): lê o log do nginx do dia
# anterior, escreve uma linha por robô e grava as contagens por caminho na
# tabela robos_ia_por_dia (aba "Robôs de IA" de /admin/visitors).
# Disparado por /etc/cron.d/attra-robos-ia. Log: /var/log/attra-robos-ia.log
#
# Roda o script tsx direto, como o attra-hero-preprocess: precisa ler
# /var/log/nginx, que o processo do site não lê, então não pode ser rota HTTP.
#
# Sem as linhas "start/done" dos outros wrappers de propósito: o arquivo de log
# é o próprio resumo ("2026-12-06 GPTBot 312 pedidos, 140 páginas, 12 x 404"),
# para ser lido com grep e tail.
set -euo pipefail
cd /var/www/attra
# O node mora no nvm do root (o mesmo caminho do deploy-vps.sh) e o PATH do cron
# não o enxerga.
export PATH="/root/.nvm/versions/node/v20.20.0/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
if ! command -v node >/dev/null 2>&1 && [ -s /root/.nvm/nvm.sh ]; then
  # shellcheck disable=SC1091
  . /root/.nvm/nvm.sh
fi
command -v node >/dev/null 2>&1 || { echo "$(date +%F) ERRO: node não encontrado no PATH"; exit 1; }
set -a
. /var/www/attra/.env.production
set +a
exec node_modules/.bin/tsx scripts/robos-ia-por-dia.ts "$@"
