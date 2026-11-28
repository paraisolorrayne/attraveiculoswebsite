#!/usr/bin/env bash
# Grava GOOGLE_PLACES_API_KEY e GOOGLE_PLACE_ID no .env.production do SITE.
#
# Para que serve: a home mostra a nota e as avaliações da Attra no Google
# (src/lib/avaliacoes-google.ts). Sem as duas variáveis a seção não aparece.
#
# Uso (um comando, roda NA VPS do site e pergunta no seu terminal):
#   ssh -t attra-vps 'cd /var/www/attra && bash deploy/set-google-places.sh && bash deploy/deploy-vps.sh'
#
# A chave NUNCA aparece: não é impressa, não entra no histórico e não vai em
# argumento (o cabeçalho entra pela entrada padrão do curl). Antes de gravar,
# o script usa a chave para achar a ficha da Attra no Google (a da Av. Rondon
# Pacheco; a antiga, da João Pinheiro, fica de fora) e mostra nome, endereço,
# nota e total para conferir.
set -euo pipefail

ENV="${ENV_DO_SITE:-.env.production}"
BUSCA="${BUSCA_GOOGLE:-Attra Veículos, Av. Rondon Pacheco 1670, Uberlândia}"
ENDERECO_ATUAL="${ENDERECO_GOOGLE:-Rondon Pacheco}"

[ -f "$ENV" ] || { echo "ERRO: $ENV não existe (rode na pasta do site)." >&2; exit 1; }

if [ -t 0 ]; then
	read -rsp "Cole a chave da Places API (não aparece na tela) e tecle Enter: " CHAVE
	echo
else
	CHAVE="$(cat)"
fi
CHAVE="${CHAVE//[$'\t\r\n ']/}"
if [ "${#CHAVE}" -lt 30 ]; then
	echo "ERRO: chave curta demais (${#CHAVE} chars). Nada foi alterado." >&2
	exit 1
fi
echo ">> chave: ${#CHAVE} chars, sha256 $(printf '%s' "$CHAVE" | sha256sum | cut -c1-12)"

echo ">> procurando a ficha no Google: ${BUSCA}"
CORPO="$(python3 -c 'import json,sys; print(json.dumps({"textQuery": sys.argv[1], "languageCode": "pt-BR"}))' "$BUSCA")"
RESPOSTA="$(printf 'X-Goog-Api-Key: %s' "$CHAVE" | curl -s -X POST -H @- \
	-H 'Content-Type: application/json' \
	-H 'X-Goog-FieldMask: places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount' \
	--data "$CORPO" https://places.googleapis.com/v1/places:searchText || true)"

LUGAR="$(RESPOSTA="$RESPOSTA" ENDERECO_ATUAL="$ENDERECO_ATUAL" python3 - <<'PY'
import json, os, sys
try:
    dados = json.loads(os.environ["RESPOSTA"] or "{}")
except json.JSONDecodeError:
    dados = {}
if "error" in dados:
    erro = dados["error"]
    print(f"   o Google recusou a chave: {erro.get('status')} {erro.get('message', '')[:200]}", file=sys.stderr)
    sys.exit(1)
lugares = dados.get("places", [])
for p in lugares:
    nome = p.get("displayName", {}).get("text", "?")
    print(f"   - {nome} | {p.get('formattedAddress', '?')} | nota {p.get('rating', '-')} ({p.get('userRatingCount', 0)}) | {p.get('id')}", file=sys.stderr)
atual = [p for p in lugares if os.environ["ENDERECO_ATUAL"].lower() in p.get("formattedAddress", "").lower()]
if len(atual) != 1:
    print(f"   {len(atual)} fichas com '{os.environ['ENDERECO_ATUAL']}' no endereço; era para ser 1.", file=sys.stderr)
    sys.exit(1)
print(atual[0]["id"])
PY
)" || { echo "Nada foi alterado." >&2; exit 1; }
echo ">> ficha escolhida: ${LUGAR}"

cp "$ENV" "$ENV.bak-$(date -u +%Y%m%dT%H%M%SZ)-google-places"
# A chave vai por variável de ambiente, não por argumento (mesmo motivo).
GOOGLE_CHAVE_NOVA="$CHAVE" python3 - "$ENV" "$LUGAR" <<'PY'
import os, re, sys
caminho, lugar = sys.argv[1], sys.argv[2]
t = open(caminho).read()
for chave, valor in (("GOOGLE_PLACES_API_KEY", os.environ["GOOGLE_CHAVE_NOVA"]), ("GOOGLE_PLACE_ID", lugar)):
    linha = f"{chave}={valor}"
    t, n = re.subn(rf"^{chave}=.*$", lambda _m: linha, t, flags=re.M)
    if n == 0:
        t = t.rstrip("\n") + "\n" + linha + "\n"
    elif n > 1:
        raise SystemExit(f"{chave} aparece {n} vezes; nada gravado")
open(caminho, "w").write(t)
PY
chmod 600 "$ENV"
echo ">> gravado em $ENV: GOOGLE_PLACES_API_KEY (não impressa) e GOOGLE_PLACE_ID=${LUGAR}"
echo ">> agora rode o deploy para o site reler o ambiente: bash deploy/deploy-vps.sh"
