#!/usr/bin/env bash
set -euo pipefail
# ============================================================================
# Esconde a versão do nginx no cabeçalho "Server" e nas páginas de erro.
#
# Em 04/12/2026 toda resposta do site dizia "Server: nginx/1.24.0 (Ubuntu)".
# Scanner de segurança e "consultor" de fora apontam isso como falha: dá a
# versão exata para quem procura brecha conhecida. Com `server_tokens off`
# fica só "nginx".
#
# RODE NA VPS, como root. Idempotente; faz backup e desfaz se `nginx -t` falhar.
#   ssh attra-vps 'cd /var/www/attra && bash deploy/nginx-sem-versao.sh'
# ============================================================================

CONF="${NGINX_MAIN_CONF:-/etc/nginx/nginx.conf}"
DOMAIN="${DOMAIN:-attraveiculos.com.br}"

if grep -qE '^[[:space:]]*server_tokens[[:space:]]+off[[:space:]]*;' "$CONF"; then
  echo "    server_tokens off já está ativo em $CONF"
  exit 0
fi

BAK="${CONF}.bak.$(date +%Y%m%d%H%M%S)"
cp "$CONF" "$BAK"
if grep -qE '^[[:space:]]*#[[:space:]]*server_tokens[[:space:]]+off[[:space:]]*;' "$CONF"; then
  # O nginx.conf do Ubuntu já traz a linha, comentada, dentro do bloco http.
  sed -i -E 's/^([[:space:]]*)#[[:space:]]*server_tokens[[:space:]]+off[[:space:]]*;/\1server_tokens off;/' "$CONF"
else
  sed -i -E '0,/^[[:space:]]*http[[:space:]]*\{/s//&\n\tserver_tokens off;/' "$CONF"
fi
diff "$BAK" "$CONF" || true

if nginx -t 2>/tmp/attra-nginx-test.log; then
  systemctl reload nginx
  echo "    Nginx recarregado: versão escondida"
else
  cp "$BAK" "$CONF"
  echo "!! nginx -t falhou: alteração DESFEITA. Detalhe:"; cat /tmp/attra-nginx-test.log
  exit 1
fi
printf '    Server agora: '
curl -sI "https://${DOMAIN}/" | awk -F': ' 'tolower($1)=="server"{print $2}'
