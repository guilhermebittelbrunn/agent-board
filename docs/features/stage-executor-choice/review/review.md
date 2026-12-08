# Revisão: escolher onde a etapa roda

Escopo: `git diff origin/main...HEAD` na branch `feat/stage-executor-choice` (102 arquivos: `kanban-contract`, `sdk`,
`api`, `app`, `internationalization`, `docs/board`, `specs`), mais o `develop/handoff.md`. Revisão por leitura e
gates estáticos; nada foi executado no navegador nem no emulador.

## Branch

- `feat/stage-executor-choice`, reutilizada. Foi nomeada pelo board (modo board), a partir de `origin/main`, e já
  está em dia com a base.
- Regex do padrão de branch: passou (`branch OK: feat/stage-executor-choice`). Nada foi renomeado nem criado.

## Achados

| Sev. | Onde | Problema | Ação |
|------|------|----------|------|
| 🟡 | `packages/kanban-contract/src/scheduledTask.ts:33-37`, `SCHEDULED_TASK_PROMPT` | A descoberta na nuvem roda com o prompt das etapas de card. No runner, a sessão da descoberta recebe só `mcp__kanban` (e `WebSearch`/`WebFetch` quando `web` está nas fontes), trabalha numa cópia destacada e não tem `git commit`/`git push` (`apps/runner/src/session.ts:57-62`). Na nuvem, quem limita isso é só a instrução do `/spec` ("não grava nada no repositório") e a configuração que a pessoa deu à tarefa agendada; o prompt ainda manda criar a branch (passo 1) e autoriza push nela (passo 4). Com `web` fora das fontes, a pesquisa web também fica a cargo da instrução. Em Automático isso acontece sem a pessoa escolher Nuvem, sempre que não há runner online e há tarefa da etapa `spec`. O plano registrou o limite da web (seção 1.3) e decidiu manter o prompt na versão 1. | Registrado em "Decisões em aberto". Não bloqueia: a tarefa é da própria pessoa e o conteúdo de card não viaja no disparo. |
| 🟢 | `apps/api/(shared)/repositories/run.repository.ts:209-221` | `cyclePlanOf` foi inserido entre o JSDoc da classe `RunRepository` e a classe. O comentário "Every write that changes a card's run…" ficou preso à função errada. | Corrigido: a função subiu e o JSDoc voltou para cima da classe. |
| 🟢 | `apps/api/(shared)/lib/orchestrator/executor-choice.ts:51-53` e `:178-184` | Os JSDoc de `chooseExecutorFor` e `executorsForRuns` ainda diziam que as tarefas agendadas só são lidas quando nenhum runner serve e só para run de card. Agora também são lidas quando a run pede Nuvem, e para run de descoberta. | Corrigido: os dois textos descrevem a regra nova. |
| 🟢 | `apps/app/.../cycles/new/NewCycleClient.tsx:184` | `useFindBoardExecutorOptions(id, { enabled: true })` disparava `GET /executor-options` para `viewer`, que leva 403 e nunca vê o formulário (`board && canTrigger`). | Corrigido: `enabled: canTrigger`, com `canTrigger` calculado antes do hook. |
| 🟢 | `apps/app/.../TriggerStageDialog.tsx:137` | O `Skeleton` de carregamento das opções tinha `aria-label` num `div` sem papel; leitor de tela ignora nome em elemento genérico. | Corrigido: `role="status"`, o mesmo padrão do `spinner.tsx` do design system. |
| 🟢 | `packages/kanban-contract/src/credential.ts:67-86` | `chooseRequestedExecutor` ignora `hasOutdatedRunner`. Run de descoberta com pedido Runner local e só runner antigo online termina `no_runner` em vez de `runner_outdated` (`orchestrator.ts:556-568`). A rota da descoberta usa `hasOnlineRunner` sem olhar `kinds`, como já fazia antes. Na UI o caso não aparece, porque `executorOptionsFor` só oferece Runner local com runner que conhece `discovery`. | Mantido. Só a mensagem de fim muda, e só para quem chama a API direto. |
| 🟢 | `apps/app/.../cycleExecutorState.ts:648-679` | No Novo ciclo, se a pessoa marca Runner local ou Nuvem e depois muda `until` para um corte em que aquela opção some mas o seletor continua visível, o valor marcado fica sem rádio correspondente e vai no envio. A API recusa com 409 se a escolha não servir. | Mantido. Item na lista do `/test`. |
| ✅ | `apps/api/app/(routes)/boards/[id]/executor-options/route.ts` | `requireBoardApi("trigger")` resolve o papel efetivo antes do handler; a resposta só tem estado (`local: ready/busy/null`, `cloud: boolean`) do próprio `ctx.profile.id`. Nenhum token, `fireUrl` ou id de credencial sai. | — |
| ✅ | `credential.ts:67-86`, `executor-choice.ts:186-247`, `orchestrator.ts:556-568` | Escolha explícita não tem fallback: Runner local só volta `local` (ou `fake` no emulador); Nuvem só volta `cloud`. Na promoção, o pedido que sumiu termina `no_runner` (local) ou `no_credential` (nuvem). A API key do board não entra no caminho explícito. | — |
| ✅ | `decide.ts:157-166`, `run.repository.ts:620-635`, `orchestrator.ts:519-544`, `cycle.ts:196-212` | Herança: dentro do ciclo vale o `executorPlan` gravado; fora dele, `retry` e `usage_limit` mantêm o pedido e os demais gatilhos voltam a Automático. A resposta a pergunta herda quando quem responde é quem disparou a run que perguntou, como manda o plano (critério da seção 9). Gatilhos de PR (`pr_comment`, `pr_checks`, `pr_conflict`) tiram o card do ciclo e vão em Automático. | — |
| ✅ | `runner-claim.ts:101-153`, `runner.repository.ts:423-457`, `orchestrator.ts:762-773` | A60: `findUnclaimed` poupa a run cujo dono tem runners capazes online e todos cheios; o `claimNext` empurra `deadlineAt` e `tokenExpiresAt` pelo tempo de espera. Espera acima do `stageTimeoutMinutes` termina `timeout` por `findExpired`, que é o teto previsto no plano. | — |
| ✅ | `cycle.ts:63-126` | O plano do ciclo é calculado e gravado na criação; a checagem de vagas só vale quando alguma etapa do plano não é Nuvem; o 409 novo sai para Nuvem sem etapa em nuvem e para Runner local sem runner online. Bate com o blueprint 10.3. | — |
| ✅ | `translations/packages/shared/utils.ts:176` | `RUN_EXECUTOR_CHOICE_UNAVAILABLE` tem copy em `apiErrors`; `apiErrorCodesTranslated` passa. | — |

Sem achado 🔴.

## Correções aplicadas

- `apps/api/(shared)/repositories/run.repository.ts`: `cyclePlanOf` movido para antes do JSDoc da classe.
- `apps/api/(shared)/lib/orchestrator/executor-choice.ts`: JSDoc de `chooseExecutorFor` e de `executorsForRuns`
  atualizados para a leitura de tarefa com pedido Nuvem e para run de descoberta.
- `apps/app/.../cycles/new/NewCycleClient.tsx`: a busca de opções só roda para quem pode disparar.
- `apps/app/.../(components)/TriggerStageDialog.tsx`: `role="status"` no esqueleto de carregamento.

Nenhuma correção muda comportamento da API.

## Raio de impacto

- `@repo/kanban-contract`: `RequestedExecutor`, `executorChoice.ts`, `choice_unavailable` em `StageExecutorRefusal`,
  `StageDispatch.discoveryId`, `cycleOptionsSchema`/`createDiscoverySchema` com default `"auto"`. Consumidores: API
  (rotas, mappers, orquestrador), app (diálogo, ciclo, descoberta) e runner. O runner só lê `executor` e o job, que
  não mudaram; `StageDispatch` ganhou campo, mas o runner não monta esse tipo.
- `@repo/sdk`: `client.boardExecutorOptions` novo; `requestedExecutor` em `RunDTO`, `CardRunDTO`, `CycleDTO.options`,
  `DiscoveryDTO`, evento `action`; `CycleDTO.executorPlan`. Só o `apps/app` consome.
- Documentos antigos: os mappers de run, ciclo, descoberta e evento leem a ausência do campo como `"auto"`/`[]`/`null`.
- `REFUSAL_END_REASON` virou `Record<Exclude<…, "choice_unavailable">, …>`; o tipo fecha o mapeamento.

## Verificar no `/test`

1. **Nuvem com runner online (o corte da feature).** Com runner online e tarefa agendada da etapa, disparar com Nuvem;
   em `GET /boards/:id/cards/:slug/runs`, a run tem `requestedExecutor: "cloud"` e `executor: "cloud"`. No emulador
   o executor vira `fake`; o disparo real depende de tarefa em produção.
2. **409 com o diálogo aberto.** Abrir o diálogo, derrubar o runner, escolher Runner local e confirmar (fora do
   emulador) ou chamar a API com `requestedExecutor: "cloud"` numa etapa `runners: [local]`. O diálogo fica aberto,
   volta a Automático, as opções são relidas, o toast mostra a copy de `apiErrors` e o card volta à coluna de origem
   (rollback do otimista).
3. **A60.** Runner com `--slots 1` ocupado por mais de 4 minutos e outra run local do mesmo dono promovida: a segunda
   não termina `no_runner`, começa quando a vaga abre, e o `deadlineAt` do job é o da promoção somado ao tempo de
   espera. Com espera maior que `stageTimeoutMinutes`, termina `timeout`.
4. **Herança.** Run com Runner local que falha e é reexecutada sozinha (`retry`) continua com `requestedExecutor:
   "local"`; a transição para a etapa seguinte nasce `"auto"`. Dentro de ciclo em Nuvem, a etapa seguinte segue o
   `executorPlan`.
5. **Ciclo.** Novo ciclo com `board.yml` que tenha etapa `runners: [local]`, escolher Nuvem: a lista mostra a queda
   para Automático com o motivo; o detalhe do ciclo mostra a mesma lista. Trocar `until` depois de marcar uma opção
   e conferir o que vai no envio (achado 🟢 do `cycleExecutorState`).
6. **Descoberta na nuvem.** Criar com Nuvem e conferir o texto do disparo (`cardId` = id da descoberta, `slug: ""`).
   Se houver tarefa real: a sessão chama `get_discovery`, não cria commit e não dá push.
7. **Viewer.** Abrir Novo ciclo como `viewer` e conferir que não sai `GET /executor-options`.
8. **Layout** do seletor no diálogo, no Novo ciclo e na Nova descoberta, em tema claro, escuro e mobile; o esqueleto de
   carregamento é anunciado ao leitor de tela.

## Lacunas de teste

- Transação do `claimNext` com prazo movido contra o emulador (handoff): continua aberta. Hoje só há Firestore falso
  em `runnerClaimTransaction.test.ts`.
- `CycleExecutorPlan` sem teste isolado (handoff): fora de escopo. O componente é exercido por
  `cycleDetailClient.test.tsx` e não tem lógica própria além do mapeamento de copy.
- Nova: `newCycleClient.test.tsx` não cobre que a busca de opções fica desligada para `viewer`. Aberta.
- Nova: rota da descoberta com `requestedExecutor: "local"` e só runner sem `discovery` online. Aberta, de baixo valor
  enquanto o comportamento for o descrito no achado 🟢.

## Decisões em aberto

1. **Descoberta na nuvem com o prompt das etapas de card.** Na nuvem, a descoberta perde as travas que o runner aplica
   (sem git, web só com `web` nas fontes) e passa a depender da instrução do `/spec` e da configuração da tarefa.
   Recomendação: aceitar como está nesta entrega, que é o que o plano decidiu, e abrir item no backlog para um passo
   no prompt que, com `slug` vazio, proíba criar branch, commit e push, junto com a próxima troca de versão do texto
   de disparo.
2. **Decisões de produto herdadas do develop**, ainda sem revisão humana: os nomes "Automático", "Runner local" e
   "Nuvem"; a descoberta só na nuvem; a ausência de executor padrão por board.

## Gates

| Comando | Resultado |
|---|---|
| `pnpm check` | limpo, 1375 arquivos |
| `pnpm turbo run typecheck` em `api`, `app`, `@repo/kanban-contract`, `@repo/sdk`, `@repo/internationalization` | 5/5 sem erro |
| `pnpm --filter api test apiErrorCodes` | 1 arquivo, 2 testes, passou |

A suíte completa não foi rodada aqui; os números do handoff (api 2092, app 1533, contrato 565, sdk 16, i18n 33)
ficam para o `/test` confirmar. As correções mexem em dois arquivos de app e em comentários e ordem de declaração na
API.

## Plano de commits

1. `refactor(api): keep run repository doc on the class and describe cloud reads` —
   `apps/api/(shared)/repositories/run.repository.ts`, `apps/api/(shared)/lib/orchestrator/executor-choice.ts`
2. `fix(app): skip executor options for viewers and announce the loading state` —
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(pages)/[id]/cycles/new/NewCycleClient.tsx`,
   `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/TriggerStageDialog.tsx`
3. `docs(features): stage-executor-choice review` — `docs/features/stage-executor-choice/review/review.md`,
   `docs/features/stage-executor-choice/STATE.md`

## Commits realizados

- `4b6643e` refactor(api): keep run repository doc on the class and describe cloud reads
- `26f0908` fix(app): skip executor options for viewers and announce the loading state
- `docs(features): stage-executor-choice review`, com este arquivo e o `STATE.md`

Os três foram enviados para `origin/feat/stage-executor-choice` no fim da etapa, pelo disparo do board.
