#!/usr/bin/env bash
# Monta o ZIP do plugin da Attra para o portal de plugins da OpenAI
# (platform.openai.com/plugins). Só entram os arquivos do pacote: plugin.json,
# mcp.json, a skill e os ícones. README, casos de teste e scripts ficam fora.
# Uso, da raiz do repositório: bash docs/agentes-ia/plugin-chatgpt/montar-zip.sh <saida.zip>
set -euo pipefail
saida="$(cd "$(dirname "${1:?informe o caminho do ZIP}")" && pwd)/$(basename "$1")"
cd "$(dirname "$0")"
rm -f "$saida"
zip -X -r -q "$saida" plugin.json mcp.json skills assets -x '*.DS_Store'
unzip -l "$saida"
