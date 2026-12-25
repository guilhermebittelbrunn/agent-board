# Revisão: melhorar a experiência no celular

Escopo revisado: `git diff origin/main...HEAD` (código em `apps/app` e `packages/design-system`), mais o
`develop/handoff.md`. Revisão por leitura e gates estáticos; o produto não foi executado.

## Branch

- `feat/melhorar-experiencia-no-mobile-gostaria`, reutilizada. Foi criada pelo board a partir de `main`
  (`branchPattern` do `.kanban/board.yml`) e já estava sincronizada com `origin/main`.
- Regex do padrão de `.claude/rules/git-commits.md`: passou (`branch OK`). É a forma sem `project`, aceita
  pelo padrão; no modo board quem nomeia a branch é o board, então não houve renomeação.

## Achados

| Severidade | Onde | Problema | Ação |
|---|---|---|---|
| 🔴 | `apps/app/.../boards/(components)/BoardStagesTable.tsx:93-101` | A tabela de etapas não passava `stackOnMobile`. O handoff afirma que ela usa a prop, o plano (5.3) e a spec ("As tabelas de etapas e de membros viram uma lista empilhada") também. Sem a prop, a tabela continuava com seis colunas e rolagem lateral no celular, agora com `break-words` nas células, que só faz sentido no modo empilhado. | Corrigido: `stackOnMobile` adicionado (linha 100). |
| 🟢 | `packages/design-system/components/ui/table.tsx:202-227` | `cn(stackOnMobile && "...")` em `thead` e `tbody` gerava `class=""` em todas as tabelas sem a prop. Visualmente nulo, mas mudava o DOM dos chamadores que não pediram nada. | Corrigido: `className` fica `undefined` sem a prop. |
| 🟢 | `apps/app/.../boards/(components)/CycleProgressTable.tsx:108` | A célula fixa "Spec" do cabeçalho usa `bg-muted`; as outras células do cabeçalho mostram `bg-muted/50` sobre `bg-card`. A célula fixa deve sair um tom mais escura que o resto da linha. | Mantido; vai para o `/test` medir (item 9). |
| 🟢 | `apps/app/.../boards/(components)/CycleProgressTable.tsx:131` | `max-md:border-r` numa célula `sticky` dentro de tabela com `border-collapse`. Com bordas colapsadas, a borda pertence à tabela e não acompanha a célula fixa ao rolar em parte dos navegadores. | Mantido; vai para o `/test` (item 9). Se sumir, a alternativa é uma sombra de 1 px no lugar da borda. |
| 🟢 | `apps/app/shared/components/runners/RunnersStatus.tsx:212-228` | `TriggerContent` recebe o dicionário inteiro de runners e o tipo é derivado por um caminho longo de `ReturnType<typeof getDictionary>`. Daria para passar só o texto do resumo, mas isso devolve um ternário ao componente pai, cuja complexidade já estava no limite do Biome. | Mantido. |

Nada bloqueante ficou aberto depois da correção do primeiro item.

### Conferido e sem problema

- **Desktop (>= `md`) igual ao de antes.** Todas as classes novas do diff têm prefixo `max-md:`, ou são
  classes que antes tinham `md:` e viraram base com o mesmo valor (`BoardColumns.tsx:353`,
  `BoardColumn.tsx:18` e `:207`). Nos casos inversos (`CardRunControls.tsx`, `BoardStagesTable.tsx`), o que
  era base passou para `md:` com o mesmo valor. O rótulo do modo empilhado é `md:hidden`.
- **Tabelas sem `stackOnMobile` não mudam.** Com a prop desligada, as expressões `stackOnMobile && ...`
  somem do `cn` e a saída das células e linhas é a de antes. Os consumidores do `Table` são
  `BoardCyclesClient`, `BoardMembersTable`, `BoardStagesTable`, `FlowMetricsTables` e
  `__tests__/tableLoadMore.test.tsx`; só os três de configuração e métricas passam a prop.
- **i18n.** Nenhum texto literal em JSX. O botão de fechar usa `dictionary.components.dialog.close`, os
  links em ícone levam o nome da seção em `sr-only`, e o rótulo empilhado reaproveita `column.title`, que já
  vem do dicionário.
- **Server Components.** Nenhum `"use client"` novo; os arquivos tocados já eram de cliente.
- **Comentários.** Só um comentário novo, o JSDoc da prop `stackOnMobile`, que descreve o comportamento da
  prop e não cita o fluxo.
- **Acessibilidade (`web-design-guidelines`).** Links em ícone com nome acessível e `aria-current`; ícones
  com `aria-hidden`; botão de fechar com `aria-label`; foco visível mantido (`focus-visible:ring-2`); o
  gatilho de runners no modo `compact` mantém o `aria-label` com a contagem. Nenhuma regra do guia violada
  no diff.
- **Motion (`review-animations`).** O diff não cria animação. A folha continua com o slide do `Sheet` do
  design system, só mais estreita.
- **Corte de MVP da spec.** Os nove itens do corte têm código correspondente depois da correção do
  `BoardStagesTable`. Fora da lista de boards a folha mostra só os itens da conta (`MobileNavMenu.tsx`, a
  seção de board depende de `boardId`). A tabela de falhas das métricas ficou sem a prop, como decidido no
  plano; o `/test` mede se cabe em 360 px.
- **Superfície de segurança.** Nenhuma: o diff não toca guard, sessão, token, regra do Firestore nem
  conteúdo que chega a agente.

## Correções aplicadas

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardStagesTable.tsx`:
  adiciona `stackOnMobile` ao `Table`.
- `packages/design-system/components/ui/table.tsx`: `thead` e `tbody` recebem `className` só quando
  `stackOnMobile` está ligada (antes saía `class=""`).

## Raio de impacto

- `Table` (`@repo/design-system`): prop opcional nova, padrão desligado. Consumidores listados acima; só os
  que passam a prop mudam, e só abaixo de `md`.
- `RunnersStatus`: prop `compact` opcional. `Navbar.tsx:44` continua sem ela; só a folha do celular passa.
- `BoardSectionNav`: o layout em ícone vale só para `orientation="vertical"`, usado apenas pelo
  `MobileNavMenu`. A barra horizontal do desktop não mudou.
- SDK, API, `@repo/kanban-contract`, i18n e `apiErrors`: sem mudança.

## Verificar no `/test`

Viewports: 360 e 390 px para o celular, 1280 px para o desktop. Temas claro e escuro.

1. **Configurações > Etapas empilhadas** (o item que a revisão corrigiu). A 360 px: um bloco por etapa, com
   "Coluna" em destaque e rótulo + valor nas outras cinco linhas; `document.documentElement.scrollWidth <=
   clientWidth`. Conferir títulos longos ("Comando e agente") na coluna de 7rem do rótulo.
2. **Configurações > Membros empilhados.** A 360 px: o gatilho do `ActionsMenu` ao lado de "Ações", alcançável
   sem rolagem lateral; trocar o papel de um membro a partir dele.
3. **Folha do menu.** Abrir o botão flutuante dentro de um board: largura da folha de 72 px
   (`getBoundingClientRect().width`), nenhum par de itens com o mesmo `top`, e cada item da conta (runners,
   sino, configurações, tema, perfil) com pelo menos 40 × 40 px. O `*:min-h-10 *:min-w-10` só pega se cada um
   for filho direto da `<section>`; pela leitura, todos são (Popover e DropdownMenu não renderizam wrapper),
   mas falta medir.
4. **Popovers a partir da folha.** Runners, notificações e perfil abrem inteiros dentro da tela a 360 px.
5. **Fora de um board** (lista de boards): a folha mostra só o fechar e os itens da conta.
6. **Kanban com rolagem própria.** Coluna com 20 cards: o `scrollHeight` do documento igual ao da tela com
   coluna vazia, o corpo da coluna com `scrollHeight > clientHeight`, e o snap horizontal funcionando depois
   de rolar uma coluna na vertical (rolagem aninhada no toque). Com banners no cabeçalho (`--board-top`
   alto), a coluna não fica menor que 384 px.
7. **Toggle Quadro/Lista e ordenação.** Abaixo de `md`, cada item com pelo menos 40 × 40 px e o grupo
   alinhado à busca.
8. **Detalhe do card como página.** Botões de execução à esquerda dividindo a linha; com um botão só, ele
   ocupa a largura toda.
9. **Progresso do ciclo.** Ao rolar a tabela na horizontal, a coluna da spec fica fixa e opaca nos dois
   temas, sem conteúdo aparecendo por baixo. Conferir se a célula "Spec" do cabeçalho destoa do resto da
   linha (`bg-muted` contra `bg-muted/50`) e se a borda direita da coluna fixa continua visível durante a
   rolagem.
10. **Métricas.** Tabela de etapas empilhada; intervenções e falhas sem rolagem lateral da página a 360 px.
    Se a de falhas não couber, ela recebe `stackOnMobile`.
11. **Desktop a 1280 px sem mudança.** Barra com texto, tabelas de seis colunas em Etapas e Membros, altura
    das colunas do kanban, toggle de 28 px, botões de execução à direita, progresso do ciclo sem coluna fixa,
    gatilho de runners com o resumo em texto.
12. **Leitor de tela no Safari** nas tabelas empilhadas: com `display: block`, a tabela perde a semântica;
    confirmar que cada valor é lido junto do rótulo visível.

## Lacunas de teste

- **Nova, aberta:** nenhum teste confere que `BoardStagesTable`, `BoardMembersTable` e a tabela de etapas de
  `FlowMetricsTables` passam `stackOnMobile`. Foi exatamente o que deixou a omissão passar. Teste barato:
  renderizar cada um e procurar o rótulo `span.md\:hidden` com o título da segunda coluna.
- **Do handoff, continua aberta:** layout por breakpoint sem teste automatizado; fica com o `/test` e o
  `agent-browser`.
- **Do handoff, continua aberta:** `stackOnMobile` sem teste dos estados de carregamento e vazio.
- **Fechada aqui (parcialmente):** "tabela sem a prop não muda" agora vale também para o DOM de `thead` e
  `tbody`; o teste existente (`table.test.tsx`, "sem stackOnMobile") cobre só a ausência do rótulo.

## Decisões tomadas

| Decisão | Regra | Produto? |
|---|---|---|
| Adicionar `stackOnMobile` ao `BoardStagesTable` em vez de devolver para o develop: é uma linha e o plano já previa | `policy` (defeito encontrado no caminho, corrija) + `spec` | não |
| `className` indefinido em `thead`/`tbody` sem a prop, para não mudar o DOM dos outros chamadores | `least_impact` | não |
| Não mexer no fundo e na borda da coluna fixa do progresso do ciclo antes da medição | `least_impact` | não |
| Aceitar a branch do board sem renomear | `repo_pattern` (modo board) | não |

## Decisões em aberto

Nenhuma.

## Gates

- `pnpm --filter app typecheck`: sem erro.
- `pnpm --filter @repo/design-system typecheck`: sem erro.
- `pnpm check`: 1683 arquivos, nenhum problema.
- Cobertura do `apiErrors`: não se aplica (o diff não toca i18n nem `error.code`).
- Suíte Vitest: não rodada aqui. O handoff registra `apps/app` com 2055 testes e `@repo/design-system` com
  176 passando; as duas correções desta revisão não alteram nenhuma asserção existente, mas a suíte é do
  `/test`.

## Plano de commits

1. `fix(design-system): leave table sections without a class when not stacking`
   `packages/design-system/components/ui/table.tsx`
2. `fix(app): stack the stages table on mobile`
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardStagesTable.tsx`
3. `docs(features): melhorar-experiencia-no-mobile-gostaria review`
   `docs/features/melhorar-experiencia-no-mobile-gostaria/review/review.md`,
   `docs/features/melhorar-experiencia-no-mobile-gostaria/STATE.md`

Commits realizados, enviados para `origin/feat/melhorar-experiencia-no-mobile-gostaria` no fim da etapa:

- `7935a2b` fix(design-system): leave table sections without a class when not stacking
- `05e4ddc` fix(app): stack the stages table on mobile
- o commit `docs(features)` com este arquivo e o `STATE.md`
