---
id: stage-executor-choice
title: Escolher onde a etapa roda no disparo, no ciclo e na descoberta
status: in-progress
value: médio
effort: G
audience: time
phase: 2
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: [cloud-routines-runner, runner-parallel-slots]
contends_on: ["apps/api/(shared)/lib/orchestrator/executor-choice.ts", "apps/api/(shared)/mappers/run.mapper.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/TriggerStageDialog.tsx"]
feature: stage-executor-choice
updated: 2026-12-05
---

# Escolher onde a etapa roda no disparo, no ciclo e na descoberta

> **Resumo**
> - **O quê:** no diálogo de disparo, no Novo ciclo e na Nova descoberta, quem dispara escolhe se o trabalho roda pelo critério automático de hoje, num runner local ou na nuvem, entre as opções que as etapas aceitam e que a pessoa tem naquele momento. No ciclo, a escolha vale para o ciclo inteiro.
> - **Por quê:** com um runner online, o board nunca manda etapa para a nuvem, e a descoberta não roda na nuvem nem sem runner. Para usar a tarefa agendada, hoje é preciso desligar os runners ou mudar o `board.yml` por PR.
> - **Status:** `in-progress` · valor médio · esforço G · time. Plano em [`docs/features/stage-executor-choice/`](../../docs/features/stage-executor-choice/analyze/plan.md), com a tarefa direta do [A60](../reference/AUDIT.md#achados-e-pendências) como primeira fatia. O `/analyze` confirmou que a tarefa agendada da etapa `spec` já cadastrada serve a descoberta sem prompt novo.
> - **Próximo passo:** `/develop`.

## Problema

O board escolhe o executor sozinho: runner local se a pessoa tiver um online, nuvem só quando nenhum runner serve a etapa.
Quem mantém runners ligados nunca chega à nuvem, mesmo com a tarefa agendada cadastrada. O dono tem três runners quase
sempre online e a nuvem configurada em produção desde 2026-12-04. Para mandar uma única etapa para a nuvem, ele precisa
parar os três runners, e aí as etapas dos outros cards também vão para a nuvem ou terminam sem runner. A outra saída é
editar `stages[].runners` no `.kanban/board.yml`, o que vale para todos os cards e exige PR na `main`.

O mesmo vale para o ciclo, que dispara todas as etapas com o executor de quem o iniciou: um ciclo da noite inteiro vai
para os runners enquanto houver um online. A descoberta é pior: mesmo sem runner online e com a tarefa agendada da etapa
`spec` cadastrada, ela é recusada, porque o caminho da nuvem só existe para card.

A spec fica na fase 2 porque estende a `cloud-routines-runner`: sem a escolha no disparo, a entrega "etapas na nuvem"
dessa fase só funciona para quem não tem runner online, e provar o G3 exige desligar os runners.

## O que já existe no repo

- `packages/kanban-contract/src/credential.ts:70-97`: `chooseStageExecutor` escolhe o runner local quando a etapa aceita
  `local` e há runner online; depois o executor de teste, no emulador; depois a nuvem, quando a etapa aceita `cloud` e a
  pessoa tem tarefa agendada para ela. Sem nenhum, recusa com `stage_not_served`, `runner_outdated` ou `no_executor`
  (`:56-59`). A regra não recebe preferência.
- `apps/api/(shared)/lib/orchestrator/executor-mode.ts:18-31`: `chooseStageExecutorMode` aplica essa regra com
  `isEmulated()`.
- `apps/api/(shared)/lib/orchestrator/executor-choice.ts`: `chooseExecutorFor` (`:43-60`) confere o executor no disparo;
  `resolveExecutorFor` (`:67-82`) decide se as views mostram os botões de rodar; `executorsForRuns` (`:92-149`) escolhe o
  executor de cada run da fila na promoção e só lê as tarefas agendadas de quem não tem runner capaz (`:109-118`).
  `cloudStagesOf` (`:24-37`) não lê nada com a nuvem desligada.
- `apps/api/(shared)/lib/orchestrator/cloud-config.ts:10-16`: `cloudSettings()` liga a nuvem só com a chave das
  credenciais e `API_PUBLIC_URL`. A rota `apps/api/app/(routes)/boards/[id]/credentials/route.ts:15` devolve
  `cloudCredentialsEnabled` olhando só a chave.
- `apps/api/(shared)/mappers/run.mapper.ts:47` e `:105`: a run nasce `queued` com `executor: null`. O executor só é
  gravado na promoção, pelo `pumpBoard` (`orchestrator.ts:521`, que chama `executorsForRuns` em `:530`). A run não guarda
  o que a pessoa pediu.
- `apps/api/app/(routes)/boards/[id]/cards/[slug]/runs/route.ts:26-53`: o disparo passa pelo guard
  `requireBoardApi("trigger")` (`canTriggerStages`, `operator` ou acima, `packages/kanban-contract/src/roles.ts:47-49`),
  confere o executor antes de enfileirar e recusa com `RUN_NO_CREDENTIAL_FOR_STAGE` (409) ou `RUN_EXECUTOR_UNAVAILABLE`
  (503). O corpo aceita só `stageKey` (`apps/api/(shared)/validation/run.schema.ts:20-22`; `TriggerStageRequest` em
  `packages/sdk/src/types/board/run.ts:44`).
- Onde nasce a run seguinte: retentativa, espera do limite de uso, próxima etapa e retrabalho saem de `finishOnCard`, que
  copia `run.triggeredBy` (`apps/api/(shared)/repositories/run.repository.ts:606-618`). `nextRunAfter` separa
  `transition` de `retry` (`apps/api/(shared)/lib/orchestrator/decide.ts:593-604`), e o retrabalho é uma `transition`
  para a etapa do `onRework` (`packages/kanban-contract/src/cardState.ts:88-100`). A resposta a uma pergunta dispara a
  etapa de novo com a credencial de quem respondeu (`orchestrator.ts:464-497`). O ciclo dispara só a primeira etapa
  (`apps/api/(shared)/lib/orchestrator/cycle.ts:176-184`); as seguintes são transições.
- `apps/api/(shared)/lib/runner/runner-claim.ts:76-99`: o runner só pega run com `executor === "local"` do próprio dono.
  `findUnclaimed` (`:102-112`) encerra com `no_runner` a run local que ninguém pegou em `RUNNER_CLAIM_GRACE_MS`, 4 minutos
  (`packages/kanban-contract/src/runner.ts:11` e `:26`). `isRunnerAvailable` (`:21-29`) olha online e saúde, não as vagas.
- `apps/api/(shared)/repositories/runner.repository.ts:379`: com as vagas cheias, o claim não entrega run. `pickPromotions`
  (`decide.ts:759`) conta o WIP da coluna, não as vagas dos runners.
- `packages/kanban-contract/src/cardEvent.ts:17-40`: a ação de uma pessoa no card (`trigger`, `rerun`, `approve_stage`)
  é gravada sem detalhe, por `recordCardAction` na rota de disparo (`runs/route.ts:64-67`).
- `boards/(components)/TriggerStageDialog.tsx`, em `apps/app/app/[locale]/(authenticated)/(common)/(pages)/`, recebe
  `board.executor`, um valor só para o board inteiro (`:32`), e mostra "Roda no seu runner local." quando ele é `local`
  (`:221-230`). `apps/app/shared/lib/runnerAvailability.ts:4-27` já sabe quando todos os runners online da pessoa estão
  com as vagas cheias (`busy`).
- Ciclo: `checkCycle` (`apps/api/(shared)/lib/orchestrator/cycle.ts:59-105`) confere o executor só da primeira etapa
  (`:79-96`) e, com duas specs ao mesmo tempo, exige duas vagas de runner online, menos no emulador (`:98-104`). As
  opções do ciclo são `until`, `concurrency` e `onFailure` (`packages/kanban-contract/src/cycle.ts:43-60`). Todas as runs
  usam a credencial de quem iniciou (`startedBy`, `cycle.ts:231`). A run seguinte de um card no ciclo herda o
  `cycleId` (`run.repository.ts:600-616`), e o card que para numa pergunta sai do ciclo (`waiting_input`,
  `packages/kanban-contract/src/cycle.ts:120-133` e `:164-168`). A resposta dispara a etapa de novo sem `cycleId`
  (`orchestrator.ts:495`).
- Descoberta: a rota `apps/api/app/(routes)/boards/[id]/discoveries/route.ts:25` confere o executor de
  `specAuthoring.runners` sem dizer a etapa (`:44-48`), então a tarefa agendada nunca conta. `executorsForRuns` só lê
  tarefa agendada para run de card (`executor-choice.ts:109-118` e `:134-137`). A run da descoberta nasce com `cardId` e
  `slug` vazios, na etapa `spec` (`apps/api/(shared)/lib/discovery/discovery-start.ts:37-50`), e o prompt da tarefa
  agendada foi escrito para card: troca para a branch do card e passa `<slug> --board <cardId>`
  (`packages/kanban-contract/src/scheduledTask.ts:47-52`). O lado do agente já funciona por HTTP: a rota das
  ferramentas serve `get_discovery` à run da descoberta (`apps/api/__tests__/agentToolsRoutes.test.ts:1075`). O formulário
  é o `NewDiscoveryForm.tsx`, em `boards/(components)/`, e o pedido é o `createDiscoverySchema`
  (`packages/kanban-contract/src/discovery.ts:69`).
- **Lacuna:** nenhuma forma de pedir um executor num disparo, num ciclo ou numa descoberta; a run não guarda o pedido, a
  fila decide de novo na promoção, e a descoberta não tem caminho para a nuvem.

## Referências

- [Automate work with scheduled tasks](https://code.claude.com/docs/en/routines), coletado em 2026-12-04: a tarefa
  agendada consome a assinatura do mesmo jeito que uma sessão interativa; o disparo por API tem limite de 30 por hora por
  tarefa e 100 por hora por conta, sem excedente; uma execução pode deixar de começar quando a conta está no limite de
  tarefas simultâneas, e a página não diz qual é esse limite.
- [`docs/board/DECISIONS.md`](../../docs/board/DECISIONS.md) deixa em aberto "Runner padrão de cada board: local ou
  nuvem?". Esta spec mantém o padrão (local primeiro) e entrega a exceção a quem dispara. O mesmo arquivo registra que a
  validação visual pesada fica no runner local.
- [`docs/board/ACCESS.md`](../../docs/board/ACCESS.md), seção "Com que credencial a execução roda": a escolha só alterna
  entre credenciais de quem disparou, então a regra de uso próprio da assinatura não muda.
- [`cloud-routines-runner`](../../docs/features/cloud-routines-runner/spec.md), entregue na PR #29, e
  [`runner-parallel-slots`](../../docs/features/runner-parallel-slots/spec.md), entregue na PR #49.

## Proposta — corte de MVP

### Disparo avulso

- [ ] O diálogo de disparo (arrasto, "Rodar de novo" e "Aprovar e seguir") oferece "Automático", "Runner local" e
      "Nuvem", com Automático marcado, inclusive em "Rodar de novo". Aparecem só as opções que a etapa aceita em
      `stages[].runners` e que a pessoa tem naquele momento: Runner local com pelo menos um runner dela online e pronto;
      Nuvem com tarefa agendada dela para a etapa e a nuvem ligada no ambiente. Quando só um executor é possível, ele e
      Automático dão no mesmo, então o seletor some e fica a frase de hoje. Com todos os runners da pessoa ocupados,
      Runner local avisa que a etapa espera vaga.
- [ ] A API confere a escolha com o mesmo guard e o mesmo papel do disparo de hoje. Quando o executor pedido não serve
      àquela pessoa naquela etapa, recusa com o código novo `RUN_EXECUTOR_CHOICE_UNAVAILABLE` (409), o mesmo para Runner
      local e Nuvem. O diálogo relê as opções e continua aberto com o que sobrou. Em Automático, as recusas continuam
      `RUN_NO_CREDENTIAL_FOR_STAGE` e `RUN_EXECUTOR_UNAVAILABLE`.
- [ ] A run guarda a escolha separada do executor que de fato rodou, e a fila respeita a escolha na promoção: Runner local
      nunca cai para a nuvem, e Nuvem nunca vai para um runner. Se o executor pedido sumir antes da promoção ou do claim,
      a run termina como hoje (`no_runner` ou `no_credential`), com o motivo no card.
- [ ] A escolha passa adiante conforme a tabela "Herança da escolha", abaixo.
- [ ] A linha do tempo do card mostra a escolha explícita no evento do disparo (algo como "disparou Revisando na nuvem"),
      e a aba de execuções mostra onde cada run rodou.

### Ciclo

- [ ] O Novo ciclo ganha o mesmo seletor, com Automático marcado. A escolha vale para o ciclo inteiro e fica gravada
      nele. Runner local aparece com um runner de quem inicia online e pronto; Nuvem, com pelo menos uma etapa do ciclo
      que aceite `cloud` e tenha tarefa agendada dessa pessoa.
- [ ] Antes de confirmar, o Novo ciclo mostra onde cada etapa vai rodar. Uma etapa cujo `stages[].runners` não aceita o
      executor escolhido, ou para a qual a pessoa não tem tarefa agendada quando a escolha é Nuvem, roda em Automático,
      e a lista diz por quê. A API calcula esse plano ao criar o ciclo e o grava no ciclo; o ciclo que espera na fila
      usa o plano gravado.
- [ ] Dentro do ciclo, a escolha passa para as transições de todas as etapas de todos os cards, inclusive o retrabalho,
      ao contrário do disparo avulso.
- [ ] Com duas specs ao mesmo tempo, o ciclo só exige duas vagas de runner online quando alguma etapa do plano vai para
      um runner.
- [ ] Se o executor escolhido some no meio do ciclo (runners desligados, tarefa removida), a run daquela etapa termina
      com o motivo de hoje (`no_runner` ou `dispatch_failed`), a retentativa continua no mesmo executor, e esgotadas as
      tentativas o item conta como falho: o `onFailure` do ciclo decide se o ciclo pula a spec ou para.
- [ ] A tela do ciclo mostra a escolha e o plano por etapa.

### Descoberta

- [ ] A Nova descoberta ganha o mesmo seletor, com as opções que `specAuthoring.runners` aceita e que a pessoa tem:
      Runner local com um runner online que conheça o tipo de run da descoberta; Nuvem com a tarefa agendada da etapa
      `spec` e a nuvem ligada.
- [ ] A descoberta passa a rodar na nuvem. A tarefa da etapa `spec` já cadastrada (a mesma de Rascunhos) deve servir sem
      o dono reescrever o prompt. Se o `/analyze` provar que não dá, o guia de Minhas credenciais passa a mostrar o
      prompt novo e esta spec registra a troca.
- [ ] A API confere a escolha como no disparo avulso, recusa com `RUN_EXECUTOR_CHOICE_UNAVAILABLE` e grava a escolha na
      descoberta e na run. A retentativa da descoberta herda a escolha.

### Decisões de 2026-12-04

Respostas do dono na triagem, já aplicadas no corte acima e na tabela abaixo:

- As opções se chamam "Automático", "Runner local" e "Nuvem". "Runner local" é o nome que o diálogo e Minhas
  credenciais já usam, e um runner pode estar numa máquina que não é notebook.
- Um código de recusa só, `RUN_EXECUTOR_CHOICE_UNAVAILABLE`, para qualquer executor pedido que não serve. O diálogo relê
  as opções depois da recusa, então um texto genérico basta.
- "Rodar de novo" abre sempre em Automático, sem trazer a escolha da run anterior.
- A run local que termina `no_runner` com os runners ocupados virou tarefa direta, registrada no
  [A60](../reference/AUDIT.md#achados-e-pendências). Ela vem antes deste corte ou junto dele, porque o aviso de "espera
  vaga" do diálogo depende dela.

Depois da triagem, o dono pediu o mesmo seletor no ciclo e na descoberta. As regras abaixo saíram da escada
recomendação da spec → padrão do repositório → menor impacto, e cada uma diz qual degrau decidiu:

- Etapa do ciclo que não aceita o executor escolhido, como um Testando com `runners: [local]` num ciclo em Nuvem: roda
  em Automático só naquela etapa, e o Novo ciclo avisa antes de confirmar. Recusar o ciclo inteiro tornaria Nuvem inútil
  justamente nos boards que seguem a recomendação desta spec de deixar o Testando só no runner. A regra é a mesma do
  diálogo avulso, que só oferece o que a etapa aceita (recomendação da spec). A falta de tarefa agendada numa etapa que
  aceita a nuvem segue a mesma regra, porque também se sabe no início e aparece no plano. Assim, cadastrar tarefa só para
  as etapas pesadas é um jeito legítimo de dizer quais vão para a nuvem.
- O plano é fixado ao criar o ciclo. Calcular de novo a cada etapa faria uma tarefa apagada no meio virar Automático em
  silêncio, o que contraria a regra do disparo avulso de nunca trocar de executor sozinho (recomendação da spec).
- Executor que some no meio do ciclo: a run falha com o motivo de hoje, a retentativa fica no mesmo executor e o
  `onFailure` do ciclo decide o resto. É a regra do disparo avulso aplicada a cada etapa (recomendação da spec), e um
  ciclo da noite não passa a gastar num lugar que ninguém escolheu.
- Card que sai do ciclo por pergunta: se quem responde é quem iniciou o ciclo, a etapa respondida roda de novo no
  executor que o plano dava a ela. Daí em diante o card está fora do ciclo e segue o disparo avulso, então a etapa
  seguinte volta para Automático. Resposta de outra pessoa roda em Automático. É a tabela de herança do disparo avulso
  (recomendação da spec).
- Duas specs ao mesmo tempo com o plano todo na nuvem não exigem vagas de runner, porque as vagas só limitam o que roda
  num runner (padrão do repositório: a checagem já pula o executor de teste do emulador).
- Descoberta em Automático passa a seguir a regra das etapas de card: runner local primeiro, nuvem quando há tarefa da
  etapa `spec`. Hoje quem não tem runner online é recusado mesmo com a tarefa cadastrada (padrão do repositório).

### Herança da escolha

No disparo avulso, a escolha vale para a etapa disparada e para o que continua essa mesma etapa com a mesma pessoa. O
que o board dispara sozinho em outra etapa volta para Automático. No ciclo, a escolha é do ciclo e vale para todas as
etapas enquanto o card estiver nele.

| Situação | Gatilho da run | Escolha | Por quê |
|----------|----------------|---------|---------|
| Retentativa depois de falha | `retry` | herda | Mesma etapa e mesma pessoa. A espera entre tentativas existe para o runner voltar (`packages/kanban-contract/src/run.ts:128-138`). |
| Espera do limite de uso | `usage_limit` | herda | Mesma etapa. A tarefa agendada consome a mesma assinatura, então trocar de executor não contorna o limite. |
| "Rodar agora" numa run em espera | a mesma run | herda | Não cria run nova. |
| Resposta a pergunta, dada por quem escolheu | `answer` | herda | Continuação da mesma etapa. |
| Resposta dada por outra pessoa | `answer` | Automático | A run passa a usar a credencial de quem respondeu, que pode não ter o executor escolhido. |
| "Rodar de novo" | `rerun` | nova escolha | Passa pelo diálogo, com Automático marcado. |
| Etapa seguinte, depois de sucesso | `transition` | Automático | A escolha foi para uma etapa; a seguinte pode precisar de outra máquina, como o Testando com browser. |
| Retrabalho (`needs_rework`) | `transition` | Automático | Outra etapa. |
| Comentário, conflito ou checks da PR | `pr_comment`, `pr_conflict`, `pr_checks` | Automático | Disparo do board, não da pessoa. |
| Primeira etapa de um card no ciclo | `cycle` | escolha do ciclo | Segue o plano do ciclo para aquela etapa. |
| Etapa seguinte e retrabalho dentro do ciclo | `transition` | escolha do ciclo | O ciclo foi disparado para levar os cards inteiros; a escolha é dele, não de uma etapa. |
| Retentativa dentro do ciclo | `retry` | escolha do ciclo | Mesma etapa, mesmo plano. |
| Resposta a pergunta de um card que saiu do ciclo, dada por quem iniciou o ciclo | `answer` | a da etapa no plano | Continuação da mesma etapa; o que vem depois já está fora do ciclo e volta para Automático. |
| Resposta a pergunta de um card que saiu do ciclo, dada por outra pessoa | `answer` | Automático | Credencial de outra pessoa. |
| Retentativa da descoberta | `retry` | herda | Mesma run, mesma pessoa. |

### Queda para a nuvem quando os runners estão cheios

Em Automático, a run iria para a nuvem quando todos os runners da pessoa estivessem com as vagas cheias e a espera
passasse de N minutos. A ideia fica fora do corte:

- Custo: segundo a documentação coletada em 2026-12-04, a tarefa agendada consome a mesma assinatura que o runner local.
  A queda não troca de cota; ela põe mais sessões ao mesmo tempo na mesma assinatura e faz a pessoa chegar antes ao
  limite de uso. A nuvem ainda tem limites próprios: 30 disparos por hora por tarefa e um teto de tarefas simultâneas
  que a documentação não quantifica.
- Previsibilidade: a mesma etapa passaria a rodar em lugares diferentes conforme a carga. A nuvem não tem emulador nem
  browser garantidos, e um Testando que cai lá pode terminar `failed`, porque o modo board manda não fingir validação
  visual.
- Estimar a espera: o board não agrega a duração das etapas (`flow-metrics` está adiada), e o claim não sabe quando uma
  vaga vai abrir. A única medida confiável é a espera observada, a run promovida que passou X minutos sem claim.
- Onde o N viveria: no `board.yml` ou na configuração do board, ele decidiria como a assinatura de cada membro é gasta.
  Como a conta é de quem disparou, o lugar é uma opção pessoal em Minhas credenciais, desligada por padrão.

**Recomendação:** spec própria na fase 3, aberta se a medição do G4 mostrar etapas esperando vaga, com opção pessoal e
gatilho pela espera observada. Antes dela vem a tarefa direta do A60: sem ela, a run nem chega a esperar, porque termina
`no_runner` e volta como retentativa.

### Fora do corte

- A queda automática para a nuvem, acima.
- Nova spec (Rascunhos) e "Aceitar" numa proposta de descoberta, que também escreve a spec num rascunho: continuam em
  Automático, sem seletor.
- Os botões da PR, como "Resolver conflitos", e os disparos automáticos da PR (comentário, conflito e checks): continuam
  em Automático, sem seletor.
- Escolher à mão um executor diferente para cada etapa do ciclo. O plano só troca uma etapa para Automático quando a
  escolha não serve nela.
- Mudar a escolha de um ciclo em andamento ou na fila.
- Ciclo iniciado pela agenda da `cycle-schedule`: começa em Automático até aquela spec decidir de onde vem a escolha.
- Escolher um runner específico entre os da pessoa: o primeiro com vaga livre pega a run, como hoje.
- Preferência gravada no card ou na pessoa para os próximos disparos.
- Fazer a run local esperar vaga além dos 4 minutos do claim. O ajuste vale também para Automático e é a tarefa direta
  do A60, feita antes deste corte ou junto dele.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Tipo da escolha de executor (automático, runner local, nuvem). A regra de escolha passa a receber a escolha: quando explícita, aceita só aquele executor ou recusa com um motivo novo. Regra das opções que uma etapa oferece a uma pessoa, usada pelo diálogo, pelo Novo ciclo, pela Nova descoberta e pela API. Lista dos gatilhos que herdam a escolha. Detalhe opcional da escolha no evento de ação do card. Ciclo: a escolha nas opções do pedido de criação, o plano por etapa no estado do ciclo e a regra que monta o plano a partir da escolha, de `stages[].runners` e das tarefas da pessoa. Descoberta: a escolha no pedido de criação e no estado da descoberta. O payload do disparo da tarefa agendada para uma descoberta. |
| `packages/sdk` | Campo opcional da escolha no pedido de disparo, no de criação do ciclo e no de criação da descoberta; a escolha no DTO da run e da execução do card; a escolha e o plano no DTO do ciclo; a escolha no DTO da descoberta; as opções de cada etapa para o diálogo e os formulários. |
| `apps/api` | Validação do campo na rota de disparo e recusa com o código novo; escolha gravada na run; promoção da fila respeitando a escolha, lendo as tarefas agendadas de quem escolheu Nuvem mesmo com runner online; herança onde a run seguinte nasce e na resposta a pergunta; evento na linha do tempo; as opções de cada etapa para a pessoa. Ciclo: a checagem de criação monta e grava o plano e só conta vagas quando o plano usa runner; as runs do ciclo seguem o plano na promoção. Descoberta: a rota de criação confere a escolha e conta a tarefa da etapa `spec`; a fila lê tarefa agendada também para a run da descoberta; o disparo para a nuvem leva o id da descoberta. |
| `apps/app` | Seletor no `TriggerStageDialog` com o `RadioGroupInput` do design system, aviso de runners ocupados, tratamento da recusa, onde rodou na aba de execuções. O mesmo seletor no `NewCycleClient` com a lista de onde cada etapa roda, e no `NewDiscoveryForm`; a escolha na tela do ciclo e no detalhe da descoberta. |
| `packages/internationalization` | Rótulos e descrições das opções, aviso de runners ocupados, texto do evento, motivos de uma etapa do ciclo cair para Automático, `apiErrors.RUN_EXECUTOR_CHOICE_UNAVAILABLE`. |
| Infra/env | Nenhuma. Nenhum campo novo no `board.yml`. |

## Riscos e trade-offs

- A escolha pode deixar de valer entre abrir o diálogo e confirmar, se o runner desligar ou a tarefa for apagada. A API
  confere de novo e recusa com o código novo, e o diálogo relê as opções. A run que espera vaga na coluna (WIP) e perde o
  executor antes da promoção termina com o motivo de hoje; ela não troca de executor sozinha.
- `executorsForRuns` decide de novo na promoção, com a disponibilidade do momento. Ele precisa respeitar a escolha gravada.
  Hoje só lê as tarefas agendadas de quem não tem runner capaz (`executor-choice.ts:109-118`); com Nuvem explícita, a
  leitura acontece mesmo com runner online. É uma leitura de credenciais a mais por pessoa com run Nuvem na fila, a pesar
  na conta da `firestore-read-budget`. As opções do diálogo devem ser lidas quando ele abre, não a cada atualização do
  board.
- O diálogo e a API podem discordar sobre o que está disponível: `cloudCredentialsEnabled` não olha `API_PUBLIC_URL`, que
  `cloudSettings()` exige, e o app conta como online um runner sem login do Claude (achado A53 do `AUDIT.md`). Por isso a
  regra das opções fica no contrato e a API calcula as opções.
- Pedido e execução no card: a run guarda os dois. As telas mostram onde a etapa rodou, e a escolha fica no evento do
  disparo. Com escolha explícita, os dois só divergem no emulador, onde o executor de teste continua servindo qualquer
  escolha quando falta o executor real, para o E2E não depender de runner nem de nuvem.
- Runners ocupados: o card promete que a etapa espera ("seus runners estão ocupados, e {column} começa quando um deles
  terminar", `packages/internationalization/translations/apps/app/pages/common/boards.ts:838`). Pela leitura do código,
  `findUnclaimed` encerra a run com `no_runner` depois de 4 minutos sem claim, e as duas retentativas padrão
  (`DEFAULT_MAX_STAGE_RETRIES`, `packages/kanban-contract/src/boardConfig.ts:9`) começam 30 s e 2 min depois
  (`run.ts:119-126`). Ninguém mediu isso. Com Runner local escolhido e os runners cheios por uns 15 minutos, a etapa
  termina `failed`, como já acontece em Automático. A correção é a tarefa direta do A60.
- Nuvem no Testando: a sessão na nuvem não tem browser garantido, e o modo board manda encerrar `failed` quando não
  consegue validar a tela. Quem não quer a opção nessa etapa declara `runners: [local]` no `board.yml`: o diálogo deixa
  de oferecê-la, e o ciclo roda essa etapa em Automático.
- Limites da nuvem: 30 disparos por hora por tarefa e 100 por conta. O 429 já aparece no card como `cloud_rate_limited`.
  Um ciclo inteiro na nuvem com duas specs põe duas sessões ao mesmo tempo na conta, e a documentação não diz quantas
  tarefas simultâneas ela aceita. Uma execução que não começa por isso só aparece quando o prazo da etapa vence.
- O plano do ciclo envelhece: uma tarefa cadastrada depois do início não entra, e a etapa planejada como Automático
  continua assim. É o preço de não trocar de executor no meio do ciclo.
- Prompt da tarefa na descoberta: o prompt de hoje troca para a branch do card e passa `<slug> --board <cardId>`, e a
  descoberta não tem nenhum dos três. Se o disparo não conseguir servir o prompt atual, quem já cadastrou a tarefa da
  etapa `spec` precisa atualizá-la no claude.ai, e o board não tem como saber se ela foi atualizada. Uma tarefa com o
  prompt velho falharia na primeira descoberta.
- Contenção: `TriggerStageDialog.tsx` está no `contends_on` da `melhorar-os-elementos-visuais-no`, e `run.mapper.ts` no da
  `run-session-log`, as duas em andamento. A fatia 2 da `cycle-runs` mexe no estado do ciclo (pausa) e na tela dele, os
  mesmos lugares do plano por etapa; as duas precisam ir em sequência.
- Custo recorrente: nenhum serviço novo. A etapa na nuvem consome a mesma assinatura que consumiria no runner
  (documentação coletada em 2026-12-04).

## Sinais de pronto

- Com três runners online e a tarefa agendada de Revisando cadastrada, escolher Nuvem dispara a etapa na nuvem: a run
  fica com executor `cloud` e a URL da sessão, e nenhum runner a pega.
- Em Automático, com runner online, a etapa continua indo para o runner.
- Com Runner local escolhido e os runners desligados antes do claim, a run termina `no_runner`, a retentativa continua em
  Runner local e nada vai para a nuvem.
- A retentativa de uma etapa disparada na nuvem roda na nuvem; quando o card passa para a coluna seguinte, a próxima
  etapa vai para o runner.
- Um pedido direto à API com um executor que a etapa não aceita recebe 409 `RUN_EXECUTOR_CHOICE_UNAVAILABLE`; um `viewer`
  recebe a recusa de papel de hoje.
- A linha do tempo mostra a escolha no evento do disparo.
- Com todos os runners ocupados, Runner local mostra o aviso de vaga, e a etapa começa quando uma vaga abre, sem terminar
  `no_runner` (depende do A60).
- Ciclo em Nuvem num board com Testando em `runners: [local]`: o Novo ciclo mostra o Testando em Automático, as etapas
  de Análise a Revisando rodam na nuvem e o Testando roda no runner.
- Ciclo em Nuvem com duas specs, nenhuma etapa do plano em runner e nenhum runner online começa sem
  `CYCLE_RUNNERS_UNAVAILABLE`.
- Ciclo em Runner local com os runners desligados no meio: a etapa termina `no_runner`, a retentativa fica no runner, o
  item falha e o `onFailure` decide. Nada vai para a nuvem.
- Card do ciclo que pergunta, respondido por quem iniciou o ciclo: a etapa roda de novo no executor do plano, e a etapa
  seguinte vai em Automático.
- Descoberta em Nuvem, com runners online, dispara a tarefa da etapa `spec` já cadastrada, e as propostas chegam ao
  board.
- Descoberta em Automático, sem runner online e com a tarefa da etapa `spec`, roda na nuvem em vez de ser recusada.

## Perguntas em aberto

Nenhuma. As quatro perguntas da triagem foram respondidas pelo dono em 2026-12-04. As regras do ciclo e da descoberta
saíram da escada de decisão e estão em "Decisões de 2026-12-04", para o dono conferir antes de aprovar.
