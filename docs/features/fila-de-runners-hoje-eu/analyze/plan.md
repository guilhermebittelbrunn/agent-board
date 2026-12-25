# Plano: Fila de runners e ajustes de navegação

Spec de origem: `specs/features/fila-de-runners-hoje-eu.md` (corte de MVP e decisões de produto P1 a P4
já tomadas; este plano trata do como). Análise feita em modo board, dentro de um ciclo, sem perguntas: as
decisões que a spec deixou em aberto estão na seção 12, com a regra usada.

Entrega em **um plano, uma branch, um card**, com cinco fases que se testam sozinhas (seção 10.9). A fila
é a fase grande; as outras são ajustes de interface que não dependem dela.

---

## Etapa 1: análise

### 1. Contexto

A pessoa roda dois ou três runners e move umas oito tarefas em boards diferentes. O que não cabe nas vagas
fica com o selo "Esperando runner", e o runner livre pega a execução mais antiga
(`apps/api/(shared)/lib/runner/runner-claim.ts:93-97`, ordem por `startedAt ?? queuedAt`). Nenhuma tela
junta essas execuções e não há como passar uma na frente da outra.

Objetivos:

1. Página "Fila", fora dos boards, com as execuções locais da pessoa que esperam runner (todos os boards,
   incluindo descobertas e auditorias), reordenáveis por arraste e por teclado. A ordem gravada decide o
   que o próximo runner livre pega.
2. Configuração unificada: Runners e Tarefas agendadas viram seções da Configuração; Configuração e Minhas
   credenciais saem da barra de seções; engrenagem e item no menu do usuário dentro de um board.
3. Notificação do board aberto abre no modo de detalhe escolhido.
4. Capa do card clicável.
5. Sem o botão "Abrir em página inteira".
6. "Mudanças" logo acima de "Atividade" em todos os modos; recolher esconde as duas.
7. Troca de tema com View Transition API.
8. Ícone de notificação por origem, com a cor do nível.

**Fora de escopo** (da spec, não se reabre): execuções na nuvem na fila; fila como painel do contador ou
seção da Configuração; reordenar a liberação dentro do limite de WIP; engrenagem fora de board; abrir em
sobreposição notificação de outro board; fila em tempo real; fila compartilhada; contagem em Meus boards;
lightbox da capa; campo de origem no modelo de notificação; Configuração da conta.

**Corte de MVP**: o da spec, inteiro. Nenhum item foi cortado além do que ela já deixou de fora.

Apps impactados: `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/app`,
`packages/design-system`, `packages/internationalization`.

#### 1.1 Fontes

- Spec `fila-de-runners-hoje-eu` (lida por completo).
- Sem ClickUp, Figma ou wiki. Sem referência visual da Uizze (MCP não usado); a tela da fila segue os
  padrões de lista do app e o sistema travado pela `design-overhaul`.

### 2. Dados (Firestore)

#### 2.1 Coleção e documento

Coleção global `run` (`apps/api/(shared)/mappers/run.mapper.ts:28`). Campo novo:

| campo | tipo | default | `null`? | justificativa |
|-------|------|---------|---------|---------------|
| `queueRank` | `number` | ausente | sim (ausente = `null` no `RunRecord`) | Posição da execução na fila da pessoa. Só é gravado quando a pessoa reordena. Sem ele, a chave de ordem é `Date.parse(startedAt ?? queuedAt)`, que é a ordem de hoje. |

Por que um número derivado do tempo, e não uma posição inteira 1..n:

- **Tarefa nova entra no fim sem escrita nem leitura extra.** A execução liberada não ganha `queueRank`;
  a chave dela é o instante da liberação, maior que qualquer chave existente.
- **Reordenar não empurra as chaves para o futuro.** A rota redistribui entre as execuções da lista as
  mesmas chaves que elas já tinham (ordenadas), então a próxima liberada continua indo para o fim.
- **O claim não lê nada a mais.** A chave vem do próprio documento que a consulta de hoje já traz
  (`runner.repository.ts:393-402`).

Empate (várias execuções liberadas no mesmo `promote` têm o mesmo `startedAt`,
`run.repository.ts:1149-1160`): desempate por `id`, como o `byQueueOrder` faz (`decide.ts:1042-1044`). Ao
reordenar, a rota garante chaves estritamente crescentes (`rank[i] = max(sorted[i], rank[i-1] + 1)`), para
o desempate por `id` não desfazer a ordem escolhida.

Ownership: `triggeredBy.userId` (o runner só roda o que o dono disparou, `runner-claim.ts:86`). Sem soft
delete novo.

#### 2.2 Consultas

| consulta | onde | índice |
|----------|------|--------|
| `executor == local`, `active == true`, `runnerId == null`, `triggeredBy.userId == uid` | claim (já existe) e reordenação | nenhum novo: só igualdades, o Firestore resolve com os índices de campo único, como o claim já faz hoje |
| `active == true`, `triggeredBy.userId == uid` | leitura da fila (traz também as retidas por WIP, que ainda têm `executor: null`) | nenhum novo, pelo mesmo motivo |

A ordem é calculada em memória (sem `orderBy`), então **não entra índice composto** em
`firestore.indexes.json`. O volume é o de uma pessoa (dezenas de execuções ativas no máximo).

#### 2.3 Dados existentes

Execuções ativas sem `queueRank` caem na chave derivada, idêntica à ordem atual do claim. Sem migração.

### 3. Contrato

#### `@repo/kanban-contract` (`packages/kanban-contract/src/runnerQueue.ts`, novo)

- `runnerQueueKey(run: { queueRank: number | null; startedAt: string | null; queuedAt: string }): number`.
- `compareRunnerQueue(left, right): number` (chave, depois `id`).
- `rerankRunnerQueue(current: { id; key }[], orderedIds: string[]): Map<string, number>`: devolve as chaves
  novas, só das execuções cuja chave mudou.
- `reorderRunnerQueueSchema = z.object({ runIds: z.array(z.string().min(1)).min(1).max(RUNNER_QUEUE_MAX) })`
  com recusa de id repetido (`superRefine`), `RUNNER_QUEUE_MAX = 200`.
- `RUNNER_QUEUE_STATUSES = ["waiting", "retry", "usage_hold", "held_by_wip"] as const`.

Exportar pelo `src/index.ts`.

#### `@repo/sdk`

Tipos em `packages/sdk/src/types/board/runner.ts`:

```ts
export type RunnerQueueStatus = "waiting" | "retry" | "usage_hold" | "held_by_wip";

export type RunnerQueueItemDTO = {
    runId: string;
    kind: "card" | "discovery" | "audit";
    boardId: string;
    boardName: string | null;
    cardId: string;
    slug: string;
    discoveryId: string | null;
    auditId: string | null;
    stageKey: string;
    status: RunnerQueueStatus;
    /** Instant the run may be claimed again: retry time or end of the Claude usage hold. */
    resumesAt: string | null;
    /** Name of the only runner that may take it (a continuation), else `null`. */
    pinnedRunnerName: string | null;
};

export type RunnerQueueDTO = {
    /** Waiting for a runner, in claim order; position = index + 1. */
    waiting: RunnerQueueItemDTO[];
    /** Held by a column WIP limit; read only, no position. */
    held: RunnerQueueItemDTO[];
};

export type ReorderRunnerQueueRequest = { runIds: string[] };
```

Ações em `packages/sdk/src/actions/runner/action.ts` (o recurso é da pessoa, junto de `list`):

- `queue(): Promise<RunnerQueueDTO>` → `GET /runners/queue`.
- `reorderQueue(body: ReorderRunnerQueueRequest): Promise<RunnerQueueDTO>` → `PUT /runners/queue`.

Ninguém quebra: são acréscimos.

### 4. API (`apps/api`)

#### 4.1 Rotas e guard

`apps/api/app/(routes)/runners/queue/route.ts` (novo), modelo `runners/route.ts:7`:

| método | rota | guard | o que faz |
|--------|------|-------|-----------|
| `GET` | `/runners/queue` | `requireSessionApi` | lê a fila da pessoa |
| `PUT` | `/runners/queue` | `requireSessionApi` | grava a nova ordem e devolve a fila atualizada |

Não usa `requireBoardApi`: a fila atravessa boards e é escopada pelo dono (`ctx.profile.id`). Nome do
board só sai para boards em que a pessoa disparou a execução (o mesmo critério que `GET /runners` já usa).

#### 4.2 Validação

`parseRequestJson(req)` + `reorderRunnerQueueSchema.safeParse` → `VALIDATION_FAILED` (400).

#### 4.3 Persistência (`runner.repository.ts`)

- Extrair `private waitingRunsQuery(userId)` com a consulta de `claimNext` (`:393-399`) e reaproveitar.
- `async listQueue(userId, now): Promise<{ waiting: RunRecord[]; held: RunRecord[] }>`: uma consulta
  (`active == true`, `triggeredBy.userId == uid`) e separação em memória:
  - `waiting`: `status == running`, `executor == local`, `runnerId == null`, ordenadas por
    `compareRunnerQueue`;
  - `held`: `status == queued`, `requestedExecutor != "cloud"`, ordenadas por `queuedAt`.
- `async reorderQueue(userId, runIds, now): Promise<"stale" | RunRecord[]>`: numa transação, lê
  `waitingRunsQuery`, filtra `status == running`, compara o **conjunto** de ids com o recebido; diferente →
  `"stale"`; igual → `rerankRunnerQueue` e `transaction.update(runRef, { queueRank, updatedAt })` só nas
  que mudaram. Devolve a lista na ordem nova.
- `run.mapper.ts`: `queueRank: numberOrNull(row.queueRank)` no `toDTO`; tipo em `RunRecord`.

O status de cada linha sai num helper puro `runnerQueueStatusOf(run, runner hold, now)` em
`apps/api/(shared)/lib/runner/runner-queue.ts` (novo): `notBefore` futuro e `usageLimitedUntil` ativo do
runner da pessoa → `usage_hold`; `notBefore` futuro sem hold → `retry`; senão `waiting`. O hold vem de
`runnerRepository.listByUser(uid)` (`activeUsageHold`, `runner-claim.ts:41`), leitura que a rota já faz
para resolver `pinnedRunnerName` (nome do runner de `continuation.runnerId`).

#### 4.4 Claim e prazo

- `pickClaimable` (`runner-claim.ts:93-97`): trocar o `sort` por `compareRunnerQueue`. O restante do
  filtro fica igual: retentativa e hold não são pegos antes da hora e mantêm a posição; continuação só vai
  para o runner dela; o runner que não declara o tipo pula a linha.
- **Prazo a partir do claim** (decisão 1): `findExpired` (`decide.ts:1100-1107`) deixa de expirar execução
  local sem runner (`executor == "local" && runnerId === null`), e `pickClaimable` deixa de exigir
  `deadlineAt > now` (mantém `deadlineAt !== null`). `claimDeadline` (`runner-claim.ts:149-155`) já soma ao
  prazo o tempo esperado, então o token e o prazo ficam com a etapa inteira contada do claim. Quem cuida da
  execução que ninguém pega continua sendo `endRunsWithoutRunner` (`orchestrator.ts:945-973`): sem runner
  disponível, fecha com `no_runner` depois da carência; com os runners da pessoa todos online e cheios,
  espera a vaga.

#### 4.5 Erros

| `error.code` | status | quando |
|--------------|--------|--------|
| `UNAUTHORIZED` (existente) | 401 | sem sessão (guard) |
| `VALIDATION_FAILED` (existente) | 400 | corpo inválido, id repetido, lista vazia ou acima de 200 |
| `RUNNER_QUEUE_STALE` (novo) | 409 | o conjunto enviado não é o conjunto atual de execuções da pessoa esperando runner: entrou ou saiu alguma, uma já foi pega, ou um id não é dela |

Um código só para "não é da pessoa" e "já não espera": a rota não revela se um id de outra pessoa existe, e
a ação do app é a mesma nos dois casos (recarregar a fila). Entrada em `apiErrors`:
`RUNNER_QUEUE_STALE: "A fila mudou enquanto você reordenava. Ela foi recarregada; tente de novo."`

### 5. Front-end (`apps/app`)

#### 5.1 Rotas

| rota | tipo | papel |
|------|------|-------|
| `app/[locale]/(authenticated)/(common)/(pages)/runners/queue/page.tsx` | RSC | prefetch de `queryKeys.runners.queue()` e `HydrationBoundary` |
| `.../runners/queue/RunnerQueueClient.tsx` | client | tela da fila |
| `.../runners/queue/loading.tsx` | RSC | `PageSkeleton` com `TableSkeleton` |
| `.../boards/(pages)/[id]/credentials/page.tsx` | RSC | passa a só redirecionar (decisão 5) |

URL da fila: `/{locale}/runners/queue` (rota `runners.queue` em `paths.ts`, título em `PANEL_PAGE_TITLES`
com `"/runners/queue"`).

Tela (direção `shape`/`hallmark`, escopo App screens, modo Operate):

`Fila · as execuções da pessoa esperando runner · estados: carregando, vazio, erro, cheio`

- `Container` com largura cheia, `header={<PageHeader title description />}`, sem breadcrumb de board.
- Lista ordenada (`<ol>`) de linhas. Cada linha: alça de arraste, posição (`font-mono tabular-nums`, como
  a posição do card em `BoardCardItem.tsx:327-334`), nome (slug, como o popover de runners já mostra; para
  descoberta e auditoria, o rótulo do tipo), etapa (nome da etapa não sai da API: mostra `stageKey`, como
  o popover), selo do board, status (`Badge`), link "Abrir" e botões "Mover para cima"/"Mover para baixo".
  Linha de continuação mostra "Só no runner <nome>"; linha de descoberta/auditoria mostra "Precisa de um
  runner que rode descobertas" quando nenhum runner online da pessoa declara o tipo (dado de
  `useListRunners`).
- Grupo "Retidas pelo limite da coluna" abaixo, só leitura, sem posição nem alça.
- Vazio: `EmptyState` do app explicando que aparece ali o que foi liberado para um runner local e ainda
  não foi pego.
- Erro: `LoadErrorState` via `loadError` do `Container`.
- Componentes reaproveitados: `Badge`, `Button`, `Container`, `PageHeader`, `LoadErrorState`,
  `EmptyState`/`Empty` do design system, `Item` (já usado em `NotificationItem`).

Arraste: HTML5 nativo (`draggable`, `onDragStart/Over/Drop`), o mesmo mecanismo do kanban
(`BoardCardItem.tsx:313-319`). O repo não tem `@dnd-kit` nem outra biblioteca, e não entra dependência
nova. Teclado: botões de mover (desabilitados nas pontas) e um `aria-live="polite"` que anuncia
"<nome> agora na posição N de M". Otimismo: `setQueryData` com a ordem nova, `PUT`, e no erro reverter e
`invalidateQueries`; `RUNNER_QUEUE_STALE` mostra o toast traduzido e recarrega.

#### 5.2 Dados

- `queryKeys.runners.queue = () => [...queryKeys.runners.all, "queue"]`.
- `apps/app/shared/hooks/useListRunnerQueue.ts`: `fetchRunnerQueue()` + `useListRunnerQueue({ poll })`
  com `useAuthorizedQuery` e o mesmo intervalo de `useListRunners` (`POLL_MS = 15_000`,
  `useListRunners.ts:6`), `refetchIntervalInBackground: false`.
- `.../runners/queue/(hooks)/useReorderRunnerQueue.ts`: mutation com otimismo.

#### 5.3 Navegação e configuração

- `BoardSectionNav.tsx:9-31`: tirar `settings` e `credentials` de `BoardSection`, `SECTIONS` e
  `SECTION_SEGMENTS`. Em `/settings`, `boardSectionOf` não pode marcar "Quadro" como ativo: o retorno vira
  `BoardSection | null`, com `null` para segmento fora dos quatro mapeados, e nenhum link fica com
  `aria-current`.
- `Navbar.tsx:40-45`: engrenagem (`Settings2Icon`, `Button` ghost `size="icon"`, `Link` para
  `boards.settings(boardId)`) entre `RunnersStatus`/`NotificationsBell` e o `ModeToggle`, só com
  `boardId`. Ordem final: `RunnersStatus`, `NotificationsBell`, engrenagem, `ModeToggle`, `ProfileDropdown`.
- `MobileNavMenu.tsx:69-79`: a mesma engrenagem na seção "você", só com `boardId`, e um link "Fila".
- `ProfileDropdown.tsx:81-134`: item "Configuração" logo depois de Preferências, só dentro de um board
  (`useParams` como no `Navbar`).
- `RunnersStatus.tsx:315-326`: o link do rodapé vira dois: "Ver fila" (sempre) e, com `boardId`,
  "Runners deste board" para `boards.settings(boardId)?section=runners`. Hoje o rodapé só aparece com
  `boardId && showIntro`; o link da fila aparece sempre que o popover abre.
- `BoardSettingsClient.tsx:326-371`: itens `runners` (`CpuIcon`) e `scheduled` (`CalendarClockIcon`) no
  fim do menu, antes de `activity`. O conteúdo sai de `BoardCredentialsClient.tsx:113-179` para um
  componente novo `boards/(components)/BoardRunnersSection.tsx` (runners + registro + diálogo de revogar,
  com `useRunnerCrud`) e reaproveita `ScheduledTaskSection` como está.
- `settings/page.tsx`: somar ao prefetch `queryKeys.runners.list()` e `queryKeys.boards.credentials(id)`,
  que hoje são prefetch de `credentials/page.tsx:30-38`.
- `credentials/page.tsx`: `redirect(...)` para `boards.settings(id)` com
  `?section=scheduled` quando o pedido trouxer `section=scheduled`, e `?section=runners` em qualquer outro
  caso. `BoardCredentialsClient.tsx` e `credentials/loading.tsx` são apagados; a rota
  `credentials` de `paths.ts` passa a apontar para a URL nova da seção (os dois chamadores,
  `BoardClient.tsx:594` e `CardDetailClient.tsx:482`, continuam funcionando sem mudar), e o título de
  `PANEL_PAGE_TITLES["/boards/[id]/credentials"]` sai.

#### 5.4 Notificação no modo escolhido

O `Navbar` (e o sino) fica em `(common)/layout.tsx`, acima de `BoardDetailOverlayProvider`
(`boards/(pages)/[id]/layout.tsx:18`), então o sino não enxerga o `DetailOverlayContext`. Ponte:

- `apps/app/shared/stores/detailOverlayBridgeStore.ts` (novo; usado por board e notificações, então
  `shared/stores/`): `{ boardId: string | null; open: ((target, href) => void) | null; register; clear }`.
- `BoardDetailOverlayProvider` registra `{ boardId, open }` num efeito e limpa no cleanup.
- `notifications.ts`: `notificationDetailTarget(notification): { boardId; target: DetailTarget } | null`
  (card por `cardSlug`, `discovery_finished` por `discoveryId`, `cycle_finished` por `cycleId`;
  `cycle_schedule_failed` e `runner_offline` → `null`).
- `NotificationItem.tsx:92-99`: no `onClick` do `Link`, se não for clique com modificador, o modo não for
  `page`, não for celular, e `bridge.boardId === target.boardId`, faz `preventDefault`, chama
  `bridge.open(target, href)` e fecha o popover. Senão segue o `Link` como hoje. O helper
  `isModifiedClick` de `useOpenDetail.ts:11-16` é exportado para ser reaproveitado.

#### 5.5 Detalhe e card

- `BoardCardItem.tsx:320-325`: a capa fica dentro de um `<a>` com o mesmo `href` e o mesmo
  `onDetailClick`, `tabIndex={-1}`, `aria-hidden`, `draggable={false}` no link (o arraste continua no
  `Card`). O título continua o único alvo de foco.
- `DetailOverlay.tsx:98-107`: remover o `<a>` de "Abrir em página inteira", o import de `Maximize2Icon`
  e de `buttonVariants`/`cn` se ficarem sem uso.
- `CardDetailClient.tsx:403-525`: `CardBranchChanges` sai de `main` e vira `changes`; os três layouts
  usam `history = <>{changes}{activity}</>`: na página vai para o `<aside>` (`:520`), no modal para o
  `DetailHistoryAside` (`:510`) e no painel fica empilhado abaixo de `main` (mesmo `<aside>`, uma coluna).
  Assim o botão de recolher do modal (`DetailHistoryAside.tsx:29-45`) esconde as duas. O layout de
  rascunho (`lane === "drafts"`) não tem `CardBranchChanges` e fica como está.

#### 5.6 Tema

- `mode-toggle.tsx:29-30`: `toggle()` calcula o próximo tema; se `document.startViewTransition` existir e
  `matchMedia("(prefers-reduced-motion: reduce)")` for falso, chama
  `document.startViewTransition(() => flushSync(() => setTheme(next)))`; senão `setTheme(next)`.
- `packages/design-system/styles/globals.css`: duração curta da dissolução
  (`::view-transition-old(root), ::view-transition-new(root) { animation-duration: 180ms;
  animation-timing-function: var(--ease-out) }`) e, em `@media (prefers-reduced-motion: reduce)`,
  `animation: none`.
- `theme.tsx` mantém `disableTransitionOnChange`: ele evita que as transições de CSS de cada elemento
  rodem durante a captura; quem anima é a View Transition.

Motion (auditoria pontual da área): dissolução de 180 ms com `--ease-out` na troca de tema; a lista da fila
não anima a troca de posição (o arraste nativo já dá o feedback e a ordem chega por polling). Sem outra
mudança de motion.

#### 5.7 Ícone da notificação

`notifications.ts`: `NotificationOrigin = "task" | "discovery" | "cycle" | "runner" | "other"` e
`notificationOrigin(type)` com o mapeamento da spec (tarefa: `stage_*`, `waiting_input`, `card_moved`,
`retry_scheduled`, `pr_*`, `base_checks_failed`; descoberta: `discovery_finished`; ciclo:
`cycle_finished`, `cycle_schedule_failed`; operacional: `runner_offline`; tipo desconhecido: `other`).

`NotificationItem.tsx:30-40`: `ORIGIN_ICONS` (`SquareKanbanIcon` tarefa, `TelescopeIcon` descoberta, já
usado na Configuração, `RefreshCwIcon` ciclo, `CpuIcon` runner, `BellIcon` outro) e
`LEVEL_ICON_CLASSES` com `info: "text-signal"` (o azul do sistema; hoje `text-muted-foreground`),
`warning: "text-warning"`, `error: "text-destructive"`. O ícone deixa de ser `aria-hidden` e ganha
`role="img"` com `aria-label` "<Origem>, <nível>". Se `text-signal` não passar 3:1 em algum tema, o
`/test` aponta e o desenvolvedor usa o token de info que passar.

### 6. i18n (pt-br)

Árvore nova ou alterada (detalhe na seção 10.6):

- `apps.app.pages.runnerQueue` (página nova): título, descrição, rótulos, status, grupo retidas,
  vazio, anúncios, toasts.
- `apps.app.pages.common.routes.platform.runners.queue` (rota/título).
- `apps.app.shared.runners`: `queueLink`, `settingsLink` (substitui `credentialsLink`).
- `apps.app.pages.navbar` (ou `boards.nav`): `settingsLink` (engrenagem), `queueLink` do menu do celular.
- `ProfileDropdown`: `settings`.
- `boards.settings.menu`: `runners`, `scheduled`.
- `apps.app.shared.notifications.origin`: `task`, `discovery`, `cycle`, `runner`, `other`; `levelName`:
  `info`, `warning`, `error`; `iconLabel: "{origin}, {level}"`.
- Sai: `boards.detailMode.openFullPage`, `boards.nav.settings`/`boards.nav.credentials` se ficarem sem
  uso (o breadcrumb da Configuração usa `nav.settings`, então essa fica).
- `apiErrors.RUNNER_QUEUE_STALE`.

As chaves de `boards.credentials.*` ficam: `useRunnerCrud`, `ScheduledTaskSection` e
`scheduledTaskSchema` continuam lendo de lá.

### 7. Autorização e segurança

- As duas rotas usam `requireSessionApi`; não há caminho sem sessão.
- Escopo pelo dono em todas as leituras e escritas (`triggeredBy.userId == ctx.profile.id`), inclusive
  dentro da transação de reordenação. Id de outra pessoa nunca entra no conjunto lido, então cai em
  `RUNNER_QUEUE_STALE` sem revelar se existe.
- A rota não aceita posição arbitrária: só uma permutação do conjunto atual. Não dá para pôr uma
  execução fora da fila nem mexer em execução já pega.
- O `queueRank` gravado só reordena execuções da mesma pessoa; o claim já filtra pelo dono antes de
  ordenar.
- Nome de board só para boards das execuções da própria pessoa.
- A engrenagem e o link para Configuração > Runners são navegação; a Configuração continua protegida pelos
  guards de board de hoje.

### 8. Testes

| teste | nível | arquivo |
|-------|-------|---------|
| `runnerQueueKey`, `compareRunnerQueue`, `rerankRunnerQueue` (empate, chaves crescentes, só as que mudaram), `reorderRunnerQueueSchema` (vazio, repetido, acima de 200) | unitário puro | `packages/kanban-contract/src/runnerQueue.test.ts` |
| `pickClaimable` pega pela posição; desempate pela ordem de hoje; retentativa e hold não pegos e sem perder posição; continuação só no runner dela; prazo vencido sem runner ainda é pego | unitário | `apps/api/__tests__/runnerClaim.test.ts` |
| `findExpired` não expira execução local sem runner; expira a reivindicada | unitário | `apps/api/__tests__/orchestratorDecide.test.ts` |
| `runnerQueueStatusOf` (waiting, retry, usage_hold) | unitário | `apps/api/__tests__/runnerQueue.test.ts` |
| `GET/PUT /runners/queue`: 401 sem sessão; fila separada em `waiting`/`held`; `PUT` com conjunto divergente → 409 `RUNNER_QUEUE_STALE`; `PUT` válido grava e devolve na ordem; 400 em corpo inválido | rota com `vi.mock` do repositório e do guard | `apps/api/__tests__/runnerQueueRoutes.test.ts` |
| `reorderQueue` na transação (conjunto, escrita só das que mudaram) | unitário com transação falsa, no molde de `runnerClaimTransaction.test.ts` | `apps/api/__tests__/runnerQueueTransaction.test.ts` |
| `run.mapper` lê `queueRank` (número, ausente → `null`) | mapper | `apps/api/__tests__/runMapper.test.ts` (ou o teste de mapper existente) |
| Fila: renderiza posições, status, link; mover para cima/baixo chama `reorderQueue` com a ordem nova e anuncia; botões desabilitados nas pontas; vazio; `RUNNER_QUEUE_STALE` mostra o toast | componente | `apps/app/__tests__/runnerQueue.test.tsx` |
| `BoardSectionNav` sem Configuração e Minhas credenciais | componente | `apps/app/__tests__/boardSectionNav.test.tsx` (ajuste) |
| `RunnersStatus`: link da fila sempre; link de Runners só com `boardId`, para `?section=runners` | componente | `apps/app/__tests__/runnersStatus.test.tsx` (ajuste) |
| `notificationOrigin` e `notificationDetailTarget` | unitário | `apps/app/__tests__/notificationCopy.test.ts` (ajuste) |
| `NotificationItem`: abre em sobreposição só quando o board da ponte é o da notificação e o modo não é página; clique com modificador segue o link | componente | `apps/app/__tests__/notificationItem.test.tsx` (novo) |
| `ModeToggle`: usa `startViewTransition` quando existe e sem redução de movimento; troca direto nos outros casos | componente | `packages/design-system` (teste do `mode-toggle`, se o pacote tiver setup) ou `apps/app/__tests__/modeToggle.test.tsx` |
| `PANEL_PAGE_TITLES` com `/runners/queue` | existente | `apps/app/__tests__/panelTitles.test.ts` |
| `apiErrors` cobre `RUNNER_QUEUE_STALE` | existente | `apps/api/__tests__/apiErrorCodesTranslated.test.ts` |

Nenhum teste de emulador: a consulta é só de igualdades, sem índice novo, e a transação se prova com o
duplo de transação que o repo já usa. A regra de segurança do Firestore não muda (a API escreve com Admin).

### 9. O que o `/test` vai percorrer

Temas claro e escuro, desktop (1440) e celular (390).

1. **Fila com itens**: com o emulador, `pnpm seed` e dois boards, disparar etapas locais sem runner online
   (ou com o runner de dev parado) para ter três ou mais execuções esperando, uma retentativa (`notBefore`
   futuro, gravado no emulador) e uma retida por WIP (limite 1 numa coluna com uma execução rodando).
   Conferir posição, nome, etapa, board, status, link e o grupo de retidas.
2. **Reordenar**: arrastar a última para o topo; recarregar e conferir a ordem; mover por teclado e ouvir o
   anúncio (texto da região `aria-live`). Com um runner de dev subindo, conferir que pega a primeira.
3. **Fila desatualizada**: abrir em duas abas, reordenar numa, depois reordenar na outra sem esperar o
   polling: toast de `RUNNER_QUEUE_STALE` e lista recarregada.
4. **Vazio**: sem execuções esperando, ver o estado vazio.
5. **Configuração**: barra do board sem Configuração e Minhas credenciais (desktop e menu do celular);
   engrenagem e item do menu do usuário abrindo a Configuração; seções Runners e Tarefas agendadas;
   `/boards/<id>/credentials` e `/boards/<id>/credentials?section=scheduled` caindo na seção certa; em Meus
   boards sem engrenagem nem item.
6. **Popover de runners**: dentro do board, "Ver fila" e "Runners deste board"; em Meus boards só "Ver
   fila".
7. **Notificação**: modo Janela, notificação de card do board aberto → janela sobre o kanban; de outro
   board → página inteira; Ctrl+clique → nova aba; no celular → página.
8. **Capa**: clicar na capa abre o card no modo escolhido; Tab não para na capa; arrastar pela capa move.
9. **Detalhe**: sem "Abrir em página inteira" na janela e no painel; "Mudanças" logo acima de "Atividade"
   nos três modos; recolher na janela esconde as duas.
10. **Tema**: a troca anima; com `prefers-reduced-motion: reduce` emulado, troca direto. Medir o atraso no
    kanban com muitos cards.
11. **Ícone**: `runner_offline` com ícone operacional amarelo, `stage_failed` tarefa vermelho,
    `discovery_finished` descoberta azul; contraste do ícone nos dois temas; nome acessível.

### 9.1 Critérios de aceite

# Critérios de Aceite (Checklist)

## Fila de runners
- [ ] O popover do contador de runners tem o link "Ver fila" em qualquer tela; o menu do celular também.
- [ ] A Fila lista as execuções locais da pessoa esperando runner, de todos os boards, com posição, nome, etapa, board, status e link.
- [ ] Retidas pelo limite da coluna aparecem num grupo separado, sem posição nem arraste.
- [ ] Arrastar ou mover por teclado grava a ordem; recarregar mantém; o próximo runner livre pega a primeira que pode rodar.
- [ ] O teclado anuncia a nova posição.
- [ ] Execução liberada depois aparece no fim.
- [ ] Retentativa e limite do Claude mostram o status com a hora, mantêm a posição e não são pegas antes da hora.
- [ ] Continuação mostra o runner a que está presa.
- [ ] Execução esperando runner não expira por prazo antes do claim; o prazo da etapa conta do claim.
- [ ] `PUT /runners/queue` sem sessão → 401; com execução de outra pessoa ou que já não espera → 409 `RUNNER_QUEUE_STALE`, traduzido, e a ordem não muda.
- [ ] Sem nada esperando, a Fila mostra o estado vazio.

## Configuração e navegação
- [ ] Barra de seções sem Configuração e Minhas credenciais (desktop e celular).
- [ ] Dentro de um board, engrenagem ao lado do sino e item "Configuração" no menu do usuário abrem a Configuração do board; fora, não aparecem.
- [ ] A Configuração tem as seções Runners e Tarefas agendadas.
- [ ] Dentro de um board, o popover de runners leva a `?section=runners`; fora, esse link não aparece.
- [ ] `/boards/<id>/credentials` leva a `?section=runners`, e com `?section=scheduled` leva a Tarefas agendadas.

## Detalhe, card e notificação
- [ ] Notificação de tarefa, descoberta ou ciclo do board aberto abre em janela ou painel conforme o modo; com Página, abre a página.
- [ ] Notificação de outro board, ou fora de board, abre a página inteira.
- [ ] Clique com modificador abre nova aba; no celular abre a página.
- [ ] Clicar na capa abre o card como o título; a capa não recebe foco; arrastar pela capa funciona.
- [ ] Janela e painel sem "Abrir em página inteira".
- [ ] "Mudanças" logo acima de "Atividade" nos três modos; recolher na janela esconde as duas.

## Tema e ícone
- [ ] Troca de tema com transição curta; com redução de movimento ou sem a API, troca instantânea.
- [ ] Cada notificação tem um ícone de origem com a cor do nível (azul, amarelo, vermelho), legível nos dois temas, com nome acessível "<origem>, <nível>".

---

## Etapa 2: blueprint técnico

### 10.1 Contrato (`packages/kanban-contract/src/runnerQueue.ts`)

```ts
import { z } from "zod";

export const RUNNER_QUEUE_MAX = 200;
export const RUNNER_QUEUE_STATUSES = ["waiting", "retry", "usage_hold", "held_by_wip"] as const;
export type RunnerQueueStatus = (typeof RUNNER_QUEUE_STATUSES)[number];

type Queued = { id: string; queueRank: number | null; startedAt: string | null; queuedAt: string };

export const runnerQueueKey = (run: Omit<Queued, "id">): number =>
    run.queueRank ?? Date.parse(run.startedAt ?? run.queuedAt);

export const compareRunnerQueue = (left: Queued, right: Queued): number =>
    runnerQueueKey(left) - runnerQueueKey(right) || left.id.localeCompare(right.id);

export function rerankRunnerQueue(
    current: { id: string; key: number }[],
    orderedIds: string[]
): Map<string, number> {
    const keys = current.map((run) => run.key).sort((a, b) => a - b);
    const before = new Map(current.map((run) => [run.id, run.key]));
    const changed = new Map<string, number>();
    let previous = Number.NEGATIVE_INFINITY;
    orderedIds.forEach((id, index) => {
        const rank = Math.max(keys[index], previous + 1);
        previous = rank;
        if (before.get(id) !== rank) changed.set(id, rank);
    });
    return changed;
}

export const reorderRunnerQueueSchema = z
    .object({ runIds: z.array(z.string().min(1)).min(1).max(RUNNER_QUEUE_MAX) })
    .refine(({ runIds }) => new Set(runIds).size === runIds.length);
```

### 10.2 Handler (`apps/api/app/(routes)/runners/queue/route.ts`)

```ts
export const GET = requireSessionApi(async (_req, ctx) =>
    Response.json({ data: await readQueue(ctx.profile.id, new Date()) })
);

export const PUT = requireSessionApi(async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) return body.response;
    const parsed = reorderRunnerQueueSchema.safeParse(body.data);
    if (!parsed.success) return validationFailed(parsed.error);
    const now = new Date();
    const result = await runnerRepository.reorderQueue(ctx.profile.id, parsed.data.runIds, now);
    if (result === "stale") {
        return Response.json({ error: { code: "RUNNER_QUEUE_STALE" } }, { status: HTTP_STATUS.CONFLICT });
    }
    return Response.json({ data: await readQueue(ctx.profile.id, now) });
});
```

`readQueue` (em `apps/api/(shared)/lib/runner/runner-queue.ts`): `listQueue` + `listByUser` (hold e nomes
de runner) + `boardRepository.listByIds` → `toRunnerQueueItemDTO`. O formato exato de `parseRequestJson` e
da resposta 400 segue a rota de membros (`boards/[id]/members/route.ts`).

### 10.3 Payload e resposta

```json
PUT /runners/queue
{ "runIds": ["run_c", "run_a", "run_b"] }

200
{ "data": {
  "waiting": [
    { "runId": "run_c", "kind": "card", "boardId": "b1", "boardName": "agent-board", "cardId": "c9",
      "slug": "fix-login", "discoveryId": null, "auditId": null, "stageKey": "develop",
      "status": "waiting", "resumesAt": null, "pinnedRunnerName": null },
    { "runId": "run_a", "kind": "discovery", "boardId": "b2", "boardName": "site", "cardId": "",
      "slug": "", "discoveryId": "d1", "auditId": null, "stageKey": "discovery",
      "status": "retry", "resumesAt": "2026-12-18T10:10:00.000Z", "pinnedRunnerName": null }
  ],
  "held": []
} }

409
{ "error": { "code": "RUNNER_QUEUE_STALE" } }
```

### 10.4 `error.code` → status

| code | status |
|------|--------|
| `UNAUTHORIZED` | 401 |
| `VALIDATION_FAILED` | 400 / 413 |
| `RUNNER_QUEUE_STALE` | 409 |

### 10.5 Documento `run` (diferença)

```diff
 {
   "status": "running", "executor": "local", "runnerId": null, "active": true,
   "startedAt": Timestamp, "deadlineAt": Timestamp, "notBefore": null,
+  "queueRank": 1765990000123   // só depois de uma reordenação
 }
```

### 10.6 Chaves de i18n

```ts
// packages/internationalization/translations/apps/app/pages/runnerQueue.ts (novo, ligado no index da página)
runnerQueue: {
    title: "Fila",
    description: "Execuções que você disparou e que esperam um runner local, de todos os seus boards. O próximo runner livre pega a primeira que ele pode rodar.",
    listLabel: "Fila de execuções",
    position: "Posição {position}",
    open: "Abrir",
    moveUp: "Mover {name} para cima",
    moveDown: "Mover {name} para baixo",
    dragHandle: "Arrastar {name}",
    moved: "{name} agora na posição {position} de {total}.",
    kind: { discovery: "Descoberta", audit: "Auditoria do backlog" },
    status: {
        waiting: "Esperando runner",
        retry: "Nova tentativa {relative}",
        usage_hold: "Limite do Claude · volta às {time}",
        held_by_wip: "Na fila da coluna",
    },
    pinned: "Só no runner {name}",
    needsKind: "Precisa de um runner que rode descobertas e auditorias",
    held: { title: "Retidas pelo limite da coluna", description: "Entram no fim da fila quando a coluna liberar uma vaga." },
    empty: { title: "Nada esperando runner", description: "Uma execução aparece aqui quando o board a libera para um runner local e nenhum runner livre a pegou ainda." },
    loadError: "Não foi possível carregar a fila.",
    reorderError: "Não foi possível salvar a nova ordem.",
},
// routes.platform
runners: { queue: "Fila" },
// shared.runners
queueLink: "Ver fila",
settingsLink: "Runners deste board",
// navbar
settingsLink: "Configuração do board",
// ProfileDropdown
settings: "Configuração",
// boards.settings.menu
runners: "Runners",
scheduled: "Tarefas agendadas",
// shared.notifications
origin: { task: "Tarefa", discovery: "Descoberta", cycle: "Ciclo", runner: "Runner", other: "Aviso" },
levelName: { info: "informação", warning: "alerta", error: "crítico" },
iconLabel: "{origin}, {level}",
// apiErrors
RUNNER_QUEUE_STALE: "A fila mudou enquanto você reordenava. Ela foi recarregada; tente de novo.",
// remover
boards.detailMode.openFullPage
shared.runners.credentialsLink
```

### 10.7 Árvore de arquivos

```
packages/kanban-contract/src/runnerQueue.ts                      (novo)
packages/kanban-contract/src/runnerQueue.test.ts                 (novo)
packages/kanban-contract/src/index.ts                            (export)
packages/sdk/src/types/board/runner.ts                           (tipos da fila)
packages/sdk/src/actions/runner/action.ts                        (queue, reorderQueue)
apps/api/(shared)/mappers/run.mapper.ts                          (queueRank)
apps/api/(shared)/lib/runner/runner-claim.ts                     (ordem e prazo no pickClaimable)
apps/api/(shared)/lib/runner/runner-queue.ts                     (novo: status, DTO, readQueue)
apps/api/(shared)/lib/orchestrator/decide.ts                     (findExpired)
apps/api/(shared)/repositories/runner.repository.ts              (waitingRunsQuery, listQueue, reorderQueue)
apps/api/app/(routes)/runners/queue/route.ts                     (novo)
apps/api/__tests__/runnerQueue*.test.ts                          (novos) + ajustes em runnerClaim/orchestratorDecide
apps/app/shared/lib/queryKeys.ts                                 (runners.queue)
apps/app/shared/hooks/useListRunnerQueue.ts                      (novo)
apps/app/shared/stores/detailOverlayBridgeStore.ts               (novo)
apps/app/shared/lib/notifications.ts                             (origin, detail target)
apps/app/shared/lib/panelTitles.ts                               (/runners/queue; sai credentials)
apps/app/shared/components/notifications/NotificationItem.tsx    (ícone, abertura)
apps/app/shared/components/runners/RunnersStatus.tsx             (links)
apps/app/shared/components/ui/BoardSectionNav.tsx                (sem settings/credentials)
apps/app/shared/components/ui/Navbar.tsx                         (engrenagem)
apps/app/shared/components/ui/MobileNavMenu.tsx                  (engrenagem, link da fila)
apps/app/shared/components/ui/ProfileDropdown.tsx                (item Configuração)
apps/app/app/[locale]/(authenticated)/(common)/paths.ts          (runners.queue; credentials → settings?section=runners)
apps/app/app/[locale]/(authenticated)/(common)/(pages)/runners/queue/{page,loading,RunnerQueueClient}.tsx (novos)
apps/app/app/[locale]/(authenticated)/(common)/(pages)/runners/queue/(hooks)/useReorderRunnerQueue.ts (novo)
.../boards/(components)/BoardRunnersSection.tsx                  (novo, extraído de BoardCredentialsClient)
.../boards/(components)/BoardDetailOverlayProvider.tsx           (registra a ponte)
.../boards/(components)/useOpenDetail.ts                         (exporta isModifiedClick)
.../boards/(components)/DetailOverlay.tsx                        (sem openFullPage)
.../boards/(components)/BoardCardItem.tsx                        (capa clicável)
.../boards/(pages)/[id]/cards/[slug]/CardDetailClient.tsx        (Mudanças com Atividade)
.../boards/(pages)/[id]/settings/{page,BoardSettingsClient}.tsx  (seções e prefetch)
.../boards/(pages)/[id]/credentials/page.tsx                     (redirect)
.../boards/(pages)/[id]/credentials/{BoardCredentialsClient,loading}.tsx (apagados)
packages/design-system/components/ui/mode-toggle.tsx             (View Transition)
packages/design-system/styles/globals.css                        (duração e reduced motion)
packages/internationalization/translations/...                   (seção 10.6)
```

### 10.8 Pseudo-diffs

`runner-claim.ts`

```diff
+import { compareRunnerQueue } from "@repo/kanban-contract";
 ...
             waitsUntil(run) <= now.getTime() &&
-            run.deadlineAt !== null &&
-            Date.parse(run.deadlineAt) > now.getTime()
+            run.deadlineAt !== null
     );
-    claimable.sort((left, right) =>
-        (left.startedAt ?? left.queuedAt).localeCompare(right.startedAt ?? right.queuedAt)
-    );
+    claimable.sort(compareRunnerQueue);
     return claimable[0] ?? null;
```

`decide.ts`

```diff
 export function findExpired(runs: RunRecord[], now: Date): RunRecord[] {
     return runs.filter(
         (run) =>
             run.active &&
             run.status === "running" &&
+            !(run.executor === "local" && run.runnerId === null) &&
             run.deadlineAt !== null &&
             Date.parse(run.deadlineAt) <= now.getTime()
     );
 }
```

O JSDoc de `pickClaimable` (`runner-claim.ts:72-77`) muda de "the oldest local run" para "the first local
run in its owner's queue order"; o de `claimNext` (`runner.repository.ts:346-350`) idem.

`runner.repository.ts`

```diff
+    private waitingRunsQuery(userId: string) {
+        return this.db.collection(RUN_TABLE)
+            .where("executor", "==", "local").where("active", "==", true)
+            .where("runnerId", "==", null).where("triggeredBy.userId", "==", userId);
+    }
 ...
-                const candidates = await transaction.get(this.db.collection(RUN_TABLE)....);
+                const candidates = await transaction.get(this.waitingRunsQuery(stored.userId));
 ...
+    async reorderQueue(userId: string, runIds: string[], now: Date): Promise<"stale" | RunRecord[]> {
+        return await this.db.runTransaction(async (transaction) => {
+            const waiting = (await transaction.get(this.waitingRunsQuery(userId))).docs
+                .map((snap) => runMapper.toDTO({ id: snap.id, ...snap.data() }))
+                .filter((run) => run.status === "running");
+            if (!sameIdSet(waiting.map((run) => run.id), runIds)) return "stale";
+            const ranks = rerankRunnerQueue(
+                waiting.map((run) => ({ id: run.id, key: runnerQueueKey(run) })), runIds);
+            for (const [id, queueRank] of ranks) {
+                transaction.update(this.runRef(id), { queueRank, updatedAt: now });
+            }
+            ...
+        });
+    }
```

`CardDetailClient.tsx`

```diff
-            <CardBranchChanges board={board} boardsDictionary={boardsDictionary} card={card} />
 ...
+    const history = (
+        <>
+            <CardBranchChanges board={board} boardsDictionary={boardsDictionary} card={card} />
+            {activity}
+        </>
+    );
 ...
-                <DetailHistoryAside>{activity}</DetailHistoryAside>
+                <DetailHistoryAside>
+                    <div className="flex flex-col gap-6">{history}</div>
+                </DetailHistoryAside>
 ...
-            <aside className="flex min-w-0 flex-col gap-4">{activity}</aside>
+            <aside className="flex min-w-0 flex-col gap-4">{history}</aside>
```

`mode-toggle.tsx`

```diff
+import { flushSync } from "react-dom";
 ...
+    const toggle = () => {
+        const next = resolvedTheme === "dark" ? "light" : "dark";
+        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
+        if (!document.startViewTransition || reduce) {
+            setTheme(next);
+            return;
+        }
+        document.startViewTransition(() => flushSync(() => setTheme(next)));
+    };
 ...
-            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
+            onClick={toggle}
```

O `next-themes` 0.4 aplica a classe do `<html>` num efeito; o desenvolvedor confere no smoke que a classe
já mudou quando o callback da transição termina. Se não mudar, aplicar a classe também dentro do callback
(`document.documentElement.classList.toggle("dark", next === "dark")`) antes do `setTheme`.

`NotificationItem.tsx`

```diff
-const LEVEL_ICONS: Record<NotificationLevel, typeof InfoIcon> = { ... };
+const ORIGIN_ICONS: Record<NotificationOrigin, LucideIcon> = {
+    task: SquareKanbanIcon, discovery: TelescopeIcon, cycle: RefreshCwIcon, runner: CpuIcon, other: BellIcon,
+};
 const LEVEL_ICON_CLASSES = {
-    info: "text-muted-foreground",
+    info: "text-signal",
     ...
 };
 ...
+    const bridge = useDetailOverlayBridgeStore(useShallow((state) => ({ boardId: state.boardId, open: state.open })));
+    const mode = useDetailOpenMode();
+    const isMobile = useIsMobile();
+    const detail = notificationDetailTarget(notification);
+    const followLink = (event: MouseEvent) => {
+        if (unread) onMarkRead(notification.id);
+        if (detail && href && bridge.open && bridge.boardId === detail.boardId &&
+            mode !== "page" && !isMobile && !isModifiedClick(event)) {
+            event.preventDefault();
+            bridge.open(detail.target, href);
+        }
+        onNavigate();
+    };
```

### 10.9 Ordem de implementação e commits

Fases, cada uma fechada e testável antes da seguinte:

| fase | escopo | commits sugeridos |
|------|--------|-------------------|
| A. Fila: contrato e claim | `runnerQueue.ts` + testes; `queueRank` no mapper; `pickClaimable` e `findExpired` | `feat(kanban-contract): add runner queue order and reorder schema` · `feat(api): order the runner claim by queue position and count the deadline from the claim` |
| B. Fila: rotas e SDK | tipos e ações do SDK; `runner-queue.ts`, repositório, rota, testes | `feat(sdk): add runner queue actions` · `feat(api): add the runner queue read and reorder routes` |
| C. Fila: tela | rota `/runners/queue`, hooks, links no popover e no menu do celular | `feat(app): add the runner queue page` · `feat(app): link the runner queue from the runners popover` |
| D. Configuração e navegação | seções Runners e Tarefas agendadas, redirect, barra de seções, engrenagem, item do menu | `feat(app): move runners and scheduled tasks into board settings` · `feat(app): add the board settings gear and menu item` |
| E. Detalhe, notificação, tema | capa, botão removido, Mudanças com Atividade, ponte da notificação, ícone, tema | `feat(app): open card from its cover and group changes with activity` · `feat(app): open notifications in the chosen detail mode` · `feat(app): show notification origin and level icon` · `feat(design-system): animate the theme switch` |
| i18n | textos de todas as fases e `apiErrors` | `feat(internationalization): add runner queue and navigation copy` |
| docs | plano e STATE | `docs(features): fila-de-runners-hoje-eu` |

Ordem de dependência dos commits: `kanban-contract` → `sdk` → `api` → `app` → `design-system` → `i18n`.
O typecheck do app depende das chaves novas; no `/develop`, escreva as chaves junto de cada fase e separe
os commits no `/review`.

### 10.10 Env e infra

Nenhuma variável, índice, regra do Firestore ou permissão do GitHub App nova.

### 11. Riscos

- **Execução esperando para sempre.** Sem expirar por prazo antes do claim, uma execução pode esperar
  enquanto os runners da pessoa estiverem online e cheios. É o comportamento pedido (a fila decide), e
  `endRunsWithoutRunner` ainda fecha com `no_runner` quando não há runner disponível. O card mostra
  "Esperando runner" e a pessoa pode parar a etapa.
- **Fila e claim divergem para runner que não sabe o tipo.** A primeira linha pode ser uma descoberta que o
  runner de hoje não roda; a linha diz isso (seção 5.1).
- **Reordenação concorrente com o claim.** As duas rodam em transação sobre as mesmas execuções; o
  Firestore repete a que perder. Se o claim levar uma execução antes, o `PUT` volta `RUNNER_QUEUE_STALE`.
- **`CardBranchChanges` numa coluna de 19 a 22 rem.** A lista de arquivos pode ficar apertada na página e
  no modal. O `/test` mede; se quebrar, a correção é de layout dentro do componente, sem voltar à coluna
  principal.
- **Captura da View Transition no kanban cheio.** O `/test` mede o atraso; com mais de 100 ms perceptíveis,
  o desenvolvedor reduz a duração ou a transição passa a valer só fora do kanban.
- **Ponte da notificação com dois boards montados.** Só um `BoardDetailOverlayProvider` existe por vez
  (layout do segmento `[id]`); o cleanup do efeito limpa a ponte ao sair do board.
- **`text-signal` em ícone de 16 px.** Contraste de 3:1 para ícone; se falhar num tema, troca de token.

### 12. Decisões tomadas sem você

| # | decisão | regra | produto? |
|---|---------|-------|----------|
| 1 | O prazo da etapa passa a contar do claim para execução local: `findExpired` ignora execução local sem runner e `pickClaimable` deixa de recusar por prazo; `claimDeadline` já soma o tempo esperado. Empurrar uma tarefa para o fim não a faz expirar. | least_impact | não |
| 2 | Posição em `queueRank` (número) na execução, gravado só ao reordenar; sem ele vale `startedAt ?? queuedAt`. Ordem em memória no `pickClaimable`, desempate por `id`, sem `orderBy` nem índice novo. Tarefa nova entra no fim sem escrita extra. | least_impact | não |
| 3 | `PUT /runners/queue` recebe a lista inteira na ordem vista e recusa com 409 `RUNNER_QUEUE_STALE` se o conjunto divergir do atual. Um código só para "não é sua" e "já não espera", para não revelar ids de outra pessoa. | least_impact | não |
| 4 | Plano único, uma branch, com cinco fases testáveis isoladamente, em vez de épico. | spec | não |
| 5 | `/boards/<id>/credentials` redireciona para `/boards/<id>/settings?section=runners`, ou `?section=scheduled` quando pedido; seções da Configuração com as chaves `runners` e `scheduled`, as mesmas de Minhas credenciais. | repo_pattern | não |
| 6 | O sino sabe o board aberto por uma store em `shared/stores/` que o `BoardDetailOverlayProvider` preenche com `boardId` e `open`; a notificação compara o `boardId` dela. | repo_pattern | não |
| 7 | Rota da fila em `/{locale}/runners/queue`. | repo_pattern | sim |
| 8 | Nome da tarefa na fila é o slug do card (o popover de runners já mostra o slug); descoberta e auditoria mostram o tipo. Etapa mostra a chave, como o popover. Sem leitura de card por execução. | repo_pattern | sim |
| 9 | Arraste com HTML5 nativo, o mesmo do kanban, sem dependência nova; teclado com botões de mover e anúncio em `aria-live`. | policy | não |
| 10 | Retidas por WIP no grupo só leitura: execuções `queued` da pessoa com `requestedExecutor` diferente de `cloud` (o executor ainda não foi escolhido). | least_impact | sim |
| 11 | Engrenagem entre o sino e o botão de tema; item "Configuração" logo depois de Preferências no menu do usuário. | least_impact | sim |
| 12 | Popover de runners: "Ver fila" sempre e "Runners deste board" dentro de um board. | spec | sim |
| 13 | Ícones de origem: tarefa `SquareKanbanIcon`, descoberta `TelescopeIcon`, ciclo `RefreshCwIcon`, runner `CpuIcon`, outro `BellIcon`; info em `text-signal`. | least_impact | sim |
| 14 | Troca de tema por dissolução de 180 ms (o padrão da View Transition), sem revelação circular. | least_impact | sim |

### 13. Perguntas em aberto

Nenhuma.
