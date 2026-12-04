# Comparar veículos (/comparar)

## Intenção

Pedido dela em 03/12/2026: uma página de comparação "igual à da Shift" (shiftcar.com.br/comparar, vista pelos prints que ela mandou). Quem está decidindo põe carros do estoque lado a lado e leva a escolha ao consultor pelo WhatsApp, com a referência dos carros.

## O que ela decidiu

- Até 3 carros ("gosto de trabalhar com 3"). A Shift usa 4.
- Embaixo de cada carro, "Escolher este". Embaixo de todos, "Quero falar desses carros". Os dois levam ao WhatsApp a referência dos carros comparados.
- O resto da proposta de 03/12 ficou como estava:
  - lista com busca do estoque, foto e nome de cada carro;
  - tabela lado a lado;
  - fatos escritos ("menor preço", "mais novo") no lugar das setas verdes e vermelhas da Shift;
  - link que guarda a escolha;
  - página fora do Google;
  - entradas na ficha, no estoque e no rodapé;
  - duas colunas por vez no celular.

## Metas, não metas e anti-metas

- **Meta:** decidir entre carros do estoque com os dados do anúncio, sem sair da página, e chegar ao consultor com o contexto da comparação.
- **Não metas:**
  - comparar modelos fora do estoque;
  - comparar opcionais item a item;
  - bandeja de comparação nos cards do estoque.
- **Anti-metas:**
  - afirmar o que o anúncio não diz;
  - cor de certo ou errado em número (na Shift, o carro com mais km sai em verde);
  - código visível na mensagem do WhatsApp (ela tirou duas vezes);
  - lead no clique (clique não é lead).

## Restrições

- **Dados:**
  - a lista do estoque vem de `getVehicles({ tipo: 'carros', registros_por_pagina: 100 })`;
  - a ficha do molde (motor, torque, 0–100, tração, interior) só vem de `getVehicleBySlug` (POST /veiculo);
  - em 03/12, cerca de metade do estoque não tinha molde, e o dado que falta aparece como "não informado".
- **WhatsApp:**
  - o link sai de `getWhatsAppUrl(mensagem)`;
  - o ouvinte global de cliques (`visitor-tracking-provider`) põe o código invisível depois do "Olá!" e registra o clique;
  - o "Escolher este" leva `data-vehicle-id` e `data-vehicle-slug`, para o clique ficar com o carro certo;
  - o "Quero falar desses carros" fica fora de qualquer elemento com `data-vehicle-id`.
- **Textos:** sem travessão. O vazio é "não informado", nunca um traço.
- **Repositório público:** os testes usam carros de ficção.

## Abordagens

1. **Escolhida.** A página é montada no servidor a partir do link `/comparar?carros=slug1,slug2,slug3`.
   - A escolha troca o link (`router.replace`, sem empilhar histórico).
   - O servidor busca a ficha dos carros escolhidos.
   - O link pode ser compartilhado, a página já abre com os dados e não precisa de API nova.
2. Página só no navegador, buscando `/api/vehicles` e `/api/vehicles/[slug]`. Exige mais código no cliente, a primeira tela abre vazia e não traz ganho.
3. Bandeja de comparação nos cards do estoque. O escopo é maior e a Shift não tem. Fica para depois, se ela pedir.

## Desenho

- **Rota:** `src/app/(main)/comparar/page.tsx`, componente de servidor.
  - Lê `carros` do link: até 3 slugs no formato do site, sem repetidos.
  - Busca, em paralelo, a lista (para as opções) e a ficha de cada carro escolhido.
  - Se um carro do link já não está no estoque, a coluna dele volta vazia e aparece o aviso "Um carro deste link já não está no estoque."
- **Metadados:** título "Comparar veículos", canonical `/comparar` e `robots: { index: false, follow: true }`. Fora dos sitemaps.
- **Lógica pura** em `src/lib/comparar-veiculos.ts`, com testes:
  - `lerCarrosDoLink(valor)` devolve os slugs.
  - `linhasDaComparacao(veiculos)` devolve as linhas, cada uma com rótulo, valores e destaques:
    - linhas: Preço, Ano, Quilometragem, Combustível, Câmbio, Motor, Potência, Torque, 0–100 km/h, Velocidade máxima, Tração, Portas, Cor, Interior e Carroceria;
    - linha sem valor em nenhum carro some.
  - Os fatos são "menor preço", "mais novo", "menor km", "mais potente", "maior torque", "mais rápido no 0–100" e "maior velocidade máxima":
    - só aparecem quando 2 ou mais carros têm o valor;
    - os empatados são todos marcados;
    - se todos forem iguais, nenhum é marcado.
  - `mensagemDoEscolhido(...)` e `mensagemDosCarros(...)` montam o texto do WhatsApp, que começa com "Olá!".
    - O texto traz marca, modelo, versão, ano e preço dos carros, mais o link da ficha ou da comparação.
    - Na lista do estoque há carros com o mesmo modelo, e o link desfaz a dúvida.
- **Tela** (componente de cliente para as escolhas):
  - 3 colunas;
  - cada coluna vazia tem um campo de busca acessível (combobox) com as opções "Marca Modelo Versão, ano, preço";
  - cada coluna escolhida tem foto, nome com link para a ficha, "Tirar" e o botão "Escolher este" (vermelho, a ação de venda);
  - a tabela fica embaixo, com os rótulos à esquerda;
  - "Quero falar desses carros" aparece abaixo da tabela quando há 2 ou mais carros.
- **Celular:** rolagem para o lado, duas colunas visíveis e o rótulo da linha fixo à esquerda.
- **Entradas:**
  - na ficha, "Comparar com outro carro" leva a `/comparar?carros=<este>`;
  - na página do estoque, "Comparar carros";
  - no rodapé, um link.
- **Medição:**
  - um evento de analytics quando 2 ou mais carros estão na tela;
  - os cliques no WhatsApp já são medidos pelo ouvinte global, com a mensagem e o carro.

## Fica com quem constrói

- O visual, nos tokens do site, nos temas claro e escuro.
- Os textos curtos da página, sem travessão e sem afirmar nada além dos dados do anúncio.
