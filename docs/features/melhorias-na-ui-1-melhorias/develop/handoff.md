# Handoff do develop: melhorias-na-ui-1-melhorias

Implementação das sete frentes do plano, deixada no working tree (sem commit, sem branch nova). Typecheck, lint e testes passam; nada foi verificado no navegador. Tudo o que depende de tela renderizada está em "A verificar no `/test`".

## Blueprint → arquivos

**A. `packages/kanban-contract`**
- Novo `src/columnColors.ts` (paleta de 8 cores, `defaultColumnColor`, `resolveColumnColors`, `diffColumnColors`, schemas), exportado em `src/index.ts`.
- `src/boardActivity.ts`: variante `field: "color"` com `columnId` em `StageSettingChange` e no schema.
- Testes: `__tests__/columnColors.test.ts` (novo), `__tests__/boardActivity.test.ts` (variante nova no conjunto válido).

**B. `packages/sdk`**
- `src/types/board/run.ts`: `BoardColumnColorsDTO`, `UpdateBoardStageSettingsRequest.colors?`.
- `src/types/board/board.ts`: `BoardDTO.columnColors`.

**C. `apps/api`**
- `(shared)/validation/run.schema.ts`: `colors: columnColorsSchema.optional()`.
- `(shared)/mappers/board.mapper.ts`: `toColumnColors` (descarta coluna que saiu do `board.yml` e cor fora da paleta), usado em `toDTO`; `columnColors` entra no `Omit` de `BoardRecordInput`.
- `(shared)/repositories/board.repository.ts`: `updateStageSettings(id, stageSettings, columnColors?)`.
- `app/(routes)/boards/[id]/stage-settings/route.ts`: valida chaves de `colors` contra `boardColumns(config)`, grava, registra `diffColumnColors` na Atividade.
- `app/(routes)/boards/[id]/reload/route.ts`: `columnColors` filtrado pelo novo `board.yml` (junto com `stageSettings`).
- Testes: `__tests__/cardRunsRoutes.test.ts` (3 casos novos de cor, fixture com `columnColors`), `__tests__/boardMapper.test.ts` (`toColumnColors`).

**D. `packages/design-system`**
- `styles/globals.css`: `--lane-<cor>` e `--lane-<cor>-foreground` em `:root` e `.dark`, mais `--color-lane-*` no `@theme`.

**E. `apps/app`**
- Barra superior: `shared/components/ui/Navbar.tsx` (grid, seções no centro, `useParams`), `BoardSectionNav.tsx` (movido, `boardSectionOf(pathname)`, 5 seções, orientação vertical para o menu), `MobileNavMenu.tsx` (botão flutuante + `Sheet`), `notifications/BrowserNotificationsBridge.tsx` (o hook saiu do sino). Apagados: `boards/(components)/BoardSectionNav.tsx`, `activityLinkFor.ts`.
- Cabeçalho do board: `BoardBreadcrumb.tsx` (novo) nas sete páginas; `<Header>` removido de `BoardClient`, `BoardCyclesClient`, `BoardDiscoveriesClient`, `DiscoveryDetailClient`, `BoardSettingsClient`, `BoardCredentialsClient`. `BoardSummaryLine.tsx` apagado, `countRuns` removido de `hasActiveRun.ts`. `BoardSyncButton` com `Tooltip` do horário e só ícone no celular; `BoardViewToggle` e botão Nova tarefa idem.
- Colunas: `useFillViewport.ts` (novo), `BoardColumns.tsx` (altura por `--board-top`, `md:items-stretch`, `md:-mb-4`), `BoardColumn.tsx` (altura cheia, largura `min-w-72 max-w-96 flex-1`, título colorido).
- Cor: `columnColor.ts` (novo: classes estáticas, `columnColorOf`, `cardColumnId`), `BoardListView.tsx` (chip no grupo), `BoardSearchDialog.tsx` + `boardSearchItems.ts` (`subtitleColor`), `CardDetailClient.tsx` (`ColumnChip`), `BoardStageSettingsForm.tsx` + `(validations)/stageSettingsSchema.ts` (selects de cor, `colors` no `PATCH`), `boardActivityText.ts` (linha de cor).
- Nova tarefa: `NewSpecDialog.tsx` (drop em qualquer ponto com contador de `dragenter`/`dragleave`, camada de destaque, sem passos nem linha do runner; o aviso de "sem runner" ficou).
- Detalhe: `DetailOverlay.tsx` (foco inicial no próprio conteúdo, seletor de modo e tela cheia só de `md` em diante, modal `md:max-w-[min(88rem,94vw)]`), `DetailHistoryAside.tsx` e `shared/lib/detailHistoryPreference.ts` (novos), `ActivityPanel.tsx`/`CardActivityPanel.tsx` (placement `side`), `CardDetailClient.tsx` (Detalhes primeiro com "O que acontece agora", `CardRunRow` no `PageHeader.actions`, histórico lateral no modal), `CardRunControls.tsx` (`inline`), `SpecDraftDetail.tsx` (`activity` opcional), `RequestPanel.tsx` + `CardContentTabs.tsx` (markdown com `SpecMarkdown`).
- Membros e Atividade na Configuração: `BoardMembersSection.tsx`, `BoardActivitySection.tsx` (novos); `BoardSettingsClient.tsx` (itens no menu, `StagesSection` extraída, `sectionContent`), `members/page.tsx` e `activity/page.tsx` viram `redirect` para `settings?section=…` (mantive `generateMetadata`, porque `panelTitles.test.ts` exige). Apagados: `BoardMembersClient`, `BoardActivityClient` e os dois `loading.tsx`.
- Configuração compacta: `SectionMenuLayout.tsx` (menu `sticky` abaixo da navbar, conteúdo `max-w-3xl`), `SettingsSection.tsx` (`actions` na linha do título, usado só na seção Fonte), `Container` de Configuração sem `width="narrow"`.
- Ajuda e Credenciais: `help/page.tsx` + `help/HelpClient.tsx` (novos, `Accordion`), `paths.ts`, `panelTitles.ts`, `ProfileDropdown.tsx` (item Ajuda); `BoardCredentialsClient.tsx` sem o item `execution`.
- Teste: `vitest.setup.ts` + `setupFiles` em `vitest.config.mts` (stub de `ResizeObserver`, que `useFillViewport` usa).

**F. `packages/internationalization`**
- `boards.ts`: `board.columnColors.names`, `nav.mobileMenu`, `detailMode.history`, `settings.stageSettings.colors`, `settings.menu.{members,activity}`, `activity.fields.color`, `activity.values.automatic`, `drafts.newSpec.dropHint`, `cardDetail.inColumnLabel`. Alteradas: `newSpec.submit` ("Criar") e `submitting` ("Criando…"), título/descrição/salvar/salvo/readOnly de `stageSettings`. Removidas: `newSpec.steps`, `runsOn`, `runsOnFake`, `credentials.menu.execution`, `credentials.howItRuns`, `credentials.secrets`, `nav.members`, `nav.activity`, `nav.menuLabel`, `board.summaryRuns`, `board.base`, `cardDetail.inColumn`.
- Novo `help.ts` (registrado em `common/index.ts`), `routes.platform.help`, `shared.profileDropdown.help`.

**G. `apps/e2e`**: `boardFlow.spec.ts` e `global.setup.ts` apontam para `settings?section=members` em vez de `/members`.

## Contrato

- `BoardDTO.columnColors` (novo, obrigatório): consumido por `apps/app` (colunas, Lista, detalhe, busca, formulário) e por fixtures de teste (`runBoard`, `boardSearch`, `cardRunsRoutes`, `boardMapper`).
- `UpdateBoardStageSettingsRequest.colors?`: `colors` ausente mantém o mapa gravado; presente substitui o mapa inteiro.
- `StageSettingChange` ganhou a variante `color`: quem faz `switch` sobre `field` precisa tratá-la (só `boardActivityText.ts` faz).

## Códigos de erro novos

Nenhum. `VALIDATION_FAILED` e `BOARD_NOT_FOUND` já têm entrada em `apiErrors`. `pnpm --filter api test apiErrorCodes`: 2 testes passam.

## Desvios do plano

- **Sem prefetch de membros em `settings/page.tsx`.** O plano pedia; cortei porque faria toda visita à Configuração pagar uma chamada que só a seção Membros usa. A seção carrega no cliente ao abrir.
- **Seção de cor sem a chave `settings.columnColors.*` do plano.** Usei `settings.stageSettings.colors.{title,description}` e o rótulo de cada select é o nome da coluna. Em vez de `activity.fields.colorDefault`, a Atividade usa `activity.values.automatic`, no mesmo molde dos outros valores. `nav.mobileMenu` ficou com `{open,title,description,sections,you}` (sem `close`: o `Sheet` traz o próprio).
- **Cor dentro do formulário "Limites e aprovação".** Os selects de cor ficam no mesmo formulário e vão no mesmo `PATCH`; por isso o título da seção virou "Limites, aprovação e cores" e o botão "Salvar alterações".
- **Salvar na linha do título só na seção Fonte.** `SettingsSection` ganhou `actions`, mas os botões de salvar dos formulários de Etapas, Fluxo e Descoberta continuam no rodapé de cada formulário (mover exigia refatorar o `Footer` dentro do `<form>`).
- **Histórico lateral com `sticky`, não com rolagem por coluna.** O corpo do modal continua rolando como um todo; o `aside` do histórico fica `sticky top-0` com o painel rolando por dentro (`placement="side"`). O plano pedia rolagem independente das duas colunas. O título e a meta do card ficam acima das duas colunas, não só à esquerda.
- **`/members` e `/activity` mantêm entrada em `panelTitles.ts` e `generateMetadata`** nas páginas de redirect, porque `panelTitles.test.ts` reprova página sem registro.
- **Aviso "sem runner" ficou no diálogo de Nova tarefa.** Saíram os passos e a linha do runner; o aviso de que nenhum runner está online é estado de erro que desabilita o botão.
- **`countRuns` apagado** (e seu caso de teste), já que só `BoardSummaryLine` o usava.

## Decisões em aberto / pendências

Nenhuma bloqueando. As decisões de produto do plano (D2, D3, D9, D10, D13, D14) seguem para revisão; implementei como decidido. Dois detalhes novos de copy que o revisor pode querer olhar: o texto das 10 respostas da Ajuda (escrito a partir de `docs/board/ARCHITECTURE.md` e `roles.ts`) e os títulos novos da seção de limites.

## Validação

- `pnpm turbo run typecheck`: 13 de 13 workspaces ok.
- `pnpm check`: limpo (depois de `pnpm fix`).
- `pnpm --filter @repo/kanban-contract test`: 27 arquivos, 474 testes ok.
- `pnpm --filter api test`: 148 arquivos, 1948 testes ok (rodado antes das últimas mudanças só de app e i18n; a API não mudou depois).
- `pnpm --filter app test`: 172 arquivos, 1425 testes ok.
- `pnpm --filter api test apiErrorCodes`: ok.
- Contraste da paleta: script Python próprio (conversão OKLCH → sRGB linear → luminância relativa) deu 9,9 a 10,2 nos oito pares no tema claro e 9,4 a 9,5 no escuro. É cálculo sobre os valores dos tokens, não medição na tela.
- Não subi app nem emulador; nenhum smoke local.

## A verificar no `/test`

Instrumento sugerido entre parênteses; nada abaixo foi medido por mim.

1. A 2560×1440 a borda inferior das colunas fica a até 16 px do rodapé e a página não ganha rolagem vertical (a conta `md:-mb-4` contra o `pb-8` do `Container` é teórica). Medir `getBoundingClientRect()` das colunas e `document.scrollingElement.scrollHeight` com `agent-browser eval`.
2. Sem barra horizontal quando as colunas cabem; nenhuma coluna passa de 24rem num board com 3 etapas; com muitas etapas, a barra horizontal fica na borda inferior do board (`--board-top` acompanha a busca quando quebra linha).
3. 390 px: barra só com a marca, botão flutuante sem cobrir conteúdo útil, indicador de não lida, menu lateral com seções e itens do usuário, busca + visualização + sincronizar + nova tarefa numa linha, breadcrumb oculto.
4. Tooltip do Sincronizar mostra o horário (ou "nunca") ao passar o ponteiro e ao focar por Tab.
5. Contraste real dos títulos coloridos nas 8 cores, nos dois temas, no kanban, na Lista, no detalhe e na busca (`impeccable audit` ou medição por `getComputedStyle`).
6. Arrastar um PDF para o meio do diálogo: anexa, destaque aparece e some sem piscar sobre os campos (o contador de `dragenter`/`dragleave` só foi coberto em jsdom), arquivo inválido mostra o erro. A camada de destaque é `absolute` dentro de um diálogo que rola: conferir se cobre o diálogo inteiro quando há rolagem.
7. Detalhe em modal e em painel: nenhuma dica ao abrir; Tab até o seletor mostra. O teste jsdom confere só que o foco cai no `dialog`.
8. Histórico lateral: largura, `sticky`, botão de recolher na borda sem cortar, persistência ao fechar, abrir outra tarefa e recarregar; modal a 1280 px e a 2560 px; rascunho com o mesmo layout.
9. "Tentativa N de M" e Parar na mesma linha no canto superior direito com execução ativa; o motivo da parada debaixo, sem estourar o `PageHeader` em 1024 px.
10. Aba "Pedido" renderiza título e lista em markdown.
11. Arrastar card entre colunas continua funcionando com as colunas em altura cheia.
12. Cor: board recém-semeado colorido; dono troca Rascunhos e uma etapa; Atividade registra "Cor de X: automática → Âmbar"; `viewer` e `operator` veem os selects desabilitados (jsdom cobre o `disabled`, não o visual).
13. Configuração: menu `sticky` abaixo da navbar ao rolar, conteúdo com largura de leitura, Membros e Atividade no menu; `/boards/<id>/members` e `/activity` caem na seção certa com o locale (`curl -I` para ver o `307` e o `Location`, e navegador); papel sem gestão não vê Atividade.
14. Ajuda: item no menu do usuário abre `/help` dentro e fora de um board; Credenciais sem "Como as execuções rodam".
15. Notificações do navegador continuam chegando com a janela estreita (o hook agora vive em `BrowserNotificationsBridge`, montado uma vez na `Navbar`).
16. `pnpm e2e` (`boardFlow.spec.ts`): o convite de membro agora acontece em `settings?section=members`; não rodei o e2e.

## Lacunas de teste conhecidas

- Sem teste para `BoardBreadcrumb`, `useFillViewport` (só o stub de `ResizeObserver`), `DetailHistoryAside` (a preferência tem teste; o componente não) e `HelpClient`.
- Sem teste de componente do layout de detalhe lado a lado (`CardPageBody` com `mode === "modal"`).
- A rota `PATCH stage-settings` com `colors` roda com repositório e guard mockados; o documento real no Firestore não foi lido de volta (campo novo num documento que já tem teste contra emulador, mas `test:emulator` não foi executado).

## Skills de design

Telas tocadas e o que as skills decidiram, sem validação visual:
- Barra e menu do celular: reaproveitei `Sheet`, `Button`, `ModeToggle`; botão flutuante com ponto `bg-signal`, `aria-label` e foco visível herdados do `Button`.
- Colunas e chips: cor só em fundo de título, com o nome escrito ao lado (a cor nunca é o único sinal), tokens `--lane-*` com croma baixo para não competir com `--signal`.
- Diálogo de nova tarefa: destaque pontilhado em `signal` com `pointer-events-none`; fallback de `prefers-reduced-motion` não se aplica (sem animação nova).
- Detalhe: transição de largura do histórico só com `motion-safe`, 200 ms `ease-out`; recolher por botão com `aria-expanded` e `aria-controls`.
- Ajuda: `Accordion` do design system, estados de carregando, vazio e erro não se aplicam (texto estático do dicionário).

## Retrabalho após o `/test`

Corrigidos os quatro defeitos do relatório de teste e feito o merge de `origin/main`.

- `useFillViewport` observa também os irmãos acima do quadro e as mudanças no DOM, então `--board-top` acompanha o aviso do backlog que aparece depois de Sincronizar.
- `MobileNavMenu` fecha o painel quando a rota muda.
- `NewSpecDialog`: a rolagem passou para um contêiner interno, e a camada de soltar arquivo cobre o diálogo inteiro.
- `BoardColumn`: contagem com `opacity-85` em vez de `opacity-70`.
- Merge da `main` com um conflito em `BoardClient.tsx` (resolvido mantendo `canPauseDispatches` e as cores); `countRuns` voltou a `hasActiveRun.ts`.

Instrumentos: `pnpm check` limpo, `pnpm turbo run typecheck` 13 de 13, `pnpm --filter app test` 1462 testes passando. Sem medição no navegador: contraste da contagem, camada com diálogo rolado, `--board-top` após Sincronizar e fechamento do painel ficam para o `/test`.
