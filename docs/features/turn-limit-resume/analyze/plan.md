# Plano: etapa que bateu o limite de turnos continua de onde parou

- **Spec:** [`specs/features/turn-limit-resume.md`](../../../../specs/features/turn-limit-resume.md) (aprovada no board; o arquivo ainda diz `proposed`)
- **Fase do roadmap:** 1, MVP local (o runner local de `local-runner`)
- **Branch:** `feat/turn-limit-resume` (criada pelo board)
- **Modo:** análise dentro de um ciclo. Ninguém respondeu perguntas; as decisões estão na seção 12.

---

## Etapa 1: análise

### 1. Contexto

Quando a sessão do Claude Code passa do `maxTurnsPerStage`, o supervisor do runner para o processo
(`apps/runner/src/supervisor.ts:161-171`), o runner fecha a etapa com `complete_stage` e
`runnerExit: "turn_limit"` (`apps/runner/src/run-job.ts:757-775`) e a API grava `endReason: "turn_limit"`
(`packages/kanban-contract/src/runner.ts:211-222`). `turn_limit` não é repetível
(`packages/kanban-contract/src/run.ts:61-78`), então o card fica `failed` e a única saída é "Rodar de novo"
(`packages/kanban-contract/src/run.ts:373-406`), que abre uma sessão nova. Em seguida o runner apaga o
worktree, qualquer que seja o motivo do fim (`apps/runner/src/run-job.ts:793-800`). O id da sessão chega à
API no `finish` (`run-job.ts:778-791`), mas a API só o escreve como texto na nota da linha do tempo
(`apps/api/(shared)/lib/runner/runner-finish.ts:73-75`). Nenhum campo da execução guarda esse id.

**Objetivo:** depois de um `turn_limit`, o card oferece "Continuar". O botão cria uma execução nova da mesma
etapa, presa ao mesmo runner, que roda `claude -p --resume <id>` no mesmo worktree com mais um lote de
`maxTurnsPerStage` turnos.

**Corte de MVP (da spec, sem mudança):**

1. A execução guarda o id da sessão num campo próprio, e o runner mantém o worktree quando o fim é `turn_limit`.
2. O card cuja última execução terminou em `turn_limit` mostra "Continuar" ao lado de "Rodar de novo", para quem
   pode disparar a etapa.
3. "Continuar" cria uma execução nova da mesma etapa, presa ao mesmo runner, que roda `--resume <id>` com uma
   instrução curta e o mesmo `maxTurnsPerStage`.
4. Uma etapa continua no máximo uma vez (`MAX_STAGE_CONTINUATIONS = 1`, constante do contrato).
5. Sem o runner ou sem o worktree, "Continuar" fica indisponível com o motivo; "Rodar de novo" segue funcionando.

**Fora de escopo:** continuar na nuvem; continuar depois de `timeout` ou de interrupção manual; limite de
continuações configurável no `board.yml`; avisar o runner quando o card sai da etapa (a limpeza fica por prazo,
seção 10.4).

**Valor:** a etapa grande que passou do teto termina sem pagar de novo a leitura do plano, do código e do diff,
e sem afrouxar o limite de todos os cards do board.

**Apps impactados:** `packages/kanban-contract`, `packages/sdk`, `apps/api`, `apps/runner`, `apps/app`,
`packages/internationalization`.

**Guard e papel:** `requireBoardApi("trigger")`, o mesmo de "Rodar de novo"
(`apps/api/app/(routes)/boards/[id]/cards/[slug]/runs/route.ts:30`). Além do papel, só o dono do runner pode
continuar: o `claim` só entrega a um runner execuções que o próprio dono disparou
(`apps/api/(shared)/lib/runner/runner-claim.ts:73-99` e a consulta em
`apps/api/(shared)/repositories/runner.repository.ts:389-396`).

#### 1.1 Fontes, links e anexos

- A spec e os pontos que ela cita, todos conferidos no código (citados acima e no blueprint).
- `claude -p --resume "$session_id"` retoma a conversa no modo headless (referência da spec,
  code.claude.com/docs/en/headless, consultada pela spec em 2026-12-15). O Claude Code guarda a conversa
  por diretório de trabalho; por isso a continuação precisa rodar **no mesmo caminho de worktree**. É o motivo
  do campo `worktreeId` (seção 2).
- `T26` em `specs/BACKLOG.md:76`: worktree que sobra na mesma máquina e prende a branch. O runner já libera
  worktrees da mesma branch antes de criar outro (`apps/runner/src/leftovers.ts:185-218`).
- Sem referência visual: não há tela nova, e o MCP da Uizze não foi usado.

### 2. Dados (Firestore)

**Coleção `run`** (`apps/api/(shared)/mappers/run.mapper.ts`). Campos novos:

| Campo | Tipo | Default | Quem escreve | Por quê |
|-------|------|---------|--------------|---------|
| `sessionId` | `string \| null` | `null` | `finish` do runner, em qualquer execução local que abriu sessão | O corte pede o id num campo próprio. |
| `worktreeId` | `string \| null` | `null` | `finish`, só quando o runner diz que manteve o worktree | Pasta `worktrees/<worktreeId>` no runner; a continuação roda nela. É `run.id` numa execução comum e o `worktreeId` herdado numa continuação. |
| `continuation` | `{ fromRunId, runnerId, sessionId, worktreeId, number } \| null` | `null` | criação da execução de continuação | Prende a execução ao runner (`runnerId`) e leva ao job o que o `--resume` precisa. `number` conta as continuações da etapa (1 na primeira). |

**Coleção `card`**: `lastRun` ganha `continuation?: CardLastRunContinuation | null`, escrito pelo `finish`
quando o worktree ficou. Fica no card porque o board explica o estado sem ler execuções
(`packages/kanban-contract/src/run.ts:183-194`) e o orçamento de leituras não comporta uma leitura de `run` por
card.

```ts
type CardLastRunContinuation = {
    runnerName: string;
    ownerLogin: string;      // quem disparou a execução = dono do runner
    keptAt: string;          // ISO, quando o runner manteve o worktree
    continuations: number;   // continuações já feitas nesta etapa (0 na execução original)
};
```

**Consultas:** nenhuma nova. A execução presa ao runner sai da mesma consulta do `claim` (filtro por
`executor`, `active`, `runnerId == null` e `triggeredBy.userId`); o filtro por `continuation.runnerId` é feito em
memória em `pickClaimable`. Sem índice novo, sem mudança em `firestore.rules`.

**Dados existentes:** execuções e cards antigos não têm os campos; o mapper lê ausência como `null`. Nada a
migrar.

### 3. Contrato: `@repo/kanban-contract` e `@repo/sdk`

- `RUN_TRIGGERS` ganha `"continue"`. `CARD_ACTIONS` ganha `"continue_stage"` (intervenção nas métricas de fluxo).
- `CardLastRun.continuation?`, `CardLastRunContinuation`, `MAX_STAGE_CONTINUATIONS = 1`,
  `RUN_CONTINUE_WINDOW_MS = 72 h`, `CARD_CONTINUE_REFUSALS` e a função pura `cardContinueRefusal(card, now)`, que
  a API e o app usam.
- `runnerFinishSchema` ganha `worktreeKept: z.boolean().optional()`.
- `RunnerJob` ganha `resume?: { sessionId: string; worktreeId: string } | null` (opcional: API antiga não manda).
- SDK: `apiClient.boardCard.continueStage(boardId, slug): Promise<CardDTO>`, `POST /boards/:id/cards/:slug/continue`,
  sem corpo, no molde de `runNow` (`packages/sdk/src/actions/boardCard/action.ts:339-346`).
- Quem quebra: `Record<CardAction, …>` em `flowMetrics.ts:34` e o `byKind` em `flowMetrics.ts:294` não compilam
  até ganharem `continue_stage`. Nenhum consumidor de `RunTrigger` é exaustivo. API antiga ignora `worktreeKept`
  (o `z.object` descarta chave desconhecida); runner antigo nunca manda `worktreeKept` e nunca recebe `resume`.

### 4. API (`apps/api`)

#### 4.1 Rotas e guard

| Método | Rota | Guard | Faz |
|--------|------|-------|-----|
| `POST` | `/boards/[id]/cards/[slug]/continue` | `requireBoardApi("trigger")` | Cria a execução de continuação. Resposta `201 { data: CardDTO }`. |
| `POST` | `/runner/runs/[runId]/finish` (existe) | `requireRunnerApi` | Passa a gravar `sessionId`, `worktreeId` e `lastRun.continuation`. |
| `POST` | `/runner/claim` (existe) | `requireRunnerToken` | Execução com `continuation` só vai ao runner dela; o job leva `resume`. |

O nome `continue` evita confundir com `/boards/[id]/resume`, que retoma os disparos do board pausado.

#### 4.2 Validação na borda

A rota de continuação não tem corpo. O `finish` valida `worktreeKept` pelo `runnerFinishSchema` do contrato
(`parseRunnerFinish` em `apps/api/(shared)/validation/runner.schema.ts` já usa o schema do contrato).

#### 4.3 Persistência

- `runRepository.enqueueOnCard(cardId, plan)` (`run.repository.ts:453-517`) com um plano novo e puro,
  `planContinue`, em `decide.ts`. Ele repete na transação as checagens do card.
- `runnerRepository.finishRun` (`runner.repository.ts:644-701`) lê o card na mesma transação e, quando cabe,
  escreve `lastRun.continuation` e sobe a revisão do board (`bumpBoardInTransaction`).
- `newRunDocument` e o mapper ganham os três campos de `run`.

#### 4.4 Erros

| `error.code` | Status | Quando |
|--------------|--------|--------|
| `CARD_NOT_FOUND` (existe) | 404 | Card de outro board ou inexistente. |
| `CARD_RUN_ACTIVE` (existe) | 409 | O card já tem execução ativa. |
| `CARD_CONTINUE_UNAVAILABLE` | 409 | A última execução não terminou em `turn_limit` nesta etapa, ou o runner não manteve a sessão (nuvem, runner antigo). |
| `CARD_CONTINUE_LIMIT_REACHED` | 409 | A etapa já continuou `MAX_STAGE_CONTINUATIONS` vezes. |
| `CARD_CONTINUE_EXPIRED` | 409 | Passou `RUN_CONTINUE_WINDOW_MS` desde que o runner manteve o worktree. |
| `CARD_CONTINUE_NOT_OWNED` | 403 | Quem clicou não é o dono do runner que guardou a sessão. |
| `CARD_CONTINUE_RUNNER_UNAVAILABLE` | 409 | O runner foi removido, está offline ou sem login do Claude (`isRunnerAvailable`). |

Cada código novo entra em `apiErrors` (`packages/internationalization/translations/packages/shared/utils.ts`).
O teste `apps/api/__tests__/apiErrorCodesTranslated.test.ts` cobra.

### 5. Front-end (`apps/app`)

- Sem rota nova. O botão entra em `CardRunControls.tsx`, que aparece no board e no detalhe do card.
- `Tela · card (board e detalhe) · estados: sem continuação (botão oculto), disponível (Continuar habilitado),
  bloqueado (Continuar desabilitado + motivo), enviando (sem duplo clique), erro (toast com o motivo do apiErrors)`.
  Componentes do `@repo/design-system`: `Button` (já usado ali). Nada de dialog novo: "Continuar" age direto,
  como "Rodar agora" (`useStageRunDialogs.tsx:35-50`).
- Dados: mutação `continueMutation` em `useBoardCardCrud.tsx`, no molde de `runNowMutation` (linhas 322-333):
  `storeCard` no sucesso, `invalidateQueries` dos cards no erro. Sem query nova.
- Motivo na linha de razão: `cardRunReason.ts:65-69` acrescenta ao texto de `turn_limit` a frase de continuação
  (disponível, limite atingido ou prazo vencido).
- Motion: nenhuma. O botão entra na fileira que já existe, sem transição nova.

#### 5.4 i18n (pt-br)

Chaves em `packages/internationalization/translations/apps/app/pages/common/boards.ts` (seção 10.6) e os cinco
códigos em `apiErrors`.

### 6. Autorização e segurança

- **Papel efetivo:** o guard `requireBoardApi("trigger")` resolve `resolveEffectiveRole` antes do handler.
- **Assinatura de quem paga:** a continuação só é criada para o dono do runner (`runner.userId === ctx.profile.id`),
  e o `claim` já recusa execuções de outra pessoa. Duas camadas, sem depender da UI.
- **Prender ao runner:** `pickClaimable` passa a exigir `run.continuation === null || run.continuation.runnerId === runner.id`.
  Outro runner da mesma pessoa não pega a continuação; ele abriria uma sessão nova sem o worktree.
- **O que vai ao runner:** `sessionId` e `worktreeId` saíram do próprio runner (schema `SESSION_ID` em
  `runner.ts:37`; `worktreeId` é um id de documento). O runner revalida os dois em `isSafeJob` antes de passar a
  `git`/`claude`: `sessionId` casa `^[A-Za-z0-9][A-Za-z0-9-]{0,63}$` (não começa com `-`, então não vira flag) e
  `worktreeId` casa o `ID` de `job.ts:6` (sem `/` nem `.`, então não sai de `worktrees/`).
- **Worktree certo:** antes de retomar, o runner confere que o worktree está na branch do job
  (`git rev-parse --abbrev-ref HEAD`). Um job adulterado não retoma a sessão de outro card.
- **Token:** a continuação recebe token novo no `claim`; o `mcp.json` e o `KANBAN_RUN_TOKEN` são reescritos com
  ele. O token da execução anterior já expirou com o prazo dela.
- **Conteúdo de card é dado:** a instrução de continuação é texto fixo do runner; nada do card entra no prompt.

### 7. Testes (Vitest), do mais barato ao mais caro

| Nível | Arquivo | Prova |
|-------|---------|-------|
| contrato | `packages/kanban-contract/__tests__/run.test.ts` | `cardContinueRefusal`: `null` com continuação válida; `not_continuable` sem `continuation`, com outra etapa, com execução ativa, com estado diferente de `failed` e com `endReason` diferente de `turn_limit`; `limit_reached` com `continuations = 1`; `expired` exatamente em `keptAt + 72 h`. |
| contrato | `packages/kanban-contract/__tests__/runner.test.ts` | `runnerFinishSchema` aceita `worktreeKept` e continua aceitando corpo sem ele. |
| contrato | `packages/kanban-contract/__tests__/cardEvent.test.ts`, `flowMetrics.test.ts` | `cardActionFromTrigger("continue") === "continue_stage"`; a ação conta como intervenção em `byKind.continue_stage`. |
| API puro | `apps/api/__tests__/orchestratorDecide.test.ts` | `planContinue`: recusas na transação (card sumiu, execução ativa, `lastRun.id` mudou); execução com `trigger: "continue"`, `requestedExecutor: "local"`, `maxTurns` do board, `cycleId: null`, `continuation.number = 1`; `planCompletion` não agenda `retry` para execução com `trigger: "continue"`. |
| API puro | `apps/api/__tests__/runnerClaim.test.ts` | `pickClaimable` ignora a continuação de outro runner e entrega ao runner certo; `findUnclaimed` deixa esperar a continuação cujo runner está online e cheio. |
| API puro | `apps/api/__tests__/runnerJob.test.ts` | `toRunnerJob` manda `resume` só com `continuation`; `resume: null` nas demais. |
| API puro | `apps/api/__tests__/runnerToken.test.ts` (onde `finishMarkdown` já é testado) | Linha "O worktree ficou nesta máquina…" só com `worktreeKept`. |
| rota | `apps/api/__tests__/boardCardContinueRoute.test.ts` (novo, `vi.mock` do guard, `cardRepository`, `runRepository`, `runnerRepository`, `pumpBoard`) | Cada `error.code` da tabela 4.4 com o status certo; 201 com o card; `recordCardAction` com `continue_stage`. |
| rota | `apps/api/__tests__/runnerRoutes.test.ts` | `finish` com `worktreeKept` chama `finishRun` com `sessionId` e `worktreeKept`. |
| emulador | `apps/api/__tests__/runnerClaim.emulator.test.ts` | `finishRun` escreve `lastRun.continuation` só quando `card.lastRun.id === run.id` e `endReason === "turn_limit"`. Precisa do emulador porque o objeto do teste é a transação lendo card e run juntos e o caminho pontilhado `lastRun.continuation`, que o mock não exercita. |
| runner | `apps/runner/__tests__/session.test.ts` | `buildAgentArgs` com `resume` põe `--resume <id>` e o prompt de continuação; sem `resume`, os argumentos não mudam. |
| runner | `apps/runner/__tests__/job.test.ts` | `isSafeJob` recusa `resume.sessionId` com `-` inicial ou caractere fora do padrão e `worktreeId` com `/` ou `..`; aceita `resume` ausente ou `null`. |
| runner | `apps/runner/__tests__/leftovers.test.ts` | `sweepKeptWorktrees` remove marca e pasta vencidas, deixa as do prazo, limpa marca sem pasta; `sweepLeftoverRuns` remove `worktrees/<worktreeId>` quando o `run.json` traz `worktreeId`. |
| runner | `apps/runner/__tests__/runJob.test.ts` | `turn_limit` com sessão mantém o worktree, grava a marca e manda `worktreeKept: true`; outros fins removem como hoje; job com `resume` usa `worktrees/<worktreeId>`, não chama `releaseBranchWorktrees`, apaga a marca e, sem a pasta, fecha a etapa como falha com o detalhe do worktree. |
| app | `apps/app/__tests__/cardRunActions.test.tsx` | "Continuar" aparece com continuação válida, desabilitado com limite ou prazo, oculto sem `continuation`; clique chama `onCommand(card, "continue")`. |
| app | `apps/app/__tests__/cardRunActions.test.tsx` (ou arquivo novo `cardRunReason.test.ts`) | Frases de continuação para os três casos. |
| app | `apps/app/__tests__/useStageRunDialogsRunNow.test.tsx` (ao lado, `useStageRunDialogsContinue.test.tsx`) | O comando `continue` chama `continueStage` uma vez com clique repetido e anuncia o texto de sucesso. |

### 8. O que o `/test` vai percorrer

Produzir o estado: no emulador, rodar `pnpm seed` e escrever num card da coluna de desenvolvimento
`state: "failed"` e um `lastRun` com `endReason: "turn_limit"` e `continuation` (`keptAt` recente,
`continuations: 0`). Para o bloqueado, `continuations: 1` e `keptAt` com mais de 72 h. Com um runner real, um
board de teste com `maxTurnsPerStage: 3` faz qualquer `/develop` bater no teto.

1. Card com continuação válida: "Continuar" e "Rodar de novo" lado a lado; a linha de razão diz o runner e o dono.
2. Clique em "Continuar": o card vai para a fila, sem duplo disparo em clique repetido; a linha do tempo mostra
   "{login} continuou a etapa".
3. Card com limite atingido e card com prazo vencido: "Continuar" desabilitado e o motivo na linha de razão;
   "Rodar de novo" funciona.
4. Runner offline (pare o runner) e clique: toast com o texto de `CARD_CONTINUE_RUNNER_UNAVAILABLE`, card sem mudança.
5. Ponta a ponta com runner real: `/develop` para em `turn_limit`, "Continuar" retoma e termina com
   `complete_stage`; o log da sessão mostra que o agente não releu o plano do zero (sinal de pronto da spec).
   Segunda continuação é recusada com motivo.
6. Temas claro e escuro, viewport 390 px: a fileira de botões quebra linha sem sobrepor o selo.

### 9. Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **A execução guarda o id da sessão**
  Ao terminar uma execução local que abriu sessão, o documento `run` passa a ter `sessionId` com o id do evento
  `init`. Execução que não abriu sessão, da nuvem ou do executor de teste fica com `sessionId: null`. A nota
  "Sessão local: …" da linha do tempo continua como está.

- [ ] **O runner mantém o worktree só em `turn_limit`**
  Quando a sessão de um card termina em `turn_limit` e trouxe `session_id`, o runner não apaga
  `worktrees/<worktreeId>`, grava a marca em `kept/<worktreeId>.json` e manda `worktreeKept: true` no `finish`.
  Qualquer outro fim (sucesso, erro, prazo, parada, limite de uso) apaga o worktree como hoje. Descoberta e
  auditoria nunca mantêm worktree.

- [ ] **O card sabe que pode continuar**
  Depois do `finish` com `worktreeKept`, o `lastRun` do card ganha `continuation` com o nome do runner, o login do
  dono, `keptAt` e `continuations`. Se o card já tem outra última execução (alguém rodou de novo no meio), o
  `finish` não toca no card. Execução que não terminou em `turn_limit` não ganha `continuation`, mesmo com
  `worktreeKept`.

- [ ] **"Continuar" aparece ao lado de "Rodar de novo"**
  Para quem pode disparar etapas, o card `failed` cuja última execução nesta etapa terminou em `turn_limit` com
  `continuation` mostra "Continuar" antes de "Rodar de novo". Sem `continuation` (nuvem, runner antigo), só
  "Rodar de novo" aparece. Leitor sem papel de disparo não vê nenhum dos dois.

- [ ] **Indisponível com o motivo**
  Com `continuations >= 1`, o botão fica desabilitado e a linha de razão diz que a etapa já continuou uma vez.
  Passadas 72 h de `keptAt`, fica desabilitado e a linha diz que o runner descartou a sessão. Nos dois casos
  "Rodar de novo" segue habilitado e funciona.

- [ ] **A API repete cada checagem**
  `POST /boards/:id/cards/:slug/continue` responde `CARD_CONTINUE_UNAVAILABLE`, `CARD_CONTINUE_LIMIT_REACHED`,
  `CARD_CONTINUE_EXPIRED` (409), `CARD_CONTINUE_NOT_OWNED` (403), `CARD_CONTINUE_RUNNER_UNAVAILABLE` (409),
  `CARD_RUN_ACTIVE` (409) e `CARD_NOT_FOUND` (404) nos casos da tabela 4.4, sem criar execução. Leitor sem papel
  `trigger` recebe a recusa do guard. Cada código tem texto no `apiErrors`.

- [ ] **Só o dono do runner continua**
  Outra pessoa com papel de disparo que clica recebe `CARD_CONTINUE_NOT_OWNED` com o texto que explica que a
  sessão usa a assinatura do dono. Nenhuma execução é criada.

- [ ] **Runner removido ou offline**
  Com o runner revogado, offline ou sem login válido do Claude, o clique devolve
  `CARD_CONTINUE_RUNNER_UNAVAILABLE` e o toast mostra o motivo. O card continua `failed`, com "Continuar" e
  "Rodar de novo".

- [ ] **A continuação fica presa ao runner**
  A execução criada tem `trigger: "continue"`, `requestedExecutor: "local"`, o `maxTurns` do board, o modelo da
  execução original e `continuation.runnerId`. Outro runner da mesma pessoa, livre, não a pega. Com o runner
  certo online e ocupado, ela espera a vaga em vez de fechar como `no_runner`; com o runner offline, fecha como
  `no_runner` depois da tolerância de 4 min, como qualquer execução local.

- [ ] **O runner retoma a mesma conversa**
  O job traz `resume: { sessionId, worktreeId }`. O runner roda `claude -p "<instrução de continuação>" --resume <sessionId>`
  em `worktrees/<worktreeId>`, com o mesmo `--max-turns`, o `mcp.json` com o token novo e as mesmas permissões,
  sem rodar `environment.install` e sem recriar o worktree.

- [ ] **Worktree que sumiu**
  Se a pasta não existe mais ou não está na branch do job, o runner fecha a etapa como falha com o texto "O
  worktree da sessão anterior não existe mais nesta máquina; rode a etapa de novo." no relatório. O card fica
  `failed`, sem "Continuar", com "Rodar de novo".

- [ ] **Uma continuação por etapa**
  A continuação que bate de novo no `turn_limit` deixa o card `failed` com `continuations: 1`: "Continuar"
  aparece desabilitado com o motivo e a API recusa com `CARD_CONTINUE_LIMIT_REACHED`.

- [ ] **Sem repetição automática**
  Uma continuação que falha por `agent`, `no_runner`, `runner_lost`, `dispatch_failed` ou `timeout` não gera
  `retry` automático: o card fica `failed` para a pessoa decidir.

- [ ] **Limpeza do worktree mantido**
  "Rodar de novo" ou a etapa seguinte do card na mesma máquina removem o worktree mantido antes de criar o novo
  (comportamento atual de `releaseBranchWorktrees`). Em qualquer outro caso, inclusive quando o card sai da etapa,
  o runner remove worktree e marca vencidos (72 h) no início do próximo job e ao iniciar.

- [ ] **Duplo clique**
  Clicar "Continuar" duas vezes cria uma execução só: a mutação ignora o segundo clique enquanto a primeira está
  pendente, e a API recusa a segunda com `CARD_RUN_ACTIVE`.

- [ ] **Linha do tempo e métricas**
  O clique grava a ação `continue_stage` ("{login} continuou a etapa"). Nas métricas de fluxo ela conta como
  intervenção, na linha "Continuar". O `finish` com worktree mantido acrescenta à nota do runner a linha que diz
  que o worktree ficou na máquina.

---

## Etapa 2: blueprint técnico

### 10.1 Contrato (`packages/kanban-contract`)

**`src/run.ts`**

```ts
export const RUN_TRIGGERS = [ /* … */ "discard", "continue" ] as const;

/** How many times one stage may continue a session that hit the turn limit. */
export const MAX_STAGE_CONTINUATIONS = 1;
const CONTINUE_WINDOW_HOURS = 72;
/** The runner drops a kept worktree after this long; the board stops offering to continue at the same time. */
export const RUN_CONTINUE_WINDOW_MS = CONTINUE_WINDOW_HOURS * ONE_HOUR_MS;

export type CardLastRunContinuation = {
    runnerName: string;
    ownerLogin: string;
    keptAt: string;
    continuations: number;
};

export type CardLastRun = {
    /* … campos atuais … */
    /** Set when the runner kept the worktree after a turn limit; absent elsewhere. */
    continuation?: CardLastRunContinuation | null;
};

export const CARD_CONTINUE_REFUSALS = ["not_continuable", "limit_reached", "expired"] as const;
export type CardContinueRefusal = (typeof CARD_CONTINUE_REFUSALS)[number];

export function cardContinueRefusal(
    card: Pick<CardRunActionsInput, "lane" | "stageKey" | "state" | "activeRunId" | "lastRun">,
    now: Date
): CardContinueRefusal | null {
    const { lastRun } = card;
    const continuation = lastRun?.continuation ?? null;
    if (
        !(card.lane === "stage" || card.lane === "drafts") ||
        card.activeRunId !== null ||
        card.state !== "failed" ||
        lastRun?.endReason !== "turn_limit" ||
        lastRun.stageKey !== card.stageKey ||
        continuation === null
    ) {
        return "not_continuable";
    }
    if (continuation.continuations >= MAX_STAGE_CONTINUATIONS) {
        return "limit_reached";
    }
    return now.getTime() >= Date.parse(continuation.keptAt) + RUN_CONTINUE_WINDOW_MS
        ? "expired"
        : null;
}
```

`cardRunActions` não muda: o app mostra "Continuar" quando `actions.rerun` é verdadeiro e
`cardContinueRefusal` não é `not_continuable`. As mesmas condições de papel, executor e estado já valem.

**`src/runner.ts`**

```ts
export const runnerFinishSchema = z.object({
    /* … */
    sessionId: z.string().regex(SESSION_ID).optional(),
    /** The runner kept the worktree after a turn limit so the stage can continue. */
    worktreeKept: z.boolean().optional(),
    /* … */
});

export type RunnerJob = {
    /* … */
    /** Set on a continuation: resume this session in `worktrees/<worktreeId>`. Absent from an older API. */
    resume?: { sessionId: string; worktreeId: string } | null;
};
```

**`src/cardEvent.ts`**: `CARD_ACTIONS` ganha `"continue_stage"`; `cardActionFromTrigger` mapeia
`case "continue": return "continue_stage";`.

**`src/flowMetrics.ts`**: `INTERVENTION_KINDS` ganha `"continue_stage"`; `CARD_ACTION_GROUP.continue_stage = "intervention"`;
`byKind` inicia `continue_stage: 0`; `SAME_STAGE_TRIGGERS` ganha `"continue"`.

### 10.2 SDK (`packages/sdk`)

`src/actions/boardCard/action.ts`, ao lado de `runNow`:

```ts
/** Continues the stage that hit the turn limit, on the runner that kept its session. */
async continueStage(boardId: string, slug: string): Promise<CardDTO> {
    const { data } = await this.client.request<Response<CardDTO>>({
        url: `${cardPath(boardId, slug)}/continue`,
        method: "POST",
    });
    return data.data;
}
```

`CardLastRunDTO` é alias de `CardLastRun` (`src/types/board/run.ts:17`) e herda `continuation` sem mudança.

### 10.3 API (`apps/api`)

**`(shared)/mappers/run.mapper.ts`**

```ts
export type RunContinuation = {
    fromRunId: string;
    runnerId: string;
    sessionId: string;
    worktreeId: string;
    number: number;
};

export type RunRecord = {
    /* … */
    sessionId: string | null;
    worktreeId: string | null;
    continuation: RunContinuation | null;
};

export type NewRun = Pick<RunRecord, /* atuais */> & { continuation?: RunContinuation | null };

// newRunDocument
continuation: run.continuation ?? null,
sessionId: null,
worktreeId: null,

// toDTO
sessionId: textOrNull(record.sessionId),
worktreeId: textOrNull(record.worktreeId),
continuation: toContinuation(record.continuation), // null se faltar campo ou number não for inteiro >= 1
```

`toRunDTO` e `toCardRunDTO` não expõem os campos novos.

**`(shared)/mappers/card.mapper.ts`**: `toLastRun` lê `continuation` (texto para `runnerName`, `ownerLogin`,
instante para `keptAt`, inteiro `>= 0` para `continuations`; qualquer falta vira `null`).

**`(shared)/lib/orchestrator/decide.ts`**

```ts
export function planContinue(
    card: CardRecord | null,
    input: { previous: RunRecord; config: BoardConfig; by: RunPerson; now: Date }
): TriggerPlan {
    if (card === null) return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    if (card.activeRunId !== null) return refuse("CARD_RUN_ACTIVE", HTTP_STATUS.CONFLICT);
    const refusal = cardContinueRefusal(card, input.now);
    if (refusal !== null) return refuse(CONTINUE_REFUSAL_CODE[refusal], HTTP_STATUS.CONFLICT);
    const { previous } = input;
    if (card.lastRun?.id !== previous.id || previous.sessionId === null ||
        previous.worktreeId === null || previous.runnerId === null) {
        return refuse("CARD_CONTINUE_UNAVAILABLE", HTTP_STATUS.CONFLICT);
    }
    const stage = findStageConfig(input.config, previous.stageKey);
    if (stage === undefined) return refuse("CARD_STAGE_NOT_FOUND", HTTP_STATUS.UNPROCESSABLE_ENTITY);
    return {
        ok: true,
        run: {
            ...newRunFor({
                card, stage, config: input.config, branch: previous.branch,
                trigger: "continue", by: input.by, cycleId: null,
                requestedExecutor: "local", modelChoice: previous.modelOverride,
            }),
            continuation: {
                fromRunId: previous.id,
                runnerId: previous.runnerId,
                sessionId: previous.sessionId,
                worktreeId: previous.worktreeId,
                number: (card.lastRun.continuation?.continuations ?? 0) + 1,
            },
        },
        card: { state: "queued", pendingAsk: null, cycleId: null, retries: 0, updatedAt: input.now },
    };
}

const CONTINUE_REFUSAL_CODE: Record<CardContinueRefusal, string> = {
    not_continuable: "CARD_CONTINUE_UNAVAILABLE",
    limit_reached: "CARD_CONTINUE_LIMIT_REACHED",
    expired: "CARD_CONTINUE_EXPIRED",
};
```

Em `planCompletion` (`decide.ts:772-775`):

```diff
 const retryable =
     cycleStartsRuns &&
     input.noRetry !== true &&
+    run.trigger !== "continue" &&
     isRetryableFailure(input.outcome, input.endReason);
```

**`(shared)/lib/orchestrator/continue-stage.ts`** (novo, no molde de `run-now.ts`)

```ts
export async function continueStage(input: {
    board: Board; slug: string; by: RunPerson; now?: Date;
}): Promise<TriggerResult> {
    const now = input.now ?? new Date();
    const cardId = cardIdFor(input.board.id, input.slug);
    const card = await cardRepository.findById(cardId);
    if (card === null || card.boardId !== input.board.id) return notFound;
    if (card.activeRunId !== null) return refuse("CARD_RUN_ACTIVE", 409);
    const refusal = cardContinueRefusal(card, now);
    if (refusal !== null) return refuse(CONTINUE_REFUSAL_CODE[refusal], 409);
    const previous = card.lastRun ? await runRepository.findById(card.lastRun.id) : null;
    if (previous?.runnerId == null) return refuse("CARD_CONTINUE_UNAVAILABLE", 409);
    const runner = await runnerRepository.findById(previous.runnerId);
    if (runner !== null && runner.userId !== input.by.userId) return refuse("CARD_CONTINUE_NOT_OWNED", 403);
    if (runner === null || !isRunnerAvailable(runner, now)) return refuse("CARD_CONTINUE_RUNNER_UNAVAILABLE", 409);
    const queued = await runRepository.enqueueOnCard(cardId, (current) =>
        planContinue(current, { previous, config: input.board.config, by: input.by, now }));
    if (!queued.ok) return queued;
    await pumpBoard(input.board, now);
    const stored = await readBack(queued.cardId, queued.runId); // exportar de orchestrator.ts
    return stored ? { ok: true, ...stored } : notFound;
}
```

`isRunnerAvailable` já trata `deletedAt` (`runner-claim.ts:10-28`). O dono é checado antes da disponibilidade
para que outra pessoa não descubra o estado do runner alheio.

**`app/(routes)/boards/[id]/cards/[slug]/continue/route.ts`** (novo)

```ts
type CardRouteParams = { id: string; slug: string };

/** Continues on the same runner the session of a stage that hit the turn limit. */
export const POST = requireBoardApi<CardRouteParams>("trigger", async (_req, ctx) => {
    const result = await continueStage({
        board: ctx.board,
        slug: ctx.params.slug,
        by: { userId: ctx.profile.id, login: ctx.member.login },
    });
    if (!result.ok) {
        return Response.json({ error: { code: result.code } }, { status: result.status });
    }
    await recordCardAction(ctx, result.card, "continue_stage", {
        requestedExecutor: result.run.requestedExecutor,
        modelOverride: result.run.modelOverride,
    });
    return Response.json({ data: await presentCard(result.card) }, { status: HTTP_STATUS.CREATED });
});
```

Exemplo: `POST /boards/b1/cards/user-export/continue` → `201 { "data": { "id": "…", "state": "queued", "activeRunId": "r2", … } }`;
recusa → `409 { "error": { "code": "CARD_CONTINUE_LIMIT_REACHED" } }`.

**`(shared)/lib/runner/runner-claim.ts`**

```diff
 export function pickClaimable(runs, runner: Pick<RunnerRecord, "id" | "userId" | "kinds">, now) {
     const claimable = runs.filter(
         (run) =>
             run.active &&
             …
+            (run.continuation === null || run.continuation.runnerId === runner.id) &&
             …
```

`claimNext` já passa `{ ...stored, kinds }`, que tem `id` (`runner.repository.ts:410-414`).

**`(shared)/lib/orchestrator/executor-choice.ts`** (`ownersWaitingForSlot`, linha 253): além de
`userId:kind`, adiciona `runner:<id>` para cada runner disponível da pessoa. Em `orchestrator.ts:942-948`:

```diff
 ...findUnclaimed(late, now, (run) =>
-    busy.has(`${run.triggeredBy.userId}:${run.kind}`)
+    run.continuation === null
+        ? busy.has(`${run.triggeredBy.userId}:${run.kind}`)
+        : busy.has(`runner:${run.continuation.runnerId}`)
 )
```

A continuação espera enquanto o runner dela está online (ocupado ou não, ele pega na próxima vaga) e fecha
como `no_runner` quando ele some.

**`(shared)/lib/runner/runner-job.ts`**

```diff
     secretScan: { enabled: board.config.secretScan.enabled },
+    resume:
+        run.continuation === null
+            ? null
+            : { sessionId: run.continuation.sessionId, worktreeId: run.continuation.worktreeId },
```

**`(shared)/repositories/runner.repository.ts`** (`finishRun`): `RunnerFinishWrite` ganha
`sessionId: string | null` e `worktreeKept: boolean`. Na transação, depois das leituras atuais, lê o card
quando `run.kind === "card"` (todas as leituras antes das escritas):

```ts
const worktreeId = run.continuation?.worktreeId ?? run.id;
const keeps =
    write.worktreeKept && write.sessionId !== null &&
    run.kind === "card" && run.endReason === "turn_limit";
transaction.update(ref, {
    turns: write.turns,
    sandboxed: write.sandboxed,
    sessionId: write.sessionId,
    worktreeId: keeps ? worktreeId : null,
    runnerFinishedAt: now,
    updatedAt: now,
});
if (keeps && card?.lastRun?.id === run.id) {
    transaction.update(cardRef, {
        "lastRun.continuation": {
            runnerName: run.runnerName ?? runner.name,
            ownerLogin: run.triggeredBy.login,
            keptAt: now.toISOString(),
            continuations: run.continuation?.number ?? 0,
        },
        updatedAt: now,
    });
    bumpBoardInTransaction(transaction, this.db, run.boardId, { now });
}
```

O runner chama `complete_stage` antes do `finish` (`run-job.ts:757-791`), então `endReason` já está gravado quando
o `finish` chega. Se o `complete_stage` falhou na rede, a execução segue ativa sem `endReason` e não ganha
continuação.

**`app/(routes)/runner/runs/[runId]/finish/route.ts`**: passa `sessionId: parsed.value.sessionId ?? null` e
`worktreeKept: parsed.value.worktreeKept === true` ao `finishRun`.

**`(shared)/lib/runner/runner-finish.ts`** (`finishMarkdown`):

```diff
     if (input.sessionId !== undefined) {
         lines.push("", `Sessão local: \`${input.sessionId}\``);
     }
+    if (input.worktreeKept === true) {
+        lines.push("", "O worktree ficou nesta máquina para a etapa continuar.");
+    }
```

### 10.4 Runner (`apps/runner`)

**`src/config.ts`**: `runnerPaths` ganha `kept: path.join(home, "kept")`. Ao lado, a cópia da janela, como já
se faz com `shortRunnerId` e `RUN_KINDS` (o CLI não importa o contrato em tempo de execução):

```ts
/** Same value as `RUN_CONTINUE_WINDOW_MS` in `@repo/kanban-contract`. */
export const KEPT_WORKTREE_TTL_MS = 72 * 3_600_000;
```

**`src/job.ts`** (`isSafeJob`):

```ts
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;

function isSafeResume(value: unknown): boolean {
    if (value === undefined || value === null) return true;
    const resume = value as Record<string, unknown>;
    return typeof resume.sessionId === "string" && SESSION_ID.test(resume.sessionId) &&
        typeof resume.worktreeId === "string" && ID.test(resume.worktreeId);
}
// … && isSafeResume(job.resume) && (job.resume == null || job.kind === "card")
```

**`src/session.ts`**

```ts
/** What a continuation tells the session it resumes; the rest of the stage is already in the conversation. */
export const CONTINUE_PROMPT =
    "Você parou no limite de turnos desta etapa. Continue de onde parou, sem refazer a exploração: termine o que falta, faça commit e push na branch do card e encerre com complete_stage.";

export function buildPrompt(job: RunnerJob): string {
    if (job.resume) return CONTINUE_PROMPT;
    /* … atual … */
}

// buildAgentArgs
const args = [
    "-p",
    buildPrompt(job),
    ...(job.resume ? ["--resume", job.resume.sessionId] : []),
    "--model", job.model,
    /* … resto igual; --disallowedTools e --allowedTools continuam no fim … */
];
```

**`src/leftovers.ts`**

```ts
export type LeftoverRun = { /* … */ worktreeId?: string };
// sweepLeftoverRuns: rm(path.join(paths.worktrees, run?.worktreeId ?? runId))

const KEPT_FILE = /^([A-Za-z0-9_-]{1,200})\.json$/;
type KeptWorktree = { repoDir: string; keptAt: string };

export function markKeptWorktree(keptDir: string, worktreeId: string, entry: KeptWorktree): Promise<void>;
export function unmarkKeptWorktree(keptDir: string, worktreeId: string): Promise<void>;

/**
 * A worktree kept after a turn limit waits for its continuation for a while. Past that, or when
 * the folder is already gone, the folder and its mark are removed.
 */
export async function sweepKeptWorktrees(
    paths: { kept: string; worktrees: string },
    now: number,
    remove: (repoDir: string, worktreeDir: string) => Promise<void>
): Promise<void>;
```

`remove` é `withRepoLock(repoDir.lock, () => runGitSteps(removeWorktreePlan(repoDir, worktreeDir)))` seguido de
`rm` da pasta, o mesmo de `run-job.ts:794-799`. Marca ilegível conta como vencida.

**`src/run-job.ts`**

```ts
const worktreeId = job.resume?.worktreeId ?? job.runId;
const dirs: RunDirs = {
    worktreeDir: path.join(paths.worktrees, worktreeId),
    runDir: path.join(paths.runs, job.runId),
    logsDir: paths.logs,
};
// try { … }
if (job.resume) {
    await unmarkKeptWorktree(paths.kept, worktreeId); // antes das varreduras
}
await reportLeftovers(await sweepLeftoverRuns(paths, liveRuns), ctx);
await sweepKeptWorktrees(paths, Date.now(), removeWorktree);
// writeRunFile ganha worktreeId
repoDir = job.resume
    ? await resumeWorktree(job, ctx, dirs.worktreeDir)
    : await prepareWorktree(job, ctx, dirs.worktreeDir);
```

`resumeWorktree` calcula `repoDir` como `prepareWorktree` (`run-job.ts:276-280`), confere que a pasta existe, que
`repoDir/.git` existe e que `git rev-parse --abbrev-ref HEAD` no worktree dá `job.branch`. Falhou qualquer uma:
`throw new StepFailed("O worktree da sessão anterior não existe mais nesta máquina; rode a etapa de novo.")`. O
fim é `error`, e o relatório sai pelo `failureSummary` que já existe.

Em `runSession`: `if (job.install !== null && !job.resume)`; `startNote` ganha a variante "continuou a sessão" quando
há `resume`.

Depois da sessão:

```diff
+const keepsWorktree =
+    outcome.exit === "turn_limit" &&
+    job.kind === "card" &&
+    outcome.sessionId !== null &&
+    repoDir !== null;
 await ctx.api.finish(job.runId, {
     …
+    ...(keepsWorktree ? { worktreeKept: true } : {}),
 });
 await rm(dirs.runDir, { recursive: true, force: true });
-if (!ctx.keepWorktrees && repoDir !== null) {
+if (keepsWorktree) {
+    await markKeptWorktree(paths.kept, worktreeId, { repoDir, keptAt: new Date().toISOString() });
+} else if (!ctx.keepWorktrees && repoDir !== null) {
     …remoção atual…
 }
```

**`src/cli.ts:462`**: ao iniciar, além de `sweepLeftoverRuns`, roda `sweepKeptWorktrees`. Um runner parado por
dias limpa o disco assim que volta.

**Ciclo de vida do worktree mantido:**

| Evento | O que libera | Onde |
|--------|--------------|------|
| "Continuar" | nada; a continuação usa a pasta e apaga a marca | `run-job.ts` |
| Continuação termina sem `turn_limit` | remoção normal do fim do job | `run-job.ts:794-799` |
| "Rodar de novo" ou próxima etapa na mesma máquina | `releaseBranchWorktrees` remove o worktree da branch antes do novo | `leftovers.ts:185-218` |
| Card sai da etapa, ou a nova execução roda em outra máquina ou na nuvem | varredura por prazo (72 h) no próximo job ou ao iniciar | `sweepKeptWorktrees` |
| Runner morre no meio da continuação | `sweepLeftoverRuns` remove `worktrees/<worktreeId>` pelo `run.json` | `leftovers.ts:132-163` |

### 10.5 App (`apps/app`)

Base: `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/`.

```
(components)/CardRunControls.tsx     ← botão "Continuar" (habilitado/desabilitado)
(components)/useStageRunDialogs.tsx  ← comando "continue" chama a mutação, como "run_now"
(components)/cardRunReason.ts        ← frase de continuação no motivo de turn_limit
(hooks)/useBoardCardCrud.tsx         ← continueMutation
```

**`CardRunControls.tsx`**

```diff
-export type CardRunCommand = "rerun" | "approve" | "stop" | "run_now";
+export type CardRunCommand = "rerun" | "approve" | "stop" | "run_now" | "continue";

 // em CardRunControls
+const continueRefusal = actions.rerun ? cardContinueRefusal(card, new Date()) : "not_continuable";
 const buttons = runButtons(actions, actionsCopy, waitsForUsageLimit, continueRefusal);

 // runButtons, antes de "rerun"
+continueRefusal !== "not_continuable"
+    ? {
+          command: "continue" as const,
+          label: actionsCopy.continue,
+          aria: actionsCopy.continueAria,
+          variant: "default" as const,
+          disabled: continueRefusal !== null,
+      }
+    : null,
```

O `Button` recebe `disabled={button.disabled}`. O motivo do bloqueio vai na linha de razão, que já fica junto dos
botões nos dois layouts.

**`useStageRunDialogs.tsx`**

```ts
if (command === "continue") {
    if (continueStage.current.isPending) return;
    continueStage.current.mutate(card, {
        onSuccess: () =>
            announce(fillMessage(boardsDictionary.board.card.continued, { title: card.title })),
    });
    return;
}
```

**`useBoardCardCrud.tsx`**

```ts
const continueMutation = useMutation({
    mutationFn: (card: CardDTO) => apiClient.boardCard.continueStage(boardId, card.slug),
    onSuccess: async (card) => {
        storeCard(card);
        await refreshEvents(card);
    },
    onError: async (error) => {
        showError(error);
        await queryClient.invalidateQueries({ queryKey: cardsKey });
    },
});
```

**`cardRunReason.ts`** (`failureReason`, ramo `turn_limit`):

```ts
if (lastRun.endReason === "turn_limit") {
    const base = fillMessage(reasonCopy.turnLimit, { turns: config.limits.maxTurnsPerStage });
    const extra = continueReason(card, lastRun, reasonCopy); // null sem continuation
    return extra === null ? base : `${base} ${extra}`;
}
```

`continueReason` usa `cardContinueRefusal(card, new Date())`: `null` → `continueOn` (runner e dono);
`limit_reached` → `continueLimit`; `expired` → `continueExpired` com `{hours}` de `RUN_CONTINUE_WINDOW_MS`;
`not_continuable` → `null`. Para isso `failureReason` passa a receber o `card`.

A linha do tempo (`CardEventItem.tsx`) lê `actions[action]` do dicionário; a chave `continue_stage` entra lá.

### 10.6 i18n (pt-br)

`packages/internationalization/translations/apps/app/pages/common/boards.ts`:

```ts
board.card.continued: "{title} vai continuar de onde parou.",
board.card.runReason.continueOn: "Continuar retoma a sessão no runner {runner}, de {login}.",
board.card.runReason.continueLimit: "Esta etapa já continuou uma vez. Rode de novo para começar do zero.",
board.card.runReason.continueExpired: "O runner descarta a sessão guardada depois de {hours} h. Rode de novo para começar do zero.",
board.card.runActions.continue: "Continuar",
board.card.runActions.continueAria: "Continuar de onde parou: {title}",
// linha do tempo (bloco actions, ao lado de rerun)
actions.continue_stage: "{login} continuou a etapa",
// métricas de fluxo (interventions.kind)
continue_stage: "Continuar",
```

`packages/internationalization/translations/packages/shared/utils.ts` (`apiErrors`):

```ts
CARD_CONTINUE_UNAVAILABLE: "Esta etapa não tem sessão guardada para continuar. Rode de novo.",
CARD_CONTINUE_LIMIT_REACHED: "Esta etapa já continuou uma vez. Rode de novo para começar do zero.",
CARD_CONTINUE_EXPIRED: "A sessão guardada expirou no runner. Rode de novo para começar do zero.",
CARD_CONTINUE_NOT_OWNED: "Só quem disparou a etapa pode continuar, porque a sessão roda no runner e na assinatura dessa pessoa.",
CARD_CONTINUE_RUNNER_UNAVAILABLE: "O runner que guardou a sessão está offline ou foi removido. Inicie o runner ou rode de novo.",
```

### 10.7 Documentação

- `docs/board/CONTRACT.md`: o job do runner com `resume`, o `finish` com `worktreeKept`, o disparo `continue`.
- `docs/board/README.md` ou o doc do runner local que descreve `worktrees/`: a pasta `kept/` e o prazo de 72 h.
- `specs/BACKLOG.md`: nada nesta etapa (o fechamento da spec é do `/spec --sync`).

### 10.8 Ordem de implementação e de commit

1. `feat(kanban-contract)`: gatilho `continue`, `CardLastRunContinuation`, `cardContinueRefusal`, constantes,
   `worktreeKept`, `RunnerJob.resume`, ação `continue_stage` em `cardEvent`/`flowMetrics`, com testes.
2. `feat(sdk)`: `continueStage`.
3. `feat(api)`: mapper de `run` e de `card`, `finishRun`, rota de `finish` e `finishMarkdown` (o runner já pode
   reportar).
4. `feat(api)`: `pickClaimable`, espera de vaga, `toRunnerJob.resume`, sem retry para `continue`.
5. `feat(api)`: `planContinue`, `continueStage`, rota `continue`, com testes de rota.
6. `feat(runner)`: `isSafeJob`, `buildAgentArgs`/`buildPrompt`, com testes.
7. `feat(runner)`: manter worktree, marca e varredura, `resumeWorktree`, com testes.
8. `feat(app)`: mutação, comando, botão e motivo, com testes.
9. `feat(internationalization)`: chaves e `apiErrors`.
10. `docs(board)`: CONTRACT e runner.
11. `docs(features)`: `turn-limit-resume`.

Deploy: a API sobe antes do runner novo. As duas ordens são compatíveis (seção 3), mas só com a API nova o
runner novo ganha continuação.

### 10.9 Env e configuração

Nenhuma variável nova. Nenhum campo novo no `board.yml`.

---

## 11. Riscos

- **Retomar uma sessão cortada no meio.** O supervisor mata o processo quando passa do teto
  (`supervisor.ts:169-171`), possivelmente no meio de uma chamada de ferramenta. A retomada com `--resume` nesse
  estado não foi medida. Verificar no `/test` (item 5 da seção 8).
- **`--max-turns` na retomada.** O plano assume que o teto conta só os turnos da invocação nova, como o contador
  do runner (`turns.ts`), que só vê a saída nova. Verificar no `/test`.
- **Contexto cheio.** Retomar uma sessão longa carrega a conversa inteira; perto do teto de contexto a
  continuação rende pouco (risco da spec, sem mitigação no MVP).
- **Mesmo runner.** Com vários runners, a continuação espera pelo certo e fecha como `no_runner` se ele estiver
  offline depois de 4 min. A API recusa antes quando o runner já está offline no clique.
- **Disco.** Um worktree com dependências instaladas pode ocupar GBs por até 72 h quando o card sai da etapa ou
  roda de novo em outra máquina. A janela é constante e pode cair se fizer falta.
- **Ciclo.** A execução original pode ter rodado com `--cycle`; o histórico da conversa ainda carrega essa
  instrução, embora a continuação rode fora do ciclo. O efeito é o agente evitar `ask`, o que não quebra nada.
- **Espera do limite de uso.** Se a continuação parar no limite de uso, a espera automática que já existe cria
  uma execução comum (sessão nova), que libera o worktree na mesma máquina.

## 12. Decisões tomadas sem você

| # | Decisão | Regra |
|---|---------|-------|
| 1 | Disparo `continue`, rota `POST /boards/:id/cards/:slug/continue`, SDK `continueStage`. Evita confusão com `/boards/:id/resume` (retomar disparos). | `repo_pattern` |
| 2 | Uma continuação por etapa, na constante `MAX_STAGE_CONTINUATIONS = 1` do contrato; nada no `board.yml` agora. | `spec` |
| 3 | (produto) Janela de 72 h (`RUN_CONTINUE_WINDOW_MS`): o runner apaga o worktree mantido depois disso e o card mostra "Continuar" desabilitado com o motivo. Cobre uma sexta à noite até segunda de manhã. | `least_impact` |
| 4 | Limpeza: "Rodar de novo" ou a próxima etapa na mesma máquina reaproveitam o `releaseBranchWorktrees` atual; card que sai da etapa e execução em outra máquina caem na varredura por prazo. Nenhum canal novo da API para o runner. | `least_impact` |
| 5 | A API infere que o worktree existe pelo `worktreeKept` do `finish` e pelo prazo; o runner confirma ao pegar o job e, sem a pasta, fecha a etapa como falha (`exit: "error"`) com texto próprio. Sem motivo de fim novo. | `least_impact` |
| 6 | (produto) Runner offline, removido ou de outra pessoa é checado no clique: a API recusa com código próprio e o toast mostra o motivo. O board não ganha estado de runner por card. | `least_impact` |
| 7 | Só o dono do runner continua, a mesma regra do `claim` (a assinatura é de quem disparou). | `repo_pattern` |
| 8 | A continuação nunca é repetida sozinha (`retry`); a falha fica para a pessoa decidir. | `least_impact` |
| 9 | A continuação roda fora de ciclo (`cycleId: null`), como qualquer disparo de pessoa (`decide.ts:263-265`). | `repo_pattern` |
| 10 | A continuação usa `requestedExecutor: "local"`, o `maxTurnsPerStage` atual do board e o modelo trocado da execução original. | `spec` |
| 11 | Instrução de continuação: "Você parou no limite de turnos desta etapa. Continue de onde parou, sem refazer a exploração: termine o que falta, faça commit e push na branch do card e encerre com complete_stage." | `spec` |
| 12 | (produto) "Continuar" age direto, sem dialog, como "Rodar agora"; fica antes de "Rodar de novo", em destaque. Copy: "Continuar", "{title} vai continuar de onde parou." e as frases de motivo da seção 10.6. | `repo_pattern` |
| 13 | A continuação não roda `environment.install` de novo: as dependências estão no worktree mantido. | `least_impact` |
| 14 | A continuação espera enquanto o runner dela está online, mesmo ocupado; fecha como `no_runner` quando ele some. | `repo_pattern` |
| 15 | Ação `continue_stage` na linha do tempo, contada como intervenção nas métricas de fluxo. | `repo_pattern` |
| 16 | Continuação que para no limite de uso segue a espera atual, que cria execução comum (sessão nova). | `least_impact` |

## 13. Perguntas em aberto

Nenhuma bloqueia a implementação. As decisões de produto (3, 6 e 12) ficam em "Para revisar" no board.
