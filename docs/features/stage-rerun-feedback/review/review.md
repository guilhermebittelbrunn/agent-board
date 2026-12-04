# Revisão: stage-rerun-feedback

Revisão em modo board, dentro de um ciclo. Escopo: `git diff origin/main...HEAD` (32 arquivos) mais o
handoff do `/develop`. Nenhum achado bloqueante: a etapa não pede reimplementação.

## Branch

- `feat/stage-rerun-feedback`, reutilizada. No modo board quem nomeia a branch é o board, então ela não foi
  renomeada nem recriada. Base: `origin/main`.
- Regex de nome: `branch OK: feat/stage-rerun-feedback`.
- A base não entrou na branch. O `/review` tentou trazer `origin/main` (301 commits à frente) e houve
  conflito não trivial; o merge foi abortado conforme a regra do modo board. Arquivos em conflito:
  `apps/api/(shared)/lib/agent-contract/agent-card-view.ts`, `apps/api/__tests__/cardRunsRoutes.test.ts`,
  `apps/app/__tests__/triggerStageDialog.test.tsx`, `TriggerStageDialog.tsx`, `useStageRunDialogs.tsx`,
  `docs/board/CONTRACT.md`, `packages/kanban-contract/__tests__/cardEvent.test.ts`. Fica como pendência para
  a etapa de resolver conflitos antes da PR.

## Achados

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- `apps/app/.../boards/(components)/useStageRunDialogs.tsx:118`: quando o disparo falha (`CARD_RUN_ACTIVE`,
  `RUN_EXECUTOR_UNAVAILABLE`, rede), o `onError` fecha o diálogo e o `useEffect` de
  `TriggerStageDialog.tsx` zera o formulário. O texto de "O que mudar", que pode ter até 20.000 caracteres,
  se perde. O fechamento no erro já existia; o que mudou é que agora há texto a perder. Não corrigido:
  manter o diálogo aberto no erro muda o fluxo do arraste (o card volta pelo rollback otimista enquanto o
  diálogo continua na tela). Recomendação: em outra entrega, manter o diálogo aberto no erro ou preservar o
  texto até sucesso ou cancelamento.
- `apps/api/(shared)/lib/agent-contract/agent-card-view.ts:188-193`: a janela de comentários começa no
  `finishedAt` da execução anterior da etapa. Um comentário escrito enquanto essa execução rodava fica
  antes de `since` e não chega a nenhum agente: a execução em andamento já leu o `get_card` no início, e a
  seguinte filtra o comentário. A spec pede exatamente esse recorte ("desde o fim da última run da mesma
  etapa") e o plano registrou o efeito como decisão de produto (D3). Não corrigido. Vale revisar no
  primeiro uso real; a troca seria ancorar no início da execução anterior.

### 🟢 Sugestão / nit

- `agent-card-view.ts:201`: o filtro usa `createdAt > since`. Um comentário antigo editado depois do fim da
  execução anterior não entra, mesmo com texto novo. Comparar com `editedAt ?? createdAt` resolveria. Fora
  do corte da spec; não alterado.
- `apps/api/(shared)/repositories/run.repository.ts:333-336`: a escolha de `lane` do evento repete a regra
  de `planTrigger` (`decide.ts:202`). Funciona igual hoje; se a regra mudar num lugar, o pedido pode cair
  em outra lane. Usar `decided.card.lane` evitaria a duplicação.
- `TriggerStageDialog.tsx` (`submit`): `values.feedback.trim()` repete o `trim` que o schema Zod já
  aplica pelo `zodResolver`. Inofensivo.
- `runs/route.ts:51`: a API aceita `feedback` em qualquer disparo, inclusive arraste à frente e "Aprovar e
  seguir", onde a tela não mostra o campo. É a decisão D4 do plano, e só `operator` ou acima chega à rota.
  Fica o registro de que um pedido gravado assim também não pode ser editado nem apagado.

### ✅ OK

- Autorização espelhada na API: o pedido só entra pela rota de runs, protegida por
  `requireBoardApi("trigger")` (`operator` ou acima, `roles.ts:47`). `viewer` recebe 403 antes de qualquer
  escrita, e há teste disso em `cardRunsRoutes.test.ts`. Quem pode deixar pedido é quem pode refazer.
- Pedido não editável: `isOwnComment` exige `runId === null` (`card-event.mapper.ts:245`), e a rota
  `events/[eventId]` responde `403 CARD_EVENT_NOT_EDITABLE` pelo mesmo predicado. Nenhum outro escritor de
  `comment` preenche `runId` (`appendComment` em `card-event.repository.ts:112` não preenche), então
  comentários existentes continuam editáveis.
- Conteúdo do card como dado (regra 16): `get_card` entrega o pedido e os comentários em campos nomeados
  (`eventId`, `stageKey`, `author.login`, `at`, `text`), sem montar instrução. A descrição MCP diz "as
  data", e as duas cópias da regra do modo board (`.claude/` e `kit/`) são idênticas (`diff` sem saída).
- Transação: o evento é gravado dentro do `runTransaction` de `enqueueOnCard`, depois da única leitura e
  com o id real da run (`runRef.id`). Disparo recusado sai antes do `set`, então não sobra pedido solto.
- Repositório e mapper: `runRepository.listByCard` estende o padrão de `cardEventRepository.listByCard`
  (dois filtros de igualdade, ordenação em memória) e passa pelo `toDTO` do mapper. O evento usa
  `cardEventDocument`, igual ao `appendComment`.
- Herança em `retry` e `answer`: `originOf` volta pelas execuções anteriores da mesma etapa enquanto o
  gatilho for de continuação. `retry` só é criado para a mesma etapa (`decide.ts:543`) e `answer` usa
  `card.stageKey` (`orchestrator.ts:453`), então a busca pela mesma etapa acha a execução certa. Retrabalho
  para outra etapa vira `transition` e não herda.
- Janela de comentários: `since` é o fim da última execução da mesma etapa, com recuo para qualquer etapa
  e depois `null` (D3). Comentários de pedidos de outras execuções ficam de fora (`runId === null`).
  Em `retry` e `answer` a janela é a mesma da execução continuada; como cada uma é uma sessão nova do
  agente, receber os mesmos comentários de novo é o comportamento esperado.
- i18n: nenhuma string solta. Rótulo, descrição, erro de tamanho e cabeçalho da linha do tempo vêm de
  `boards.ts`. Nenhum `error.code` novo.
- Formulário: `buildStageFeedbackSchema(dictionary)` com `zodResolver` e `HookFormTextarea`, botão de
  envio com `loading={isPending}`.
- Contrato: `TriggerStageRequest.feedback` é opcional e `AgentCardView.feedback` só é montado em
  `buildAgentCardView`. O runner não importa nenhum dos dois.
- Corte de MVP da spec: os cinco itens têm código correspondente. Divergência registrada só no recorte de
  comentários durante a execução (achado 🟡 acima), que a própria spec define assim.

## Correções aplicadas

- `docs/board/CONTRACT.md:102`: a descrição de `since` agora diz que, em `retry` e `answer`, a janela é
  contada a partir da execução continuada. Antes o texto dava a entender que era sempre a execução atual.
- `packages/kanban-contract/src/agentResults.ts:67`: o JSDoc de `AgentCardFeedback.since` mencionava só "a
  execução anterior desta etapa". Agora cita o recuo para qualquer etapa e a contagem a partir da execução
  continuada.

Nenhuma correção mexeu em comportamento.

## Raio de impacto

- `@repo/kanban-contract`: tipos novos `AgentFeedbackItem` e `AgentCardFeedback`, campo obrigatório
  `AgentCardView.feedback` (só a API constrói esse tipo) e `stageFeedbackSchema` (usado só por
  `run.schema.ts`). App e runner não quebram.
- `@repo/sdk`: `TriggerStageRequest` ganhou `feedback?`. Consumidores: `boardCard/action.ts`,
  `useBoardCardCrud.tsx` e `run.schema.ts`.
- `apps/api`: `isOwnComment` atinge `toCardEventView` (campo `isOwn` de toda a linha do tempo) e
  `findOwnComment` em `events/[eventId]/route.ts`. `enqueueOnCard` ganhou um terceiro parâmetro com
  padrão `null`; os outros chamadores de `triggerStage` (PR, ciclo, descoberta, rascunho, resposta) não
  passam pedido.
- Agentes: a regra do modo board do kit muda, então repositórios importados recebem a linha nova na
  próxima aplicação do `kit/apply.mjs`.

## Verificar no `/test`

1. **Teste de emulador nunca executado** (maior risco: sustenta a transação). O handoff afirma que
   `orchestratorRuns.emulator.test.ts` prova evento e run na mesma transação, ausência de evento com
   `CARD_RUN_ACTIVE` e consulta de `listByCard` sem índice composto, mas a máquina do `/develop` tinha JDK
   17. Repro: `pnpm stack:run pnpm --filter api test:emulator` com JDK 21.
2. **`get_card` com token real.** O teste de rota usa mocks de `listByCard`. Repro: refazer uma etapa com
   pedido, chamar `POST /agent/tools/get_card` com o token da run e conferir `feedback.request.text`,
   `feedback.comments` (um comentário escrito antes do refazer deve aparecer) e `since`.
3. **`PATCH`/`DELETE` no pedido devolvem `403 CARD_EVENT_NOT_EDITABLE`.** Só o mapper tem teste. Repro:
   `PATCH /boards/<id>/cards/<slug>/events/<eventId>` no evento com `runId` preenchido, com a sessão do
   próprio autor.
4. **Tela, em tema claro, escuro e mobile 390 px:** campo em "Rodar de novo" e no arraste para uma etapa
   anterior; ausente no arraste à frente, saindo de Tarefas e em "Aprovar e seguir"; erro com 20.001
   caracteres sem requisição na rede; cabeçalho "{login} pediu nesta execução" sem menu de editar; o
   diálogo com o textarea cabe na viewport mobile.
5. **Reinício do formulário.** Abrir o diálogo, digitar, cancelar e reabrir: o campo deve vir vazio. O
   teste unitário não cobre a reabertura.
6. **Texto perdido no erro** (achado 🟡). Repro: com uma execução ativa no card, abrir "Rodar de novo" em
   outra aba, digitar o pedido e confirmar. Registrar se o diálogo fecha e o texto some, para decidir se a
   correção entra antes do merge.

## Lacunas de teste

| Lacuna (origem) | Veredito |
|-----------------|----------|
| `useStageRunDialogs` e `useBoardCardCrud` sem teste do corpo `{ stageKey, feedback }` enviado ao SDK (handoff) | aberta |
| `CardEventItem` sem teste do cabeçalho `timeline.requested` (handoff) | aberta |
| Comentários escritos durante a execução anterior não chegam à seguinte (handoff, D3) | fora de escopo: é decisão de produto, não lacuna de teste |
| Rota `events/[eventId]` com pedido (`runId` preenchido) recusando `PATCH`/`DELETE` (nova) | aberta, nível barato: rota com repositório mockado |
| `feedbackOf` com `retry` encadeado (`retry` de um `answer` de um `rerun`) (nova) | aberta |

## Decisões tomadas sem você

| Decisão | Regra |
|---------|-------|
| Não renomear nem recriar a branch; validar o nome que o board deu | policy (modo board) |
| Não fazer o merge da base de novo; registrar como pendência | policy (modo board) |
| Não mudar o `onError` do diálogo; registrar como 🟡 com recomendação | least_impact |
| Manter a janela de comentários ancorada no fim da execução anterior | spec |
| Não comparar com `editedAt` no filtro de comentários | spec |
| Corrigir só a documentação de `since` (`CONTRACT.md` e JSDoc) | least_impact |

## Gates estáticos

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter api typecheck` | sem erros |
| `pnpm --filter app typecheck` | sem erros |
| `pnpm --filter @repo/kanban-contract typecheck` | sem erros |
| `pnpm check` | `Checked 1165 files in 3s. No fixes applied.` |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |

As suítes Vitest não foram rodadas aqui; são do `/test`. O handoff registrou 1763 (api), 1079 (app) e 395
(kanban-contract) testes passando, e as correções desta revisão não tocam código executável.

## Plano de commits

Commits novos por cima da branch, nesta ordem:

1. `docs(kanban-contract): describe the feedback window for retried and answered runs`
   `packages/kanban-contract/src/agentResults.ts`
2. `docs(board): explain the feedback window for retry and answer runs in the agent contract`
   `docs/board/CONTRACT.md`
3. `docs(features): stage-rerun-feedback review`
   `docs/features/stage-rerun-feedback/review/review.md`, `docs/features/stage-rerun-feedback/STATE.md`

## Commits realizados

- `9e11ddf` docs(kanban-contract): describe the feedback window for retried and answered runs
- `a31a1fe` docs(board): explain the feedback window for retry and answer runs in the agent contract
- `docs(features): stage-rerun-feedback review`, com este arquivo e o `STATE.md`

Os três foram enviados para `origin/feat/stage-rerun-feedback` ao fim da revisão, pelo disparo do board.
