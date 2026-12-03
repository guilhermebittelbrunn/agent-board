# Revisão: ui-ux-polish

Data: 2026-12-02. Escopo: o working tree inteiro, que tem dois assuntos. O primeiro é o tooling de IA
(skills `hallmark`, `impeccable`, `ponytail` e `security-audit` copiadas para `.claude/skills/`, mais as
edições em agents, comandos, `CLAUDE.md`, `docs/AI-WORKFLOW.md`, `docs/TASK-PIPELINE.md` e `.gitignore`).
O segundo é a feature, nas quatro fatias do `develop/handoff.md`. O tooling foi conferido só quanto a
segredo, binário e `.gitignore`; o conteúdo das skills vendorizadas não foi revisado linha a linha.

## Branch

- Atual: `guilhermebittelbrunn/claude-feat-agent-skills`, criada pelo workspace do Orca a partir de `main`
  (`a55d0de`). Sem upstream e sem commit próprio.
- Regex do nome: **inválida**. O prefixo `guilhermebittelbrunn/` não é projeto do repo e `claude-feat-agent-skills`
  mistura tipo e título.
- O que foi feito: nada nesta revisão. A branch pertence ao workspace do Orca, então não foi renomeada.
- Proposta: `feat/ui-ux-polish`, criada a partir da branch atual. Passa no regex. A forma sem projeto é a
  certa porque o diff toca `apps/app`, três pacotes, `specs/` e o tooling `claude`. O usuário aprovou o nome, e quem cria a branch é o orquestrador do `/review`, antes do primeiro commit.

## Achados

| sev. | arquivo:linha | problema | ação |
|------|---------------|----------|------|
| 🔴 | `.claude/skills/impeccable/01-signin-dark.png` | Print da tela de login (1440x900) dentro da pasta da skill, idêntico byte a byte a `docs/features/ui-ux-polish/test/e2e/01-signin-dark.png`. Não é do upstream e não está no `.gitignore`, então entraria no commit das skills. | Arquivo apagado (a cópia em `test/e2e/` continua). |
| 🟡 | `apps/app/.../boards/(hooks)/useExpired.ts:11` | `setTimeout` com `NaN` ou com atraso acima de 2^31-1 ms dispara na hora, e o código de registro do runner aparecia como expirado. O relógio antigo tratava `NaN` como não expirado. | Corrigido: sem timer para `NaN` ou atraso acima do teto. |
| 🟡 | `apps/app/shared/components/ui/EmptyState.tsx:17` | Sem `title`, o componente descartava `action` em silêncio. | Corrigido: com `action` e sem título, desenha a versão em bloco sem a linha do título. |
| 🟡 | `apps/app/.../cycles/[cycleId]/CycleDetailClient.tsx:132` | A atividade do ciclo resolve link relativo na `baseBranch`. A entrada vem de um card que trabalha na própria branch, então um link para um arquivo novo dá 404 no GitHub até o merge. O card resolve na `card.branch`. O plano fixou a branch base. | Corrigido com a aprovação do usuário. |
| 🟡 | `apps/app/.../boards/(components)/BoardColumns.tsx:254` | `arrive()` roda antes do `move()` também quando o destino é uma etapa, que só abre a confirmação. Cancelada a confirmação, a chegada fica marcada até o quadro desmontar. Se o poll levar o card para aquela etapa depois, o fade toca. | O handoff já registra e aceita. Verificar no `/test`. |
| 🟡 | `packages/design-system/components/ui/collapsible.tsx:30` | `overflow-hidden` fica no conteúdo aberto também, e pode cortar o anel de foco (`outline-offset: 2px`) de controles na borda. Afeta `NotReadyCards`, `BoardListView` e `RunnerRegistrationPanel`. | Verificar no `/test`. A correção depende de ver o corte. |
| 🟡 | revisão de motion, regras 2 e 8 | O fade do card movido também toca quando a pessoa move pelo menu "⋯" com o teclado (regra 2), e com reduced motion ele some, em vez de ficar só a opacidade (regra 8). | Decisão do plano (resposta 6), registrada no handoff. Sem ação. |
| 🟢 | `apps/app/.../boards/(components)/cardTurnStatus.ts:93` | `waitsOnPullRequest` não confere a etapa da PR nem o resultado do último run, ao contrário do antigo `awaitingMerge`. Um card parado numa etapa anterior com PR aberta mostra "PR aberta". | Segue o `readyToMerge` do `@repo/kanban-contract`, que também não confere a etapa. Sem ação. |
| 🟢 | `apps/app/.../boards/(components)/CycleSummary.tsx:108` | A barra com `rounded-full` encolhida por `scaleX` deforma as pontas em percentuais baixos. | Verificar no `/test`. |
| 🟢 | `apps/app/.../boards/(pages)/[id]/layout.tsx:17` | O 404 do board fica dentro do layout do `[id]`, que monta a busca. ⌘K na página de 404 abre a busca de um board que não existe. | Verificar no `/test`. |
| 🟢 | `apps/app/shared/components/ui/Header.tsx:40` | `backTo.replace("{page}", …)` em vez do `fillMessage`. O `fillMessage` mora em `boards/`, que o `shared` não importa. | Sem ação. |
| 🟢 | `apps/app/.../boards/(components)/useScreenColumns.ts:12` | `JSON.stringify` e `JSON.parse` das colunas a cada render das duas vistas. Funciona; memorizar `boardColumns(config)` seria mais barato. | Sem ação. |
| 🟢 | `apps/app/.../boards/(stores)/stageRunDialogStore.ts:9` | A store guarda o `CardDTO` do card clicado (`trigger.card`, `stopCard`). É a foto do pedido do diálogo, igual ao `useState` de antes, e não o cache. | Sem ação. Cabe na regra de estado de interface. |
| 🟢 | `specs/BACKLOG.md:34` | A situação da spec diz "levantamento visual em andamento"; a feature já está implementada. | Fica para o `/spec --sync ui-ux-polish`. |

O `/code-review` também apontou que `renderRunControls` depende de `board` e re-renderiza todos os cards
quando o board muda (`BoardClient.tsx`). Não procede: o React Query devolve o mesmo objeto enquanto o board
não muda, e quando ele muda os controles precisam do valor novo.

## Correções aplicadas

- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useExpired.ts`: calcula o atraso
  uma vez e não agenda timer quando ele é `NaN` ou passa de `MAX_TIMEOUT_MS` (2^31-1). Antes, os dois casos
  marcavam o código como expirado na hora.
- `apps/app/shared/components/ui/EmptyState.tsx`: o ramo curto (`<p>` só com a descrição) vale quando não há
  título nem ação; o título passou a ser opcional dentro do bloco.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleActivity.tsx`: recebe
  `cards` e resolve o link relativo de cada entrada na branch do card dela (achado por `entry.slug`). Quando o
  card não tem branch, usa a `baseBranch` de `links`. Antes, todas as entradas resolviam na `baseBranch`.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx`:
  passa `detail.cards` para o `CycleActivity`.
- `apps/app/__tests__/cycleDetailClient.test.tsx`: o teste do markdown inline espera o link na branch do card
  (`feat/alpha`); um teste novo cobre o card sem branch, que cai na `baseBranch`.
- `.claude/skills/impeccable/01-signin-dark.png`: apagado.

## Raio de impacto

Nenhum DTO, action do SDK, rota ou `error.code` mudou. `packages/sdk` e `apps/api` não foram tocados.

`packages/design-system` só tem o `apps/app` como consumidor:

- `CollapsibleContent`: `NotReadyCards`, `BoardListView`, `RunnerRegistrationPanel`.
- `TabsContent`: `CardDetailClient`, `AccountTabs`.
- Fechar do `DialogContent`: os 12 diálogos do app e o `command.tsx` do próprio design system.
- `SheetContent`: só o `sidebar.tsx`, que o app não usa.
- `ModeToggle`, `ResponsiveImage` (foto da conta), `AccordionTrigger` (sem consumidor no app).
- `globals.css`: `touch-action: manipulation` em todo controle; reduced motion em todo `Switch` e no ícone de tema.

`packages/internationalization`: a chave `board.card.runReason.awaitingMerge` saiu. O único leitor era o
`cardRunReason.ts`, que deixou de usá-la; o typecheck do app passa.

Dentro do app, contratos internos que mudaram e cujos consumidores foram conferidos: `useBoardSearch` saiu
(o único uso era o `BoardSearchTrigger`); `useStageRunDialogs` devolve só `onCommand` (`BoardClient`,
`CardDetailClient`); `CardTurnStatus` ganhou `pull_request_open` (`CardTurnBadge`, `CardNextStep` via
`nextStepOf`); `CycleActivity` exige `links` (só o `CycleDetailClient`); `Header` virou `"use client"` e
nenhum componente de servidor o importa.

## Segurança

O diff toca uma superfície só: `notFoundIfMissing` lê o erro do prefetch e chama `notFound()` em 404. No
`resolveBoardAccess` (`apps/api/(shared)/lib/board-access.ts:168-184`), board inexistente, pessoa sem
GitHub e pessoa que não é membro recebem o mesmo `BOARD_NOT_FOUND` 404. Perda de acesso ao repositório e
papel insuficiente recebem 403, que continua no `LoadErrorState`. A página de 404 não mostra id nem código
da requisição. O app não revela nada que a API já não revele. As stores não guardam token nem segredo.
Nenhuma outra superfície de segurança no diff.

## Verificar no `/test`

Veredito por item das listas "A verificar no `/test`" do handoff. "Medir" quer dizer que a leitura não
fecha o item e ele continua com o repro do handoff.

F1:

- Arrastar entre colunas, para Tarefas e dentro de Tarefas: medir. Pela leitura, `canDropOn` e `dropOn`
  mantêm as mesmas regras do código antigo.
- Soltar fora de coluna limpa o realce: medir. `onDragEnd={end}` zera `dropColumnId`.
- ⌘K em todas as abas: medir.
- Trocar de board no meio do arraste: medir. Pela leitura, o `reset()` do `BoardColumns` limpa a store ao desmontar.
- Contagens de render de antes em `origin/main`: medir.

F2:

- Largura do cabeçalho e título sem pular: medir.
- Link de voltar a 390 px: medir.
- 404 de board, card, ciclo e descoberta com `curl -i` e no browser: medir. Ponto extra: ⌘K na página de
  404 (ver achado do layout).
- 500 no prefetch continua no `LoadErrorState`: confirmado por leitura. `notFoundIfMissing` só age com
  status 404 (`notFoundIfMissing.ts:15`). Basta uma passada rápida.
- Status traduzidos na prévia e em "Não prontas": confirmado por leitura (`specStatusLabel` nos dois
  lugares). Basta olhar.
- Atividade do ciclo com `code`: medir, e testar também um link relativo para arquivo que só existe na
  branch do card. O link deve abrir o arquivo na branch do card, não na base.
- Vazios com a copy nova: medir.
- "PR aberta" com checks pendentes: medir.
- Árvore de acessibilidade da nova descoberta: confirmado por leitura (`aria-labelledby` no
  `ToggleGroup`). Falta o layout a 390 px.
- "2 specs" numa linha: medir.

F3:

- Disparar, parar, "Rodar agora" e Nova spec devolvendo o foco: medir. É a afirmação de maior risco da F3,
  porque o foco agora passa pela store (`takeOpener`).
- Anúncios do leitor de tela: medir.
- Trocar de board com a confirmação aberta: medir. Pela leitura, o `StageRunDialogs` zera as stores ao desmontar.
- Poll sem piscar os outros cards: medir.
- Credenciais expirando na hora: medir. A correção desta revisão não muda o caso normal.
- `/runners` buscado só quando o turno muda: medir.
- Login e logout: medir. `packages/auth` não mudou.
- Contagens e bundle de antes: medir.

F4:

- Recolher e expandir, e o `overflow-hidden` cortando foco: medir. Esta revisão marcou o corte como achado.
- Reduced motion: medir.
- Fade do card movido: medir, e incluir o caso de cancelar a confirmação e o poll levar o card à mesma etapa.
- Realce da coluna e barra do ciclo: medir, olhando as pontas da barra em percentual baixo.
- Placeholder da foto: medir.
- "Novo board" como link: confirmado por leitura (`Link` com `href`). Falta conferir Cmd+clique.
- Anel de foco nas abas e no fechar: medir.
- Regiões vivas: medir com VoiceOver.
- Autocomplete e busca sem corretor: confirmado por leitura (atributos no JSX).
- `title` no texto cortado: confirmado por leitura.
- Arraste sem seleção e toque sem atraso: medir.

## Lacunas de teste

Do handoff:

- F1, cenário 4 do `boardRenderCounts`: fechada na F3.
- F1, `useCallback` de `useFormatDisplayDateTime` sem teste próprio: aberta.
- F1, `useBoardSearchStore` fora do provider só coberto de forma indireta: aberta.
- F2, nenhum teste monta uma `page.tsx` para provar a ligação do `notFoundIfMissing`: aberta. Conferido por
  leitura nas 11 páginas, cada uma com as chaves certas.
- F2, `CardNotFoundAction` e os dois `not-found.tsx` sem teste: aberta.
- F2, `EmptyState` nos consumidores: aberta. O `emptyState.test.tsx` não cobre o caso novo (ação sem
  título) trazido pela correção desta revisão; o `/test` pode acrescentar.
- F3, `BoardClient` inteiro sem montagem: aberta.
- F3, `StageRunDialogs` e `NewSpecDialogHost` sem teste próprio: aberta.
- F3, `useScreenColumns` e `useLatest` cobertos de forma indireta: aberta.
- F3, `ListCardRow` sem contagem de render: aberta.
- F4, efeito visual de reduced motion: fora do alcance do jsdom, vai para o browser.
- F4, entrada do card pelo menu "⋯": aberta.
- F4, `title`, `select-none` e chevrons: fora de escopo, são atributo e classe.
- F4, `ResponsiveImage`, `sheet` e `mode-toggle`: aberta.

Novas desta revisão:

- `useExpired` com `expiresAt` inválido (`NaN`) e com expiração além de 2^31-1 ms: o hook deve continuar
  `false`.
- `EmptyState` com `action` e sem `title`: a ação aparece.

## Decisões

As três foram respondidas pelo usuário durante a revisão.


1. **Branch.** Decidida: `feat/ui-ux-polish`, criada pelo orquestrador a partir da branch atual, com os
   dois assuntos. Alternativa: duas branches,
   `claude/chore/pipeline-design-skills` para o tooling e `feat/ui-ux-polish` para a feature, o que separa
   as PRs mas exige que a segunda saia da primeira, porque o `specs/BACKLOG.md` cita a branch das skills.
2. **Links da atividade do ciclo.** Aplicada. O usuário escolheu a branch do card da entrada, com a
   `baseBranch` quando o card não tem branch, como o `CardDetailClient` faz. Isso substitui a regra do
   plano, que mandava resolver na branch base.
3. **Ordem do commit de i18n.** A regra põe `packages/internationalization` depois de `apps/app`, mas o app
   usa chaves novas da F2. Os commits intermediários do app não passam no typecheck sozinhos. Recomendação:
   manter a ordem da regra (a PR passa inteira). Decidido: a ordem da regra fica.

## Gates

| gate | resultado |
|------|-----------|
| `pnpm --filter app typecheck` | sem erro |
| `pnpm --filter @repo/design-system typecheck` | sem erro |
| `pnpm --filter @repo/internationalization typecheck` | sem erro |
| `pnpm check` | `Checked 1271 files`, nenhum erro |
| `pnpm --filter app exec vitest run __tests__/cycleDetailClient.test.tsx` | 1 arquivo, 8 testes, passando |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes, passando |

A suíte não rodou aqui. O handoff da F4 mediu app (150 arquivos, 1279 testes), design system (18, 171) e
i18n (4, 33). Só o teste da correção dos links rodou, por ser o teste da própria correção. As correções de
`useExpired` e `EmptyState` têm teste que não rodou aqui; o `/test` precisa rodar o app de novo.

Varredura de segredo: as 280 entradas novas (skills, spec e `docs/features/ui-ux-polish/`) não têm chave,
token nem senha. Os e-mails encontrados são todos `@example.com`. O `.gitignore` cobre
`.claude/skills/impeccable/scripts/bin/`, `.impeccable/`, `.impeccable-live/` e `.hallmark/`. As imagens
JPEG em `.claude/skills/hallmark/references/themes/` são do upstream.

## Plano de commits

Ordem: tooling `claude` primeiro (não depende da feature), depois design system, app, i18n, documentação
das regras, spec e, por último, os artefatos da feature. Prefixo `B` =
`apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards`.

1. `chore(claude): vendor hallmark, impeccable, ponytail and security-audit skills`
   `.claude/skills/hallmark/`, `.claude/skills/impeccable/`, `.claude/skills/ponytail/`,
   `.claude/skills/security-audit/`, `.gitignore`
2. `docs(claude): assign pipeline skills to agents and commands`
   `.claude/agents/{analista-qa,code-reviewer,desenvolvedor,estrategista-produto,mediador-pr,planejador-tarefa,revisor-codigo}.md`,
   `.claude/commands/{cycle,develop,review,test}.md`, `CLAUDE.md`, `docs/AI-WORKFLOW.md`, `docs/TASK-PIPELINE.md`
3. `feat(design-system): animate collapsible height and honor reduced motion`
   `packages/design-system/styles/globals.css`, `components/ui/{collapsible,accordion,mode-toggle,responsive-image}.tsx`,
   `__tests__/collapsibleMotion.test.tsx`
4. `fix(design-system): show focus rings only for keyboard focus on tabs and close buttons`
   `packages/design-system/components/ui/{tabs,dialog,sheet}.tsx`, `__tests__/tabsFocus.test.tsx`
5. `feat(app): move board drag and search state to zustand stores`
   `apps/app/package.json`, `pnpm-lock.yaml`, `B/(stores)/boardDragStore.ts`, `B/(stores)/boardSearchStore.tsx`,
   `B/(components)/{BoardSearchProvider,BoardSearchTrigger,BoardSearchDialog,BoardColumn,BoardColumns,BoardCardItem}.tsx`,
   `B/(components)/{groupCardsByColumn,useScreenColumns}.ts`, `apps/app/shared/hooks/useLatest.ts`,
   `apps/app/shared/lib/formatDisplayDateTime.ts`,
   `apps/app/__tests__/{boardDragStore.test.ts,boardSearch.test.tsx,boardColumnsMove.test.tsx}`
6. `perf(app): keep run dialogs and announcements out of the board render`
   `B/(stores)/{boardAnnouncerStore,stageRunDialogStore}.ts`,
   `B/(components)/{BoardAnnouncer,StageRunDialogs,NewSpecDialogHost,useStageRunDialogs,BoardListView,CardNextStep}.tsx`,
   `B/(hooks)/useExpired.ts`, `B/(pages)/[id]/BoardClient.tsx`, `B/(pages)/[id]/cards/[slug]/CardDetailClient.tsx`,
   `B/(pages)/[id]/credentials/BoardCredentialsClient.tsx`,
   `apps/app/__tests__/{boardRenderCounts.test.tsx,stageRunDialogStore.test.ts,useStageRunDialogsRunNow.test.tsx,newSpecDialog.test.tsx,useExpired.test.ts}`
7. `perf(app): import design system components by path instead of barrels`
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/{AccountNotificationsForm,AccountPreferencesForm}.tsx`,
   `B/(components)/{BoardDiscoverySettingsForm,BoardFlowSettingsForm,BoardMembersTable,BoardStageSettingsForm,BoardStagesTable,CardEventItem,CardMoveMenu,CardQuestions,CardTimeline,ChangeMemberRoleDialog,DiscardProposalDialog,InviteMemberForm,NewDiscoveryForm,NewSpecDialog,ScheduledTaskDialog}.tsx`,
   `B/(pages)/[id]/cycles/BoardCyclesClient.tsx`, `apps/app/app/[locale]/(unauthenticated)/sign-in/components/SignInForm.tsx`
8. `feat(app): show not-found pages for missing boards and cards`
   `apps/app/lib/server/notFoundIfMissing.ts`, `apps/app/shared/components/ui/{NotFoundPage,NotFoundAction}.tsx`,
   `B/(pages)/[id]/not-found.tsx`, `B/(pages)/[id]/cards/[slug]/{not-found,CardNotFoundAction}.tsx`,
   as 11 `page.tsx` de `B/(pages)/[id]/` (`page.tsx`, `activity/`, `cards/[slug]/`, `credentials/`, `cycles/`,
   `cycles/[cycleId]/`, `cycles/new/`, `discoveries/`, `discoveries/[discoveryId]/`, `members/`, `settings/`),
   `apps/app/__tests__/{notFoundIfMissing.test.ts,notFoundPageHomeLink.test.tsx}`
9. `feat(app): keep the page header full width and add a mobile back link`
   `apps/app/shared/components/ui/{Container,PageSkeleton,Header}.tsx`, `apps/app/shared/components/ui/pageLayout.ts`,
   `apps/app/__tests__/{headerBreadcrumbs,pageShell}.test.tsx`
10. `feat(app): use one empty state component across board screens`
    `apps/app/shared/components/ui/EmptyState.tsx`,
    `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/PushDeviceList.tsx`,
    `B/(components)/{CycleDecisions,CycleSpecPicker,DiscoveryHistory,SpecDraftDetail}.tsx`,
    `B/(pages)/[id]/activity/BoardActivityClient.tsx`, `apps/app/__tests__/emptyState.test.tsx`
11. `fix(app): translate spec statuses and render markdown in cycle activity`
    `B/(components)/{BoardColumnsPreview,SpecMarkdown,CycleActivity}.tsx`, `B/(components)/cardBlockerMessage.ts`,
    `B/(pages)/[id]/cycles/[cycleId]/CycleDetailClient.tsx`,
    `apps/app/__tests__/{cardBlockerMessage.test.ts,cycleDetailClient.test.tsx}`
12. `feat(app): show open pull request state and dots on status badges`
    `B/(components)/{cardTurnStatus,nextStepOf,cardRunReason}.ts`,
    `B/(components)/{CardTurnBadge,CardStateBadge,DiscoveryStatusBadge,ProposalCard,DecidedProposalList,RunnerList,CycleProgressTable,DraftCardControls}.tsx`,
    `apps/app/__tests__/{cardNextStep,cardPullRequest}.test.tsx`
13. `fix(app): name discovery option groups and block cycles without specs`
    `B/(components)/{DiscoveryToggleField,NotReadyCards}.tsx`, `B/(pages)/[id]/cycles/new/NewCycleClient.tsx`,
    `apps/app/__tests__/{newCycleClient,newDiscoveryForm,notReadyCards}.test.tsx`
14. `feat(app): improve links, autofill and live status on board screens`
    `B/(pages)/(home)/BoardsListClient.tsx`,
    `apps/app/app/[locale]/(authenticated)/(common)/(pages)/account/(components)/AccountProfileForm.tsx`,
    `B/(components)/{DiscoveryDetailHeader,CycleSummary,RunnerRegistrationPanel}.tsx`,
    `apps/app/__tests__/{boardsList,accountProfileForm,liveStatusRegions}.test.tsx`
15. `feat(internationalization): add not-found, pull request and empty state copy`
    `packages/internationalization/translations/apps/app/pages/common/{account,boards}.ts`,
    `packages/internationalization/translations/components/ui/{breadcrumb,select}.ts`
16. `docs(app): document zustand store and not-found conventions`
    `apps/app/CLAUDE.md`, `docs/review-checklist.md`
17. `docs(specs): add ui-ux-polish spec`
    `specs/features/ui-ux-polish.md`, `specs/BACKLOG.md`
18. `docs(features): ui-ux-polish`
    `docs/features/ui-ux-polish/` (o `test/e2e/` é ignorado pelo `.gitignore`)

Título de PR sugerido: `feat: ui-ux polish and pipeline design skills`.

## Commits realizados

Branch `feat/ui-ux-polish`, criada a partir de `guilhermebittelbrunn/claude-feat-agent-skills` em 2026-12-02 22:19. O usuário aprovou o plano inteiro de uma vez, e cada commit foi conferido contra a lista de arquivos do plano.

- `2b74337` chore(claude): vendor hallmark, impeccable, ponytail and security-audit skills
- `47e2d3a` docs(claude): assign pipeline skills to agents and commands
- `73614f9` feat(design-system): animate collapsible height and honor reduced motion
- `2dd590b` fix(design-system): show focus rings only for keyboard focus on tabs and close buttons
- `12c76df` feat(app): move board drag and search state to zustand stores
- `70128ef` perf(app): keep run dialogs and announcements out of the board render
- `45756c1` perf(app): import design system components by path instead of barrels
- `2a51ac7` feat(app): show not-found pages for missing boards and cards
- `9408504` feat(app): keep the page header full width and add a mobile back link
- `1c74c71` feat(app): use one empty state component across board screens
- `60e80df` fix(app): translate spec statuses and render markdown in cycle activity
- `0701e67` feat(app): show open pull request state and dots on status badges
- `3286d04` fix(app): name discovery option groups and block cycles without specs
- `3b7c3b0` feat(app): improve links, autofill and live status on board screens
- `82ce80b` feat(internationalization): add not-found, pull request and empty state copy
- `3703b46` docs(app): document zustand store and not-found conventions
- `9c81afb` docs(specs): add ui-ux-polish spec
- `docs(features): ui-ux-polish`, este arquivo e o resto de `docs/features/ui-ux-polish/`, como último commit.

Os 18 commits foram enviados com `git push -u origin feat/ui-ux-polish`, com a aprovação do usuário.

## Retrabalho após o /test

O `/test` (`test/report.md`, seção "Defeitos") voltou com dois defeitos. O usuário decidiu um caminho para
cada um.

### 404 com HTTP 200: aceito, só a documentação mudou

As URLs de board, card, ciclo e descoberta inexistentes respondem 200. A página de 404 aparece e a resposta
leva `noindex`. Toda rota do board fica dentro de um `loading.tsx`, então o Next já começou a transmitir a
resposta quando a página chama `notFound()`. Daí em diante ele só troca o conteúdo. O app é privado e nenhum
robô chega a essas URLs, então o usuário aceitou o 200 e o código ficou como estava.

O que mudou:

- `test/criterios-aceite.md`: o critério do 404 diz que o status é 200 com `noindex` e por quê.
- `analyze/plan.md`: o critério do 404 deixou de afirmar a resposta 404, e a linha do 404 na tabela de
  validação (§8) diz "HTTP 200 com `noindex`".
- `apps/app/CLAUDE.md`: sem mudança. A seção 404 fala do status da resposta da API, não do status HTTP da
  página.

### "Nova spec" sem devolver o foco: corrigido

O diálogo abre pela store, sem gatilho do Radix. Ao fechar, o Radix mandava o foco para o `body`. O teste
novo reproduziu o defeito antes da correção: os três casos falharam, com `document.activeElement` no
`body`.

A correção:

- `boards/(stores)/stageRunDialogStore.ts`: `openNewSpec` guarda `document.activeElement` em
  `newSpecOpener`, e `takeNewSpecOpener()` o devolve uma vez e limpa o campo. O `reset()` também limpa.
- `boards/(components)/NewSpecDialog.tsx`: aceita `onCloseAutoFocus` e o repassa ao `DialogContent`.
- `boards/(components)/NewSpecDialogHost.tsx`: o handler de `onCloseAutoFocus` pega o elemento guardado. Se
  ele ainda estiver no documento, cancela o foco padrão e foca o elemento. Se não estiver, deixa o
  comportamento do Radix. O `restoreRunDialogFocus` não serviu, porque procura o caminho de volta por um card,
  e o "Nova spec" não abre de card nenhum.
- `apps/app/__tests__/newSpecDialogFocus.test.tsx` (novo): abre pelo botão e fecha por Esc e por Cancelar,
  conferindo `document.activeElement`. Um terceiro caso remove o elemento que abriu antes de fechar e confere
  que o foco não vai para ele e que a store não guarda mais nada.

A causa que o QA levantou foi confirmada: os testes falharam sem a correção e passaram com ela. O que o jsdom
não prova é o caminho pelo "+" da coluna Rascunhos no browser. Ele usa o mesmo `openNewSpec`, então a próxima
passada do `/test` deve conferir esse botão também.

### Testes e gates do retrabalho

| comando | resultado |
|---|---|
| `pnpm --filter app exec vitest run __tests__/newSpecDialogFocus.test.tsx` antes da correção | 3 testes, 3 falhando (foco no `body`) |
| `pnpm --filter app exec vitest run __tests__/{newSpecDialogFocus,newSpecDialog,boardRenderCounts,emptyState}.test.tsx __tests__/{stageRunDialogStore,useExpired}.test.ts` | 6 arquivos, 35 testes, passando |
| `pnpm --filter app typecheck` | sem erro |
| `pnpm check` | nenhum erro |

### Fila

Ficam fora desta feature, por decisão do usuário:

- `DiscardProposalDialog` (descoberta): o foco também vai para o `body` depois de Esc. O defeito não veio
  deste diff, e a correção segue o mesmo padrão do "Nova spec".
- Achados médios e baixos do Impeccable no `test/report.md`:
  - 404 de ciclo e descoberta mostra o texto e a saída do 404 do board;
  - ⌘K abre a busca na página de 404 do board (`boards/(pages)/[id]/layout.tsx:17`);
  - o link de voltar tem 20 px de altura a 390 px, abaixo do alvo de toque de 44 px (`Header.tsx`);
  - a barra do ciclo com `rounded-full` perde a ponta em percentual baixo (`CycleSummary.tsx:108`);
  - "Não prontas" com rolagem própria e o título "Dependências não entregues" em duas linhas (`NotReadyCards.tsx`).
