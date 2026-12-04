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
