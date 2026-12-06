#!/usr/bin/env bash
# Erros do site vistos de dentro da VPS: respostas 5xx, quedas do app, erros no
# log do pm2, 404 pedidos por gente (não robô) e a origem dos /veiculo/null.
# Complementa a auditoria de fora (scripts/auditoria/auditar-site.mjs). Só lê.
#
# Uso, do seu computador:
#   ssh attra-vps 'bash /var/www/attra/scripts/diagnostico/erros-do-servidor.sh'
# O IP de quem roda fica fora da conta (testes seus não contam).
set -u
# No ssh sem terminal o node e o pm2 do nvm não estão no PATH.
export PATH="/root/.nvm/versions/node/v20.20.0/bin:$PATH"

EU=${SSH_CLIENT%% *}
LOGS=$(ls -tr /var/log/nginx/*access*.log* 2>/dev/null)
[ -n "$LOGS" ] || { echo "Nenhum log de acesso em /var/log/nginx."; exit 1; }
ler() { gzip -dcf $LOGS 2>/dev/null | awk -v eu="$EU" '$1 != eu'; }
linha() { awk -F'"' '{ split($1,a," "); split($2,r," "); split($3,s," "); print substr(a[4],2,17)" | "s[1]" | "r[1]" "r[2]" | ref "$4" | "$6 }'; }
ROBO='bot|crawl|spider|slurp|facebookexternalhit|meta-|hatchfeed|headless|lighthouse|curl|wget|python|go-http|axios|node-fetch|scrapy|ahrefs|semrush|mj12|petal|bytespider|gptbot|claude|perplexity|amazonbot|applebot|bingpreview|duckduck|yandex|baidu|preview|monitor|uptime'

echo "Horário do servidor = Brasília + 4 h. Fora da conta: ${EU:-não identificado}."

echo; echo "== 1. Respostas 5xx por dia (gente e robô)"
ler | awk '{ split($0,q,"\""); split(q[3],s," "); if (s[1] ~ /^5/) print substr($4,2,11)" "s[1] }' | sort | uniq -c | tail -20

echo; echo "== 2. Os 20 últimos 5xx"
ler | awk -F'"' '{ split($3,s," "); if (s[1] ~ /^5/) print }' | linha | tail -20

echo; echo "== 3. nginx sem resposta do app (site fora) — error.log"
for f in $(ls -tr /var/log/nginx/error.log* 2>/dev/null); do gzip -dcf "$f" 2>/dev/null; done \
  | grep -E "upstream|connect\(\) failed|timed out" | awk '{print $1" "substr($2,1,5)" "$0}' | sed -E 's/ client: [0-9.]+//' | cut -c1-220 | tail -15

echo; echo "== 4. pm2: reinícios, memória e tempo no ar"
pm2 jlist 2>/dev/null | node -e '
let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{for(const p of JSON.parse(d||"[]"))
console.log(`${p.name}: ${p.pm2_env.status}, reinícios ${p.pm2_env.restart_time}, instáveis ${p.pm2_env.unstable_restarts}, no ar desde ${new Date(p.pm2_env.pm_uptime).toISOString()}, memória ${Math.round(p.monit.memory/1048576)} MB`)})' 2>/dev/null || echo "pm2 indisponível"

echo; echo "== 5. Erros no log do app (pm2, últimas 1500 linhas, agrupados)"
pm2 logs attra --err --nostream --lines 1500 2>/dev/null | sed -E 's/^[0-9]+\|attra *\| //; s/[0-9a-f]{8,}/#/g; s/[0-9]{2,}/N/g' \
  | grep -vE '^\s*$|^\[TAILING\]|^/root/.pm2' | cut -c1-200 | sort | uniq -c | sort -rn | head -25

echo; echo "== 6. E-mail (Resend) no log do app"
pm2 logs attra --nostream --lines 3000 2>/dev/null | grep -iE "resend|\[Email\]" | sed -E 's/[0-9a-f]{16,}/#/g' | cut -c1-200 | tail -8

echo; echo "== 7. /veiculo/null, /blog/null e /null: as 12 últimas, com a página de origem (ref)"
ler | grep -E '"GET /(veiculo/|blog/)?(null|undefined)[ ?]' | linha | tail -12
echo "  por dia:"; ler | grep -E '"GET /(veiculo/|blog/)?(null|undefined)[ ?]' | awk '{print substr($4,2,11)}' | uniq -c | tail -10

echo; echo "== 8. 404 pedidos por gente (sem robô), 7 dias, os 25 mais"
DESDE=$(date -d '7 days ago' '+%d/%b/%Y' 2>/dev/null)
ler | awk -F'"' -v robo="$ROBO" '{ split($3,s," "); split($2,r," "); if (s[1]==404 && tolower($6) !~ robo) print r[2] }' \
  | sed -E 's/\?.*//' | sort | uniq -c | sort -rn | head -25
echo "  (logs desde ${DESDE:-?} entram todos; os mais antigos também)"

echo; echo "== 9. Cabeçalhos que o nginx manda ao app (X-Real-IP e X-Forwarded-For precisam estar aqui)"
# nginx -T: a configuração que o nginx está usando, com tudo que ela inclui. O
# grep recursivo no sites-enabled saiu vazio em 05/12/2026: lá ficam links, e
# ele não os segue.
nginx -T 2>/dev/null | grep -E '^[[:space:]]*proxy_set_header' | sed -E 's/^[[:space:]]+//' | sort | uniq -c

echo; echo "== 10. Máquina"
free -m | awk 'NR<=2'; df -h / | awk 'NR<=2'
echo "node $(node -v 2>/dev/null)"; nginx -v 2>&1
echo "certificado vence: $(echo | openssl s_client -connect attraveiculos.com.br:443 -servername attraveiculos.com.br 2>/dev/null | openssl x509 -noout -enddate 2>/dev/null)"
systemctl list-timers 2>/dev/null | grep -i certbot | head -2
