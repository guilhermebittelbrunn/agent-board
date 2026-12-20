# Revisão: card-live-activity

Revisão do diff `origin/main...HEAD` (36 arquivos) mais as duas correções desta etapa. Rodou no modo board,
dentro de um ciclo, sem perguntas.

## Branch

- `feat/card-live-activity`, criada pelo board (modo board: quem nomeia a branch é o board). Reutilizada, sem
  renomear. Base `main`, já com `origin/main` incorporado.
- Não é protegida. O regex de nome passou: `branch OK: feat/card-live-activity` (forma sem `project`, aceita
  porque o diff toca vários apps).

## Revisão: apps/api, apps/app, packages/kanban-contract, packages/sdk, packages/internationalization

### 🔴 Bloqueante

Nenhum. Nada exige reimplementar.

### 🟡 Atenção

- `apps/app/.../boards/(components)/CardLiveActivity.tsx` (antes da correção, linha 42): `useNow(30_000)` era
  chamado antes do retorno antecipado. Todo card do quadro e da lista montava um `setInterval` e re-renderizava a
  cada 30 s, mesmo sem execução nem linha para mostrar. **Corrigido**: o relógio passou para `LiveActivityLine`
  (linha 55), que só monta quando há ação da execução ativa. O componente ainda ganha um `Date.now()` novo ao
  montar, em vez de herdar o instante da montagem do card.
- `CardLiveActivity.tsx:88` (antes da correção): o `<time>` com "há N min" é renderizado no SSR (o
  `page.tsx` faz o prefetch da lista com `applyLiveActivity`) e de novo no cliente com outro `Date.now()`. Na
  virada de minuto o texto diverge e o React acusa erro de hidratação. **Corrigido** com
  `suppressHydrationWarning` (linha 91), o mesmo padrão de `CardTurnBadge.tsx:87` e `CardNextStep.tsx:128`.

### 🟢 Sugestão / nit

- `apps/api/(shared)/repositories/runner.repository.ts:176`: o JSDoc da classe `RunnerRepository` ("Local
  runners and their claims...") ficou em cima do helper `writeHeartbeatSession`, que foi inserido entre o
  comentário e a classe. **Corrigido**: os helpers vieram para antes do JSDoc, que voltou a ficar sobre a classe
  (linha 203).
- `mergeCardChanges.ts:57` e `useListBoardCards.tsx:68`: o handoff diz que a linha se mantém quando o `tick`
  falha. Vale só para card que não mudou naquele poll. Com `meta.liveActivity: null`, um card que veio no modo
  `changes` (ou todos, no modo `full`) é objeto novo da API, sem `liveActivity`, e `applyLiveActivity` devolve a
  lista sem copiar nada. A linha some até o próximo poll que leia as execuções. É raro (falha do `tick`) e se
  corrige sozinho. Não corrigi: mudar exige carregar a atividade do cache anterior, comportamento novo fora do
  plano.
- `useBoardCardCrud.tsx:113` e `:157`: o `sync` e o `reorder` gravam na lista os cards devolvidos pela API, sem
  `liveActivity`. A linha some até o próximo poll (15 s), quando o modo `unchanged` reaplica a atividade sobre o
  cache. Cosmético, sem correção.
- `lastAction` fica gravado em execuções de descoberta e de auditoria, que fecham por `finishDiscovery` e
  `finishBacklogAudit` sem limpar o campo. Não aparece em lugar nenhum (`cardLiveActivityOf` filtra
  `kind === "card"`) e o `detail` já está mascarado.

### ✅ OK

- Segredo: o resumo sai de `masked` (`run-session.repository.ts:69`, `:111`), o array já passado por `maskEvent`.
  O lote cru não chega a `lastToolAction`. O filtro `seq > lastSeq` deixa de fora evento reenviado.
- Orçamento de leituras: `meta.liveActivity` vem das execuções que o `tick` já lê em `listActiveByBoard`
  (`orchestrator.ts:1058`, `cards/route.ts:26`). Nenhuma leitura por card. Com `activeRunCount === 0`, o
  `liveRunsOf` não consulta nada e a resposta é `[]`.
- Revisão do board: o heartbeat (`runner.repository.ts:777`) só soma `lastAction` ao `update` da execução que
  já existia (`turns`, `lastHeartbeatAt`). Não há `bumpBoardInTransaction` nesse caminho, então o poll continua
  `unchanged` e não há escrita a mais por heartbeat.
- Transação: `writeSessionInTransaction` não lê nada; as duas leituras (execução e sessão) continuam antes de
  qualquer escrita, e trocar a ordem das duas escritas não muda o resultado.
- A linha some no fim: toda execução de card fecha por `finishOnCard` ou `stopOnCard`, e os dois gravam
  `lastAction: null` (`run.repository.ts:946`, `:1126`). Além disso, o `tick` só devolve execuções ativas que não
  fechou (`expiredIds` inclui `timeout`, `no_runner` e `runner_lost`), a API filtra `status === "running"`, e o
  app esconde a linha quando `runId !== card.activeRunId`.
- Heartbeat sem `session`, ou só com `text`: `lastActionUpdate` devolve `{}` e a última ação anterior fica.
  Execução inativa não recebe `update`.
- Contrato: `RunLastAction` e `CardLiveActivity` vivem em `@repo/kanban-contract` (`sessionLog.ts`); o SDK só
  dá o alias `CardLiveActivityDTO`. Campos novos do SDK são opcionais, então uma API antiga não quebra o app.
- `toRunDTO` e `toCardRunDTO` montam o DTO campo a campo e não levam `lastAction`.
- Autorização: a lista de cards já exige `requireBoardApi("view")`, o mesmo papel que lê a sessão inteira em
  `runs/[runId]/session`. Ninguém passa a ver algo que antes não via.
- i18n: zero string solta. "Última ação:", "agora", "há {minutes} min" e "há {hours} h" estão em
  `board.card.liveActivity`; o rótulo de subagente reaproveita `cardDetail.runs.session.subagent`. Nome de
  ferramenta e trecho são dado, com `translate="no"`.
- Acessibilidade: rótulo em `sr-only` (`CardLiveActivity.tsx:76`), `<time dateTime>`, texto inteiro no
  `title`. A linha não é interativa e fica fora do `Link` do título, então não entra no nome do link.
- Animação: nenhuma no diff. A `review-animations` não tem o que avaliar.
- `apiErrors`: nenhum código novo.
- Spec: o corte de MVP bate com a implementação (resumo onde o quadro já lê, linha truncada com tempo, Quadro e
  Lista, marca de subagente, nome acessível). Nada fora do corte entrou.

### 👁 Verificar no `/test`

1. **Mascaramento no documento real** (afirmação de maior risco). Rodar `runSession.emulator.test.ts` com JDK 21
   (`pnpm stack:run pnpm --filter api test:emulator`). Repro manual: heartbeat com o `detail`
   `TOKEN=abc12345678 pnpm ...`; o documento `run/<id>` e a resposta de `GET /boards/<id>/cards` têm de trazer
   `***` no `detail`.
2. **`lastAction: null` ao fechar**. Semear execução com `lastAction`, fechar por `finishOnCard` e por
   `stopOnCard` no emulador e ler o documento. O handoff diz que não cobriu isso.
3. **Poll `unchanged` com heartbeat**: com duas etapas rodando, conferir na aba de rede que `meta.mode` segue
   `unchanged` entre heartbeats e que `meta.liveActivity` muda. Pela leitura não há bump de revisão; falta medir.
4. **Latência da linha** (F1): a linha muda sem recarregar, em até um heartbeat (30 s) mais um poll (15 s).
5. **Layout a 390 px, claro e escuro**: linha em uma linha com reticências, tempo visível, menu do card no
   lugar, na Lista (`basis-full`) e no Quadro.
6. **Hidratação**: abrir o quadro com uma etapa rodando e o console aberto; não pode haver aviso de hidratação
   no `<time>`.
7. **Re-render**: `boardRenderCounts.test.tsx` com um poll `unchanged` trazendo a mesma `liveActivity`; nenhum
   card re-renderiza. E, depois desta revisão, card sem execução não re-renderiza a cada 30 s.
8. **Fim da execução**: ao concluir a etapa, a linha some no próximo poll, tanto no Quadro quanto na Lista.

## Correções aplicadas

| Arquivo | Mudança |
|---------|---------|
| `apps/app/.../boards/(components)/CardLiveActivity.tsx` | `CardLiveActivity` só decide se há linha; o relógio (`useNow`) e o JSX foram para o novo `LiveActivityLine`, montado só quando há ação. `<time>` com `suppressHydrationWarning`. Exports (`CardLiveActivity`, `liveActivityAgo`) e markup iguais. |
| `apps/api/(shared)/repositories/runner.repository.ts` | `writeHeartbeatSession` e `lastActionUpdate` foram para antes do JSDoc de `RunnerRepository`, que voltou a ficar sobre a classe. Sem mudança de comportamento. |

## Raio de impacto

- `writeSessionInTransaction` devolve `{ lastSeq, lastAction }` em vez de `number | null`. Chamadores:
  `recordTurns` (usa os dois campos) e `finishRun` (ignora o retorno), ambos em `runner.repository.ts`.
- `tick` passa a devolver `RunRecord[]` e `tickSafely` `RunRecord[] | null`. Só `boards/[id]/cards/route.ts` usa
  o retorno; os outros chamadores (`cards/[slug]`, `cycles/[cycleId]`, `backlog-audit`, `discoveries`,
  `runner/runs/[runId]/finish`) ignoram.
- `RunRecord.lastAction` é obrigatório no tipo: fixtures que montam `RunRecord` inteiro precisaram do campo
  (`runnerFixtures.ts`, `orchestratorDecide.test.ts`). `typecheck` da api passou.
- SDK: `CardDTO.liveActivity?` e `CardListMeta.liveActivity?`, opcionais. Consumidor único: `apps/app`. O runner
  não importa esses tipos.
- `@repo/kanban-contract`: só adiciona (`RunLastAction`, `CardLiveActivity`, `lastToolAction`). Nada existente
  mudou.

## Lacunas de teste

| Lacuna | Veredito |
|--------|----------|
| `fetchBoardCards` ligando `applyLiveActivity` à `meta` (handoff) | Aberta |
| Card mantém a linha com `meta.liveActivity: null` ponta a ponta (handoff) | Aberta. Vale só para card que não mudou no poll (ver 🟢 acima) |
| `finishOnCard`/`stopOnCard` com `lastAction: null` no emulador (handoff) | Aberta |
| Card sem `liveActivity` não monta relógio (criada pela correção) | Nova, aberta |
| Prefetch RSC com `applyLiveActivity` (handoff) | Aberta |

## Decisões tomadas sem você

| Decisão | Regra | Produto |
|---------|-------|---------|
| Mover `useNow` para um subcomponente montado só com ação, em vez de `useNow(cond ? ms : null)` como no `CardTurnBadge` | `least_impact` (evita o instante velho da montagem e um timer por card) | não |
| `suppressHydrationWarning` no `<time>` | `repo_pattern` (`CardTurnBadge`, `CardNextStep`) | não |
| Não carregar `liveActivity` do cache quando o `tick` falha | `least_impact` (raro, se corrige no poll seguinte, seria comportamento novo) | não |
| Não limpar `lastAction` em `finishDiscovery`/`finishBacklogAudit` | `least_impact` (invisível, dado já mascarado) | não |
| Reutilizar a branch do card | `policy` (modo board: a branch é do board) | não |

## Gates estáticos

- `pnpm turbo run typecheck` com filtro `api`, `app`, `@repo/sdk`, `@repo/kanban-contract` e
  `@repo/internationalization`: 5 de 5 tarefas sem erro (sem cache, porque as correções mudaram o escopo).
- `pnpm check`: 1687 arquivos, nenhum problema.
- `pnpm --filter api test apiErrorCodes`: 1 arquivo, 2 testes passando.
- Suíte Vitest e emulador: não rodados aqui (são do `/test`). Números do handoff: api 2727, app 2063,
  kanban-contract 911.

## Plano de commits

Commits novos sobre a branch, na ordem api → app → docs. SDK, kanban-contract e i18n não mudaram nesta etapa.

1. `refactor(api): keep the runner repository doc comment on its class`
   - `apps/api/(shared)/repositories/runner.repository.ts`
2. `perf(app): mount the live activity clock only on cards with an action`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardLiveActivity.tsx`
3. `docs(features): card-live-activity review`
   - `docs/features/card-live-activity/review/review.md`
   - `docs/features/card-live-activity/STATE.md`

## Commits realizados

- `c51fe651` refactor(api): keep the runner repository doc comment on its class
- `fa6097c9` perf(app): mount the live activity clock only on cards with an action
- o commit `docs(features): card-live-activity review` traz este arquivo e o `STATE.md`

Todos foram enviados para `origin/feat/card-live-activity` no fim da etapa, disparada pelo agent-board.
