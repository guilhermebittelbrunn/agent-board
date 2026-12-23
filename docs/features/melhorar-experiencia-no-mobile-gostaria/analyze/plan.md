# Plano: melhorar a experiência no celular

- Spec de origem: `specs/features/melhorar-experiencia-no-mobile-gostaria.md` (aprovada no board; problema, corte de MVP, "Fora do corte" e as quatro decisões da spec não foram rediscutidos aqui).
- Modo: board, dentro de um ciclo. Nenhuma pergunta foi feita; as decisões estão na seção 11.
- Escopo: só front. `apps/app` e uma prop opcional no `Table` de `packages/design-system`. SDK, API, `@repo/kanban-contract`, Firestore e env não mudam.

## 1. Contexto e objetivo

O gate G3 do roadmap é acompanhar uma feature com o notebook fechado, ou seja, pelo celular. Abaixo de `md` (768 px) o board tem três atritos que a spec descreve e que o código confirma:

- O menu do celular abre uma folha de 3/4 da tela (`packages/design-system/components/ui/sheet.tsx:68`) com as seções em texto e runners, notificações, configurações, tema e perfil numa linha só (`apps/app/shared/components/ui/MobileNavMenu.tsx:72-75`, `flex items-center gap-1`).
- As tabelas de etapas e de membros têm seis colunas e o `Table` só faz `overflow-x-auto` (`packages/design-system/components/ui/table.tsx:188`); a coluna de ações dos membros fica fora da tela.
- No kanban, a altura do contêiner (`BoardColumns.tsx:353`), a altura da coluna (`BoardColumn.tsx:18`) e o `overflow-y-auto` do corpo (`BoardColumn.tsx:207`) só valem em `md`. No celular a coluna longa estica a página.

Somam-se três achados médios: toggle Quadro/Lista e ordenação da lista com itens de 28 px (`BoardViewToggle.tsx:48`, `BoardListView.tsx:512`), botões de execução alinhados à direita no detalhe do card (`CardRunControls.tsx:159-163,186,194-198`) e tabelas de progresso do ciclo e métricas que exigem rolagem lateral (`CycleProgressTable.tsx:104`, `FlowMetricsTables.tsx:76-111`).

Objetivo: entre 360 e 390 px, navegar entre as seções e os itens da conta sem linha com dois itens lado a lado, trocar o papel de um membro sem rolar de lado, rolar uma coluna longa por dentro sem a página crescer e ler o progresso do ciclo e as métricas sem rolagem lateral da página. A partir de `md`, nada muda.

### Corte de MVP (da spec, sem alteração)

Navegação em folha estreita com ícones empilhados; tabelas de etapas e membros empilhadas; rolagem própria da coluna do kanban mantendo o snap horizontal; área de toque de 40 px no toggle e na ordenação; botões de execução à esquerda e em largura cheia; progresso do ciclo e métricas legíveis em 360 px.

### Fora de escopo (da spec)

Menu de seções das configurações (continua `Select`, `SectionMenuLayout.tsx:69`); lista vertical do kanban e barra inferior; arrastar no toque; qualquer mudança no desktop; PWA e push; achados de severidade baixa (truncado sem tooltip, abas do detalhe sem rolagem, cabeçalho vazio do detalhe do ciclo). Também ficam fora o `FlowMetricsPeriodToggle.tsx:47` e o `DetailModeSwitch.tsx:83`, que usam o mesmo estilo de 28 px mas não estão no corte.

### Apps impactados

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Nenhum |
| `packages/sdk` | Nenhum |
| `apps/api` | Nenhum |
| `packages/design-system` | Prop opcional `stackOnMobile` no `Table` (padrão desligado; nenhum chamador atual muda) |
| `apps/app` | Menu do celular, seções do board com ícone, `RunnersStatus` compacto, tabelas de etapas e membros, coluna do kanban, toggle e ordenação, detalhe do card, progresso do ciclo e métricas |
| `packages/internationalization` | Nenhuma chave nova (seção 5.4) |
| Infra/env | Nenhuma |

## 2. Dados (Firestore)

N/A. Nenhuma coleção, campo ou consulta nova.

## 3. Contrato `@repo/sdk`

N/A. Nenhum DTO, request ou action novo.

## 4. API

N/A. Nenhuma rota, guard, schema ou `error.code` novo.

## 5. Front-end (`apps/app`)

### 5.1 Rotas e renderização

Nenhuma rota nova. Todos os componentes tocados já são `"use client"`. A troca de layout é só CSS por breakpoint (`max-md:` / `md:`), sem `matchMedia` nem estado, para não criar diferença entre SSR e hidratação.

### 5.2 Navegação do celular

`Navbar.tsx:40-50` continua igual: no desktop as seções em texto e os itens da conta seguem na barra, e o `MobileNavMenu` só aparece abaixo de `md`.

**`MobileNavMenu.tsx`**

- `SheetContent` recebe `className="w-18 gap-0 p-0"` e `showCloseButton={false}`. O `cn` (tailwind-merge) substitui o `w-3/4` da variante `right` (`sheet.tsx:68`); o `sm:max-w-sm` deixa de importar porque a largura é fixa em 72 px. Nada muda no `sheet.tsx`.
- `SheetHeader` com `className="sr-only"`. O Radix exige `SheetTitle` no DOM; ele continua lá, só sem ocupar espaço.
- No topo da coluna, um `SheetClose asChild` com `Button size="icon-lg" variant="ghost"` e `XIcon`, `aria-label={dictionary.components.dialog.close}`. O X padrão do `SheetContent` é absoluto em `top-4 right-4` e cairia em cima do primeiro ícone numa folha de 72 px.
- Corpo: `flex flex-col items-center gap-2 px-2 py-3`. Seções do board primeiro (só com `boardId`), separador `border-t`, depois os itens da conta.
- Seção da conta (linha 75): de `flex items-center gap-1 border-t pt-4` para `flex flex-col items-center gap-2 border-t pt-3 *:min-h-10 *:min-w-10`. Os cinco itens já são o nó DOM direto da seção (`Popover`/`DropdownMenu` não renderizam wrapper; o `Button` vem pelo `asChild`), então o `*:` alcança cada gatilho. O desenvolvedor confirma isso no DOM e, se algum item tiver wrapper, passa o tamanho por prop.
- `RunnersStatus` recebe `compact` (abaixo).
- O ponto de não lido no botão flutuante (`MobileNavMenu.tsx:47-52`) e o badge do sino (`NotificationsBell.tsx:48-55`) ficam como estão.
- Fora de um board, a folha já mostra só os itens da conta (`boardId` nulo esconde as seções e o `BoardSettingsLink`). Não muda; vira critério de aceite.

**`BoardSectionNav.tsx`**

- Mapa `SECTION_ICON: Record<BoardSection, LucideIcon>`: `board` → `SquareKanbanIcon`, `cycles` → `RepeatIcon`, `discoveries` → `TelescopeIcon`, `metrics` → `ChartColumnIcon`. Os três primeiros já representam essas entidades no app (`BoardSearchDialog.tsx:59` usa `RepeatIcon` para ciclo; `NotificationItem.tsx:43-44` usa `SquareKanbanIcon` para tarefa e `TelescopeIcon` para descoberta; `BoardSettingsClient.tsx:370` usa `TelescopeIcon` nas configurações de descoberta). `ChartColumnIcon` é novo no app e existe no `lucide-react@^0.548.0` já instalado.
- Só a orientação `vertical` muda: o link vira um quadrado `size-10 justify-center` com `<Icon aria-hidden className="size-5" />` e `<span className="sr-only">{navCopy[section]}</span>`. O nome acessível continua sendo `navCopy[section]`, então o teste existente `getByRole("link", { name: navCopy.cycles })` (`__tests__/mobileNavMenu.test.tsx:56`) segue passando. `aria-current="page"` e `bg-accent text-foreground` na seção atual continuam.
- A orientação `horizontal` (desktop, `Navbar.tsx:41`) não muda: sem ícone, `h-8 px-2.5 text-[13px]`.
- O `title` nativo no link não ajuda no toque e não entra.

**`RunnersStatus.tsx`**

Entre `sm` (640 px) e `md` (768 px) o gatilho mostra o resumo em texto (`RunnersStatus.tsx:263-268`, `hidden sm:inline`), que não cabe numa folha de 72 px. Prop nova `compact?: boolean`: com ela, o ícone `CpuIcon` e a contagem aparecem em qualquer largura e o resumo em texto some. As classes `sm:hidden` / `hidden sm:inline` / `max-sm:*` passam a depender de `compact` via `cn`. Sem a prop (barra do desktop) nada muda.

### 5.3 Tabelas de configuração: modo empilhado

**`packages/design-system/components/ui/table.tsx`**: prop opcional `stackOnMobile?: boolean`, padrão `false`. Com ela, uma árvore DOM só (sem duplicar a lista), e todas as classes novas com prefixo `max-md:` ou `md:`:

| Elemento | Classes extras com `stackOnMobile` |
|----------|-------------------------------------|
| `<table>` | `max-md:block` |
| `<thead>` | `max-md:hidden` |
| `<tbody>` | `max-md:block` |
| `<tr>` de dado | `max-md:flex max-md:flex-col max-md:gap-2 max-md:px-3 max-md:py-3 max-md:hover:bg-transparent` |
| `<td>` da 1ª coluna | `max-md:p-0 max-md:text-left max-md:font-medium` (é o título do bloco, sem rótulo) |
| `<td>` das demais | `max-md:grid max-md:grid-cols-[7rem_minmax(0,1fr)] max-md:items-start max-md:gap-x-3 max-md:p-0 max-md:text-left` + `<span className="text-muted-foreground text-xs md:hidden">{column.title}</span>` antes do conteúdo |
| `<td>` de vazio e de esqueleto | `max-md:block` |

É o mesmo desenho do `CellLabel` de `ScheduledTaskTable.tsx:47-53` (rótulo `md:hidden` ao lado do valor), aplicado no componente compartilhado em vez de reescrever cada tabela como `<ul>`. A barra de ferramentas (busca e atualizar) não muda. Sem a prop, a saída é idêntica à de hoje, o que os seis testes de `packages/design-system/__tests__/table.test.tsx` já cobrem.

Nota de acessibilidade: com `display: block` abaixo de `md`, o Safari tira a semântica de tabela. O rótulo visível em cada célula mantém o par campo/valor legível para leitor de tela; no desktop a tabela segue semântica.

**`BoardStagesTable.tsx`**: passa `stackOnMobile`. Os `whitespace-nowrap` das linhas 42, 50 e 61 viram `md:whitespace-nowrap` com `break-words`, para comando, agente e modelo quebrarem dentro do bloco.

**`BoardMembersTable.tsx`**: passa `stackOnMobile` (linha 226). A coluna de ações (`align: "right"`, linha 220) aparece no bloco como "Ações" + o gatilho do `ActionsMenu`, alinhado à esquerda (`max-md:text-left` vence o `text-right` porque variantes vêm depois das utilidades base no Tailwind v4). Trocar o papel fica a um toque, sem rolagem lateral.

### 5.4 i18n e a11y

Nenhuma chave nova:

- nome acessível dos ícones: `boards.nav.board|cycles|discoveries|metrics` (os mesmos textos do desktop);
- fechar a folha: `components.dialog.close` (já usado pelo `SheetContent`, `sheet.tsx:83`);
- rótulos do modo empilhado: os `title` das colunas que as tabelas já passam (`settings.table.*`, `members.table.*`, `metrics.stages.columns.*`).

O bloco `mobileMenu` (`packages/internationalization/translations/apps/app/pages/common/boards.ts:324-330`) continua servindo: `open`, `title` (agora `sr-only`), `description`, `sections` e `you`.

### 5.5 Kanban: rolagem própria da coluna

**`BoardColumns.tsx:353`**, classe do contêiner:

```diff
- "md:-mb-4 relative flex snap-x snap-mandatory items-start gap-3 overflow-x-auto overscroll-x-contain pb-3 md:h-[calc(100dvh-var(--board-top,18rem)-1rem)] md:snap-none md:items-stretch"
+ "md:-mb-4 relative flex h-[calc(100dvh-var(--board-top,18rem)-1rem)] snap-x snap-mandatory items-stretch gap-3 overflow-x-auto overscroll-x-contain pb-3 max-md:min-h-96 md:snap-none"
```

No desktop o resultado é o mesmo (`md:h-[...]` e `md:items-stretch` viram base). O `--board-top` já é medido em qualquer largura por `useFillViewport` (`BoardColumns.tsx:251`, `useFillViewport.ts:13-17`). O `max-md:min-h-96` garante 384 px de coluna quando o cabeçalho do board é alto; nesse caso a página rola um pouco para mostrar o fim das colunas, e cada coluna continua rolando por dentro.

**`BoardColumn.tsx`**

- Linha 18: `COLUMN_HEIGHT = "h-full max-h-full"` (sem `md:`).
- Linha 207: `"flex flex-col gap-1.5 ... min-h-0 flex-1 overflow-y-auto p-0.5"` (sem `md:`).
- `DiscardedColumn.tsx:57` já estica com `items-stretch`; o `md:h-full` pode ficar.

Rolagem dentro de rolagem: o contêiner rola no eixo X com snap, a coluna no eixo Y. O navegador trava o gesto no eixo dominante, então a regra é não interferir: nada de `touch-action: pan-y` na coluna (bloquearia o gesto horizontal e quebraria o snap), nada de `overscroll-y-contain` no corpo (o encadeamento deixa a pessoa rolar a página de volta ao cabeçalho quando a coluna está no topo) e nenhum `overflow-x` na coluna.

### 5.6 Toggle Quadro/Lista e ordenação da lista

`BoardViewToggle.tsx` e o bloco de ordenação de `BoardListView.tsx:498-519`:

- grupo (`BoardViewToggle.tsx:33`, `BoardListView.tsx:500`): `h-8` → `h-8 max-md:h-11`;
- item (`BoardViewToggle.tsx:48`, `BoardListView.tsx:512`): `h-7` → `h-7 max-md:h-10 max-md:px-3`.

Item com 40 px de altura e pelo menos 40 px de largura (ícone de 14 px + `px-3` = 38 px; o desenvolvedor adiciona `max-md:min-w-10` no toggle de visão, onde o rótulo some abaixo de `md`). A busca já tem 40 px, então o cabeçalho fica alinhado. Escolhi tamanho visível em vez da expansão invisível `pointer-coarse:after:-inset-1.5` do `Button` (`button.tsx:8`) porque, num controle segmentado, os pseudo-elementos de itens vizinhos se sobrepõem e o toque cai no item errado.

### 5.7 Detalhe do card: botões de execução

`CardRunControls.tsx`, só o modo `inline` (usado apenas em `cards/[slug]/CardDetailClient.tsx:198`):

```diff
  // buttonRow (linha 159-163)
- inline && "justify-end"
+ inline && "max-md:w-full max-md:*:flex-1 md:justify-end"
  // reasonText (linha 186)
- inline && "max-w-xs text-right"
+ inline && "md:max-w-xs md:text-right"
  // wrapper inline (linhas 194-198)
- <div className="flex flex-col items-end gap-2">
-     <div className="flex flex-wrap items-center justify-end gap-1.5">
+ <div className="flex flex-col items-stretch gap-2 md:items-end">
+     <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
```

Abaixo de `md` os botões ficam à esquerda e dividem a largura; com um botão só, ele ocupa a linha inteira.

### 5.8 Progresso do ciclo e métricas

**`CycleProgressTable.tsx`**: primeira coluna fixa abaixo de `md`, sem empilhar. A tabela é uma matriz spec × etapa; empilhar viraria N blocos com M linhas cada e tiraria a leitura por etapa.

- `<th>` do cabeçalho "Spec" (linha 107): `max-md:sticky max-md:left-0 max-md:z-10 max-md:bg-muted`.
- `<th scope="row">` (linha 127): `min-w-48` → `min-w-48 max-md:sticky max-md:left-0 max-md:z-10 max-md:w-40 max-md:min-w-40 max-md:border-r max-md:bg-card`.
- O `min-w-[36rem]` da linha 104 fica; a rolagem lateral continua dentro da caixa (`overflow-x-auto`, linha 103), não na página.

O fundo opaco evita que o conteúdo das etapas apareça por baixo da coluna fixa durante a rolagem.

**`FlowMetricsTables.tsx`**: `stackOnMobile` só na tabela de etapas (linhas 76-111, cinco colunas). Cada etapa vira um bloco com nome e quatro pares rótulo/número. As tabelas de intervenções (duas colunas) e de falhas (três colunas, o motivo quebra linha) ficam como estão; o `/test` mede se cabem em 360 px, e se a de falhas não couber, recebe a mesma prop.

### 5.9 Direção visual

Sem tela nova. A direção da [`design-overhaul`](../../design-overhaul/spec.md) continua travada: tokens, cores, fontes e acento não mudam. Não houve busca de referência visual paga (Uizze); a referência é a seção "Celular" de `docs/design/README.md` e o padrão de `ScheduledTaskTable`/`RunnerList`. Motion: a folha mantém a animação `--ease-drawer` do `SheetContent`; nada novo.

| Tela | Objeto principal | Estados | Componentes reutilizados |
|------|------------------|---------|--------------------------|
| Menu do celular | seções do board e itens da conta | dentro de um board, fora de um board, com e sem não lidas | `Sheet`, `SheetClose`, `Button`, `ModeToggle` |
| Configurações > Etapas | etapas do `board.yml` | cheio, vazio (`tableCopy.empty`) | `Table` com `stackOnMobile` |
| Configurações > Membros | membros e convites | cheio, convite pendente, sem ação, atualizando | `Table` com `stackOnMobile`, `ActionsMenu`, `Badge` |
| Kanban | colunas e cards | coluna vazia, coluna com 20+ cards, coluna descartados recolhida | `BoardColumn`, `DiscardedColumn` |
| Lista | cards por coluna | sem resultados (sem ordenação), com resultados | `ToggleGroup` |
| Detalhe do card | botões de execução | um botão, vários, com motivo de bloqueio | `CardRunControls` |
| Ciclo | progresso spec × etapa | 1 spec, várias specs e etapas | `CycleProgressTable` |
| Métricas | etapas, intervenções, falhas | com dados, vazio | `Table` com `stackOnMobile` |

## 6. Autorização e segurança

N/A. Nada muda em guard ou papel. As ações que dependem de papel (`canChange` dos membros, `canTrigger` dos botões de execução, `canPrioritize` da ordenação) só trocam de layout; a regra continua no servidor.

## 7. Testes (Vitest)

Todos no nível de componente, com jsdom. Layout por breakpoint não se prova em jsdom (o Tailwind não aplica media query lá); isso fica com o `/test`.

| Teste | Nível | O que prova |
|-------|-------|-------------|
| `packages/design-system/__tests__/table.test.tsx`: com `stackOnMobile`, cada célula a partir da 2ª coluna traz o `title` da coluna; a 1ª não traz | componente | o rótulo existe no DOM e na célula certa |
| mesmo arquivo: sem `stackOnMobile`, nenhuma célula traz o rótulo | componente | o padrão desligado não muda a saída dos chamadores atuais |
| `apps/app/__tests__/boardSectionNav.test.tsx`: na orientação `vertical`, os quatro links têm nome acessível igual ao texto do dicionário e a seção atual tem `aria-current="page"` | componente | ícone sem rótulo visível continua nomeado |
| `apps/app/__tests__/mobileNavMenu.test.tsx`: o botão com nome `components.dialog.close` fecha a folha | componente | o fechar substituto do X funciona |
| teste novo de `RunnersStatus` (ou caso no teste existente, se houver): com `compact`, o resumo em texto não é renderizado e a contagem é | componente | a variante compacta da folha |

Os testes atuais de membros (`boardMembersChangeRole.test.tsx`, `boardMembersCancelInvite.test.tsx`) buscam por papel/nome e não por título de coluna; com DOM único eles não precisam mudar. O desenvolvedor roda os dois para confirmar.

Nenhum teste com emulador: nada aqui toca infraestrutura.

## 8. O que o `/test` vai percorrer

Viewports: 360 × 740 e 390 × 844 com emulação de toque (pointer coarse), mais 1280 × 800 para o check de desktop. Temas claro e escuro em cada tela tocada.

Fluxos:

1. **Menu dentro de um board**: abrir pelo botão flutuante; medir a largura da folha; conferir que nenhum par de itens divide a mesma linha (mesmo `top` de bounding box); tocar em cada seção e ver a navegação e o destaque; abrir runners, notificações, tema e perfil e ver o popover/dropdown dentro da tela; fechar pelo X e por toque fora.
2. **Menu fora de um board** (`/boards`): só os itens da conta, sem seções e sem configurações do board.
3. **Ponto de não lido**: com uma notificação não lida (disparar uma etapa que pergunta, ou usar a do seed), o ponto aparece no botão flutuante e o badge no sino dentro da folha.
4. **Configurações > Etapas e Membros**: blocos empilhados com rótulo; abrir o menu de ações de um membro e chegar a "Mudar papel" sem rolagem lateral (`scrollWidth <= clientWidth` no documento).
5. **Kanban com coluna longa**: uma coluna com 20 cards (criar rascunhos pelo "+" da coluna Rascunhos ou usar o seed). Medir `document.documentElement.scrollHeight` antes e depois; o corpo da coluna tem `scrollHeight > clientHeight`; rolar a coluna e depois deslizar na horizontal para a vizinha; o snap encaixa e a página não pula.
6. **Toggle e ordenação**: medir os itens (≥ 40 × 40 px abaixo de `md`). A ordenação só aparece com pelo menos um card com resultado de etapa.
7. **Detalhe do card** aberto como página (`useOpenDetail.ts:20-22`): botões à esquerda e em largura cheia.
8. **Ciclo**: um ciclo com 2+ specs; rolar a tabela de progresso na horizontal e ver a coluna da spec fixa, opaca, sem conteúdo por baixo.
9. **Métricas**: tabela de etapas empilhada; intervenções e falhas sem rolagem lateral da página.
10. **Desktop 1280**: as mesmas telas sem mudança visível (barra com seções em texto, tabelas com seis colunas, colunas do kanban, toggle de 28 px, botões de execução à direita, progresso sem coluna fixa).

Nada aqui depende de infra externa; nenhum critério fica 🔒 por isso.

## 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Folha do menu estreita e só com ícones empilhados**
  A 360 e a 390 px, dentro de um board, o botão flutuante abre uma folha à direita com no máximo metade da largura da tela (72 px no desenho). Nenhuma linha da folha tem dois itens lado a lado: os gatilhos têm `top` diferentes na bounding box. Vale em claro e escuro.

- [ ] **Seções do board como ícones com nome acessível**
  Quadro, Ciclos, Descobertas e Métricas aparecem como ícones (`SquareKanbanIcon`, `RepeatIcon`, `TelescopeIcon`, `ChartColumnIcon`), cada link com o nome acessível igual ao texto do desktop. A seção atual tem `aria-current="page"` e fundo de destaque; nas configurações do board nenhuma seção fica destacada. Tocar numa seção navega e fecha a folha.

- [ ] **Itens da conta empilhados e separados das seções**
  Runners, notificações, configurações do board, tema e perfil ficam em coluna abaixo de um separador, cada gatilho com pelo menos 40 × 40 px. O gatilho de runners mostra ícone e contagem, sem o resumo em texto, também entre 640 e 767 px. Popover e dropdown abertos a partir da folha ficam inteiros dentro da tela.

- [ ] **Menu fora de um board**
  Em `/boards`, a folha mostra só runners, notificações, tema e perfil. Não há link de seção nem de configurações do board.

- [ ] **Ponto de notificação não lida mantido**
  Com uma notificação não lida, o botão flutuante mostra o ponto (`data-testid="mobile-menu-unread-dot"`) e o sino na folha mostra o badge com a contagem. Sem não lidas, nenhum dos dois aparece.

- [ ] **Fechar a folha**
  O botão de fechar no topo da folha tem o nome acessível de `components.dialog.close` e fecha a folha; tocar fora e Esc também fecham. Trocar de rota pela folha a fecha, como hoje.

- [ ] **Tabela de etapas empilhada**
  A 360 px, em Configurações, cada etapa é um bloco com o nome da coluna no topo e os pares rótulo/valor (comando e agente, modelo, runners, retrabalho para, aprovação). Comando e modelo longos quebram dentro do bloco, e o documento não rola na horizontal (`scrollWidth <= clientWidth`). Sem etapas, aparece o texto de vazio.

- [ ] **Tabela de membros empilhada com ação alcançável**
  A 390 px, cada membro é um bloco com avatar e login no topo e os campos rotulados abaixo, incluindo "Ações". A pessoa abre o menu de ações de um membro e chega a "Mudar papel" sem rolar de lado. Convite pendente mostra "Cancelar convite"; membro sem ação permitida mostra o texto de sem ações. O botão Atualizar continua acima da lista.

- [ ] **Coluna do kanban rola por dentro**
  A 390 px, com uma coluna de 20 cards, o corpo da coluna tem `scrollHeight > clientHeight` e rola sozinho, e o `scrollHeight` do documento é o mesmo (diferença de até 1 px) que com a coluna vazia. Uma coluna vazia mostra a dica de vazio no topo.

- [ ] **Snap horizontal preservado**
  Depois de rolar uma coluna na vertical, um deslize horizontal leva à coluna vizinha e o snap encaixa no começo dela, com um pedaço da próxima visível. O gesto vertical na coluna não move o contêiner na horizontal, e vice-versa. A coluna de descartados continua recolhida e tocável.

- [ ] **Toggle Quadro/Lista com 40 px de toque**
  Abaixo de `md`, cada item do toggle mede pelo menos 40 × 40 px e o grupo fica alinhado com o botão de busca. Trocar de visão funciona por toque.

- [ ] **Ordenação da lista com 40 px de toque**
  Na visão Lista, com pelo menos um card com resultado de etapa, cada item da ordenação (Quadro, Resultado) mede pelo menos 40 px de altura abaixo de `md`. Sem nenhum resultado, a ordenação não aparece, como hoje.

- [ ] **Botões de execução no detalhe do card**
  No detalhe aberto como página a 390 px, os botões de execução ficam alinhados à esquerda e dividem a largura da linha; com um botão só, ele ocupa a linha inteira. O motivo de bloqueio fica alinhado à esquerda. Sem botões, o bloco continua oculto.

- [ ] **Progresso do ciclo legível em 360 px**
  No detalhe de um ciclo com duas ou mais specs, a coluna da spec fica fixa à esquerda com fundo opaco enquanto a tabela rola na horizontal dentro da própria caixa. A página não rola na horizontal. Em claro e escuro, nenhum conteúdo das etapas aparece por baixo da coluna fixa.

- [ ] **Métricas legíveis em 360 px**
  A tabela de etapas vira blocos com o nome da etapa e quatro pares rótulo/número. As tabelas de intervenções e de falhas cabem sem rolagem lateral da página; se a de falhas não couber, é defeito a corrigir com a mesma prop. Sem dados, os textos de vazio aparecem.

- [ ] **Desktop sem mudança a 1280 px**
  A 1280 × 800, a barra mostra as seções em texto, sem ícone, e os itens da conta em linha; a tabela de etapas e a de membros têm seis colunas com cabeçalho; as colunas do kanban têm a mesma altura de antes; o toggle tem 28 px; os botões de execução seguem à direita; o progresso do ciclo não tem coluna fixa. A comparação é visual, com print antes e depois, em claro e escuro.

- [ ] **Temas claro e escuro**
  Cada tela tocada é percorrida nos dois temas a 390 px. Separadores, destaque da seção atual, fundo da coluna fixa e rótulos `text-muted-foreground` mantêm contraste legível.

## 10. Blueprint técnico (Etapa 2)

### Contrato, rota, persistência, env

Não há. SDK, API, Firestore e `@repo/kanban-contract` ficam como estão. Nenhuma variável de ambiente.

### Arquivos afetados

```
packages/design-system/
  components/ui/table.tsx                         prop stackOnMobile (classes max-md + rótulo md:hidden)
  __tests__/table.test.tsx                        2 casos novos

apps/app/
  shared/components/ui/MobileNavMenu.tsx          folha w-18, header sr-only, SheetClose, pilha vertical
  shared/components/ui/BoardSectionNav.tsx        ícone + sr-only na orientação vertical
  shared/components/runners/RunnersStatus.tsx     prop compact
  app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/
    BoardStagesTable.tsx                          stackOnMobile + md:whitespace-nowrap
    BoardMembersTable.tsx                         stackOnMobile
    BoardColumns.tsx                              altura e items-stretch em qualquer largura
    BoardColumn.tsx                               COLUMN_HEIGHT e overflow-y do corpo sem md:
    BoardViewToggle.tsx                           max-md:h-11 / max-md:h-10
    BoardListView.tsx                             idem na ordenação
    CardRunControls.tsx                           alinhamento inline só a partir de md
    CycleProgressTable.tsx                        coluna da spec sticky abaixo de md
    FlowMetricsTables.tsx                         stackOnMobile na tabela de etapas
  __tests__/boardSectionNav.test.tsx              caso da orientação vertical
  __tests__/mobileNavMenu.test.tsx                caso do fechar
  __tests__/<runnersStatus>.test.tsx              caso do compact (novo ou no existente)
```

### Pseudo-diffs principais

`table.tsx`:

```tsx
export interface TableProps<T> {
    // ...
    /** Below md, each row becomes a block and every cell after the first shows its column title. */
    stackOnMobile?: boolean;
}

<table className={cn("w-full caption-bottom border-collapse text-sm", stackOnMobile && "max-md:block")}>
  <thead className={cn(stackOnMobile && "max-md:hidden")}>…</thead>
  <tbody className={cn(stackOnMobile && "max-md:block")}>
    {rows.map((record, rowIndex) => (
      <tr className={cn("border-b transition-colors last:border-b-0 hover:bg-muted/40",
                        stackOnMobile && "max-md:flex max-md:flex-col max-md:gap-2 max-md:px-3 max-md:py-3 max-md:hover:bg-transparent")}>
        {columns.map((column, columnIndex) => (
          <td className={cn("px-3 py-2.5 align-middle", ALIGN_CLASS[...], column.className,
                            stackOnMobile && (columnIndex === 0
                              ? "max-md:p-0 max-md:text-left max-md:font-medium"
                              : "max-md:grid max-md:grid-cols-[7rem_minmax(0,1fr)] max-md:items-start max-md:gap-x-3 max-md:p-0 max-md:text-left"))}>
            {stackOnMobile && columnIndex > 0 ? (
              <span className="text-muted-foreground text-xs md:hidden">{column.title}</span>
            ) : null}
            {cellContent}
          </td>
        ))}
      </tr>
    ))}
  </tbody>
</table>
```

O comentário JSDoc da prop segue o estilo das props vizinhas (`table.tsx:31-42`), em inglês.

`MobileNavMenu.tsx`:

```tsx
<SheetContent className="w-18 gap-0 p-0" showCloseButton={false} side="right">
    <SheetHeader className="sr-only">
        <SheetTitle>{menuCopy.title}</SheetTitle>
        <SheetDescription>{menuCopy.description}</SheetDescription>
    </SheetHeader>
    <div className="flex flex-col items-center gap-2 px-2 py-3">
        <SheetClose asChild>
            <Button aria-label={dictionary.components.dialog.close} size="icon-lg" variant="ghost">
                <XIcon aria-hidden />
            </Button>
        </SheetClose>
        {boardId ? (
            <section aria-label={menuCopy.sections} className="border-t pt-2">
                <BoardSectionNav boardId={boardId} onNavigate={() => setOpen(false)} orientation="vertical" />
            </section>
        ) : null}
        <section aria-label={menuCopy.you}
                 className="flex flex-col items-center gap-2 border-t pt-3 *:min-h-10 *:min-w-10">
            <RunnersStatus compact />
            <NotificationsBell />
            {boardId ? <BoardSettingsLink boardId={boardId} /> : null}
            <ModeToggle triggerProps={{ size: "icon" }} />
            <ProfileDropdown />
        </section>
    </div>
</SheetContent>
```

`BoardSectionNav.tsx` (só o ramo vertical):

```tsx
const SECTION_ICON: Record<BoardSection, LucideIcon> = {
    board: SquareKanbanIcon,
    cycles: RepeatIcon,
    discoveries: TelescopeIcon,
    metrics: ChartColumnIcon,
};

<Link className={cn("flex items-center rounded-md …",
                    vertical ? "size-10 justify-center" : "h-8 whitespace-nowrap px-2.5 text-[13px]",
                    isActive && "bg-accent text-foreground")}>
    {vertical ? (
        <>
            <Icon aria-hidden className="size-5" />
            <span className="sr-only">{navCopy[section]}</span>
        </>
    ) : navCopy[section]}
</Link>
```

Os pseudo-diffs de `BoardColumns.tsx`, `BoardColumn.tsx`, `CardRunControls.tsx`, `CycleProgressTable.tsx` e dos toggles estão nas seções 5.5 a 5.8.

### Ordem de implementação e commits

SDK e API não entram. Sugestão para o `/review`:

1. `feat(design-system): stack table rows below md on request` (`table.tsx` + teste).
2. `feat(app): icon-only stacked mobile nav sheet` (`MobileNavMenu`, `BoardSectionNav`, `RunnersStatus` + testes).
3. `feat(app): stack stage and member tables on mobile` (`BoardStagesTable`, `BoardMembersTable`).
4. `feat(app): scroll kanban columns on their own on mobile` (`BoardColumns`, `BoardColumn`).
5. `feat(app): larger touch targets and left-aligned run controls on mobile` (`BoardViewToggle`, `BoardListView`, `CardRunControls`).
6. `feat(app): readable cycle progress and metrics on narrow screens` (`CycleProgressTable`, `FlowMetricsTables`).
7. `docs(features): melhorar-experiencia-no-mobile-gostaria` (artefatos, por último).

Sem commit de i18n: nenhuma chave nova.

### Riscos

- **Ícone sem rótulo.** Descobertas e Métricas não têm desenho óbvio e tooltip não aparece no toque. Os ícones escolhidos já representam essas entidades em outras partes do app, mas reconhecer o desenho continua dependendo da pessoa. Revisável depois sem mudar estrutura (é o mapa `SECTION_ICON`).
- **Rolagem dentro de rolagem.** Se algum navegador não travar o eixo, o snap pode falhar. O `/test` mede o fluxo 5 com toque emulado; o plano proíbe `touch-action` e `overscroll` na coluna para não piorar.
- **Cabeçalho alto no celular.** Com banners (pausa, avisos do kit) o `--board-top` cresce; o `min-h-96` mantém a coluna usável, ao custo de a página rolar um pouco. Se o `/test` medir a coluna menor que 384 px, é defeito.
- **`display: block` em tabela.** O Safari remove a semântica de tabela abaixo de `md`; o rótulo visível em cada célula compensa para leitor de tela.
- **`*:min-h-10` na pilha da conta** depende de os gatilhos serem filhos diretos. Se um deles tiver wrapper, o tamanho não pega e o critério de 40 px falha; o desenvolvedor confere no DOM.
- **Popover a partir de uma folha de 72 px na borda direita.** O Radix corrige colisão, mas o `/test` confere que runners, notificações e perfil abrem dentro da tela.

## 11. Decisões tomadas sem você

| # | Decisão | Regra | Produto/nome visível |
|---|---------|-------|----------------------|
| 1 | Modo empilhado como prop opcional `stackOnMobile` no `Table` do design system, com DOM único e rótulo `md:hidden` por célula, em vez de reescrever cada tabela como `<ul>`. Três chamadores (etapas, membros, métricas) e os testes de membros continuam valendo. | `policy` ("corrigir na raiz", 3+ call sites) + `spec` (área inclui design-system). Desvia de "escopo em `apps/*`": a prop é opcional e não muda nenhum chamador atual. | não |
| 2 | Largura da folha por `className="w-18"` no `MobileNavMenu`, sem variante nova no `Sheet`. | `least_impact` | não |
| 3 | X padrão do `Sheet` desligado e substituído por um `SheetClose` de 40 px no topo da pilha, com o texto existente `components.dialog.close`. | `repo_pattern` | sim (controle visível) |
| 4 | Ícones das seções: Quadro `SquareKanbanIcon`, Ciclos `RepeatIcon`, Descobertas `TelescopeIcon`, Métricas `ChartColumnIcon`, com nome acessível vindo de `boards.nav.*` via `sr-only`. | `repo_pattern` (os três primeiros já representam essas entidades no app) | sim |
| 5 | Ícones só na orientação vertical; a barra do desktop continua em texto. | `spec` | não |
| 6 | Prop `compact` no `RunnersStatus` para a folha mostrar só ícone e contagem também entre 640 e 767 px. | `least_impact` | não |
| 7 | Rolagem da coluna: altura do contêiner e `overflow-y-auto` do corpo passam a valer em qualquer largura, `max-md:min-h-96`, sem `touch-action` nem `overscroll` na coluna. | `spec` + `least_impact` | não |
| 8 | Toque de 40 px por altura visível abaixo de `md` (`max-md:h-10` no item, `max-md:h-11` no grupo) no toggle e na ordenação; o toggle de período das métricas e o `DetailModeSwitch` ficam fora. | `spec` + `least_impact` | não |
| 9 | Progresso do ciclo com a coluna da spec fixa abaixo de `md`, sem empilhar, para manter a leitura por etapa. | `spec` (permite as duas) + `least_impact` | sim |
| 10 | Métricas: `stackOnMobile` só na tabela de etapas; intervenções e falhas ficam como estão e o `/test` mede. | `least_impact` | não |
| 11 | Nenhuma chave de i18n nova; os nomes e rótulos usam textos que já existem. | `repo_pattern` | não |

## 12. Perguntas em aberto

Nenhuma.

## 13. Referências não lidas

Nenhuma. A spec não aponta para Figma, ClickUp nem link externo além do WCAG e das diretrizes da Apple, citados só como base para os 40 px.
