#!/usr/bin/env bash
# Troca a senha do usuário do Postgres do site e atualiza o .env.production.
#
# Por quê: a senha em uso estava no repositório público, como valor padrão em
# deploy/setup-env-nginx.sh, até 04/12/2026 (inspeção de segurança de 29/11).
# O Postgres só escuta no localhost, mas senha publicada é senha trocada.
#
# Uso (um comando, do seu computador):
#   ssh attra-vps 'cd /var/www/attra && bash deploy/trocar-senha-banco.sh'
#
# A senha nova é sorteada aqui (openssl), nunca aparece na tela, não vai em
# argumento de comando nem para o histórico. Ordem:
#   1. prepara os .env com a senha nova (sem tocar nos atuais);
#   2. troca a senha no Postgres e confere a conexão;
#   3. põe os .env novos no lugar e reinicia o site.
# Qualquer falha depois do passo 2 volta a senha antiga e os .env de antes.
# Se parar no restart do passo 3, a senha nova já vale no banco e nos .env:
# rode o script de novo (ele sorteia outra e reinicia o site).
set -euo pipefail

# Pelo ssh sem terminal o node e o pm2 do nvm não estão no PATH. Em 05/12/2026
# a troca parou no restart com "pm2: command not found". Mesmo caminho do
# deploy-vps.sh.
export PATH="/root/.nvm/versions/node/v20.20.0/bin:$PATH"
# O Mac manda LC_CTYPE=UTF-8 pelo ssh, idioma que o Linux não conhece, e o perl
# avisava em cada chamada. O que o script trata (URL e senha) é ASCII.
export LC_ALL=C

APP_DIR="${APP_DIR:-/var/www/attra}"
cd "$APP_DIR"
ENV=.env.production
COPIA_DO_BUILD=.next/standalone/.env.production
STAMP="$(date +%Y%m%d%H%M%S)"
[ -f "$ENV" ] || { echo "ERRO: $APP_DIR/$ENV não existe." >&2; exit 1; }

linha="$(grep -E '^DATABASE_URL=postgres(ql)?://' "$ENV" | tail -1 || true)"
url="${linha#DATABASE_URL=}"
usuario="$(printf '%s' "$url" | sed -nE 's#^postgres(ql)?://([^:/@]+):[^@]*@.*#\2#p')"
antiga="$(printf '%s' "$url" | sed -nE 's#^postgres(ql)?://[^:/@]+:([^@]*)@.*#\2#p')"
banco="$(printf '%s' "$url" | sed -nE 's#^postgres(ql)?://[^@]*@[^/]*/([^?]+).*#\2#p')"
[ -n "$usuario" ] && [ -n "$antiga" ] && [ -n "$banco" ] || {
  echo "ERRO: não entendi o DATABASE_URL do $ENV (esperado postgresql://usuario:senha@host:porta/banco)." >&2
  exit 1
}
echo "==> usuário do banco: $usuario, banco: $banco"

# Para o SQL da volta: na URL a senha vem codificada (%40 = @) e o Postgres
# guarda a decodificada; aspas simples dobram dentro do literal do SQL.
antiga_sql="$(SENHA="$antiga" perl -e '$_ = $ENV{SENHA}; s/%([0-9A-Fa-f]{2})/chr(hex($1))/eg; s/\x27/\x27\x27/g; print')"

# Hexadecimal: entra na URL sem escape nenhum.
nova="$(openssl rand -hex 24)"

# ---------------------------------------------------------------- 1. preparar
cp "$ENV" "$ENV.bak.$STAMP"
chmod 600 "$ENV.bak.$STAMP"
echo "    cópia do .env: $ENV.bak.$STAMP"

com_senha_nova() {  # com_senha_nova ARQUIVO -> ARQUIVO.novo
  USUARIO="$usuario" NOVA="$nova" perl -pe \
    's#^(DATABASE_URL=postgres(?:ql)?://\Q$ENV{USUARIO}\E:)[^@]*\@#${1}$ENV{NOVA}\@#' "$1" > "$1.novo"
  chmod 600 "$1.novo"
  grep -q "://${usuario}:${nova}@" "$1.novo" || { echo "ERRO: não consegui preparar $1." >&2; rm -f "$1.novo"; exit 1; }
}
com_senha_nova "$ENV"
[ -f "$COPIA_DO_BUILD" ] && com_senha_nova "$COPIA_DO_BUILD"

# A senha vai ao psql pela entrada padrão, não como argumento (ps não mostra).
# Recebe a senha já pronta para o literal do SQL (a nova é hexadecimal).
mudar_senha() {
  sudo -u postgres psql -v ON_ERROR_STOP=1 -q -d postgres >/dev/null <<SQL
ALTER ROLE "$usuario" WITH PASSWORD '$1';
SQL
}

voltar() {
  echo "ERRO no meio da troca: voltando a senha antiga e os .env de antes." >&2
  mudar_senha "$antiga_sql" || echo "!! A senha antiga não voltou no Postgres. Rode o script de novo." >&2
  cp "$ENV.bak.$STAMP" "$ENV"
  rm -f "$ENV.novo" "$COPIA_DO_BUILD.novo"
  exit 1
}

# ---------------------------------------------------------------- 2. trocar
echo "==> [1/3] senha nova no Postgres"
mudar_senha "$nova" || { rm -f "$ENV.novo" "$COPIA_DO_BUILD.novo"; echo "ERRO: o Postgres recusou a troca. Nada mudou." >&2; exit 1; }
trap voltar ERR

echo "    conferindo a conexão com a senha nova"
PGPASSWORD="$nova" psql -h ::1 -U "$usuario" -d "$banco" -tAc 'select 1' 2>/dev/null | grep -qx 1

# ---------------------------------------------------------------- 3. aplicar
echo "==> [2/3] .env.production (e a cópia dentro do build)"
mv "$ENV.novo" "$ENV"
[ -f "$COPIA_DO_BUILD.novo" ] && mv "$COPIA_DO_BUILD.novo" "$COPIA_DO_BUILD"
trap - ERR

echo "==> [3/3] reiniciando o site com a senha nova"
set -a
# shellcheck disable=SC1090
. "./$ENV"
set +a
# Mesma blindagem do deploy-vps.sh: o Postgres do site é o do [::1].
case "$DATABASE_URL" in
  *host=*) : ;;
  *\?*) export DATABASE_URL="$DATABASE_URL&host=::1" ;;
  *)    export DATABASE_URL="$DATABASE_URL?host=::1" ;;
esac
export NODE_OPTIONS="${NODE_OPTIONS:-}"
NODE_OPTIONS="${NODE_OPTIONS//--dns-result-order=ipv4first/}"
pm2 restart attra --update-env >/dev/null
pm2 save >/dev/null
sleep 4
code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 http://localhost:3000/veiculos || true)"
echo "    /veiculos -> $code"
[ "$code" = "200" ] || { echo "AVISO: /veiculos não respondeu 200. Veja: pm2 logs attra --lines 100" >&2; exit 1; }
echo "OK: senha do banco trocada. A antiga não vale mais."
