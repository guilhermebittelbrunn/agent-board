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

---

# Segunda rodada: retrabalho depois do `/test`

O `/test` bloqueou por dois defeitos de tela: o diálogo com texto longo saía da viewport e o texto do pedido
sumia quando o disparo era recusado. O `/develop` corrigiu os dois e, no mesmo commit, concluiu o merge de
`origin/main` (`490becbc`, "chore: merge main into stage-rerun-feedback"). Esta rodada revisou o merge, as
duas correções e os 🟡 que tinham ficado abertos. Escopo: `git diff origin/main...HEAD` (a base da branch
agora é o próprio `origin/main`, `9a56f3a3`) e `git diff-tree --cc 490becbc`.

Veredito: nenhum 🔴, a etapa não pede reimplementação. A revisão achou um 🟡 novo de segurança (comentário
de `viewer` chegando ao agente). A decisão foi filtrar na API, e a correção entrou nesta rodada.

## Branch

- `feat/stage-rerun-feedback`, reutilizada. No modo board quem nomeia a branch é o board, então ela não foi
  renomeada nem recriada. Base: `origin/main`. Rastreia `origin/feat/stage-rerun-feedback`.
- Regex de nome: `branch OK: feat/stage-rerun-feedback`.
- A pendência da rodada anterior (base fora da branch) foi resolvida no `490becbc`.

## Merge com `origin/main`

Comparei cada arquivo de código do `diff-tree --cc` com `490becbc^1` e `490becbc^2`, e o diff de três pontos
contra `origin/main`. Nada da base se perdeu e nada da feature ficou de fora:

- `agent-card-view.ts`, `orchestrator.ts`, `card-event.mapper.ts`, `run.schema.ts`, `runs/route.ts`,
  `CONTRACT.md`, `agentResults.ts`, `cardEvent.ts`, `boards.ts` e `run.ts` do SDK: contra a base, o diff só
  acrescenta. A rota de runs mantém `chooseExecutorFor` e `recordCardAction` da base e repassa `feedback`.
- `TriggerStageDialog.tsx`: `CycleQueueNotice`, `pendingCycleBySlug`, os avisos de executor `fake`/`local`
  e o aviso de WIP continuam lá. Os avisos de WIP e de executor foram para `RunNotices`, e com isso o aviso
  de executor passou a vir antes do aviso de ciclo (antes vinha depois). O rodapé de botões da base foi
  para dentro do `<form>`.
- `StageRunDialogs.tsx`: a base tinha movido a confirmação do disparo para cá; a versão da branch só
  acrescenta `feedback` e tira o `onError: close`.
- `run.repository.ts`: a base trazia outro `listByCard` (filtro de `deletedAt` em memória, sem ordem), usado
  pelo `GET .../runs`. O merge ficou com o da feature (`where("deletedAt", "==", null)`, ordenado por
  `queuedAt`, `run.repository.ts:228-246`). O `GET` reordena do mais novo para o mais antigo por conta
  própria, então a ordem não muda nada para ele. A diferença é que o filtro no Firestore não acha documento
  sem o campo `deletedAt`. Todo documento de run nasce em `newRunDocument` com `deletedAt: null`
  (`run.mapper.ts:128`), então isso não muda o resultado hoje.
- Testes: as únicas linhas removidas da base são três asserções síncronas de `onConfirm` em
  `triggerStageDialog.test.tsx`, que viraram `await waitFor(...)` porque o envio agora passa pelo
  `handleSubmit` do formulário. Os `it.each` de `recordCardAction` e os testes de aviso de ciclo continuam.
- `.claude/rules/board-mode.md` e `kit/.claude/rules/board-mode.md` são idênticos (`diff` sem saída).

## Correções do retrabalho

- Diálogo com altura máxima: `DialogContent` com `max-h-[calc(100dvh-2rem)] overflow-y-auto`
  (`TriggerStageDialog.tsx:273`). O `cn` do design-system junta a classe com as da base (`fixed`,
  `translate-y-[-50%]`, `grid`), e nenhuma delas define altura ou overflow, então não há conflito.
- Campo com teto: `className="max-h-40 overflow-y-auto"` (`TriggerStageDialog.tsx:327`). Li o caminho até
  o elemento: `HookFormTextarea` repassa `...rest` ao `TextareaInput`, que aplica o `className` no próprio
  `<textarea>` por `cn`, por cima de `field-sizing-content min-h-16`. Com `field-sizing: content`, o
  `max-height` limita o crescimento e o conteúdo rola dentro do campo.
- Texto que sobrevive ao disparo recusado: sem o `onError: close` (`StageRunDialogs.tsx:110-133`), o erro
  passa pelo `onError` do `triggerMutation` (`rollback`, que mostra o erro e restaura o card) e o diálogo
  fica aberto. O formulário só reinicia quando `request` vira `null` (`TriggerStageDialog.tsx`, `useEffect`
  do `reset`), então o texto continua no campo. Cancelar chama `close` e limpa o campo. O efeito vale para
  todo disparo recusado, não só para o rerun, como o handoff avisou.

## Achados

### 🔴 Bloqueante

Nenhum.

### 🟡 Atenção

- **Comentário de `viewer` chegava ao agente** (novo, `security-audit` em modo guidance). ✅ Corrigido.
  O `feedbackOf` entregava em `feedback.comments` todo comentário com `runId === null` depois de `since`, sem
  olhar o papel do autor. Qualquer papel pode comentar (`canCommentOnCards`, `roles.ts:66`, ligado à ação
  `comment` em `board-access.ts:50`), inclusive `viewer`, cuja permissão no GitHub pode ser só `read`. A
  regra do modo board manda o agente "levar cada item em conta" e dizer o que fez com ele. Com isso, um
  `viewer` passava a orientar uma execução que escreve no repositório, coisa que o board nega a ele em todos
  os outros caminhos: não dispara (`canTriggerStages`), não deixa pedido (D2) e não responde perguntas
  (`canAnswerQuestions`, "responder retoma a etapa"). Tratar o conteúdo como dado reduz o risco de injeção,
  mas esse item existe para ser atendido. O caminho foi confirmado lendo o código. O impacto depende do
  agente e passa pela revisão da PR, por isso não foi 🔴.
  Decisão do orquestrador: aplicar a recomendação. Fundamento: a pergunta em aberto da spec ("`viewer` pode
  deixar pedido? Não; segue o papel de quem pode refazer"), a D2 e o padrão de `canAnswerQuestions`.
  Correção: `buildAgentCardView` lê `boardMemberRepository.listByBoard(board.id)` no mesmo `Promise.all`;
  `steerersOf` monta o conjunto de `userId` dos membros com `status === "active"`, `deletedAt === null`,
  `userId` preenchido e `canTriggerStages(effectiveRole)`; `feedbackOf` só aceita comentário de pessoa cujo
  `userId` está nesse conjunto. O `request` não muda, porque a rota de runs já exige `trigger`. O papel
  efetivo vem do `githubRole` gravado no membro, o mesmo que o guard usa.
- **Comentários escritos durante a execução anterior ficam fora da janela** (herdado). Continua aberto e
  continua sendo decisão de produto (D3). Nada mudou no código.

### 🟢 Sugestão / nit

- Herdados e ainda válidos, sem mudança: filtro por `createdAt` em vez de `editedAt ?? createdAt`
  (`agent-card-view.ts:228`); `lane` do evento repetindo a regra de `planTrigger` (`run.repository.ts`, no
  `enqueueOnCard`); `trim` repetido em `TriggerStageDialog.tsx:220`; API aceitando `feedback` em qualquer
  disparo (D4).
- Disparo recusado por causa persistente (`RUN_EXECUTOR_UNAVAILABLE`, `RUN_NO_CREDENTIAL_FOR_STAGE`,
  `CARD_RUN_ACTIVE`): o diálogo fica aberto e o botão de confirmar continua ativo. Tentar de novo dá o mesmo
  erro, e a pessoa precisa cancelar. Num arraste, o botão "Cancelar e voltar o card" aparece com o card já
  de volta pelo rollback. Funciona; o texto do botão só fica um pouco fora de contexto.
- Com o diálogo inteiro rolando, numa viewport muito baixa o rodapé com os botões sai da vista até a pessoa
  rolar. O handoff já tinha registrado.
- A ordem dos avisos mudou com `RunNotices` (executor antes do ciclo). Sem efeito funcional.

### ✅ OK

- 🟡 da rodada anterior sobre o texto perdido no erro: fechado pelo retrabalho, com teste em
  `stageRunDialogs.test.tsx` (erro mantém diálogo e texto; sucesso fecha).
- Autorização do pedido sem mudança: a rota de runs continua em `requireBoardApi("trigger")`.
- Pedido não editável: `isOwnComment` exige `runId === null`, e o `/test` mediu `403 CARD_EVENT_NOT_EDITABLE`
  em `PATCH` e `DELETE`.
- i18n: nenhuma string nova nesta rodada. Nenhum `error.code` novo.
- Formulário: `buildStageFeedbackSchema(dictionary)`, `zodResolver`, `HookFormTextarea` com `label` e `id`,
  botão de envio com `loading={isPending}`.
- UI (`web-design-guidelines`, por leitura): o campo tem rótulo ligado por `id`, o erro de tamanho aparece
  no `FormMessage` e o formulário usa `noValidate`. O diff não traz animação nova, então a
  `review-animations` não se aplica.

## Correções aplicadas

- `apps/api/(shared)/lib/agent-contract/agent-card-view.ts`: `steerersOf` novo, `feedbackOf` recebe
  `steerers` e filtra `comments` por eles, `buildAgentCardView` lê os membros do board.
- `apps/api/__tests__/agentCardFeedback.test.ts`: todas as chamadas passam `steerers`; caso novo com
  comentário de operador (entra), de `viewer` e de quem não está no conjunto (ficam fora); caso de
  `steerersOf` cobrindo dono, operador, `viewer`, operador com GitHub `read`, papel sem checagem, convite
  pendente, membro apagado e `userId` nulo.
- `apps/api/__tests__/agentToolsRoutes.test.ts`: mock de `board-member.repository`; o teste de `feedback` do
  `get_card` agora tem um comentário de `viewer` que não aparece.
- `packages/kanban-contract/src/agentResults.ts`: o JSDoc de `AgentCardFeedback.comments` diz quem entra.
- `docs/board/CONTRACT.md`: a mesma regra na linha de `get_card`.

Os testes de emulador que chamam `get_card` (`agentContract.emulator.test.ts`, `runnerClaim.emulator.test.ts`)
não fazem asserção sobre `feedback`, então não precisaram de seed de membro. Eles não rodaram aqui: exigem JDK
21.

## Raio de impacto

Igual ao da primeira rodada, mais:

- `get_card` faz uma leitura a mais no Firestore por chamada (`boardMember` por `boardId`, dezenas de
  documentos no máximo, sem índice composto).
- Comentário de quem não dispara etapa (`viewer`, operador cujo GitHub caiu para `read`, convite pendente)
  continua na linha do tempo, mas não chega ao agente.

- `runRepository.listByCard` agora atende também o `GET /boards/[id]/cards/[slug]/runs` que veio da base
  (histórico de execuções). A ordem de saída do `GET` não muda, porque ele reordena.
- `StageRunDialogs` é montado pelo board e pelo detalhe do card. Os dois passam a deixar o diálogo aberto
  em qualquer disparo recusado, inclusive arraste e "Aprovar e seguir".

## Verificar no `/test`

1. **Altura do diálogo e do campo** (maior risco: é o defeito que bloqueou). Em 1280x577 e 390x844, claro e
   escuro: 10 linhas, 12 linhas e 20.001 caracteres. Medir `getBoundingClientRect()` do `[role=dialog]`
   contra `innerHeight` (topo ≥ 0, base ≤ `innerHeight`), a altura do `textarea` (≤ 160 px, rolando por
   dentro) e se o rodapé com os botões é alcançável rolando o diálogo.
2. **Disparo recusado no "Rodar de novo"** com execução ativa (`409 CARD_RUN_ACTIVE`): o diálogo fica
   aberto, o texto continua no campo, o toast aparece. Cancelar, reabrir: o campo vem vazio.
3. **Disparo recusado num arraste** (para trás, com texto): o card volta à coluna de origem pelo rollback e
   o diálogo fica aberto. Conferir que "Cancelar e voltar o card" fecha sem deixar o card em estado
   otimista, e para onde o foco volta.
4. **Segunda tentativa depois da recusa**: liberar o card e confirmar de novo no mesmo diálogo. Deve sair um
   único `POST`, e a linha do tempo deve mostrar um único "pediu nesta execução".
5. **Regressão do merge**: aviso de ciclo e aviso de executor ainda aparecem no diálogo; a lista de
   execuções do card (`GET .../runs`) continua listando as runs depois da troca de `listByCard`.
6. **Suíte com a base dentro**: `pnpm stack:run pnpm test` na raiz, com JDK 21. O `orchestratorRuns.emulator.test.ts`
   rodou antes do merge; o `listByCard` que ele exercita agora atende também o `GET` da base. O handoff
   rodou a suíte da API sem emulador.
7. **Testes de emulador que passam pelo `get_card`** (`agentContract.emulator.test.ts`,
   `runnerClaim.emulator.test.ts`): rodar com JDK 21 junto do item 6. Agora o `get_card` também consulta
   `boardMember`, e eles não rodaram aqui.
8. `get_card` com token real: continua 🔒, como na rodada anterior. O filtro por papel está coberto por
   teste de função pura e de rota.

## Lacunas de teste

| Lacuna (origem) | Veredito |
|-----------------|----------|
| `useStageRunDialogs` sem teste do corpo `{ stageKey, feedback }` (handoff) | fechada: depois do merge a confirmação mora em `StageRunDialogs`, coberto por `stageRunDialogs.test.tsx`, e o corpo enviado ao SDK por `useBoardCardCrud.test.tsx` |
| `CardEventItem`, `PATCH`/`DELETE` do pedido, `retry` encadeado (review anterior) | fechadas pelo `/test` |
| Altura real do diálogo e do campo (retrabalho) | aberta: o teste só confere as classes, o jsdom não calcula layout; só o browser mede |
| Disparo recusado num arraste mantendo o diálogo (nova) | aberta, nível barato: o mesmo `stageRunDialogs.test.tsx` com `kind: "drag"` |
| Comentários por papel do autor em `feedback.comments` (nova) | fechada aqui: `agentCardFeedback.test.ts` e `agentToolsRoutes.test.ts` |
| Comentários escritos durante a execução anterior (D3) | fora de escopo: decisão de produto |

## Decisões em aberto

Nenhuma.

## Decisões tomadas sem você

| Decisão | Regra |
|---------|-------|
| Não renomear nem recriar a branch; validar o nome que o board deu | policy (modo board) |
| Filtrar `feedback.comments` pelos membros ativos com `canTriggerStages(effectiveRole)` (decisão do orquestrador) | spec (pergunta em aberto sobre `viewer`), D2 e padrão de `canAnswerQuestions` |
| Aceitar o `listByCard` da feature no lugar do da base | repo_pattern (igual a `cardEventRepository.listByCard`) |

## Gates estáticos

| Comando | Resultado |
|---------|-----------|
| `pnpm --filter app typecheck` | sem erros |
| `pnpm --filter api typecheck` | sem erros |
| `pnpm --filter @repo/kanban-contract typecheck` | sem erros |
| `pnpm --filter @repo/sdk typecheck` | sem erros |
| `pnpm --filter @repo/internationalization typecheck` | sem erros |
| `pnpm check` | `Checked 1366 files in 4s. No fixes applied.` (depois da correção) |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes passando |
| `vitest run agentCardFeedback agentToolsRoutes corsOrigin` (api) | 3 arquivos, 109 testes passando; depois do ajuste de lint, os dois primeiros de novo: 54 passando |

O typecheck da api e o do `@repo/kanban-contract` rodaram de novo depois da correção, sem erros. As suítes
completas não foram rodadas aqui. O handoff registrou app 1524, api 2065 (sem emulador) e kanban-contract
533 testes passando depois do merge.

## Plano de commits

1. `docs(kanban-contract): say whose comments reach the agent in get_card feedback`
   `packages/kanban-contract/src/agentResults.ts`
2. `fix(api): hand the agent only comments from members who can trigger a stage`
   `apps/api/(shared)/lib/agent-contract/agent-card-view.ts`, `apps/api/__tests__/agentCardFeedback.test.ts`,
   `apps/api/__tests__/agentToolsRoutes.test.ts`
3. `docs(board): limit get_card feedback comments to members who can trigger a stage`
   `docs/board/CONTRACT.md`
4. `docs(features): stage-rerun-feedback review`
   `docs/features/stage-rerun-feedback/review/review.md`, `docs/features/stage-rerun-feedback/STATE.md`

## Commits realizados

- `6d3b8c7b` docs(kanban-contract): say whose comments reach the agent in get_card feedback
- `89503c76` fix(api): hand the agent only comments from members who can trigger a stage
- `c619641c` docs(board): limit get_card feedback comments to members who can trigger a stage
- `docs(features): stage-rerun-feedback review`, com este arquivo e o `STATE.md`

Os commits foram enviados para `origin/feat/stage-rerun-feedback` no fim da etapa. Como a etapa rodou em
modo board, o próprio disparo valeu como aprovação dos commits e do push.
