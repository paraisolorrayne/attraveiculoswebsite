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
- **Entrada do estoque, 04/12:**
  - Sobre o link "Comparar carros" na linha da contagem, ela disse: "não sei se ficou em um bom local, chame um especialista de UX e UI".
  - A avaliação reprovou o local: o link é lido como dado, some antes da dúvida e abre a comparação vazia. No celular, o alvo de toque tinha 18 px.
  - Ela aprovou a recomendação ("Sim, pode fazer"): uma caixa "Comparar" em cada card do estoque e uma barra de comparação (ver "Entrada do estoque" abaixo).

## Metas, não metas e anti-metas

- **Meta:** decidir entre carros do estoque com os dados do anúncio, sem sair da página, e chegar ao consultor com o contexto da comparação.
- **Não metas:**
  - comparar modelos fora do estoque;
  - comparar opcionais item a item;
  - caixa "Comparar" nos cards fora de `/veiculos` (relacionados, blog, ficha vendida).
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
3. Bandeja de comparação nos cards do estoque. Em 03/12 ficou para depois, por ter escopo maior. Em 04/12 voltou como a entrada do estoque, depois da avaliação de UX (ver "Entrada do estoque").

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
  - na página do estoque, a caixa "Comparar" em cada card e a barra de comparação (seção abaixo);
  - no rodapé, um link.
- **Medição:**
  - um evento de analytics quando 2 ou mais carros estão na tela;
  - os cliques no WhatsApp já são medidos pelo ouvinte global, com a mensagem e o carro.

## Entrada do estoque (04/12)

Recomendação da avaliação de UX, aprovada por ela. A maquete está em `estoque-proposta-*.png`, na pasta de prévias.

- **Linha da contagem:** volta a ser só "68 veículos · estoque conferido em …", sem o link.
- **Card** (só em `/veiculos`, pela prop `comparavel`):
  - caixa nativa "Comparar" na ponta direita da linha "2026 · 0 km · Híbrido", fora do link do card;
  - cinza, 14 px, sem fundo, longe do preço e do "Falar com consultor", que segue como o único vermelho;
  - alvo de toque de 44 px feito com respiro, sem crescer a linha;
  - nome para leitor de tela: "Comparar" mais o nome do carro.
- **Barra:** aparece a partir do 1º carro marcado.
  - No computador: flutuante, centralizada no pé da tela, com até 640 px, longe do círculo do WhatsApp.
  - No celular: 8 px acima da barra de abas.
  - **1 carro:** miniatura, duas vagas tracejadas e "Escolha mais um carro para comparar."
  - **2 ou 3 carros:** "2 de 3 carros" (no computador) e o botão de contorno escuro "Comparar 2 carros" (ou 3). Abaixo de 360 px, o botão diz só "Comparar". O botão abre `/comparar` já com os carros (`linkDaComparacao`).
  - **4º carro:** a caixa não marca e a barra diz "Já há 3 carros. Tire um para incluir este." Nenhum carro é trocado sozinho.
  - **Tirar:** cada miniatura tira o carro, com o nome "Tirar … da comparação" para leitor de tela.
  - Nunca vermelha: a ação de venda continua sendo o WhatsApp.
- **Guardar a escolha:**
  - Fica no sessionStorage (`attra:comparar`) e vale entre páginas e filtros. As duas Range Rover Sport do mesmo preço caem em páginas diferentes.
  - Se o navegador barra o armazenamento, a escolha vale enquanto a página está aberta.
  - O que vem do armazenamento é limpo na leitura: slug no formato do site, id numérico, no máximo 3, sem repetidos e foto só https ou caminho do site.
- **Volta de /comparar:**
  - A tela da comparação grava a escolha em dois casos:
    - quando a pessoa escolhe ou tira um carro nela (tirar lá também tira da barra);
    - quando ela chega pela própria barra, e aí sai da barra o carro que já foi vendido.
  - Chegar por outra entrada não mexe na escolha do estoque: o "Comparar com outro carro" da ficha, o link do rodapé (`/comparar` vazio) ou um link recebido.
  - Essa regra foi decidida na revisão final de 04/12. Antes, a ficha trocava os 3 carros marcados por 1, e o rodapé, a partir de `/comparar`, apagava a barra.
- **Medidas que a revisão final ajustou:**
  - abaixo de 390 px, as miniaturas encolhem para 44 × 33 e a barra cabe numa linha com "Comparar 2 carros";
  - com 1 carro, o texto quebra dentro da linha;
  - a folga do rodapé e da rolagem segue a altura medida da barra (`--altura-barra-comparar`), que cresce com o aviso.
- **Acessibilidade:**
  - a barra é uma região ("Comparação") com contagem e aviso anunciados (`aria-live`);
  - `scroll-padding-bottom` enquanto a barra existe, para o foco não sumir atrás dela;
  - sem animação de entrada com movimento reduzido.

## Fica com quem constrói

- O visual, nos tokens do site, nos temas claro e escuro.
- Os textos curtos da página, sem travessão e sem afirmar nada além dos dados do anúncio.
