# Revisão: refazer o visual e a experiência do board

Escopo: todo o working tree da branch (≈190 entradas em `git status`), lido contra a spec
`specs/features/design-overhaul.md` e o `develop/handoff.md`. A revisão foi feita lendo o código e rodando os
gates estáticos. Ninguém subiu o app nem abriu browser nesta etapa.

## Branch

- Nome resolvido: `feat/design-overhaul`. A mudança cruza `apps/app`, vários pacotes, `.claude`, `specs` e
  `docs`, então o projeto fica omitido.
- Origem: renomeada com `git branch -m` a partir de `guilhermebittelbrunn/chore-claude-design-skills`, que
  apontava para o mesmo commit de `origin/main` (`1044ed8`), não tinha commit próprio, upstream nem branch
  remota com o mesmo nome. O nome antigo não passava no padrão.
- Validação do nome: `branch OK: feat/design-overhaul` no regex de `.claude/rules/git-commits.md`.
- `STATE.md` e `specs/BACKLOG.md` foram atualizados com o nome novo (o backlog citava
  `guilhermebittelbrunn/turban`).

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| 🟡 | `packages/design-system/__tests__/actionMenu.test.tsx` | A reescrita do teste caiu de 21 casos para 6. Saíram os que cobriam teclado (Enter no item de excluir, foco no cancelar ao abrir, foco de volta ao gatilho depois de confirmar, cancelar e Escape, clique fora). O componente novo não devolve o foco ao gatilho de forma explícita; depende do padrão do Radix com `DropdownMenu modal={false}` (`action-menu.tsx:72`) abrindo o `AlertDialog` a partir de `onSelect` (`action-menu.tsx:107`). | Aberto. Vai para "Verificar no `/test`" e para as lacunas de teste. |
| 🟡 | `packages/design-system/components/ui/action-menu.tsx:138` | O botão de confirmar chama `onDelete()` e fecha na hora. O componente antigo esperava a promessa e mostrava carregando. Nenhum chamador atual devolve promessa (`BoardMembersTable`, `CardEventItem`), e o tipo é `() => void`. | Sem correção: mudança de contrato documentada aqui. |
| 🟡 | `packages/design-system/components/ui/action-menu.tsx:119` | Sem descrição (o convite pendente em `BoardMembersTable.tsx:124` passa `""`), o `AlertDialogContent` ficava com `aria-describedby` apontando para um id inexistente e o Radix avisa no console. | Corrigido. |
| 🟡 | `packages/security/middleware.ts`, `runDialogFocus.ts`, `docs/GLOSSARY.md`, `docs/SECURITY.md`, `docs/feature-analysis-guide.md`, `.claude/agents/analista-qa.md`, `apps/app/CLAUDE.md` | Texto ainda descrevia o antd (Table "antd por baixo", CSS-in-JS do antd no `style-src`, dropdown do antd no foco) e o `SettingsSection` com `h3` fixo. | Corrigido. |
| 🟢 | `packages/design-system/components/ui/index.ts` | `export * from './github-icon'` colado na mesma linha do export anterior. | Corrigido. |
| 🟢 | `packages/internationalization/translations/components/ui/table.ts` | Chave `components.table.loading` criada e não usada em lugar nenhum. | Removida. |
| 🟢 | `apps/app/__tests__/tableLoadMore.test.tsx` | Stub de `window.matchMedia` sem uso depois da saída do antd, com comentário falso ("o theme provider lê no mount"). `boardMembersChangeRole.test.tsx` renderiza a mesma `Table` sem stub. | Removido. |
| 🟢 | `packages/design-system/components/ui/sheet.tsx` | `bg-background` e `bg-popover` na mesma string, e a curva do drawer repetida em valor literal quando o token `--ease-drawer` existe. | Corrigido. |
| 🟢 | `apps/app/app/layout.tsx:24` | `theme-color` segue `prefers-color-scheme`. A spec pede "acompanhando o tema"; com o tema escolhido no app diferente do sistema, a barra do navegador fica com a cor do outro tema. | Decisão em aberto. |
| 🟢 | `.claude/skills/founder-*` | Onze skills de negócio versionadas; a própria spec diz que só a `founder-brand` se aplica. Cada uma entra na lista de skills de toda sessão. | Decidido: só a `founder-brand` ficou. |
| ✅ | `apps/app`, `packages/design-system` | Nenhum `transition-all`, nenhuma cor de paleta Tailwind solta e nenhum hex em `.tsx` do app. Nenhum import de `antd`, `react-toastify`, `react-icons` ou `@radix-ui/react-icons` sobrou; o lockfile não tem mais esses pacotes. | |
| ✅ | i18n | As chaves novas estão em uso (`skipToContent`, `headline`, `promise`, `notFound.code`, `cardDetail.details`, `inColumn`, `artifacts.title`, `sourceTitle`, `stagesTitle`, `table.empty`) e a removida (`enterWithYourAccount`) não tem leitor. Nenhuma string literal nova em JSX. | |
| ✅ | `apps/e2e` | Os testes usam papéis e textos vindos do dicionário; nenhum seletor de classe nem texto fixo que a mudança de copy quebre. O `accountSettings.spec.ts` procura `h2` com o nome da aba, que continua `h2`. | |
| ✅ | `.claude/skills/design-taste-frontend/SKILL.md` | O hook `Stop` só roda quando a skill está ativa; o `gate.mjs` sai com 0 na hora se não existe `.taste-skill/build.json`. Nada no projeto aciona a skill sozinho, e não há `settings.json` alterado. Nenhum segredo nas skills (busca por padrões de chave e token). | |

## Correções aplicadas

- `packages/design-system/components/ui/action-menu.tsx`: sem descrição, o `AlertDialogContent` recebe
  `aria-describedby={undefined}`.
- `packages/design-system/components/ui/index.ts`: export do `github-icon` em linha própria, com quebra no fim do
  arquivo.
- `packages/design-system/components/ui/sheet.tsx`: fica só `bg-popover` e a curva vira `ease-(--ease-drawer)`.
  O resultado visual é o mesmo.
- `packages/internationalization/translations/components/ui/table.ts`: sai `loading`.
- `apps/app/__tests__/tableLoadMore.test.tsx`: sai o stub de `matchMedia`.
- `packages/security/middleware.ts` e `boards/(components)/runDialogFocus.ts`: comentários sem antd.
- `docs/GLOSSARY.md`, `docs/SECURITY.md`, `docs/feature-analysis-guide.md`, `.claude/agents/analista-qa.md`:
  sem a orientação de checar o tema do "Table antd".
- `apps/app/CLAUDE.md`: `SettingsSection` com `h2` por padrão e `headingLevel={3}` nas abas da conta.
- `specs/BACKLOG.md` e `STATE.md`: branch `feat/design-overhaul`.

## Raio de impacto

- `Button`: tamanhos menores (`default` de 36 para 32 px, `sm` de 32 para 28, `icon` de 36 para 32) e
  `outline` igual a `secondary`. Atinge todo botão do app.
- `Badge`: variantes novas (`neutral`, `info`, `success`, `warning`), `destructive` virou fundo suave, raio de
  4 px, props `dot` e `pulse`. Consumidores: `CardStateBadge`, `CycleStatusBadge`, `draftCardStatus`,
  `SpecStatusBadge`, `CardPullRequest`, `CardRunControls`, `BoardCardItem`, `CardDetailClient`.
- `Table`: mesma API de props usada no app (`columns`, `dataSource`, `rowKey`, `loading`, `locale.emptyText`,
  `pagination={false}`, busca, atualizar, carregar mais). Some o que vinha do antd: ordenação, paginação
  automática de 10 linhas, `onChange`, `scroll`. Consumidores: `BoardMembersTable`, `BoardStagesTable`,
  `BoardCyclesClient`; todos já passavam `pagination={false}`.
- `ActionsMenu`: mesma assinatura. Consumidores: `BoardMembersTable`, `CardEventItem`, `CardMoveMenu`. Abre no
  `pointerdown` (testes ajustados) e o gatilho virou reticências horizontais.
- `useAlert`: mesma assinatura, agora com sonner. Muda a posição (canto inferior direito), a duração padrão
  (3 s para o padrão do sonner) e some a barra de progresso.
- `globals.css`: todos os tokens de cor, raio e o `:focus-visible` global com contorno em `--ring`.
- Sem mudança em `@repo/sdk`, `@repo/kanban-contract`, `apps/api` ou Firestore.

## Verificar no `/test`

Em ordem de risco.

1. Foco do `ActionsMenu` pelo teclado; 15 dos testes que saíram cobriam isso. Repro: no detalhe do card,
   Tab até o menu de um comentário próprio, Enter, seta até "Excluir", Enter. Esperado: o diálogo abre com o
   foco em "Cancelar"; Enter em "Cancelar" fecha e o foco volta ao gatilho; repetir com Escape; repetir
   confirmando. Conferir também que o Enter que escolhe o item não aciona o botão do diálogo.
2. Toasts do sonner nos dois temas e por cima da barra fixa de ações. Repro: salvar o perfil na conta
   (sucesso) e errar a senha no login do emulador (erro), em claro e escuro, em 390 px; o toast no canto
   inferior direito não pode cobrir o botão de salvar.
3. Contraste AA dos tokens novos no navegador, não só no `themeContrast.test.ts`: `pnpm e2e` roda o axe em
   claro e escuro (`a11yDark.spec.ts`). Atenção a `text-warning` sobre `bg-warning/10` nos selos.
4. Quadro em 390 px: colunas com rolagem lateral e snap (`BoardColumns.tsx:199`), sem rolagem lateral da página.
5. Arrastar card entre colunas: contorno tracejado no destino e card arrastado com opacidade.
6. Detalhe do card: a linha de execução some quando não há estado, motivo nem botão
   (`not-has-[button,p,span]:hidden`, `CardDetailClient.tsx:165`); os artefatos saíram da aba e foram para o
   painel lateral (`CardDetailClient.tsx:288`) e devem aparecer só uma vez.
7. Foco visível: o `:focus-visible` global (`globals.css:215`) soma com os `ring` dos componentes. Conferir que
   nenhum controle mostra dois anéis.
8. `prefers-reduced-motion` (`globals.css:230`): popover, menu e diálogo sem deslocamento nem escala, só
   opacidade.
9. Percorrer as telas da lista do handoff em claro, escuro e 390 px: quadro, detalhe do card, rascunho, lista
   de boards, novo board, membros, credenciais, configuração, ciclos, conta, login e 404.

## Lacunas de teste

Lacunas que o handoff listava:

- Validação visual (claro, escuro, 390 px): continua aberta, é a lista acima.
- Menu de ações (abrir, excluir, cancelar): coberta só no caminho do mouse. Continua aberta para teclado e
  foco.
- Toasts do sonner: o `alertTheme.test.ts` cobre o mapeamento de `useAlert` para `toast.*`; a aparência
  continua aberta.

Novas:

- `Table` nativa: não há teste das linhas de esqueleto com `loading`, do texto de vazio padrão
  (`components.table.empty`) nem de `rowKey` em função. O `tableLoadMore.test.tsx` cobre busca e carregar mais.
- `Badge` com `dot` e `pulse`: sem teste, inclusive a regra de não desenhar o ponto com `asChild`.
- `CardDetailClient`: sem teste da nova divisão (linha de execução escondida, artefatos no painel lateral,
  aba de artefatos só no rascunho).
- `RunnerCommandLine` com `labels` próprios (usado pelo `BoardsFirstAccess`): sem teste.
- `SettingsSection` com `headingLevel={3}`: o teste cobre só o padrão.

## Decisões

Respondidas pelo usuário depois da revisão:

1. `theme-color` continua seguindo o tema do sistema operacional. A decisão foi registrada na spec.
2. Das skills do Founder, só a `founder-brand` fica versionada. As outras dez saíram de `.claude/skills/`.
3. Os dois commits de `internationalization` vão para o começo do plano, antes do código que lê as chaves novas.
   Assim cada commit passa typecheck e teste sozinho. O projeto tem só o dicionário pt-br, então esses commits
   são apenas os textos.

Também depois da revisão, o orquestrador corrigiu a devolução de foco do `ActionsMenu`: o `AlertDialogContent`
recebe `onCloseAutoFocus` e devolve o foco ao botão do menu, e o `actionMenu.test.tsx` ganhou o caso
correspondente. A suíte inteira passou em seguida (`pnpm turbo run lint typecheck test`, 27 de 27 tarefas).

## Gates estáticos

Rodados depois das correções, com cache do turbo:

- `pnpm --filter app typecheck`: sem erro.
- `pnpm --filter @repo/design-system typecheck`: sem erro.
- `pnpm check`: 958 arquivos, sem erro.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes passando.

O revisor não rodou a suíte; o orquestrador rodou depois das correções (ver "Decisões").

## Plano de commits

Um commit por pacote ou app, na ordem internationalization, design system, security, app, tooling, specs, docs
e artefato da feature. Os textos vêm primeiro porque a `Table` e as telas leem chaves novas. O `pnpm-lock.yaml` vai no commit que tira as últimas dependências (`react-icons`
e `react-toastify` do app).

1. `feat(internationalization): table empty state and direct delete confirmation copy`
   - `packages/internationalization/translations/components/ui/action-menu.ts`
   - `packages/internationalization/translations/components/ui/table.ts`
2. `feat(internationalization): copy for the redesigned app screens`
   - `packages/internationalization/translations/apps/app/pages/common/account.ts`
   - `packages/internationalization/translations/apps/app/pages/common/boards.ts`
   - `packages/internationalization/translations/apps/app/pages/common/notFound.ts`
   - `packages/internationalization/translations/apps/app/pages/landing/index.ts`
   - `packages/internationalization/translations/apps/app/pages/navbar/index.ts`
   - `packages/internationalization/translations/apps/app/pages/signIn/index.ts`
3. `feat(design-system): warm neutral tokens, signal accent and motion curves`
   - `packages/design-system/styles/globals.css`
   - `packages/design-system/__tests__/themeContrast.test.ts`
4. `feat(design-system): restyle button, badge and card`
   - `packages/design-system/components/ui/button.tsx`
   - `packages/design-system/components/ui/badge.tsx`
   - `packages/design-system/components/ui/card.tsx`
   - `packages/design-system/__tests__/button.test.tsx`
5. `style(design-system): restyle form controls`
   - `packages/design-system/components/ui/input.tsx`
   - `packages/design-system/components/ui/textarea.tsx`
   - `packages/design-system/components/ui/select/components/select.tsx`
   - `packages/design-system/components/ui/native-select.tsx`
   - `packages/design-system/components/ui/label.tsx`
   - `packages/design-system/components/ui/checkbox.tsx`
   - `packages/design-system/components/ui/radio-group.tsx`
   - `packages/design-system/components/ui/radio-group-input.tsx`
   - `packages/design-system/components/ui/switch.tsx`
   - `packages/design-system/components/ui/toggle.tsx`
   - `packages/design-system/components/ui/input-group.tsx`
   - `packages/design-system/components/ui/input-otp.tsx`
   - `packages/design-system/components/ui/combobox.tsx`
6. `style(design-system): overlays open from their trigger with shorter motion`
   - `packages/design-system/components/ui/dialog.tsx`
   - `packages/design-system/components/ui/alert-dialog.tsx`
   - `packages/design-system/components/ui/sheet.tsx`
   - `packages/design-system/components/ui/drawer.tsx`
   - `packages/design-system/components/ui/dropdown-menu.tsx`
   - `packages/design-system/components/ui/popover.tsx`
   - `packages/design-system/components/ui/tooltip.tsx`
   - `packages/design-system/components/ui/hover-card.tsx`
   - `packages/design-system/components/ui/context-menu.tsx`
   - `packages/design-system/components/ui/menubar.tsx`
   - `packages/design-system/components/ui/navigation-menu.tsx`
7. `style(design-system): restyle skeleton, empty state, tabs and theme toggle`
   - `packages/design-system/components/ui/skeleton.tsx`
   - `packages/design-system/components/ui/empty.tsx`
   - `packages/design-system/components/ui/item.tsx`
   - `packages/design-system/components/ui/progress.tsx`
   - `packages/design-system/components/ui/tabs.tsx`
   - `packages/design-system/components/ui/accordion.tsx`
   - `packages/design-system/components/ui/scroll-area.tsx`
   - `packages/design-system/components/ui/sidebar.tsx`
   - `packages/design-system/components/ui/cookie-consent.tsx`
   - `packages/design-system/components/ui/mode-toggle.tsx`
   - `packages/design-system/components/ui/github-icon.tsx`
   - `packages/design-system/components/ui/index.ts`
8. `refactor(design-system): rebuild Table on a native table`
   - `packages/design-system/components/ui/table.tsx`
9. `refactor(design-system): rebuild ActionsMenu on the Radix dropdown and alert dialog`
   - `packages/design-system/components/ui/action-menu.tsx`
   - `packages/design-system/__tests__/actionMenu.test.tsx`
10. `refactor(design-system): send alerts through sonner and drop antd and react-toastify`
   - `packages/design-system/hooks/useAlert.ts`
   - `packages/design-system/components/ui/sonner.tsx`
   - `packages/design-system/index.tsx`
   - `packages/design-system/providers/antd-app.tsx`
   - `packages/design-system/__tests__/antdLocale.test.tsx`
   - `packages/design-system/__tests__/antdTheme.test.tsx`
   - `packages/design-system/package.json`
11. `chore(security): update the inline style rationale without antd`
   - `packages/security/middleware.ts`
12. `feat(app): restyle the page shell and navbar`
   - `apps/app/shared/components/ui/Container.tsx`
   - `apps/app/shared/components/ui/Footer.tsx`
   - `apps/app/shared/components/ui/FormSkeleton.tsx`
   - `apps/app/shared/components/ui/FullScreenLoader.tsx`
   - `apps/app/shared/components/ui/Header.tsx`
   - `apps/app/shared/components/ui/LoadErrorState.tsx`
   - `apps/app/shared/components/ui/Navbar.tsx`
   - `apps/app/shared/components/ui/PageFormFooter.tsx`
   - `apps/app/shared/components/ui/PageHeader.tsx`
   - `apps/app/shared/components/ui/PageSkeleton.tsx`
   - `apps/app/shared/components/ui/ProfileDropdown.tsx`
   - `apps/app/shared/components/ui/SettingsSection.tsx`
   - `apps/app/shared/components/ui/TableSkeleton.tsx`
   - `apps/app/shared/components/ui/pageLayout.ts`
   - `apps/app/shared/components/ui/BrandMark.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/layout.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/loading.tsx`
   - `apps/app/__tests__/pageShell.test.tsx`
   - `apps/app/__tests__/settingsSection.test.tsx`
   - `apps/app/__tests__/tableLoadMore.test.tsx`
13. `feat(app): restyle sign-in, landing and not-found pages`
   - `apps/app/app/[locale]/(landing)/page.tsx`
   - `apps/app/app/[locale]/(unauthenticated)/layout.tsx`
   - `apps/app/app/[locale]/(unauthenticated)/sign-in/components/SignInForm.tsx`
   - `apps/app/shared/components/ui/NotFoundPage.tsx`
14. `chore(app): mount sonner toasts, set theme-color and drop react-toastify and react-icons`
   - `apps/app/app/layout.tsx`
   - `apps/app/app/styles.css`
   - `apps/app/package.json`
   - `pnpm-lock.yaml`
   - `apps/app/__tests__/alertTheme.test.ts`
   - `apps/app/__tests__/stylesLayerOrder.test.ts`
15. `style(app): restyle account settings`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountPreferencesForm.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountProfileForm.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountTabs.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(pages)/(home)/loading.tsx`
16. `feat(app): map card, cycle, draft and spec states to semantic badges`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardStateBadge.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleStatusBadge.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/draftCardStatus.ts`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecStatusBadge.tsx`
17. `feat(app): restyle the board columns and cards`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardBacklogEmpty.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCard.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumn.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumns.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardListView.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSectionNav.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSummaryLine.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardSyncSkipped.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardViewToggle.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardMoveMenu.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardRunControls.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DraftCardControls.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NewSpecDialog.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/NotReadyCards.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/TriggerStageDialog.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/runDialogFocus.ts`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/BoardClient.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/loading.tsx`
   - `apps/app/__tests__/boardColumnsMove.test.tsx`
   - `apps/app/__tests__/boardListView.test.tsx`
   - `apps/app/__tests__/draftCardControls.test.tsx`
18. `feat(app): lay the card page out as a document with a details sidebar`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/CardDetailSkeleton.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cards/[slug]/loading.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardArtifacts.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardEventItem.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardPullRequest.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardQuestions.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardTimeline.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecMarkdown.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecDraftDetail.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DraftAttachmentList.tsx`
19. `style(app): restyle the boards list, first access and new board wizard`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/(home)/BoardsListClient.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/(home)/loading.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/new/NewBoardClient.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardsFirstAccess.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerCommandLine.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RepositoryPicker.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumnsPreview.tsx`
20. `style(app): restyle members, credentials, runners and scheduled tasks`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/members/loading.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/credentials/BoardCredentialsClient.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/credentials/loading.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardMembersTable.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/InviteMemberForm.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardRolesGuide.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerList.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RunnerRegistrationPanel.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ScheduledTaskTable.tsx`
21. `style(app): restyle board settings`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/settings/BoardSettingsClient.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/settings/loading.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardConfigFileCard.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardConfigIssues.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardRulesSummary.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardStagesTable.tsx`
22. `style(app): restyle cycle list, detail and new cycle screens`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/BoardCyclesClient.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/loading.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/[cycleId]/loading.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/new/NewCycleClient.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/new/loading.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleActivity.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleDecisions.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleProgressTable.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleSpecPicker.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleSummary.tsx`
23. `chore(claude): vendor design, motion and brand skills`
   - `.claude/skills/animation-vocabulary/`
   - `.claude/skills/anti-ui-slop/`
   - `.claude/skills/design-taste-frontend/`
   - `.claude/skills/emil-design-eng/`
   - `.claude/skills/founder-brand/`
   - `.claude/skills/improve-animations/`
   - `.claude/skills/review-animations/`
   - `.claude/skills/ui-design/`
24. `chore(claude): pin web-design-guidelines rules to a bundled snapshot`
   - `.claude/skills/web-design-guidelines/SKILL.md`
   - `.claude/skills/web-design-guidelines/references/`
25. `docs(claude): document the design skills and the new page shell`
   - `CLAUDE.md`
   - `apps/app/CLAUDE.md`
   - `.claude/agents/analista-qa.md`
26. `docs(specs): add the design-overhaul spec`
   - `specs/features/design-overhaul.md`
   - `specs/BACKLOG.md`
27. `docs: point design docs to the new tokens and drop antd references`
   - `docs/design/README.md`
   - `docs/GLOSSARY.md`
   - `docs/SECURITY.md`
   - `docs/feature-analysis-guide.md`
28. `docs(features): design-overhaul`
   - `docs/features/design-overhaul/`

## Commits realizados

Vinte e oito commits na branch `feat/design-overhaul`, na ordem do plano, cada um conferido com
`git show --stat` contra a lista de arquivos. O registro desta seção entra num commit à parte, logo depois.

- `afbfb4a` feat(internationalization): table empty state and direct delete confirmation copy
- `20d43e1` feat(internationalization): copy for the redesigned app screens
- `59a32c3` feat(design-system): warm neutral tokens, signal accent and motion curves
- `19dab21` feat(design-system): restyle button, badge and card
- `f6819b9` style(design-system): restyle form controls
- `6aa6411` style(design-system): overlays open from their trigger with shorter motion
- `072b2d0` style(design-system): restyle skeleton, empty state, tabs and theme toggle
- `4a2d7a4` refactor(design-system): rebuild Table on a native table
- `b93174e` refactor(design-system): rebuild ActionsMenu on the Radix dropdown and alert dialog
- `c59f377` refactor(design-system): send alerts through sonner and drop antd and react-toastify
- `1f672c6` chore(security): update the inline style rationale without antd
- `b2d2a53` feat(app): restyle the page shell and navbar
- `90e8ba3` feat(app): restyle sign-in, landing and not-found pages
- `7a590ed` chore(app): mount sonner toasts, set theme-color and drop react-toastify and react-icons
- `4e6a5bb` style(app): restyle account settings
- `9e3a878` feat(app): map card, cycle, draft and spec states to semantic badges
- `d687b06` feat(app): restyle the board columns and cards
- `0ee9d90` feat(app): lay the card page out as a document with a details sidebar
- `c8f16b9` style(app): restyle the boards list, first access and new board wizard
- `3b68360` style(app): restyle members, credentials, runners and scheduled tasks
- `59e23f9` style(app): restyle board settings
- `e2890f5` style(app): restyle cycle list, detail and new cycle screens
- `7758bea` chore(claude): vendor design, motion and brand skills
- `82e0018` chore(claude): pin web-design-guidelines rules to a bundled snapshot
- `a66e849` docs(claude): document the design skills and the new page shell
- `d9cbc2c` docs(specs): add the design-overhaul spec
- `95a14f1` docs: point design docs to the new tokens and drop antd references
- `66478a4` docs(features): design-overhaul

Push: enviado para `origin/feat/design-overhaul` com a confirmação do usuário, junto com o commit deste registro. Nenhuma PR foi aberta.

## Segunda rodada (depois do `/test`)

Revisão do working tree que o `/test` deixou: cinco correções de produção, seis arquivos de teste e os artefatos
do QA. Fonte das medidas do QA: `test/report.md`.

### Branch

`feat/design-overhaul`, reutilizada. Já existe no remoto com 29 commits e passou no regex de nome na primeira
rodada; não foi renomeada nem recriada.

### Achados

| Sev. | Onde | Achado | Ação |
|------|------|--------|------|
| ✅ | `packages/design-system/styles/globals.css:31-34` | Só o `:root` mudou (`--destructive`, `--destructive-foreground`, `--success`, `--warning`); o bloco `.dark` é idêntico ao do `HEAD`. Recalculei por fora, com a mesma fórmula do teste: todos os tons passam AA no claro e no escuro, sobre o fundo puro e sobre a tinta de 10% em `background`, `card` e `muted` | nenhuma |
| 🟢 | `packages/design-system/styles/globals.css:31-34` | A folga no claro é pequena: `success` sobre a tinta em `muted` fica em 4,51:1 e `signal` em 4,55:1. Qualquer clareamento futuro desses tokens derruba o teste, que é o que se quer | registrado |
| 🟢 | `packages/design-system/styles/globals.css:39-41` | `--chart-2`, `--chart-3` e `--chart-4` do claro eram cópia literal dos tons de estado e ficaram com os valores antigos (0,52, 0,55, 0,55). Nenhum arquivo além do `globals.css` usa `chart-*`, então não há efeito visível | sem correção; alinhar quando houver gráfico |
| ✅ | `packages/design-system/components/ui/badge.tsx:58-68` | Com `asChild`, o `Slot` recebe só o filho; antes recebia `[null, filho]` e quebrava. Nenhum componente usa `destructive-foreground`; o botão `destructive` usa `text-white`, que ganha contraste com o vermelho mais escuro | nenhuma |
| 🟢 | `packages/design-system/components/ui/badge.tsx:65` | `asChild` com `dot` descarta o ponto sem aviso. O comportamento está coberto por teste e o comentário explica o motivo | nenhuma |
| ✅ | `packages/design-system/components/ui/tabs.tsx:66` | `outline-none` com `focus-visible:ring-2 ring-ring` segue o padrão do `button.tsx` | nenhuma |
| 🟢 | `packages/design-system/components/ui/tabs.tsx:66` | Com `outline-none`, o modo de cores forçadas do Windows não mostra foco, porque o anel é `box-shadow`. Vale para o `Button` e outros componentes do pacote; `outline-hidden` resolveria, mas é decisão para o pacote inteiro | registrado, fora do escopo |
| ✅ | `apps/app/.../boards/(components)/BoardColumns.tsx:199` | O `relative` não muda o bloco de contenção de mais nada: o único `absolute` dentro da faixa é o `sr-only` da contagem (`BoardColumn.tsx:111`), e o `containerRef` não usa `offsetLeft`/`offsetParent` | nenhuma |
| ✅ | `apps/app/app/styles.css:32-44` | O seletor (especificidade 0,3,1) vence o do sonner 2.0.7 (0,2,0); `--offset-bottom`, `--mobile-offset-bottom` e o corte de 600 px batem com o CSS do pacote. A barra fixa tem cerca de 57 px (`py-3`, botão `h-8`, borda), abaixo dos 4 rem | nenhuma |
| 🟢 | `apps/app/.../boards/(components)/CardQuestions.tsx:196-199` | A barra das perguntas é `md:static` mas mantém `data-sticky-action-bar` no desktop, então ali o toast sobe 4 rem sem barra fixa. Só desloca o toast, não cobre nada; o `scroll-pb-20` do `layout.tsx:66` já usa o mesmo atributo do mesmo jeito | registrado |
| 🟡 | `packages/internationalization/translations/components/ui/action-menu.ts:9` e `BoardMembersTable.tsx:114` | Confirmação de cancelar convite com "Cancelar" (fecha) ao lado de "Cancelar convite" (destrutivo). Em `main` os botões eram "Sim" e "Não"; a ambiguidade veio desta branch | decisão em aberto |
| ✅ | testes novos e alterados | Imports explícitos de `vitest`, sem `toBeInTheDocument`, textos tirados do dicionário real, nível jsdom. O teste renomeado do `SettingsSection` agora diz o que verifica (`h2` por padrão) | nenhuma |

### Correções aplicadas

Nenhuma. As cinco correções do `/test` estão certas e não encontrei defeito novo que coubesse corrigir sem decidir
copy.

### Raio de impacto

- Tokens: todo componente com `text-`, `bg-` ou `border-` de `success`, `warning` ou `destructive` no tema claro
  fica um pouco mais escuro. Texto sobre esses tons (só o `Button` destrutivo, com `text-white`) ganha contraste. O
  tema escuro não muda.
- `Badge`: o caminho sem `asChild` rende a mesma árvore de antes. Nenhum chamador usa `asChild` hoje.
- `TabsTrigger`: todas as abas do app perdem a borda `ring` e o contorno global no foco e ficam só com o anel.
- Toasts: qualquer página com `[data-sticky-action-bar]` (`Container`, `Footer` com `sticky`, `PageFormFooter`,
  `CardQuestions`).

### Verificar no `/test`

Nada novo. As três medidas que o jsdom não faz (largura do documento no quadro, toast acima da barra, anel único
da aba) já foram feitas no navegador pelo `/test`. Se a decisão de copy abaixo for aplicada, vale abrir de novo a
confirmação de cancelar convite e conferir os dois rótulos.

### Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| `CardDetailClient` sem teste da nova divisão | continua aberta; o `/test` mediu no navegador |
| Largura do quadro, toast acima da barra e anel da aba sem teste automatizado | continua aberta, por limite do jsdom; o `pnpm e2e` só reprova rolagem lateral em landing e login |
| As demais da primeira rodada | fechadas pelo `/test` |

### Artefatos do QA

- `test/report.md` e `test/criterios-aceite.md`: só aparecem `user@example.com` e `qa-design-overhaul@example.com`
  (domínio reservado) e os logins `qa-design` e `qa-writer` do emulador. A senha do seed é citada pelo lugar onde
  está (`docs/SETUP.md`), sem o valor. Nenhum token, chave ou nome de pessoa real.
- `test/e2e/` (89 prints): `git check-ignore -v` confirma a regra `docs/features/**/test/e2e/` do `.gitignore`
  (linha 302); `git status --untracked-files=all` lista só os dois `.md`.

### Decisão

O usuário escolheu "Manter convite" só na confirmação de cancelar convite. O `ActionsMenu` ganhou o campo
opcional `deleteLabels.cancel`, a tabela de membros passa `members.actions.keepInvite` quando o convite está
pendente, e as outras confirmações continuam com "Cancelar". Cobertura: um caso novo no `actionMenu.test.tsx` e
o `boardMembersCancelInvite.test.tsx`, que abre a confirmação de um convite pendente e confere os dois botões.
Depois da mudança, `pnpm check` (962 arquivos) e `pnpm turbo run lint typecheck test` (27 de 27 tarefas) passaram.

### Gates estáticos

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter @repo/design-system typecheck` | sem erro |
| `pnpm check` | 961 arquivos, sem erro |
| `pnpm --filter api test apiErrorCodes` | não rodado: o delta não toca i18n |

Os testes não foram rodados nesta revisão. Os números são os do `/test`: design system 16 arquivos e 163 testes,
app 101 e 791, `pnpm test` do root 14 de 14 tarefas.

### Plano de commits

Os textos vêm primeiro, como na primeira rodada, porque a tabela de membros lê a chave nova. O teste de teclado
do `ActionsMenu` que o QA escreveu vai no mesmo commit do campo novo, porque os dois estão no mesmo arquivo.

1. `feat(internationalization): name the button that keeps a pending invite`
   - `packages/internationalization/translations/apps/app/pages/common/boards.ts`
2. `fix(design-system): darken light state tones so badges reach WCAG AA on their tint`
   - `packages/design-system/styles/globals.css`
   - `packages/design-system/__tests__/themeContrast.test.ts`
3. `fix(design-system): render Badge asChild with its child alone`
   - `packages/design-system/components/ui/badge.tsx`
   - `packages/design-system/__tests__/badge.test.tsx`
4. `fix(design-system): draw a single focus ring on tab triggers`
   - `packages/design-system/components/ui/tabs.tsx`
5. `feat(design-system): let ActionsMenu label the button that keeps the record`
   - `packages/design-system/components/ui/action-menu.tsx`
   - `packages/design-system/__tests__/actionMenu.test.tsx`
6. `test(design-system): cover Table loading, empty and row key states`
   - `packages/design-system/__tests__/table.test.tsx`
7. `fix(app): keep the board column strip from widening the page`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumns.tsx`
8. `fix(app): lift toasts above the sticky action bar`
   - `apps/app/app/styles.css`
9. `feat(app): offer Keep invite when cancelling a pending invite`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardMembersTable.tsx`
   - `apps/app/__tests__/boardMembersCancelInvite.test.tsx`
10. `test(app): cover RunnerCommandLine labels and SettingsSection heading level`
   - `apps/app/__tests__/runnerCommandLine.test.tsx`
   - `apps/app/__tests__/settingsSection.test.tsx`
11. `docs(features): record design-overhaul QA and second review`
   - `docs/features/design-overhaul/STATE.md`
   - `docs/features/design-overhaul/review/review.md`
   - `docs/features/design-overhaul/test/criterios-aceite.md`
   - `docs/features/design-overhaul/test/report.md`

### Commits realizados (segunda rodada)

Onze commits na `feat/design-overhaul`, conferidos um a um com `git show --stat` contra o plano. O registro desta
seção entra num commit à parte, logo depois.

- `487c296` feat(internationalization): name the button that keeps a pending invite
- `ed84831` fix(design-system): darken light state tones so badges reach WCAG AA on their tint
- `a805e44` fix(design-system): render Badge asChild with its child alone
- `cacbcdb` fix(design-system): draw a single focus ring on tab triggers
- `8ca8bf8` feat(design-system): let ActionsMenu label the button that keeps the record
- `405f793` test(design-system): cover Table loading, empty and row key states
- `1cc05df` fix(app): keep the board column strip from widening the page
- `41b12e8` fix(app): lift toasts above the sticky action bar
- `9a0ec45` feat(app): offer Keep invite when cancelling a pending invite
- `bcb4903` test(app): cover RunnerCommandLine labels and SettingsSection heading level
- `fe4886d` docs(features): record design-overhaul QA and second review

Push: enviado para `origin/feat/design-overhaul` com a confirmação do usuário, junto com o commit deste registro. Nenhuma PR foi aberta.
