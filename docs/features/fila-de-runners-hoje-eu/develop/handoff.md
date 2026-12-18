# Handoff do develop: Fila de runners e ajustes de navegação

As cinco fases do plano estão no working tree, sem commit. Contrato, API e SDK foram testados por unidade e
rota com mocks; a UI foi testada por componente. Nada foi visto rodando no navegador (ver "A verificar no
`/test`").

## Blueprint para arquivos

**Fase A: contrato e claim**
- `packages/kanban-contract/src/runnerQueue.ts` (novo, exportado no `index.ts`): `runnerQueueKey`,
  `compareRunnerQueue`, `rerankRunnerQueue`, `reorderRunnerQueueSchema`, `RUNNER_QUEUE_MAX`,
  `RUNNER_QUEUE_STATUSES`.
- `apps/api/(shared)/mappers/run.mapper.ts`: `queueRank` em `RunRecord` e no `toDTO`.
- `apps/api/(shared)/lib/runner/runner-claim.ts`: `pickClaimable` ordena por `compareRunnerQueue` e deixou de
  exigir `deadlineAt > now`.
- `apps/api/(shared)/lib/orchestrator/decide.ts`: `findExpired` ignora execução local sem runner.

**Fase B: rotas e SDK**
- `packages/sdk/src/types/board/runner.ts` e `packages/sdk/src/actions/runner/action.ts`: tipos da fila,
  `queue()` e `reorderQueue()`.
- `apps/api/(shared)/lib/runner/runner-queue.ts` (novo): `runnerQueueStatusOf`, `toRunnerQueueItemDTO`,
  `readRunnerQueue`.
- `apps/api/(shared)/repositories/runner.repository.ts`: `waitingRunsQuery` (extraída do `claimNext`),
  `listQueue`, `reorderQueue`.
- `apps/api/app/(routes)/runners/queue/route.ts` (novo): `GET` e `PUT`, ambos com `requireSessionApi`.

**Fase C: tela da fila**
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/runners/queue/`: `page.tsx` (prefetch RSC),
  `loading.tsx`, `RunnerQueueClient.tsx`, `(components)/RunnerQueueRow.tsx`,
  `(hooks)/useReorderRunnerQueue.ts`.
- `apps/app/shared/hooks/useListRunnerQueue.ts`, `queryKeys.runners.queue`, `paths.ts` (`runners.queue`),
  `panelTitles.ts` (`/runners/queue`).
- `apps/app/shared/components/runners/RunnersStatus.tsx`: rodapé com "Ver fila" sempre e "Runners deste
  board" dentro de um board.

**Fase D: configuração e navegação**
- `boards/(components)/BoardRunnersSection.tsx` (novo, extraído de `BoardCredentialsClient`);
  `BoardSettingsClient.tsx` ganhou as seções `runners` e `scheduled`; `settings/page.tsx` prefetcha runners e
  credenciais.
- `credentials/page.tsx` virou redirect (`?section=runners`, ou `scheduled` quando pedido);
  `BoardCredentialsClient.tsx` e `credentials/loading.tsx` apagados; `paths.ts` `boards.credentials` aponta
  para `settings?section=runners`.
- `BoardSectionNav.tsx`: sem Configuração e Minhas credenciais; `boardSectionOf` devolve `null` em
  `settings`, `credentials`, `members` e `activity`.
- `shared/components/ui/BoardSettingsLink.tsx` (novo) na `Navbar` e no `MobileNavMenu`; item
  "Configuração" no `ProfileDropdown`, só com `boardId`.
- `CardNextStep.tsx` passou a usar `runnersCopy.settingsLink` no lugar de `credentialsLink`.

**Fase E: detalhe, notificação, tema**
- Capa: `BoardCardItem.tsx` envolve `CardCover` num `Link` com o `href` e o `onDetailClick` do título,
  `tabIndex={-1}`, `aria-hidden`, `draggable={false}`.
- `DetailOverlay.tsx`: sem "Abrir em página inteira".
- `CardDetailClient.tsx`: `CardBranchChanges` saiu de `main` e entra em `history` junto com `activity`, nos
  três layouts. O layout de rascunho não mudou.
- Ponte: `shared/stores/detailOverlayBridgeStore.ts` (zustand, que o app já tinha), preenchida por
  `BoardDetailOverlayProvider`; `useOpenDetail.ts` exporta `isModifiedClick`.
- Notificação: `shared/lib/notifications.ts` (`notificationOrigin`, `notificationDetailTarget`),
  `NotificationItem.tsx` (ícone por origem com cor do nível, `role="img"` e `aria-label`, abertura em
  sobreposição).
- Tema: `packages/design-system/components/ui/mode-toggle.tsx` e `styles/globals.css`.

**i18n**: `pages/runnerQueue.ts` (novo), `pages/index.ts`, `pages/navbar`, `pages/common/routes`,
`pages/common/boards.ts` (menu `runners`/`scheduled`, sai `detailMode.openFullPage`), `shared/index.ts`
(`profileDropdown.settings`), `shared/runners.ts` (`queueLink`, `settingsLink`; sai `credentialsLink`),
`shared/notifications.ts` (`origin`, `levelName`, `iconLabel`), `packages/shared/utils.ts`
(`apiErrors.RUNNER_QUEUE_STALE`).

## Contrato e raio de impacto

- Acréscimos, nada quebra: `RunnerQueueDTO`, `RunnerQueueItemDTO`, `ReorderRunnerQueueRequest`,
  `apiClient.runner.queue()` e `reorderQueue()`. Consumidores: `useListRunnerQueue` e
  `useReorderRunnerQueue`.
- `RunRecord.queueRank` é campo novo; quem monta `RunRecord` à mão (fixtures de teste) precisa dele.
- Mudança de comportamento no orquestrador: execução local sem runner não expira mais por prazo. Continua
  coberta por `endRunsWithoutRunner`. O raio de impacto é `findExpired` e `pickClaimable`.
- `boardSectionOf` agora devolve `BoardSection | null`; só o `BoardSectionNav` o usa.

## Códigos de erro novos

`RUNNER_QUEUE_STALE` (409). Entrada em `apiErrors` feita; `apiErrorCodesTranslated` passa dentro de
`pnpm --filter api test`.

## Desvios do plano

- **Status "retry" mostra a hora**: `Nova tentativa às {time}` em vez de `{relative}`, para reaproveitar
  `useFormatDisplayTime` e ficar igual ao status do limite do Claude.
- **Chaves de i18n cortadas**: `position`, `dragHandle` e `reorderError` não existem. O número já é lido pelo
  `<ol>`, a alça é decorativa e o erro vem do `apiErrors` via `handleClientError`.
- **`PANEL_PAGE_TITLES["/boards/[id]/credentials"]` ficou**, e `credentials/page.tsx` mantém
  `generateMetadata`. O `panelTitles.test.ts` exige título para toda página no disco, e `members/page.tsx`
  (também um redirect) faz o mesmo.
- **Link "Fila" extra no menu do celular não foi criado.** O `RunnersStatus` já mora na seção "você" do menu
  e o popover tem "Ver fila".
- **Ação do botão de recolher**: nada mudou; `DetailHistoryAside` já cobre as duas coisas porque `history`
  vai dentro dele.
- `reorderQueue` do repositório devolve `"ok" | "stale"` e a rota relê a fila com `readRunnerQueue`, em vez
  de devolver `RunRecord[]` como o plano rascunhou.
- **Ícone da capa**: o `Link` da capa é `aria-hidden`, então o `alt` da imagem some para leitor de tela. O
  título continua sendo o link.

## Decisões tomadas sem você

- O hold do Claude (`usage_hold`) é "algum runner da pessoa com hold ativo e `notBefore` no futuro". Regra:
  `least_impact`. Com dois runners, um com hold e outro livre, a linha mostra `usage_hold` mesmo que o outro
  runner pudesse pegá-la quando `notBefore` passar.
- Link da linha de descoberta e auditoria: abre o detalhe do board (não há página de auditoria; a descoberta
  não tem `discoveryId` no item quando o board some). Regra: `least_impact`.
- Aba "Runners" da Configuração busca os runners só quando a seção abre (o hook vive em
  `BoardRunnersSection`), com o prefetch do `settings/page.tsx` aquecendo a cache.

## Decisões em aberto, pendências, bloqueios

Nenhum bloqueio.

## Validação

| o que | comando | resultado |
|-------|---------|-----------|
| lint | `pnpm check` (raiz) | 1616 arquivos, sem erro |
| typecheck | `pnpm --filter <api, app, @repo/sdk, @repo/kanban-contract, @repo/internationalization, @repo/design-system> typecheck` | sem erro nos seis |
| contrato | `pnpm --filter @repo/kanban-contract test` | 42 arquivos, 890 testes passam |
| API | `pnpm --filter api test` | 191 arquivos, 2628 testes passam (inclui `apiErrorCodesTranslated`) |
| app | `pnpm --filter app test` | 222 arquivos; 3 falhavam pelas mudanças (`boardCardItem`, `detailOverlay`, `panelTitles`), corrigidos e reexecutados em separado: 44 testes passam. Não rodei a suíte inteira de novo depois da correção (leva mais de 10 min). |
| design-system | `pnpm --filter @repo/design-system test modeToggle` | 9 testes passam |

Testes novos: `packages/kanban-contract/__tests__/runnerQueue.test.ts`,
`apps/api/__tests__/{runnerQueue,runnerQueueRoutes,runnerQueueTransaction}.test.ts`,
`apps/app/__tests__/{runnerQueue,notificationItem}.test.tsx`. Ajustados: `runnerClaim`, `orchestratorDecide`,
`runMapper`, `discoveryRun`, `runnerFixtures` (API); `boardSectionNav`, `runnersStatus`, `cardNextStep`,
`notificationCopy`, `boardCardItem`, `detailOverlay` (app); `modeToggle` (design-system).

## A verificar no `/test`

Nada abaixo foi visto no navegador nem contra o emulador.

1. **Fila com itens reais.** Repro: emulador, `pnpm seed`, dois boards, disparar etapas locais com o runner
   de dev parado, uma retentativa (`notBefore` futuro) e uma retida por WIP. Conferir posição, nome, etapa,
   board, status e grupo de retidas.
2. **Arraste nativo.** O teste de componente dispara `dragStart/dragOver/drop` com `fireEvent`; isso não
   prova o comportamento do navegador. Repro: arrastar a última linha para o topo, recarregar, conferir a
   ordem.
3. **Anúncio por `aria-live`.** O teste confere o texto na região; ouvir com leitor de tela fica para o QA.
4. **Claim pela posição com runner de verdade.** Reordenar, subir o runner de dev e ver se pega a primeira.
5. **`RUNNER_QUEUE_STALE` em duas abas.** Reordenar numa, depois na outra sem esperar o polling: toast
   traduzido e lista recarregada.
6. **View Transition.** A classe `dark` do `<html>` já tem de estar trocada quando o callback de
   `startViewTransition` termina (o plano levantou essa dúvida sobre o `next-themes`). Sem isso, a troca
   funciona mas não anima. Medir o atraso no kanban cheio e com `prefers-reduced-motion: reduce` emulado.
7. **Contraste do ícone `text-signal`** em 16 px nos dois temas.
8. **Capa**: Tab não para nela, arrastar pela capa move o card, clique abre no modo escolhido.
9. **Notificação no modo escolhido**: modo Janela com notificação do board aberto, de outro board, com
   Ctrl+clique e no celular.
10. **"Mudanças" acima de "Atividade"** nos três modos; recolher na janela esconde as duas; a lista de
    arquivos em coluna de 19 a 22 rem.
11. **Redirects** `/boards/<id>/credentials` e `?section=scheduled` caem na seção certa; Meus boards sem
    engrenagem nem item no menu.
12. **Menu do celular**: engrenagem presente só dentro de board; "Ver fila" alcançável pelo popover.

## Lacunas de teste conhecidas

- Sem teste de emulador para `listQueue`/`reorderQueue`: a consulta é só de igualdade e o duplo de
  transação (`fakeFirestore`) cobre a lógica.
- Sem teste de `BoardRunnersSection`, `BoardSettingsLink` e do item de Configuração no `ProfileDropdown`
  (a suíte existente do menu do celular passa, mas não assere a engrenagem).
- `useReorderRunnerQueue` (otimismo e rollback) não tem teste de hook próprio; o componente o mocka.

## Retrabalho após o /test (2026-12-18)

- Defeito 1 do relatório (linha da fila quebrada em 390 px): `RunnerQueueRow.tsx` passa a empilhar em duas
  linhas abaixo de `sm`. A primeira tem alça, posição, nome, etapa e board; a segunda, status, "Abrir" e
  botões de mover. De `sm` para cima fica numa linha só. Gates: `pnpm check`, `pnpm --filter app typecheck` e
  os testes da fila passam. Medida em 390 px: a verificar no `/test`.
- Defeito 2 (a fila mostra slug e chave da etapa, não título e nome da coluna): não tratado. Exige o título do
  card e o nome da coluna no DTO da fila e leitura extra na API.
