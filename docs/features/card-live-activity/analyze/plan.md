# Plano: card no quadro mostra a última ação do agente

- **Spec:** `specs/features/card-live-activity.md` (aprovada no board em 2026-12-18)
- **Slug:** `card-live-activity` · **Branch:** `feat/card-live-activity`
- **Modo:** análise dentro de um ciclo do agent-board, sem perguntas. As decisões estão na seção 13.

## Etapa 1: análise

### 1. Contexto

Quando várias etapas rodam ao mesmo tempo, o quadro só diz que cada card está rodando e em qual runner. Para saber
se uma etapa avança ou está parada no mesmo comando, a pessoa abre o card e o acordeão da execução
(`CardRuns.tsx:143`). Esta feature leva para o card do Quadro e para a linha da Lista a última ferramenta que o
agente chamou, com o trecho (comando, caminho) e o tempo desde a chamada.

Objetivos (corte de MVP da spec, sem alteração):

1. Ao receber um lote da sessão, a API guarda um resumo da última ação (ferramenta, trecho, horário, se veio de
   subagente) num lugar que o quadro já lê, sem leitura extra por card.
2. O card em execução mostra a linha, truncada, e o tempo desde a ação. Quando a execução termina, a linha some.
3. A linha aparece no Quadro e na Lista; no Quadro, em uma linha só.
4. Ação de subagente vem marcada como no registro da sessão.
5. A linha tem nome acessível e não quebra o card no celular.

Fora do escopo (da spec): execuções na nuvem (não enviam sessão), eventos `text` na linha e alerta de execução
parada. Também fica fora, por decisão deste plano: mostrar a linha no detalhe do card (lá já existe o
`RunSessionLog`) e qualquer mudança no runner.

**Apps impactados:** `packages/kanban-contract` (tipo e helper do resumo), `packages/sdk` (meta da lista e campo
no card), `apps/api` (heartbeat grava o resumo na execução; a lista de cards devolve os resumos), `apps/app`
(linha no Quadro e na Lista) e `packages/internationalization` (textos da linha).

**Papel no board:** nada muda. A leitura passa pelo mesmo `requireBoardApi("view")` da lista de cards
(`apps/api/app/(routes)/boards/[id]/cards/route.ts:19`). Quem vê o card vê a última ação, como já vê o registro
da sessão no detalhe.

**Dependências externas e env:** nenhuma. Sem índice novo, sem regra do Firestore, sem variável de ambiente.

**Genérico ou específico:** o tipo do resumo e a escolha do evento ficam em `@repo/kanban-contract`, porque são
domínio do board (regra de ouro 12). O resto fica nos apps.

### 1.1 Fontes

Só a spec e o código. A spec cita o Cline Kanban e o painel de sessões do Copilot como referência de mercado; o
corte de MVP já é decisão tomada. Nenhuma referência ficou sem leitura.

### 1.2 Como o código está hoje

| O quê | Onde | Observação |
|-------|------|------------|
| Heartbeat do runner | `apps/api/app/(routes)/runner/runs/[runId]/heartbeat/route.ts:14-42` → `runnerRepository.recordTurns` (`apps/api/(shared)/repositories/runner.repository.ts:715-766`) | Uma transação: lê a execução e a sessão, atualiza `turns`/`lastHeartbeatAt` na execução (`:741-747`, só se `active`) e junta o lote na sessão |
| Intervalo do heartbeat | `packages/kanban-contract/src/runner.ts:19` | `RUNNER_HEARTBEAT_MS = 30_000`; o lote da sessão vai junto |
| Máscara de segredo | `apps/api/(shared)/repositories/run-session.repository.ts:35-38` | `maskEvent` aplica `maskSessionSecrets` ao `detail` (tool) e ao `text` |
| Junção do lote | `run-session.repository.ts:45-104` | `writeSessionInTransaction` descarta eventos com `seq` já gravado e devolve o último `seq` |
| Evento da sessão | `packages/kanban-contract/src/sessionLog.ts:18-31` | `tool` tem `name` (até 100), `detail` (até 200), `subagent: boolean` e `at` ISO |
| Lista de cards por poll | `apps/api/app/(routes)/boards/[id]/cards/route.ts:19-61` | Roda `tickSafely`, depois responde `unchanged`, `changes` ou `full`; `meta` leva `revision`, `at`, `mode`, `removedSlugs`, `dispatchPause` |
| Execuções vivas no poll | `apps/api/(shared)/lib/orchestrator/orchestrator.ts:929-942` (`liveRunsOf`) e `:981` (`tick`) | Com `activeRunCount > 0` o `tick` já consulta `runRepository.listActiveByBoard` (`run.repository.ts:357`) a cada leitura do quadro. Hoje ele devolve `void` e a lista se perde |
| Revisão do board | `apps/api/(shared)/repositories/board-revision.ts:22-38` | Toda escrita em card sobe `revision`; é o que faz o poll sair do modo `unchanged` |
| Leitura por diferença | `apps/api/(shared)/repositories/card.repository.ts:250-278` e `cards/route.ts:15` | Lê os cards com `updatedAt > since - 60 s` |
| Poll da tela | `apps/app/.../boards/(components)/hasActiveRun.ts:5` | 15 s enquanto há card na fila ou rodando |
| Junção no app | `apps/app/.../boards/(hooks)/useListBoardCards.tsx:40-65` e `(components)/mergeCardChanges.ts:8-32` | `unchanged` devolve o mesmo array; `syncDispatchPause` já usa a `meta` como canal lateral |
| Prefetch RSC | `apps/app/.../boards/(pages)/[id]/page.tsx:32-46` | Chama `listChanges(id, null)` e guarda o cursor |
| Card do Quadro | `apps/app/.../boards/(components)/BoardCardItem.tsx:276-394` | Renderizado por `ColumnCard` memoizado (`BoardColumns.tsx:216`) |
| Linha da Lista | `apps/app/.../boards/(components)/BoardListView.tsx:200-294` | `ListCardRow` memoizado; `DiscardReason` já usa uma linha `basis-full` (`:160`) |
| Marca de subagente | `apps/app/.../boards/(components)/RunSessionLog.tsx:32-42` | `nested ? " · subagente"`; texto em `cardDetail.runs.session.subagent` (`boards.ts:1593`) |
| Relógio | `apps/app/shared/hooks/useNow.ts` | `useNow(tickMs | null)` |
| Contagem de renders | `apps/app/__tests__/boardRenderCounts.test.tsx` | Prova que um poll sem mudança não re-renderiza card |

### 2. Dados (Firestore)

#### 2.1 Onde guardar: na execução, não no card

A spec pede para escolher entre o documento do card e a execução já carregada. A conta abaixo usa 2 etapas
rodando, poll de 15 s numa aba aberta e heartbeat de 30 s com pelo menos uma ferramenta nova por lote.

| | No card (`card.lastAction`) | Na execução (`run.lastAction`), devolvido na `meta` da lista |
|---|---|---|
| Escrita por heartbeat | +1 escrita no card e +1 no board (a revisão precisa subir, senão o poll por diferença não vê) e +1 leitura do card na transação para conferir `activeRunId` | 0: o campo entra no `transaction.update` que o heartbeat já faz na execução (`runner.repository.ts:742-746`) |
| Leitura por poll do quadro | A revisão muda a cada heartbeat, então quase todo poll sai do `unchanged`: +1 leitura por card rodando (com a janela de 60 s, o mesmo card volta em polls seguidos). Com 2 cards, cerca de +2 leituras por poll, +480 por hora por aba | 0: a lista de execuções vivas já é lida pelo `tick` (`orchestrator.ts:937`) em todo poll com `activeRunCount > 0` |
| Efeito colateral | O detalhe do card aberto (`findBySlugIfChanged`) também relê o card a cada revisão nova | Nenhum: a revisão do board não muda |
| Payload | Igual | Até ~350 bytes por execução viva na `meta` |

O orçamento da `firestore-read-budget` diz que o heartbeat não sobe a revisão
(`docs/features/firestore-read-budget/analyze/plan.md:362`). Gravar no card quebraria essa regra e aumentaria
as leituras por poll, o que o sinal de pronto da spec proíbe. A escolha é a execução.

**Frequência de escrita:** sem throttle. O resumo viaja no update que o heartbeat já faz a cada 30 s, então o
número de escritas não muda. Lote sem evento `tool` novo não toca no campo (o resumo anterior continua).

#### 2.2 Campo novo em `run` (coleção existente)

| Campo | Tipo | Default | `null`? | Justificativa |
|-------|------|---------|---------|---------------|
| `lastAction` | `{ name: string; detail: string; subagent: boolean; at: string }` | `null` em `newRunDocument` | sim | Último evento `tool` aceito do lote, já mascarado. `at` é o horário do evento (relógio do runner), como no registro da sessão |

Nomes considerados: `lastAction` (escolhido, é o termo da spec) e `lastTool`.

O campo volta a `null` quando a execução de card fecha: em `finishOnCard` (`run.repository.ts:942-947`) e no
`stop` (`run.repository.ts:1121-1126`). O documento da execução não expira, e o registro da sessão expira em 30
dias (`sessionLog.ts:4`); sem limpar, o trecho mascarado ficaria guardado para sempre fora da sessão.

#### 2.3 Consultas

Nenhuma nova. `listActiveByBoard` (`run.repository.ts:357-367`) já filtra `boardId` + `active` por igualdade.

#### 2.4 Dados existentes

Execução gravada antes do campo: o mapper lê `lastAction` ausente como `null` e o card não mostra linha até o
próximo heartbeat com ferramenta. Sem backfill.

### 3. Contrato

#### `@repo/kanban-contract` (`src/sessionLog.ts`)

- `type RunLastAction = { name: string; detail: string; subagent: boolean; at: string }`.
- `lastToolAction(events: RunSessionEvent[]): RunLastAction | null`: o último evento `kind: "tool"` da lista, ou
  `null`. Função pura; quem chama passa só eventos já mascarados e ainda não gravados.
- `type CardLiveActivity = RunLastAction & { cardId: string; runId: string }`.

#### `@repo/sdk`

- `packages/sdk/src/types/board/card.ts`:
  - `CardListMeta.liveActivity?: CardLiveActivityDTO[] | null`. Lista vazia: nenhuma execução viva com ação.
    `null` ou ausente: a API não leu as execuções nesta resposta (o `tick` falhou), e o app mantém o que tinha.
  - `CardDTO.liveActivity?: CardLiveActivityDTO | null`. A API não manda este campo no card; o app o preenche a
    partir da `meta` (seção 5.2). O comentário do tipo diz isso.
- `CardLiveActivityDTO = CardLiveActivity`, reexportado ao lado de `CardActiveRunDTO` em `types/board/run.ts`.
- Nenhuma action nova: `listChanges` já devolve a `meta` inteira (`actions/boardCard/action.ts:52-68`).
- Quem quebra: ninguém. Os dois campos são opcionais, então os testes que montam `meta` sem eles continuam
  compilando.

### 4. API

#### 4.1 Rotas

Nenhuma rota nova. Mudam duas existentes:

| Rota | Guard | Mudança |
|------|-------|---------|
| `POST /runner/runs/[runId]/heartbeat` | `requireRunnerApi` | Grava `run.lastAction` com a última ferramenta nova e mascarada do lote |
| `GET /boards/[id]/cards` | `requireBoardApi("view")` | `meta.liveActivity` com o resumo de cada execução de card viva, em todos os modos (`full`, `changes`, `unchanged`) |

O card por slug (`cards/[slug]`) não muda.

#### 4.2 Validação

Nada novo. O lote já chega validado por `runnerSessionBatchSchema` (`sessionLog.ts:34-52`); o resumo sai dele.

#### 4.3 Persistência

- `run-session.repository.ts`: `writeSessionInTransaction` passa a devolver
  `{ lastSeq: number | null; lastAction: RunLastAction | null }`. `lastAction` vem de
  `lastToolAction(fresh)`, em que `fresh` são os eventos **depois** do `maskEvent` com `seq` maior que o
  `lastSeq` gravado. Sessão fechada, lote vazio ou só repetido: `lastAction: null`.
- `runner.repository.ts` `recordTurns`: chama `writeSessionInTransaction` antes do update da execução (as duas
  leituras continuam antes de qualquer escrita) e inclui `lastAction` no update quando a execução está ativa e o
  resumo não é `null`. `finishRun` ignora o retorno hoje e continua assim.
- `run.mapper.ts`: `RunRecord.lastAction: RunLastAction | null`; `toDTO` lê com um `toLastAction` que valida
  os quatro campos (`textOrNull`, `typeof boolean`, `instantOrNull`) e devolve `null` se faltar algum;
  `newRunDocument` grava `lastAction: null`. `toRunDTO` e `toCardRunDTO` continuam com a lista branca e não
  levam o campo.
- `run.repository.ts`: `lastAction: null` nos dois updates que fecham execução de card (`finishOnCard`, `stop`).
- `orchestrator.ts` `tick`: devolve `RunRecord[]`, as execuções vivas lidas menos as que ele próprio fechou
  (`expiredIds` já junta as vencidas e as sem runner). Sem execução viva, devolve `[]`.
- `tick-safely.ts`: devolve `RunRecord[] | null`; `null` quando o `tick` lançou erro que não é de cota. Os outros
  chamadores ignoram o retorno.
- `apps/api/(shared)/lib/card-live-activity.ts` (novo): `cardLiveActivityOf(runs: RunRecord[] | null):
  CardLiveActivity[] | null`. Mantém `kind === "card"`, `status === "running"`, `lastAction !== null` e
  `cardId` não vazio.

#### 4.4 Erros novos

Nenhum.

### 5. Front (`apps/app`)

#### 5.1 Rotas

Nenhuma. Telas tocadas: o board em `boards/(pages)/[id]` nas visões Quadro e Lista.

#### 5.2 Dados

- `(components)/mergeCardChanges.ts`: nova função `applyLiveActivity(cards: CardDTO[], activity:
  CardLiveActivityDTO[] | null | undefined): CardDTO[]`.
  - `activity` `null`/ausente: devolve `cards` como veio.
  - Senão, indexa por `cardId`. Para cada card, o valor novo é o resumo do card **se** `runId ===
    card.activeRunId`, senão `null`. Se o valor novo é igual ao atual (mesmo `runId`, `at`, `name`, `detail`,
    `subagent`), mantém o objeto; se não, troca por `{ ...card, liveActivity }`. Se nenhum card mudou, devolve o
    mesmo array. Isso preserva a identidade e os `memo` de `ColumnCard` e `ListCardRow`.
- `useListBoardCards.tsx` `fetchBoardCards`: `return applyLiveActivity(mergeCardChanges(cached, changes),
  changes.meta.liveActivity)`.
- `(pages)/[id]/page.tsx`: o prefetch devolve `applyLiveActivity(changes.cards, changes.meta.liveActivity)`, para a
  primeira pintura já trazer a linha.
- Sem `queryKey` novo e sem hook novo.

#### 5.3 Componente

`(components)/CardLiveActivity.tsx` (novo, `"use client"`):

```tsx
type CardLiveActivityProps = {
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    className?: string;
};
```

- Não renderiza nada se `card.liveActivity` é `null`/ausente ou se `card.liveActivity.runId !== card.activeRunId`.
- `useNow(30_000)` só existe dentro deste componente, então o relógio re-renderiza a linha e não o card.
- Marcação:

```tsx
<p className="flex min-w-0 items-baseline gap-1.5 text-muted-foreground text-xs">
    <span className="sr-only">{liveCopy.label}</span>
    <span className="min-w-0 flex-1 truncate font-mono text-[11px]" title={fullText} translate="no">
        {activity.subagent ? `${subagentLabel} · ` : null}
        <span className="font-medium text-foreground/80">{activity.name}</span>
        {activity.detail === "" ? null : ` ${activity.detail}`}
    </span>
    <time className="shrink-0 tabular-nums" dateTime={activity.at}>{ago}</time>
</p>
```

- `fullText` = `[subagente · ]name detail`, sem corte, no `title`.
- `ago` sai de `liveActivityAgo(atMs, nowMs, boardsDictionary)` no mesmo arquivo (puro, testável): menos de
  1 min (ou horário no futuro) → "agora"; até 59 min → "há {minutes} min" (arredonda para baixo); depois →
  "há {hours} h".
- Sem animação. O selo "Rodando" já pulsa (`CardTurnBadge.tsx`, `pulse`), e um texto que troca a cada poll não
  precisa de transição.

**Quadro** (`BoardCardItem.tsx`): `<CardLiveActivity>` logo depois de `runControls`/`CardStatusBadges` e antes do
`CycleBadge` (entre as linhas 373 e 384 de hoje). Não entra para card em Tarefas (`position !== null`), que nunca
tem execução ativa.

**Lista** (`BoardListView.tsx` `ListCardRow`): `<CardLiveActivity className="basis-full">` depois do bloco de
selos e antes do `DiscardReason` (linha 267 de hoje). Ocupa a largura da linha e trunca do mesmo jeito.

Tela do board · o card em execução · estados: carregando (sem linha até a primeira leitura), vazio (execução sem
ação ainda, ou na nuvem: sem linha), erro (o `tick` falhou: mantém a última linha), cheio (linha truncada com
tempo). Componentes do `@repo/design-system` reutilizados: nenhum novo; `cn`. Direção visual travada pela
`design-overhaul`: tokens existentes (`text-muted-foreground`, `font-mono`), sem cor nova. Sem referência visual
externa (o MCP da Uizze não foi usado).

#### 5.4 Estados

| Estado | Como aparece |
|--------|--------------|
| Execução na fila ou recém-pega, sem ferramenta ainda | Sem linha |
| Rodando com ação | `Bash pnpm --filter api test · há 2 min` |
| Ação de subagente | `subagente · Read apps/api/route.ts · agora` |
| Execução terminou | A linha some no próximo poll: a execução sai de `listActiveByBoard` e o card perde `activeRunId` |
| `tick` falhou | Mantém a última linha; o tempo continua andando |
| Execução na nuvem | Sem linha (não manda sessão) |

### 6. i18n

Em `packages/internationalization/translations/apps/app/pages/common/boards.ts`, dentro de `board.card`
(bloco que começa na linha 595):

```ts
liveActivity: {
    label: "Última ação:",
    now: "agora",
    minutes: "há {minutes} min",
    hours: "há {hours} h",
},
```

"subagente" reaproveita `cardDetail.runs.session.subagent`, o mesmo texto do registro da sessão. Nenhum
`apiErrors` novo.

### 7. Autorização e segurança

- Leitura: mesmo guard da lista (`requireBoardApi("view")`), papel efetivo resolvido antes. Execução de outro
  board não entra, porque `listActiveByBoard` filtra por `boardId`.
- Escrita: só o runner dono da execução grava, na transação que já confere `run.runnerId === runner.id`
  (`runner.repository.ts:729`).
- Segredo: o resumo sai dos eventos depois do `maskEvent`. O lote cru nunca chega a `lastToolAction`. Isso é
  testado (seção 8).
- O trecho é dado do agente. O app renderiza como texto puro, como o `RunSessionLog` (`RunSessionLog.tsx:63`).
- O campo não vaza por `RunDTO` nem `CardRunDTO` (listas brancas em `run.mapper.ts:322-372`).
- Regras do Firestore e rate limit: sem mudança.

### 8. Testes

Nível mais barato que prova cada coisa.

| Pacote | Arquivo | O que prova |
|--------|---------|-------------|
| kanban-contract | `__tests__/sessionLog.test.ts` (existe) | `lastToolAction`: último `tool` de uma lista mista; lista só de `text` → `null`; lista vazia → `null`; preserva `subagent` e `at` |
| api | `__tests__/runMapper.test.ts` (existe) | `lastAction` ausente → `null`; objeto incompleto → `null`; completo com `Timestamp` em `at` → ISO; `newRunDocument` grava `null` |
| api | `__tests__/cardLiveActivity.test.ts` (novo) | `cardLiveActivityOf`: `null` → `null`; descarta execução de descoberta, na fila, sem `lastAction` e com `cardId` vazio |
| api | `__tests__/tickSafely.test.ts` (existe) | devolve as execuções do `tick`; devolve `null` quando o `tick` falha; erro de cota continua subindo |
| api | `__tests__/boardCardsRoutes.test.ts` (existe) | `meta.liveActivity` nos três modos, com `tickSafely` mockado devolvendo execuções; `null` quando o mock devolve `null`. **Contagem:** com revisão igual, `listByBoard` e `listChangedSince` não são chamados, como antes |
| api | `__tests__/orchestratorTick.test.ts` (existe) | `tick` devolve as vivas menos as que fechou por prazo ou falta de runner |
| api (emulador) | `__tests__/runSession.emulator.test.ts` (existe), caso "masks a secret before storing it" | Depois do heartbeat, `run.lastAction.detail` contém `***` e não o segredo; um segundo heartbeat só com `text` mantém o `lastAction`; `finishOnCard` deixa `lastAction: null`. **O que o unitário não prova:** a ordem das escritas dentro da transação real (sessão e execução no mesmo commit, leituras antes das escritas) e o `Timestamp` do Firestore no lugar do campo |
| app | `__tests__/mergeCardChanges.test.ts` (existe) | `applyLiveActivity`: `null` devolve o mesmo array; resumo igual mantém o objeto; resumo novo troca só aquele card; `runId` diferente de `activeRunId` → `liveActivity: null`; card sem execução perde a linha |
| app | `__tests__/boardCardItem.test.tsx` (existe) | Linha aparece com nome, trecho e "há 2 min" (com `vi.useFakeTimers`); marca "subagente"; `title` com o texto inteiro; texto "Última ação:" acessível; sem linha quando `runId` não bate ou sem `liveActivity` |
| app | `__tests__/boardListView.test.tsx` (existe) | Linha na Lista para o card rodando |
| app | `__tests__/cardLiveActivity.test.ts` (novo) | `liveActivityAgo`: 0 s e futuro → "agora"; 59 s → "agora"; 60 s → "há 1 min"; 59 min → "há 59 min"; 60 min → "há 1 h" |
| app | `__tests__/boardRenderCounts.test.tsx` (existe) | Poll `unchanged` com a mesma `liveActivity` não re-renderiza nenhum card; mudar a ação de um card re-renderiza só ele |

Comandos: `pnpm --filter @repo/kanban-contract test`, `pnpm --filter api test`, `pnpm --filter app test`,
`pnpm --filter api test:emulator` (JDK 21).

### 9. O que o `/test` vai percorrer

| # | Fluxo | Resultado esperado | Como produzir |
|---|-------|--------------------|---------------|
| F1 | Duas etapas rodando no runner local, quadro aberto | Cada card mostra a própria última ação, e ela muda sem recarregar (até ~45 s: heartbeat de 30 s + poll de 15 s) | `pnpm emulators` + `pnpm seed` + `pnpm dev` + runner local com duas vagas, ou dois cards disparados; alternativa sem runner: gravar `lastAction` numa execução ativa pelo emulador e mudar o valor |
| F2 | Mesma situação na visão Lista | A linha aparece abaixo da linha do card, truncada | Alternar para Lista |
| F3 | Ação de subagente | A linha começa com "subagente ·" | Etapa que usa subagente, ou `lastAction.subagent: true` gravado no emulador |
| F4 | Etapa termina | A linha some no próximo poll | Deixar a etapa concluir ou usar Parar |
| F5 | Comando com segredo (`TOKEN=abc12345678 pnpm ...`) | A linha mostra `***` no lugar do valor | Lote com esse `detail` |
| F6 | Contagem de leituras | Com o quadro aberto e duas etapas rodando, os polls continuam no modo `unchanged` entre mudanças de card | Conferir `meta.mode` nas respostas de `GET /boards/[id]/cards` pela aba de rede |
| F7 | Celular (390 px), claro e escuro | Linha em uma linha só, com reticências, sem estourar o card nem empurrar o menu; o tempo fica visível | Viewport mobile + troca de tema |

Não dá para observar sem runner real: o tempo real entre heartbeat e tela. Se o ambiente não tiver runner, F1
usa a escrita direta no emulador e o critério de latência fica 🔒.

### 9.1 Critérios de aceite

# Critérios de Aceite (Checklist)

- [ ] **Heartbeat grava a última ferramenta na execução, já mascarada**
  Quando um heartbeat traz um lote com eventos `tool` novos, a execução ativa ganha `lastAction` com `name`, `detail`, `subagent` e `at` do último deles. O `detail` sai do evento depois do `maskEvent`: um comando com token mostra `***`, nunca o valor. Lote só com `text`, lote repetido (todos os `seq` já gravados) ou sessão fechada não mudam o `lastAction`.

- [ ] **Nenhuma escrita e nenhuma leitura a mais**
  O heartbeat continua com as mesmas leituras e escritas de hoje: o `lastAction` entra no update que já existe na execução, e a revisão do board não sobe. Com revisão igual, `GET /boards/[id]/cards` responde `meta.mode: "unchanged"` sem chamar `listByBoard` nem `listChangedSince`, e a `meta.liveActivity` vem da lista de execuções que o `tick` já leu.

- [ ] **`meta.liveActivity` nos três modos**
  A lista de cards devolve `meta.liveActivity` em `full`, `changes` e `unchanged`, com uma entrada por execução de card rodando que tenha `lastAction`. Execução na fila, de descoberta, de auditoria ou sem ação não entra. Quando o `tick` falha, o campo vem `null` e a resposta continua 200.

- [ ] **A linha aparece no card rodando, no Quadro e na Lista**
  Um card cuja execução ativa tem ação mostra uma linha com ferramenta, trecho e tempo desde a ação ("agora", "há N min", "há N h"). No Quadro a linha fica numa linha só, com reticências; na Lista, ocupa a largura da linha do card. O texto inteiro fica no `title`.

- [ ] **A linha some quando a execução acaba**
  Ao concluir, falhar, vencer o prazo ou ser parada, a execução sai das vivas e o card perde a linha no próximo poll. A linha também não aparece se o resumo é de outra execução que não a `activeRunId` do card. O `lastAction` volta a `null` no documento da execução.

- [ ] **Ação de subagente marcada**
  Quando o evento veio de subagente, a linha começa com "subagente ·", o mesmo texto do registro da sessão. Ação do agente principal não leva a marca.

- [ ] **Nome acessível e sem quebrar o card no celular**
  O leitor de tela lê "Última ação:" seguido da ferramenta, do trecho e do tempo. Em 390 px, claro e escuro, a linha não aumenta a largura do card, não empurra o menu e o tempo continua visível.

- [ ] **Poll sem mudança não re-renderiza cards**
  Um poll `unchanged` com as mesmas ações mantém o mesmo array de cards, e nenhum card re-renderiza. Quando a ação de um card muda, só ele re-renderiza.

- [ ] **Falha do `tick` mantém a última linha**
  Se a resposta traz `meta.liveActivity: null`, o app mantém as linhas que tinha, e o tempo continua contando. Uma resposta antiga sem o campo se comporta igual.

- [ ] **Execução na nuvem e execução sem ação**
  Execução na nuvem não manda sessão e não mostra linha. Execução local recém-pega, antes da primeira ferramenta, também não mostra linha, e o card fica como hoje.

## Etapa 2: blueprint

### 10.1 Contrato

```ts
// packages/kanban-contract/src/sessionLog.ts
export type RunLastAction = {
    name: string;
    detail: string;
    subagent: boolean;
    at: string;
};

export type CardLiveActivity = RunLastAction & { cardId: string; runId: string };

export function lastToolAction(events: RunSessionEvent[]): RunLastAction | null {
    for (let index = events.length - 1; index >= 0; index--) {
        const event = events[index];
        if (event.kind === "tool") {
            return {
                name: event.name,
                detail: event.detail,
                subagent: event.subagent,
                at: event.at,
            };
        }
    }
    return null;
}
```

```ts
// packages/sdk/src/types/board/run.ts
export type CardLiveActivityDTO = CardLiveActivity;

// packages/sdk/src/types/board/card.ts
export type CardDTO = {
    // ...
    /** The last action of the running stage. The API sends it in `CardListMeta.liveActivity`; the app copies it here. */
    liveActivity?: CardLiveActivityDTO | null;
};

export type CardListMeta = {
    // ...
    /** One per running card run with an action; `null` or absent when the runs were not read. */
    liveActivity?: CardLiveActivityDTO[] | null;
};
```

### 10.2 API

```ts
// apps/api/(shared)/repositories/run-session.repository.ts
export type SessionWriteResult = {
    lastSeq: number | null;
    lastAction: RunLastAction | null;
};

export function writeSessionInTransaction(...): SessionWriteResult {
    // ...
    if (current?.closedAt) {
        return { lastSeq: current.lastSeq, lastAction: null };
    }
    if (current === null && events.length === 0) {
        return { lastSeq: null, lastAction: null };
    }
    const masked = events.map(maskEvent);
    const merged = appendSessionEvents({...}, masked);
    const fresh = masked.filter((event) => event.seq > (current?.lastSeq ?? 0));
    const lastAction = lastToolAction(fresh);
    if (current !== null && merged.appended === 0 && !input.close) {
        return { lastSeq: current.lastSeq, lastAction: null };
    }
    transaction.set(ref, {...}, { merge: true });
    return { lastSeq: merged.lastSeq, lastAction };
}
```

```ts
// apps/api/(shared)/repositories/runner.repository.ts, recordTurns
const written =
    sessionRef && stored && session
        ? writeSessionInTransaction(transaction, sessionRef, { run, stored, events: session.events, now })
        : null;
if (run.active) {
    transaction.update(ref, {
        turns,
        lastHeartbeatAt: now,
        updatedAt: now,
        ...(written?.lastAction ? { lastAction: written.lastAction } : {}),
    });
}
return { ok: true, run: ..., sessionSeq: written?.lastSeq ?? null };
```

```ts
// apps/api/(shared)/lib/card-live-activity.ts
export function cardLiveActivityOf(runs: RunRecord[] | null): CardLiveActivity[] | null {
    if (runs === null) {
        return null;
    }
    return runs.flatMap((run) =>
        run.kind === "card" && run.status === "running" && run.cardId !== "" && run.lastAction
            ? [{ ...run.lastAction, cardId: run.cardId, runId: run.id }]
            : []
    );
}
```

```ts
// apps/api/app/(routes)/boards/[id]/cards/route.ts
const liveRuns = await tickSafely(ctx.board, ctx.boardSync);
const liveActivity = cardLiveActivityOf(liveRuns);
const meta = (mode: ListMode, removedSlugs: string[] = []) => ({
    revision, at, mode, removedSlugs,
    dispatchPause: ctx.board.dispatchPause,
    liveActivity,
});
```

```ts
// apps/api/(shared)/lib/orchestrator/orchestrator.ts
export async function tick(board, now = new Date(), sync = null): Promise<RunRecord[]> {
    const runs = await liveRunsOf(board, sync);
    if (runs.length === 0) {
        return [];
    }
    // ... sem mudança
    return runs.filter((run) => !expiredIds.has(run.id));
}

// tick-safely.ts
export async function tickSafely(board, sync = null): Promise<RunRecord[] | null> {
    const now = new Date();
    let liveRuns: RunRecord[] | null = null;
    try {
        liveRuns = await tick(board, now, sync);
    } catch (error) { /* como hoje */ }
    // schedule e PRs como hoje
    return liveRuns;
}
```

Resposta de exemplo (`unchanged`):

```json
{
  "data": [],
  "meta": {
    "revision": 42,
    "at": "2026-12-19T14:03:10.000Z",
    "mode": "unchanged",
    "removedSlugs": [],
    "dispatchPause": null,
    "liveActivity": [
      {
        "cardId": "c1",
        "runId": "r9",
        "name": "Bash",
        "detail": "pnpm --filter api test",
        "subagent": false,
        "at": "2026-12-19T14:01:52.000Z"
      }
    ]
  }
}
```

Tabela `error.code` → status: sem código novo.

### 10.3 Persistência

Documento `run/<id>` ganha:

```json
"lastAction": {
  "name": "Bash",
  "detail": "TOKEN=*** pnpm deploy",
  "subagent": false,
  "at": "2026-12-19T14:01:52.000Z"
}
```

`at` fica como string ISO, igual ao evento da sessão; o mapper aceita também `Timestamp` por segurança
(`instantOrNull`).

### 10.4 Front

```
apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/
  (components)/CardLiveActivity.tsx        novo: componente + liveActivityAgo
  (components)/mergeCardChanges.ts         + applyLiveActivity
  (components)/BoardCardItem.tsx           + <CardLiveActivity>
  (components)/BoardListView.tsx           + <CardLiveActivity className="basis-full">
  (hooks)/useListBoardCards.tsx            fetchBoardCards aplica a meta
  (pages)/[id]/page.tsx                    prefetch aplica a meta
```

```ts
// mergeCardChanges.ts
const sameActivity = (left?: CardLiveActivityDTO | null, right?: CardLiveActivityDTO | null) =>
    (left ?? null) === (right ?? null) ||
    (left != null && right != null &&
        left.runId === right.runId && left.at === right.at && left.name === right.name &&
        left.detail === right.detail && left.subagent === right.subagent);

export function applyLiveActivity(cards: CardDTO[], activity: CardLiveActivityDTO[] | null | undefined): CardDTO[] {
    if (activity == null) {
        return cards;
    }
    const byCard = new Map(activity.map((item) => [item.cardId, item]));
    let changed = false;
    const next = cards.map((card) => {
        const found = byCard.get(card.id);
        const liveActivity = found && found.runId === card.activeRunId ? found : null;
        if (sameActivity(card.liveActivity, liveActivity)) {
            return card;
        }
        changed = true;
        return { ...card, liveActivity };
    });
    return changed ? next : cards;
}
```

### 10.5 i18n

Seção 6. Nenhum `apiErrors`.

### 10.6 Pseudo-diffs dos arquivos existentes

```diff
// BoardCardItem.tsx
             {position === null ? runControls : null}
+            {position === null ? (
+                <CardLiveActivity boardsDictionary={boardsDictionary} card={card} />
+            ) : null}
             {card.lane === "discarded" && card.discard ? (
```

```diff
// BoardListView.tsx, ListCardRow
             </div>
+            <CardLiveActivity boardsDictionary={boardsDictionary} card={card} className="basis-full" />
             <DiscardReason boardsDictionary={boardsDictionary} card={card} />
```

```diff
// useListBoardCards.tsx
-    return mergeCardChanges(cached, changes);
+    return applyLiveActivity(mergeCardChanges(cached, changes), changes.meta.liveActivity);
```

```diff
// page.tsx (prefetch)
-                        return changes.cards;
+                        return applyLiveActivity(changes.cards, changes.meta.liveActivity);
```

```diff
// run.repository.ts, finishOnCard e stop
                 transaction.update(runRef, {
                     ...close,
                     active: false,
                     finishedAt: now,
+                    lastAction: null,
                     updatedAt: now,
                 });
```

### 10.7 Ordem de implementação e commits

1. `feat(kanban-contract)`: `RunLastAction`, `CardLiveActivity`, `lastToolAction` + teste.
2. `feat(sdk)`: `CardLiveActivityDTO`, `CardDTO.liveActivity`, `CardListMeta.liveActivity`.
3. `feat(api)`: mapper da execução + `writeSessionInTransaction`/`recordTurns` + limpeza no fim + testes (unit e
   o caso de emulador).
4. `feat(api)`: `tick`/`tickSafely` devolvem as execuções, `cardLiveActivityOf`, `meta.liveActivity` na lista + testes.
5. `feat(app)`: `applyLiveActivity` no hook e no prefetch + testes de junção e de render.
6. `feat(app)`: `CardLiveActivity` no Quadro e na Lista + testes.
7. `feat(internationalization)`: `board.card.liveActivity`.
8. `docs(features): card-live-activity`.

### 10.8 Env e config

Nenhuma. Nada a mudar no repositório importado nem no `.kanban/board.yml`.

### 11. Riscos

| Risco | Mitigação |
|-------|-----------|
| `meta.liveActivity` depende do `tick` ler as execuções. Com `activeRunCount` errado em 0, a lista não lê e a linha não aparece | O `tick` já corrige a contagem quando ela diverge (`orchestrator.ts:938-940`); com a contagem em 0 também não há card "rodando" para o poll da tela. Sem ação extra |
| Relógio do runner diferente do navegador | Horário no futuro aparece como "agora"; a diferença só desloca o "há N min" |
| `CardDTO.liveActivity` é um campo que a API não envia no card | Comentário no tipo; único escritor é `applyLiveActivity` |
| Mutação que grava um card vindo da API no cache (disparo, mover) apaga a linha até o próximo poll | Aceito: no máximo 15 s, e logo depois de disparar não há ação ainda |
| Mudança de assinatura de `writeSessionInTransaction` e `tickSafely` | Três chamadores de cada, todos na API; o typecheck aponta |

### 12. Pós-entrega

Nada a configurar em produção. Rollback: reverter os commits. O campo `lastAction` que sobrar em execuções vivas
no momento do rollback fica sem leitor e não quebra o mapper antigo.

### 13. Decisões tomadas sem você

| # | Decisão | Regra | Tipo |
|---|---------|-------|------|
| D1 | O resumo fica no documento da execução e chega ao quadro em `meta.liveActivity`, a partir das execuções vivas que o `tick` já lê. No card custaria +1 escrita no card e +1 no board por heartbeat e cerca de +2 leituras por poll com 2 etapas rodando | spec (sinal de pronto) + least_impact | técnica |
| D2 | Sem throttle: o campo vai no update que o heartbeat já faz a cada 30 s. Lote sem `tool` novo não mexe no campo | least_impact | técnica |
| D3 | O resumo é o último evento `tool` aceito do lote, depois do `maskEvent`; eventos `text` e repetidos não contam | spec | técnica |
| D4 | Sem corte novo no trecho: vale o limite de 200 caracteres do evento, e a tela trunca com CSS e mostra tudo no `title` | repo_pattern | técnica |
| D5 | `lastAction` volta a `null` quando a execução de card fecha (`finishOnCard` e `stop`), para o trecho não durar mais que os 30 dias do registro da sessão | least_impact | técnica |
| D6 | `meta.liveActivity` opcional; `null` quando o `tick` falha, e o app mantém a linha que tinha | least_impact | técnica |
| D7 | O app copia o resumo para `CardDTO.liveActivity` (opcional) só no card cujo valor mudou, para preservar os `memo` do Quadro e da Lista | repo_pattern | técnica |
| D8 | A linha só aparece quando `liveActivity.runId === card.activeRunId` | least_impact | técnica |
| D9 | Linha de texto (ferramenta + trecho + tempo) em vez de só ícone; uma linha com reticências no Quadro e na Lista, fonte mono 11 px em tom apagado | spec | produto |
| D10 | Tempo pelo horário do evento: "agora" abaixo de 1 min, "há N min", "há N h"; relógio de 30 s só no componente da linha | repo_pattern | produto |
| D11 | Subagente marcado com o mesmo texto do registro da sessão, "subagente ·", antes da ferramenta | spec | produto |
| D12 | Nome acessível com prefixo "Última ação:" só para leitor de tela; sem região viva, para não anunciar a cada poll | least_impact | produto |
| D13 | Posição: no Quadro, logo abaixo do estado e dos botões da execução; na Lista, numa linha de largura inteira abaixo dos selos | repo_pattern | produto |
| D14 | Sem animação na troca da linha | least_impact | técnica |
| D15 | Detalhe do card e card por slug ficam como estão | least_impact | produto |

### 14. Perguntas em aberto

Nenhuma.
