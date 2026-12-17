# Revisão: ciclo, pausar, revisar decisões e avisar dependências

Escopo: `git diff origin/main...HEAD` na branch `feat/cycle-controls` (87 arquivos: `kanban-contract`, `sdk`,
`api`, `app`, `internationalization`, regra do modo board, kit e docs). Revisão por leitura e gates estáticos,
em modo board. Ninguém subiu o app nem dirigiu navegador nesta etapa.

## Branch

- `feat/cycle-controls`, nomeada pelo board e reutilizada. Não é protegida.
- O regex de `.claude/rules/git-commits.md` passou: `branch OK: feat/cycle-controls`.
- `origin/main` não tem commit que a branch não tenha (`git log HEAD..origin/main` vazio), então não houve
  merge da base.

## Achados

| Sev. | Arquivo:linha | Problema | Ação |
|------|---------------|----------|------|
| 🟡 | `apps/api/(shared)/repositories/cycle.repository.ts:60` | Retomar um ciclo `queued` respondia `CYCLE_NOT_ACTIVE`, cuja copy é "Este ciclo já terminou.". O ciclo está na fila, não terminou. A UI não mostra Retomar para ciclo na fila, então só a chamada direta à API via isso. | Corrigido: ciclo `queued` responde `CYCLE_NOT_STARTED` em pausar e em retomar. O mock do repositório em `boardCyclesRoutes.test.ts` segue a mesma regra. |
| 🟡 | `apps/app/.../boards/(components)/ChangeDecisionDialog.tsx:95` | O diálogo dizia "volta agora" para qualquer ciclo `finished` ou `stopped`, mas a API só aplica na hora quando o ciclo não segura mais o board (`holdsCycleLock`). Num ciclo parado por falha com spec ainda rodando a etapa, a tela prometia "agora" e a mudança ficava para depois. | Corrigido: o texto usa `holdsCycleLock(cycle)`, a mesma regra de `reviewCycleDecision` (`cycle-decisions.ts:276`). |
| 🟡 | `apps/api/(shared)/lib/orchestrator/cycle-decisions.ts:230` e `:276` | `reviewCycleDecision` lê o ciclo antes de gravar a revisão. Se o ciclo termina entre essa leitura e a gravação, e o `applyDecisionChanges` do fim do ciclo já listou os eventos, a mudança fica pendente sem `applyCode` até alguém clicar Mudar de novo. A janela é estreita: o fim do ciclo e o clique precisam cair no mesmo intervalo de milissegundos. | Não corrigido. Reler o ciclo depois da gravação resolve, mas aí é preciso decidir o que fazer quando a pessoa para o ciclo nesse mesmo intervalo (a resposta de produto diz que Mudar seguido de Parar não aplica). Fica registrado como risco conhecido. |
| 🟢 | `apps/api/(shared)/lib/orchestrator/cycle-decisions.ts:153` | `writeAnswers` grava os eventos `answer` antes do `triggerStage`. Se o disparo for recusado, a mudança volta a pendente com o código, e a próxima aplicação grava as respostas de novo. A linha do tempo e o `get_card.answers` ficam com a resposta repetida. | Não corrigido. Só acontece depois de uma recusa, e a resposta repetida diz a mesma coisa. |
| 🟢 | `apps/api/(shared)/repositories/run.repository.ts:208` | O `const pausedCycleIdOf` foi inserido entre o JSDoc de `RunRepository` e a classe, e o comentário passou a documentar a função errada. | Corrigido: a função subiu para antes do JSDoc. |
| 🟢 | `apps/api/(shared)/lib/orchestrator/cycle.ts:419` | `!(isCycleDriving(...) \|\| holdsCycleLock(...))`: `holdsCycleLock` já inclui `isCycleDriving`. | Corrigido: `!holdsCycleLock(cycle)` e import removido. Mesmo comportamento. |
| 🟢 | `apps/app/.../boards/(components)/CycleDecisions.tsx:21` | O JSDoc de `variant` dizia que "Para revisar" lista todas as decisões de produto; agora lista só as de produto sem revisão. | Corrigido o texto. |
| 🟢 | `apps/app/.../boards/(components)/CycleSummary.tsx:216` | A linha de pausa é uma região `aria-live` que só monta quando há pausa. Leitores de tela costumam não anunciar uma região que nasce já com texto; a troca de "Pausando" para "Pausado por" é anunciada porque a região continua montada. | Não corrigido. O toast de "Ciclo pausado" já informa a ação de quem clicou. |
| 🟢 | `apps/app/.../cycles/new/NewCycleClient.tsx:171` | `status === "running" \|\| status === "paused"` repete `isCycleDriving` do contrato. Também não considera o ciclo parado por falha que ainda segura o board, caso em que a API põe o ciclo novo na fila. | Não corrigido (nit). |

Nenhum achado bloqueante. Nada exige reimplementar.

### ✅ OK

- Contrato primeiro: `paused`, `isCycleDriving`, `holdsCycleLock`, `reviewCycleDecisionInputSchema`,
  `cycleReturnStageKey`, `cycleDependencyWarnings` e `infraPending` estão em `@repo/kanban-contract`. A API
  valida o corpo com o schema de lá (`parseReviewCycleDecision`), sem schema paralelo. O import
  `cycle.ts → agentContract.ts` não cria ciclo.
- As rotas `pause`, `resume` e `decisions` usam `requireBoardApi("trigger")`, como `stop`. O escopo do board é
  conferido no repositório: `setPaused` compara `boardId` dentro da transação, e `reviewDecision` compara
  `boardId` e `cycleId` do evento na transação. Ciclo ou evento de outro board responde 404.
- Erros por código, todos com copy em `apiErrors`: `CYCLE_NOT_STARTED`, `CYCLE_DECISION_NOT_FOUND`,
  `CYCLE_DECISION_ALREADY_APPLIED`, `CYCLE_DECISION_STAGE_NOT_FOUND`, `CYCLE_DECISION_CARD_DONE`.
- SDK: `pause`, `resume` e `reviewDecision` seguem o padrão de `BoardCycleActions` e deixam o erro propagar
  cru.
- Mappers normalizam `pausedAt`, `pausedBy`, `infraPending`, `decisionReviews` e `spec.dependsOn`; revisões
  com índice fora de 0 a 19 são descartadas.
- App: chamadas só pelo `apiClient`, textos todos no dicionário, formulário do diálogo com
  `buildChangeDecisionSchema(dictionary)` + `zodResolver` + `HookFormTextarea`, botões bloqueados enquanto a
  mutation roda.
- Sem comentário que cite o fluxo; o único comentário novo em linha explica um `catch` vazio de propósito.
- O corte de MVP da spec está implementado nos quatro itens. Os desvios do handoff (aba "Para revisar" só
  com as não revisadas, Concordo/Mudar em toda decisão, sem "Você concordou") batem com as respostas de
  produto e com o texto da spec.
- Sem motion nova no diff; a `review-animations` não tinha o que revisar.

### Segurança (skill `security-audit`, modo guidance)

Fronteiras olhadas, sem achado confirmado:

- Pessoa com papel `viewer` contra `pause`, `resume` e `decisions`: barrada pelo guard (`trigger`), com
  teste de 403 em `boardCyclesRoutes.test.ts`.
- Agente contra a tela do ciclo (`complete_stage.infraPending`): até 10 textos de até 300 caracteres pelo
  schema, cortados de novo no mapper, e renderizados como nó de texto do React, sem markdown nem HTML.
- Pessoa contra o agente (resposta do "Mudar"): o texto vai ao `get_card.answers` como resposta de pessoa,
  como as respostas a perguntas que já existem; limite de 1.000 caracteres. O disparo continua levando só os
  campos esperados.
- A aplicação no fim do ciclo dispara a etapa em nome de quem revisou por último (`latestReviewer`), com o
  executor dessa pessoa, mesmo que o papel dela mude até o ciclo terminar. É o mesmo modelo do
  `startedBy` do ciclo. Registro, não achado.

## Correções aplicadas

- `apps/api/(shared)/repositories/cycle.repository.ts`: `pauseRefusal` não recebe mais `paused`; ciclo
  `queued` responde `CYCLE_NOT_STARTED` também ao retomar.
- `apps/api/__tests__/boardCyclesRoutes.test.ts`: o mock de `setPaused` segue a regra acima.
- `apps/api/(shared)/lib/orchestrator/cycle.ts`: `reconcileCycle` usa só `holdsCycleLock(cycle)`; import de
  `isCycleDriving` removido.
- `apps/api/(shared)/repositories/run.repository.ts`: `pausedCycleIdOf` saiu de baixo do JSDoc da classe.
- `apps/app/.../boards/(components)/ChangeDecisionDialog.tsx`: "volta agora" ou "quando o ciclo terminar"
  decidido por `holdsCycleLock(cycle)`.
- `apps/app/.../boards/(components)/CycleDecisions.tsx`: JSDoc de `variant`.

## Raio de impacto

- `@repo/kanban-contract`: `CycleStatus` ganhou `paused`. Os consumidores de status (`cycle.mapper`,
  `decide.ts`, `cycle.repository`, `CycleStatusBadge`, `boardSearchItems`, `cardCycleMark`, `cycleRefetch`)
  foram ajustados ou leem o dicionário, que tem `status.paused`. O runner não importa status de ciclo.
  `complete_stage` aceita `infraPending` opcional, então agentes antigos continuam válidos.
- `@repo/sdk`: campos obrigatórios novos em `CycleDTO`, `CycleDecisionDTO`, `CycleDetailDTO`, `CardSpecDTO` e
  no `report` de `CardEventDTO`. Só `apps/api` e `apps/app` consomem; os dois passam no typecheck.
- `board.pausedCycleId` é campo novo no documento do board, gravado e limpo em `setPaused`, `applyAdvance` e
  `stop`, e lido em `promote`.
- A regra do modo board mudou (§2.1) e o `kit/` está idêntico a `.claude/rules/board-mode.md`. Repositórios
  já importados só recebem a regra nova quando reaplicarem o kit.

## Verificar no `/test`

Nada disto foi executado na revisão. Os itens 1 a 11 vêm do handoff e continuam hipóteses.

1. Pausar com etapa rodando. Repro: ciclo de 2 specs com `concurrency: 1`, Pausar durante a Análise.
   Esperado: "Pausando", depois "Pausado por …"; o card vai para a próxima coluna com "Ciclo pausado" e run
   `queued`; a segunda spec não começa; Retomar inicia a etapa. Conferir com `GET /boards/:id/cycles/:cycleId`.
2. Parar um ciclo pausado: pendentes `skipped` e a run segurada parada (`GET` do ciclo e do card).
3. Concordo e Mudar com o executor de teste dentro de ciclo: o diálogo mostra a etapa de volta e as etapas
   refeitas; no fim do ciclo o card volta e a linha do tempo mostra o evento de resposta. Conferir o
   `get_card.answers` da run seguinte, com `questionEventId` apontando para o `report`.
4. Mudar com ciclo encerrado aplica na hora; Mudar com ciclo parado por pessoa mostra "Não aplicada porque o
   ciclo foi parado", e Mudar de novo aplica.
5. Mudança com card em Concluídas ou com run ativa mostra o motivo traduzido.
6. Pendências de infraestrutura: semear `infraPending` num `report` e ver a seção agrupada por spec; sem
   pendência, o estado vazio.
7. Novo ciclo com dependência: rascunho do board com `depends_on` numa spec que não está `done`; escolher e
   ver o aviso; escolher as duas e ver "neste ciclo".
8. Papéis: `viewer` vê o estado de pausa e as revisões sem botões; `POST` de `pause`, `resume` e
   `decisions` com cookie de viewer devolve 403.
9. Layout em tema claro e escuro e a 390 px: cabeçalho com Pausar/Retomar/Parar, linhas de revisão,
   diálogo, seção de pendências, aviso de dependência.
10. Pausar durante uma promoção em curso.
11. Dois cliques seguidos em Pausar ou Retomar: 200 sem segundo efeito.
12. Novo: `POST /resume` num ciclo `queued` responde 409 `CYCLE_NOT_STARTED`.
13. Novo: ciclo com `onFailure: stop` que parou por falha com outra spec ainda rodando. Mudar uma decisão:
    o diálogo deve dizer "Quando o ciclo terminar" e a mudança só aplicar quando essa spec fechar a etapa.
14. Novo: arrastar à mão um card de um ciclo pausado para outra coluna. Ver se a run nova fica segura na
    fila pela pausa (`cycleId` do ciclo) ou começa. Nenhum documento diz qual é o esperado; registrar o que
    acontece.

## Lacunas de teste

- `reconcileCycle` com ciclo pausado e com ciclo `stopped` que ainda tem item `running`: continua aberta.
- 404/409/422 de `decisions` pela rota: fora de escopo. O serviço (`cycleDecisions.test.ts`) e o repositório
  (`cycleDecisions.emulator.test.ts`) cobrem esses caminhos, e a rota só repassa o código; teste de rota a
  mais seria redundante.
- `CycleInfraPending` com mais de uma spec, e aviso `unknown` além do caso de `newCycleClient.test.tsx`:
  continua aberta.
- Novo: `ChangeDecisionDialog` com ciclo que segura o board depois de parado por falha (texto
  `returnLater`). Aberta.
- Novo: rota `resume` com ciclo `queued` respondendo `CYCLE_NOT_STARTED`. Aberta; o mock já segue a regra.

## Decisões em aberto

Nenhuma de produto. A corrida do terceiro achado 🟡 fica como risco conhecido; se alguém for corrigir, a
recomendação é reler o ciclo depois de gravar a revisão e aplicar com `includeStopped` só quando a primeira
leitura já mostrava o ciclo sem a trava.

## Gates

- `pnpm --filter api typecheck`: ok.
- `pnpm --filter app typecheck`: ok.
- `pnpm --filter @repo/kanban-contract typecheck`: ok.
- `pnpm --filter @repo/sdk typecheck`: ok.
- `pnpm check`: 1377 arquivos, nenhum erro.
- `pnpm --filter api test apiErrorCodes`: 2 testes passando.
- A suíte completa não rodou aqui. O número do handoff (`pnpm turbo run lint typecheck test`: api 2086,
  app 1540, kanban-contract 543) é anterior às correções desta revisão; o `/test` remede.

## Plano de commits

Commits novos sobre a branch, sem reescrever histórico.

1. `fix(api): answer not started when resuming a queued cycle`
   - `apps/api/(shared)/repositories/cycle.repository.ts`
   - `apps/api/__tests__/boardCyclesRoutes.test.ts`
2. `refactor(api): tidy cycle lock check and run repository docs`
   - `apps/api/(shared)/lib/orchestrator/cycle.ts`
   - `apps/api/(shared)/repositories/run.repository.ts`
3. `fix(app): say a decision change applies now only when the cycle released the board`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/ChangeDecisionDialog.tsx`
   - `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleDecisions.tsx`
4. `docs(features): cycle-controls review`
   - `docs/features/cycle-controls/review/review.md`
   - `docs/features/cycle-controls/STATE.md`

## Commits realizados

- `5474d192` fix(api): answer not started when resuming a queued cycle
- `048ec216` refactor(api): tidy cycle lock check and run repository docs
- `19c41de3` fix(app): say a decision change applies now only when the cycle released the board
- `docs(features): cycle-controls review`, com este arquivo e o `STATE.md`

Os commits foram enviados para `origin/feat/cycle-controls` no fim da etapa, como pede o modo board.

A corrida entre gravar a revisão de uma decisão e o ciclo terminar ficou como risco conhecido, sem correção:
quem cair nela clica em "Mudar" de novo e a mudança se aplica na hora.
