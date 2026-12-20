# Handoff do develop: melhorar a experiência no celular

Só front. SDK, API, `@repo/kanban-contract`, Firestore, i18n e env não mudaram. Nenhum `error.code` novo, então `apiErrors` não foi tocado. Nada foi commitado.

## Blueprint → arquivos

| Item do plano | Arquivos |
|---|---|
| 5.3 Prop `stackOnMobile` no `Table` | `packages/design-system/components/ui/table.tsx`, `packages/design-system/__tests__/table.test.tsx` (2 casos) |
| 5.2 Folha do menu (72 px, X próprio, pilha vertical) | `apps/app/shared/components/ui/MobileNavMenu.tsx`, `apps/app/__tests__/mobileNavMenu.test.tsx` (caso do fechar) |
| 5.2 Seções em ícone na orientação vertical | `apps/app/shared/components/ui/BoardSectionNav.tsx`, `apps/app/__tests__/boardSectionNav.test.tsx` |
| 5.2 `RunnersStatus compact` | `apps/app/shared/components/runners/RunnersStatus.tsx`, `apps/app/__tests__/runnersStatus.test.tsx` |
| 5.3 Etapas e membros empilhados | `BoardStagesTable.tsx`, `BoardMembersTable.tsx` (em `boards/(components)/`) |
| 5.5 Rolagem própria da coluna | `BoardColumns.tsx`, `BoardColumn.tsx` |
| 5.6 Toggle e ordenação com 40 px | `BoardViewToggle.tsx`, `BoardListView.tsx` |
| 5.7 Botões de execução | `CardRunControls.tsx` |
| 5.8 Progresso do ciclo e métricas | `CycleProgressTable.tsx`, `FlowMetricsTables.tsx` |

## Contrato

Só `TableProps.stackOnMobile?: boolean` (padrão desligado). Os chamadores existentes não passam a prop, e a saída deles não muda. Passam a usar: `BoardStagesTable`, `BoardMembersTable`, tabela de etapas de `FlowMetricsTables`.

## Desvios e decisões

- `RunnersStatus`: o conteúdo do gatilho foi extraído para um componente local `TriggerContent`. Com `compact` a complexidade cognitiva do componente passou de 15 e o `pnpm check` reprovou. O markup é o mesmo.
- O teste de `compact` confere que a contagem aparece (`textContent === "2"`) e que o resumo em texto não.
- No `BoardColumns.tsx`, o desktop continua com a mesma altura e `items-stretch`, só que agora como classe base.
- Sem decisão em aberto. Nenhuma pergunta ficou pendente.

## Validação (comandos e resultado)

- `pnpm check`: limpo (depois de extrair `TriggerContent`).
- `pnpm --filter app typecheck`: sem erro.
- `pnpm --filter app test`: 231 arquivos, 2055 testes passaram, rodado antes da extração do `TriggerContent`. Depois dela, rodei só `runnersStatus`, `mobileNavMenu`, `boardSectionNav` e `boardMembers*`: 5 arquivos, 43 testes passaram (inclui `boardMembersChangeRole` e `boardMembersCancelInvite`, que seguem sem mudança).
- `pnpm --filter @repo/design-system test`: 18 arquivos, 176 testes passaram.
- Typecheck do design-system não rodei à parte; o do app já importa o `Table`.

## A verificar no `/test`

Nada abaixo foi medido; jsdom não aplica media query do Tailwind e eu não subi o app.

1. Folha a 360 e 390 px: largura da folha e nenhum par de itens com o mesmo `top`. Repro: abrir o botão flutuante dentro de um board e medir `getBoundingClientRect` dos gatilhos.
2. `*:min-h-10 *:min-w-10` na seção da conta: confirmar no DOM que runners, sino, configurações, tema e perfil são filhos diretos da `<section>` e medem 40 × 40 px. Se algum tiver wrapper, o tamanho não pega.
3. Popover de runners, notificações e perfil abrindo dentro da tela a partir da folha de 72 px.
4. Entre 640 e 767 px o gatilho de runners mostra só ícone e contagem.
5. Etapas e Membros a 360/390 px: blocos empilhados, "Ações" alcançável, `scrollWidth <= clientWidth` no documento. Verificar também o grid de 7rem do rótulo com títulos longos ("Comando e agente").
6. Kanban com coluna de 20 cards: `scrollHeight` do documento igual ao da coluna vazia, corpo da coluna com `scrollHeight > clientHeight`, snap horizontal intacto depois de rolar a coluna na vertical (risco de rolagem aninhada em toque).
7. Coluna do kanban nunca menor que 384 px com banners no cabeçalho (`--board-top` alto).
8. Toggle de visão e ordenação com itens de pelo menos 40 × 40 px abaixo de `md` e grupo alinhado à busca.
9. Detalhe do card como página: botões à esquerda, dividindo a linha.
10. Progresso do ciclo: coluna da spec fixa, com fundo opaco em claro e escuro (o cabeçalho usa `bg-muted`, o corpo `bg-card`), sem conteúdo por baixo.
11. Métricas: tabela de etapas empilhada; intervenções e falhas sem rolagem lateral da página (se a de falhas não couber, aplicar `stackOnMobile`).
12. Desktop 1280: nada mudou (barra com texto, tabelas de seis colunas, altura das colunas, toggle de 28 px, botões à direita, ciclo sem coluna fixa).
13. Leitor de tela no Safari com `display: block` nas tabelas empilhadas.

## Lacunas de teste conhecidas

Layout por breakpoint não tem teste automatizado; fica com o `/test` e o `agent-browser`. Não há teste do `stackOnMobile` com estado de carregamento ou vazio (só as classes `max-md:block` nas células).
