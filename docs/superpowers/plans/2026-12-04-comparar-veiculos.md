# Comparar veículos: plano de implementação

> **Para quem executa:** use superpowers:executing-plans (ou superpowers:subagent-driven-development) tarefa por tarefa. Os passos usam caixas (`- [ ]`).

**Objetivo:** página `/comparar` em que a pessoa escolhe até 3 carros do estoque, vê os dados do anúncio lado a lado e fala com o consultor pelo WhatsApp levando a referência dos carros.

**Arquitetura:**
- A página é um componente de servidor guiado pelo link (`?carros=slug1,slug2,slug3`).
- Toda a regra fica numa biblioteca pura e testada (`src/lib/comparar-veiculos.ts`): leitura do link, linhas da tabela, fatos de destaque, opções da busca e mensagens do WhatsApp.
- Um componente de cliente desenha a tela e troca o link a cada escolha (`router.replace`). O servidor monta a página de novo com a ficha dos carros escolhidos.

**Tecnologia:** Next 16 (app router, `searchParams` como Promise), React 19, Tailwind v4 com os tokens do site e Vitest (ambiente `node`, componentes testados com `renderToStaticMarkup`).

**Desenho:** `docs/superpowers/specs/2026-12-04-comparar-veiculos-design.md`

## Restrições globais

- Até 3 carros: `MAX_CARROS = 3`.
- **Textos:** em pt-BR, sem "—" e sem " – " na tela e nas mensagens. "0–100", com o traço entre números e sem espaço, pode.
- **Dado ausente:** aparece como "não informado", nunca como traço. Preço 0 conta como ausente; nunca aparece "R$ 0,00".
- **WhatsApp:**
  - o link sai de `getWhatsAppUrl(mensagem)` (`@/lib/constants`) e a mensagem começa com "Olá!";
  - nenhum código visível na mensagem: o ouvinte global põe o código invisível;
  - `data-vehicle-id` e `data-vehicle-slug` só nos botões "Escolher este".
- **Analytics:** nenhum evento de lead no clique. Só o evento `comparar_veiculos` do GA4, com 2 ou mais carros.
- **Campos:** fonte de 16 px no celular (`text-base`), por causa do teste `campos-no-celular`.
- **Busca:** `/comparar` fica com `robots: { index: false, follow: true }`, canonical `/comparar` e fora dos sitemaps.
- **Repositório público:** os testes usam carros e ids de ficção, sem placa, telefone ou nome de cliente.
- **Commits:** nenhum até o "pode" dela. Por isso este plano não tem passos de commit.
- **Comandos:** git, npm e npx rodam como a dona do repositório, e arquivo criado por outro usuário volta para ela antes do commit.
- **Visual:**
  - tokens do site: `bg-background`, `bg-background-card`, `bg-background-soft`, `text-foreground`, `text-foreground-secondary`, `border-border`, `bg-primary`/`hover:bg-primary-hover`;
  - temas claro e escuro;
  - largura como a de `/veiculos`: `w-full lg:w-[82%] mx-auto px-4 sm:px-6 lg:px-8`.

## Foco da revisão

1. **Link compartilhado com carro já vendido:** o carro não aparece. A coluna dele fica vazia e aparece o aviso "Um carro deste link já não está no estoque." Vale mesmo que a busca por slug devolva um carro de snapshot antigo. Teste em `montarComparacao` (Tarefa 1).
2. **Torque e 0–100 em unidades diferentes ou sem unidade** ("81,6 kgfm" × "700 Nm"; "750"): o destaque compara em Nm e ignora o valor sem unidade. Nunca marca errado. Teste na Tarefa 1.
3. **Lixo em `?carros=`** (repetidos, mais de 3, maiúsculas, `../`, `<script>`): sai limpo. Teste na Tarefa 1.
4. **Dois carros do mesmo modelo no estoque** (duas Cayenne): a opção da busca e a mensagem distinguem os dois, pela versão, pelo ano, pelo preço e pelo link da ficha. Teste na Tarefa 1.
5. **Preço 0:** "não informado" na tabela, sem "menor preço" e sem preço na mensagem. Teste na Tarefa 1.

---

### Task 1: Regras da comparação

**Arquivos:**
- Criar: `src/lib/comparar-veiculos.ts`
- Teste: `src/lib/__tests__/comparar-veiculos.test.ts`

**Interfaces:**
- Consome:
  - `Vehicle` (`@/types`);
  - `FichaDoAnuncio` e `potenciaEmCv` (`@/lib/ficha-do-anuncio`);
  - `formatPrice` e `formatMileage` (`@/lib/utils`);
  - `SITE_URL` (`@/lib/constants`).
- Produz:
  - `MAX_CARROS = 3`
  - `type CarroComparavel = Pick<Vehicle, 'id'|'slug'|'brand'|'model'|'version'|'year_manufacture'|'year_model'|'price'|'mileage'|'fuel_type'|'transmission'|'engine'|'horsepower'|'torque'|'acceleration'|'top_speed'|'doors'|'color'|'body_type'|'photos'> & { ficha?: FichaDoAnuncio | null }`
  - `lerCarrosDoLink(valor: string | string[] | undefined): string[]`
  - `linkDaComparacao(slugs: string[]): string`, que devolve `'/comparar'` ou `'/comparar?carros=a,b'`
  - `nomeDoCarro(c: CarroComparavel): string`, no formato "Marca Modelo Versão"
  - `anoDoCarro(c: CarroComparavel): string`, no formato "2023/2024"
  - `interface LinhaDaComparacao { chave: string; rotulo: string; valores: (string | null)[]; destaques: (string | null)[] }`
  - `linhasDaComparacao(carros: CarroComparavel[]): LinhaDaComparacao[]`
  - `interface OpcaoDoEstoque { slug: string; nome: string; detalhe: string; busca: string }`
  - `opcaoDoEstoque(c: CarroComparavel): OpcaoDoEstoque`
  - `filtrarOpcoes(opcoes: OpcaoDoEstoque[], termo: string, excluir?: string[]): OpcaoDoEstoque[]`
  - `mensagemDoEscolhido(escolhido: CarroComparavel, outros: CarroComparavel[]): string`
  - `mensagemDosCarros(carros: CarroComparavel[]): string`
  - `interface CarroNaTela { id: string; slug: string; nome: string; ano: string; foto: string | null; mensagem: string }`
  - `interface Comparacao { opcoes: OpcaoDoEstoque[]; carros: CarroNaTela[]; linhas: LinhaDaComparacao[]; mensagemDosCarros: string | null; foraDoEstoque: number }`
  - `montarComparacao(estoque: CarroComparavel[], slugs: string[], detalhes: (CarroComparavel | null)[]): Comparacao`

- [ ] **Passo 1: escrever os testes que falham.** Fixture: três carros de ficção completos (ids `900001`, `900002`, `900003`) e um quarto com o mesmo modelo do primeiro e outra versão. Asserções:
  - **`lerCarrosDoLink`:**
    - `'a-2024-1,b-2023-2'` → `['a-2024-1','b-2023-2']`;
    - `'x-1,x-1,y-2,z-3,w-4'` → `['x-1','y-2','z-3']`;
    - `'abc,../etc-1,<script>-2,carro-ok-2024-5'` → `['carro-ok-2024-5']`;
    - `['a-1','b-2']` → `['a-1','b-2']`;
    - `'Porsche-911-2024-1'` → `['porsche-911-2024-1']`;
    - `undefined` e `''` → `[]`.
  - **`linkDaComparacao`:** `[]` → `'/comparar'`; `['a-1','b-2']` → `'/comparar?carros=a-1,b-2'`.
  - **`linhasDaComparacao`, com os três carros:**
    - a ordem das chaves é `preco, ano, km, combustivel, cambio, motor, potencia, torque, aceleracao, velocidade, tracao, portas, cor, interior, carroceria`, sem as linhas em que nenhum carro tem valor;
    - preço formatado por `formatPrice`, com `'menor preço'` só no mais barato;
    - ano `'2023/2024'`, com `'mais novo'` em todos os empatados no maior `year_model`;
    - km `'0 km'` quando `mileage` é 0, com `'menor km'`;
    - potência: `ficha.potencia` vence `horsepower`, com `'mais potente'` pelo maior entre `potenciaEmCv(ficha) ?? horsepower`;
    - torque: `'700 Nm'` × `'81,6 kgfm'` dá `'maior torque'` ao de kgfm (vale cerca de 800 Nm), e `'750'` sem unidade fica sem destaque;
    - 0–100: `'2,9 s'` × `'3,5 s'` dá `'mais rápido no 0–100'` ao de 2,9;
    - valor ausente vira `null`;
    - portas iguais nos três: sem destaque.
  - **`linhasDaComparacao`, com um carro só:** todos os destaques são `null`.
  - **Preço 0:** valor `null` e nenhum `'menor preço'` para esse carro.
  - **`filtrarOpcoes`:**
    - `'porsche 911'` acha "Porsche 911 Carrera GTS" e não acha "Porsche Cayenne";
    - `'mercedes benz'` acha "Mercedes-Benz GLA 200";
    - `excluir` tira os slugs;
    - termo vazio devolve todas as opções, menos as excluídas.
  - **`opcaoDoEstoque`:** dois carros do mesmo modelo dão `detalhe` diferente, no formato `'2023/2024 · R$ …'`.
  - **`mensagemDoEscolhido`:**
    - começa com `'Olá!'`;
    - traz nome, ano e preço do escolhido e `${SITE_URL}/veiculo/${slug}`;
    - traz `'Também comparei com:'` e os nomes dos outros;
    - sem outros, não traz `'Também comparei com:'`.
  - **`mensagemDosCarros`:**
    - começa com `'Olá!'`;
    - tem uma linha por carro, com preço;
    - termina com `` `Comparação: ${SITE_URL}/comparar?carros=a,b,c` ``.
  - **Toda mensagem:** sem `'—'`, sem `' – '`, sem `'[ref'` e sem `'R$ 0'`.
  - **`montarComparacao`:**
    - slug fora do `estoque` sai de `carros` e conta em `foraDoEstoque`, mesmo que `detalhes` traga o carro;
    - detalhe `null` de carro do estoque usa o item da lista;
    - `opcoes` vem do estoque inteiro;
    - `mensagemDosCarros` é `null` com menos de 2 carros;
    - cada `CarroNaTela.mensagem` é `mensagemDoEscolhido(carro, outros)`.

- [ ] **Passo 2: rodar e ver falhar.** Rodar `npx vitest run src/lib/__tests__/comparar-veiculos.test.ts`. O esperado é falhar com "Failed to resolve import ../comparar-veiculos".

- [ ] **Passo 3: implementar `src/lib/comparar-veiculos.ts`.**
  - **Slug válido:** `/^[a-z0-9]+(?:-[a-z0-9]+)*-\d+$/`, depois de `toLowerCase()` e `trim()`.
  - **Números do texto da ficha:** primeiro número com vírgula decimal (`'2,9 s'` → 2.9). Torque: kgfm × 9,80665 → Nm; Nm direto; sem unidade → `null`.
  - **Destaques:**
    - só com 2 ou mais números;
    - marcam todos os iguais ao extremo;
    - não marcam nada se todos forem iguais;
    - sentido: menor no preço, no km e no 0–100; maior no ano, na potência, no torque e na velocidade.
  - **Valores da linha:**
    - `motor`: `ficha.motor ?? engine`;
    - `cambio`: `ficha.cambio ?? transmission`;
    - `cor`: `ficha.cor ?? color`;
    - `velocidade`: `ficha.velocidade_maxima ?? (top_speed ? `${top_speed} km/h` : null)`;
    - `aceleracao`: `ficha.aceleracao_0_100 ?? (acceleration ? `${acceleration} s` : null)`;
    - `torque`: `ficha.torque ?? (torque ? `${torque} Nm` : null)`;
    - `portas`: `doors ? String(doors) : null`;
    - texto vazio vira `null`.
  - **Rótulos da tabela:**
    - Preço, Ano, Quilometragem, Combustível, Câmbio, Motor, Potência;
    - Torque, 0–100 km/h, Velocidade máxima, Tração, Portas, Cor, Interior, Carroceria.
  - **Busca:** `busca` = nome e detalhe em minúsculas, sem acento (`normalize('NFD')`), com hífen virando espaço. O filtro exige que todas as palavras do termo estejam presentes.
  - **Texto exato das mensagens:**

```
Olá! Comparei carros no site da Attra e escolhi este:

{nome} {ano}, {preço}
{SITE_URL}/veiculo/{slug}

Também comparei com:
• {nome} {ano}
• {nome} {ano}

Podem me enviar mais detalhes?
```

```
Olá! Comparei estes carros no site da Attra e quero falar sobre eles:

• {nome} {ano}, {preço}
• {nome} {ano}, {preço}

Comparação: {SITE_URL}/comparar?carros={slugs}
```

- [ ] **Passo 4: rodar e ver passar.** Rodar `npx vitest run src/lib/__tests__/comparar-veiculos.test.ts`. O esperado é PASS em todos.

### Task 2: Página, tela e busca

**Arquivos:**
- Criar:
  - `src/app/(main)/comparar/page.tsx`
  - `src/components/comparar/comparador-de-veiculos.tsx`
  - `src/components/comparar/busca-de-veiculo.tsx`
- Modificar: `src/lib/analytics-tracking.ts` (função nova no fim)
- Teste: `src/components/comparar/__tests__/comparador-de-veiculos.test.tsx`

**Interfaces:**
- Consome, da Tarefa 1: `Comparacao`, `CarroNaTela`, `OpcaoDoEstoque`, `LinhaDaComparacao`, `filtrarOpcoes`, `linkDaComparacao`, `lerCarrosDoLink`, `montarComparacao` e `MAX_CARROS`. Do site: `getVehicles` e `getVehicleBySlug` (`@/lib/autoconf-api`), `metadadosDaPagina` (`@/lib/seo/page-metadata`), `getWhatsAppUrl` e `Breadcrumb`.
- Produz:
  - `ComparadorDeVeiculos(props: Comparacao)`, componente de cliente;
  - `BuscaDeVeiculo(props: { rotulo: string; opcoes: OpcaoDoEstoque[]; excluir: string[]; valorAtual: string; onEscolher: (slug: string) => void })`;
  - `trackComparacao(quantidade: number): void`, que chama `window.gtag?.('event', 'comparar_veiculos', { quantidade, page_path })`.

- [ ] **Passo 1: escrever os testes que falham** com `renderToStaticMarkup`.
  - **Mocks:** `next/navigation` (`useRouter` → `{ replace: vi.fn() }`) e `next/image` (→ `<img>`).
  - **Fixture:** `montarComparacao` com carros de ficção.
  - **Com 2 carros:**
    - dois links "Escolher este" com `href` começando por `https://wa.me/`;
    - `data-vehicle-id` aparece exatamente 2 vezes no HTML;
    - existe o link "Quero falar desses carros", com `href` do wa.me;
    - os fatos aparecem (ex.: "menor preço");
    - "não informado" aparece no valor ausente de um carro presente.
  - **Com 1 carro:** não aparece "Quero falar desses carros".
  - **Aviso de carro fora do estoque:**
    - `foraDoEstoque: 1` → "Um carro deste link já não está no estoque.";
    - `foraDoEstoque: 2` → "2 carros deste link já não estão no estoque.".
  - **Coluna vazia:** mostra "Escolha um carro para comparar" e o campo com `role="combobox"`, `aria-expanded="false"` e a classe `text-base`.
  - **Qualquer caso:** o HTML não tem "—" nem " – ".

- [ ] **Passo 2: rodar e ver falhar.** Rodar `npx vitest run src/components/comparar`. O esperado é FAIL com o import não resolvido.

- [ ] **Passo 3: implementar.**
  - **`page.tsx`:**
    - recebe `searchParams: Promise<{ carros?: string | string[] }>`;
    - lê os slugs com `lerCarrosDoLink`;
    - em `Promise.all`, busca `getVehicles({ tipo: 'carros', registros_por_pagina: 100 })` e `getVehicleBySlug` de cada slug;
    - passa `montarComparacao(...)` para `ComparadorDeVeiculos`;
    - metadados: `{ ...metadadosDaPagina('/comparar', { titulo: 'Comparar veículos', descricao: 'Compare até 3 carros do estoque da Attra lado a lado: preço, ano, quilometragem, motor e potência, com os dados de cada anúncio.' }), robots: { index: false, follow: true } }`;
    - topo como o de `/veiculos` (`pt-28`), com Breadcrumb Veículos › Comparar, o h1 "Comparar veículos" e o subtítulo "Escolha até 3 carros do estoque e veja os dados do anúncio lado a lado."
  - **`busca-de-veiculo.tsx`:**
    - segue o padrão do `sort-dropdown.tsx`: `useId`, setas, Enter, Escape e fechar ao clicar fora;
    - combobox de texto (`role="combobox"`, `aria-controls`, `aria-activedescendant`), placeholder "Buscar no estoque" e lista `role="listbox"` absoluta, com no máximo 8 itens visíveis e rolagem;
    - cada opção mostra `nome` e, embaixo, `detalhe`;
    - com carro escolhido, o campo mostra `valorAtual` até ganhar foco.
  - **`comparador-de-veiculos.tsx`:**
    - **Seletores:** 3 seletores "Carro 1", "Carro 2" e "Carro 3". No celular ficam um embaixo do outro. A partir de `lg`, ficam numa grade `lg:grid-cols-[12rem_repeat(3,minmax(0,1fr))]`, com a 1ª célula vazia, alinhada à tabela.
    - **Escolha:** troca o slug da posição ou acrescenta ao fim. Usa `startTransition(() => router.replace(linkDaComparacao(novos), { scroll: false }))`. Enquanto troca, a tabela fica com `opacity-60` e `aria-busy`.
    - **"Tirar":** botão com `aria-label="Tirar {nome} da comparação"`.
    - **Tabela:** `<table>` dentro de `overflow-x-auto`, com a 1ª coluna `sticky left-0` (fundo do tema), de `7rem` no celular e `12rem` no `lg`. As colunas dos carros têm `min-w-[10rem]`: assim, num celular de 390 px, cabem duas por vez.
      - `thead`, em cada coluna: foto 4:3 (`object-cover`), nome com link para `/veiculo/{slug}`, ano, e o botão vermelho "Escolher este" (`getWhatsAppUrl(carro.mensagem)`, `target="_blank"`, `rel="noopener noreferrer"`, `data-vehicle-id`, `data-vehicle-slug`, ícone `MessageCircle`);
      - coluna vazia: caixa tracejada com "Escolha um carro para comparar";
      - `tbody`: `<th scope="row">` com o rótulo; valor, ou "não informado" em `text-foreground-secondary`; o fato em texto pequeno embaixo do valor.
    - **Abaixo da tabela:**
      - a nota "Os dados vêm do anúncio de cada carro." (quem visita não sabe o que é AutoConf);
      - com 2 ou mais carros, o botão "Quero falar desses carros" (`getWhatsAppUrl(mensagemDosCarros)`), contornado e fora de qualquer elemento com `data-vehicle-id`.
    - **Aviso de fora do estoque:** em cima da tabela, quando `foraDoEstoque > 0`.
    - **Analytics:** `useEffect` chama `trackComparacao(n)` quando a lista de slugs muda e há 2 ou mais carros.

- [ ] **Passo 4: rodar e ver passar.**
  - Rodar `npx vitest run src/components/comparar src/lib/__tests__/campos-no-celular.test.ts src/lib/__tests__/clique-nao-e-lead.test.ts`. O esperado é PASS.
  - Rodar `npx eslint` nos arquivos novos. O esperado é sair sem erro.

### Task 3: Por onde se chega

**Arquivos:**
- Modificar:
  - `src/components/vehicles/vehicle-contact.tsx` (as duas variantes)
  - `src/app/(main)/veiculos/page.tsx` (linha da contagem, perto do `SortDropdown`)
  - `src/components/layout/footer.tsx` (`quickLinks`)
- Teste: `src/components/vehicles/__tests__/vehicle-contact-comparar.test.tsx`

**Interfaces:**
- Consome: `linkDaComparacao` (Tarefa 1).

- [ ] **Passo 1: escrever o teste que falha** com `renderToStaticMarkup(<VehicleContact vehicle={…} />)` e com a variante `compact`:
  - carro disponível: tem o link "Comparar com outro carro" com `href="/comparar?carros={slug}"`;
  - carro com `status: 'sold'`: não tem o link.

- [ ] **Passo 2: rodar e ver falhar.** Rodar `npx vitest run src/components/vehicles/__tests__/vehicle-contact-comparar.test.tsx`. O esperado é FAIL, porque o link não existe.

- [ ] **Passo 3: implementar.**
  - **Contato da ficha:** link `next/link` "Comparar com outro carro", com `href={linkDaComparacao([vehicle.slug])}` e classe `block text-center text-sm text-foreground-secondary hover:text-foreground hover:underline underline-offset-4`. Fica depois dos botões, nas duas variantes, só quando `!isSold`.
  - **`/veiculos`:** depois de "estoque conferido em …", entra `<span className="text-sm"> · </span>` seguido de `<Link href="/comparar" className="text-sm font-medium text-foreground hover:underline underline-offset-4">Comparar carros</Link>`.
  - **Rodapé:** `{ name: 'Comparar veículos', href: '/comparar' }` logo depois de `'Veículos'`.

- [ ] **Passo 4: rodar e ver passar.** Rodar `npx vitest run src/components/vehicles`. O esperado é PASS.

### Task 4: Conferência final

- [ ] **Passo 1: suíte inteira.** Rodar `npx vitest run`. O esperado é tudo passar, com 1.499 testes mais os novos.
- [ ] **Passo 2: lint e tipos.**
  - `npx eslint` nos arquivos mexidos deve sair sem erro.
  - `npx tsc --noEmit` deve dar a mesma lista de 21 erros do master. Para conferir, comparar com o tsc de `.worktrees/melhorias-nov27`.
- [ ] **Passo 3: servidor local** (porta livre, por `localhost`, com o snapshot do `attra_local`).
  - `curl -s localhost:PORTA/comparar` deve responder 200 com `<meta name="robots" content="noindex, follow">`.
  - `curl -s localhost:PORTA/sitemap-pages.xml | grep -c comparar` deve dar `0`.
  - `/comparar?carros=a,b` com dois slugs do snapshot deve mostrar a tabela, os dois "Escolher este" com `wa.me` e o "Quero falar desses carros".
  - Um slug inventado (`carro-inexistente-2024-1`) deve fazer aparecer o aviso.
- [ ] **Passo 4: Chrome sem janela.** Fazer prints de `/comparar` com 3 carros no computador (1440) e no celular (390), nos temas claro e escuro.
  - Conferir as duas colunas visíveis no celular com o rótulo fixo, a busca abrindo, filtrando e escolhendo, e a troca do link.
  - Guardar os prints numa pasta da dona, fora da área temporária.

---

## Entrada do estoque (04/12, depois da avaliação de UX)

Ela aprovou a recomendação da avaliação de UX, com "Sim, pode fazer e já segue com PR e deploy". O desenho está em "Entrada do estoque" no documento de desenho. A partir daqui há commits, porque ela deu o "pode".

**Foco da revisão desta parte:**
1. **Armazenamento barrado** (aba anônima do Safari, dados do site bloqueados): a caixa continua funcionando enquanto a página está aberta e nada quebra. Teste do armazenamento (Tarefa 5).
2. **Lixo no sessionStorage** (JSON quebrado, `javascript:` na foto, mais de 3, repetidos, slug fora do formato): sai limpo na leitura. Teste de `lerGuardados` (Tarefa 5).
3. **4º carro:** a caixa não marca, o aviso aparece e nenhum carro é trocado. Testes de `alternarGuardado` e do painel (Tarefa 5).
4. **Ida e volta:**
   - a escolha passa por páginas e filtros;
   - tirar um carro em `/comparar` também o tira da barra;
   - abrir `/comparar` vazio não apaga a escolha.
   Teste de `escolhaParaGuardar` (Tarefa 5) e conferência no Chrome (Tarefa 6).
5. **A barra não cobre o que importa:**
   - no celular fica acima da barra de abas;
   - no computador fica longe do círculo do WhatsApp;
   - o fim do rodapé e o foco do teclado não ficam atrás dela.
   Conferência no Chrome (Tarefa 6).

### Task 5: Caixa "Comparar" no card e barra de comparação

**Arquivos:**
- Criar:
  - `src/lib/comparacao-guardada.ts`
  - `src/hooks/use-comparacao-guardada.ts`
  - `src/components/comparar/marcar-para-comparar.tsx`
  - `src/components/comparar/barra-de-comparacao.tsx`
- Modificar:
  - `src/components/vehicles/cinematic-vehicle-card.tsx` (prop `comparavel`, só no layout vertical)
  - `src/app/(main)/veiculos/page.tsx` (tira o link da contagem; `comparavel` nas duas grades; `<BarraDeComparacao />`)
  - `src/app/(main)/comparar/page.tsx` e `src/components/comparar/comparador-de-veiculos.tsx` (gravam a escolha)
  - `src/components/layout/footer.tsx` (classe `rodape-do-site`)
  - `src/styles/motion.css` (regras de `html[data-barra-comparar]`)
- Testes:
  - `src/lib/__tests__/comparacao-guardada.test.ts`
  - `src/hooks/__tests__/use-comparacao-guardada.test.ts`
  - `src/components/comparar/__tests__/estoque-comparar.test.tsx`

**Interfaces:**
- Consome:
  - `MAX_CARROS`, `linkDaComparacao` e o formato do slug (Tarefa 1, exportado como `ehSlugDeCarro(s: string): boolean`);
  - `tituloDoVeiculo` (`@/lib/identidade-do-veiculo`).
- Produz:
  - `CHAVE_DA_COMPARACAO = 'attra:comparar'`
  - `interface CarroGuardado { id: string; slug: string; nome: string; foto: string | null }`
  - `carroGuardado(v: Pick<Vehicle,'id'|'slug'|'brand'|'model'|'version'|'year_manufacture'|'year_model'|'color'|'photos'>): CarroGuardado`. O nome é o título do carro mais a cor.
  - `lerGuardados(texto: string | null | undefined): CarroGuardado[]`
  - `alternarGuardado(lista: CarroGuardado[], carro: CarroGuardado): { lista: CarroGuardado[]; cheia: boolean }`
  - `semGuardado(lista: CarroGuardado[], id: string): CarroGuardado[]`
  - `escolhaParaGuardar(guardados: CarroGuardado[], jaGravou: boolean): CarroGuardado[] | null`
  - Do hook, que é de cliente:
    - `useComparacaoGuardada(): CarroGuardado[]`
    - `useAvisoDeLimite(): boolean`
    - `lerComparacaoGuardada(): CarroGuardado[]`
    - `guardarComparacao(lista: CarroGuardado[]): void`
    - `avisarLimite(): void`
    - `inscreverNaComparacao(f: () => void): () => void`
  - `MarcarParaComparar({ carro }: { carro: CarroGuardado })`
  - `BarraDeComparacao()` e o painel de apresentação `PainelDaComparacao({ carros, aviso, onTirar })`

- [ ] **Passo 1: escrever os testes que falham.**
  - **`comparacao-guardada`:**
    - `carroGuardado`: o nome é `tituloDoVeiculo` mais a cor; a foto é a 1ª ou null.
    - `lerGuardados`:
      - null, `''`, JSON quebrado ou objeto devolvem `[]`;
      - item sem slug no formato, com id não numérico ou sem nome sai;
      - foto `javascript:…` vira null; `https://…` e `/placeholder.jpg` ficam;
      - repetido pelo id sai, e ficam no máximo 3.
    - `alternarGuardado`:
      - acrescenta o carro que falta e tira o que já está;
      - com 3 e um carro novo devolve `cheia: true` e a lista igual;
      - com 3 e um carro que já está, tira.
    - `escolhaParaGuardar(lista vazia, false)` devolve null. Com carros, ou depois de já ter gravado, devolve a lista.
  - **Armazenamento** (`window` simulado com `vi.stubGlobal`):
    - `guardarComparacao` grava JSON em `attra:comparar` e avisa quem se inscreveu;
    - `avisarLimite` liga o aviso e `guardarComparacao` desliga;
    - com o `sessionStorage` lançando erro, a escolha fica na memória.
  - **Tela** (`renderToStaticMarkup`):
    - O card com `comparavel` tem a caixa (`type="checkbox"`), o texto "Comparar" e o nome do carro só para leitor de tela, fora de qualquer `<a>`. Sem `comparavel`, não tem caixa.
    - O painel com 1 carro tem "Escolha mais um carro para comparar.", 2 vagas vazias e nenhum link para `/comparar`.
    - Com 2 carros tem "2 de 3 carros" e o link `href="/comparar?carros=a,b"` com "Comparar" e " 2 carros". Com 3, " 3 carros".
    - Com `aviso` aparece "Já há 3 carros. Tire um para incluir este."
    - Cada miniatura é um botão "Tirar {nome} da comparação".
    - O painel é `role="region"` com `aria-label="Comparação"` e não usa `bg-primary`.
    - O `page.tsx` do estoque não tem mais "Comparar carros" e tem `<BarraDeComparacao` e `comparavel`.

- [ ] **Passo 2: rodar e ver falhar.** Rodar `npx vitest run src/lib/__tests__/comparacao-guardada.test.ts src/hooks/__tests__/use-comparacao-guardada.test.ts src/components/comparar/__tests__/estoque-comparar.test.tsx`. O esperado é FAIL, porque os módulos não existem.

- [ ] **Passo 3: implementar** conforme "Entrada do estoque" no desenho:
  - **Hook:** usa `useSyncExternalStore` com instantâneo guardado pelo texto lido (mesma referência enquanto não muda) e `[]` fixo no servidor.
  - **Caixa:** é controlada; no 4º carro chama `avisarLimite()` e não grava. O alvo de 44 px vem de `min-h-11 -my-3`, e a cor fica em `accent-foreground`.
  - **Barra:** portal no `<body>`, como `barra-preco-ficha.tsx`.
    - Enquanto existe, liga `data-barra-comparar` no `<html>`. O CSS dá `scroll-padding-bottom` e folga embaixo no `.rodape-do-site`.
    - Posição no celular: `bottom-[calc(4.5rem+env(safe-area-inset-bottom))]`.
    - Posição no computador: `lg:bottom-6`, centralizada, com `lg:w-[min(640px,calc(100vw-2rem))]`.
  - **`/comparar`:** a página passa `guardados={escolha.escolhidos.map(carroGuardado)}`. A tela grava `escolhaParaGuardar(guardados, gravou.current)` quando a lista de slugs muda, e o ref só vira true depois da 1ª gravação, o que protege do duplo efeito do modo estrito.

- [ ] **Passo 4: rodar e ver passar.**
  - Os três arquivos de teste do passo 2 devem dar PASS.
  - `npx vitest run src/components src/lib/__tests__/comparar-veiculos.test.ts` também deve dar PASS.
  - `npx eslint` nos arquivos mexidos deve sair sem erro novo.

- [ ] **Passo 5: commit** `feat(comparar): caixa "Comparar" no estoque e barra de comparação`.

### Task 6: Conferência da entrada do estoque

- [ ] **Passo 1: suíte, lint e tipos.**
  - `npx vitest run`: tudo passa.
  - `npx tsc --noEmit`: os mesmos 21 erros do master.
- [ ] **Passo 2: Chrome sem janela**, no servidor local por `localhost`, com movimento reduzido:
  - marcar 1, 2 e 3 carros e ver a barra mudar; o 4º não marca e o aviso aparece;
  - o ✕ tira o carro e desmarca a caixa do card;
  - a escolha continua na página 2;
  - "Comparar N carros" abre `/comparar` com os carros; tirar um lá e voltar faz a barra mostrar os que ficaram;
  - abrir `/comparar` vazio e voltar não muda a barra;
  - no celular (390), a barra fica acima da barra de abas e a caixa tem alvo de 44 px de altura;
  - sem erro no console.
- [ ] **Passo 3: prints** no computador e no celular, nos temas claro e escuro, salvos na pasta de prévias da dona.

### Depois da revisão final (04/12)

A revisão independente da parte do estoque não achou nada crítico. Os três problemas importantes foram corrigidos, cada um com um teste que falhou antes:

1. **Celular de 360 a 389 px:** a barra quebrava em duas linhas. Agora as miniaturas são de 44 × 33 abaixo de 390 px, e com 1 carro o bloco do texto usa `min-w-0 flex-1 text-right`.
2. **Folga do rodapé e da rolagem:** era fixa, e a barra com o aviso cobria a linha do CNPJ. Agora segue a altura medida por `ResizeObserver` (`--altura-barra-comparar`, em motion.css).
3. **Volta de /comparar:** a assinatura mudou para `escolhaParaGuardar({ mostrados, pedidos, naBarra, pedidoDaTela }): CarroGuardado[] | null`. A tela grava só o que a pessoa faz nela (`pedidoDaTela`, ligado em `irPara`) ou a chegada pela barra (`pedidos` igual aos slugs da barra). A página passa `mostrados` e `pedidos`.

O roteiro do Chrome ganhou 11 conferências, que passaram (34/34):
- barra numa linha a 360, 375 e 414 px;
- fim do rodapé com o aviso, no computador e no celular;
- varredura de Tab a 375 px com o aviso;
- ida e volta pela ficha e pelo rodapé.
