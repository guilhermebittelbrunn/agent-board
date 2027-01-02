---
id: branch-por-ciclo-e-ciclos
title: Branch por ciclo e ciclos simultâneos
status: proposed
value: alto
effort: G
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, packages/internationalization, apps/api, apps/app, apps/runner, kit, .github/workflows]
depends_on: []
contends_on: [packages/kanban-contract/src/cycle.ts, packages/kanban-contract/src/runner.ts, "apps/api/(shared)/lib/orchestrator/cycle.ts", "apps/api/(shared)/repositories/cycle.repository.ts", "apps/api/(shared)/repositories/run.repository.ts", "apps/api/(shared)/lib/pull-request/pull-request-webhook.ts", "apps/api/(shared)/lib/pull-request/delivery-revert.ts", apps/runner/src/run-job.ts, .github/workflows/ci.yml]
feature: null
updated: 2027-01-01
---

# Branch por ciclo e ciclos simultâneos

> **Resumo**
> - **O quê:** cada ciclo ganha uma branch própria, onde as tarefas são integradas uma a uma, e abre uma PR única para a `main`. Até três ciclos rodam ao mesmo tempo no board, e dá para retirar ou reverter uma tarefa sem desfazer o resto.
> - **Por quê:** hoje cada tarefa abre a própria PR para a `main`, cada merge obriga as outras a rodar o CI de novo, e uma tarefa não enxerga o código da anterior.
> - **Status:** `proposed` · valor alto · esforço G · time
> - **Próximo passo:** aprovação da spec; depois, `/analyze branch-por-ciclo-e-ciclos`

## Problema

Um ciclo com cinco tarefas termina com cinco PRs para a `main`. A `main` exige PR atualizada com a base e CI verde,
então o primeiro merge desatualiza as outras quatro, que voltam a trazer a base e a rodar o CI. O custo se repete a
cada merge.

Toda branch nasce da `main`. Uma tarefa não enxerga o que a anterior do mesmo ciclo fez, e duas specs dependentes não
cabem no mesmo ciclo: a segunda só fica pronta depois do merge da primeira.

O board também roda um ciclo por vez. O segundo espera na fila até o primeiro terminar, mesmo com vaga de runner livre
e tarefas sem relação entre si.

## O que já existe no repo

Ciclo:

- `apps/api/(shared)/repositories/cycle.repository.ts:97`: `runningCycleId`, no documento do board, é a trava que
  garante um ciclo por vez e um único início por tarefa. `createOnBoard` (`:155`) põe o segundo ciclo em `queued`.
- `apps/api/(shared)/repositories/run.repository.ts:318` e `apps/api/(shared)/lib/orchestrator/decide.ts:1147`:
  `pausedCycleId` guarda um ciclo pausado só, e a promoção da fila segura apenas as execuções dele.
- `packages/kanban-contract/src/cycle.ts:43`: concorrência de 1 ou 2 tarefas. `pickCycleStarts` já impede que duas
  tarefas com `contends_on` em comum rodem juntas, mas só dentro do mesmo ciclo.
- `packages/kanban-contract/src/cycle.ts`, `cycleDependencyWarnings`: Novo ciclo avisa sobre dependência não entregue,
  sem ordenar nem esperar.
- `apps/api/(shared)/lib/orchestrator/cycle.ts`, `isCycleCandidate`: só entra no ciclo card `ready`, e um card com
  dependência pendente nunca está `ready` (`packages/kanban-contract/src/backlogApproval.ts`, `backlogBlockers`).

PR e revert:

- `apps/api/(shared)/lib/pull-request/pull-request-open.ts:273`: toda PR de card vai para `board.config.baseBranch`.
- `apps/api/(shared)/lib/pull-request/pull-request-conflict.ts` e `pull-request-checks.ts`: conflito e CI vermelho
  disparam o agente a partir de um card.
- `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:355`: o evento do GitHub acha o card pelo número da PR.
  Uma PR sem card é ignorada.
- `apps/api/(shared)/lib/pull-request/pull-request-closure.ts:15`: PR mergeada tira o card da etapa e o leva a
  Concluído, sem olhar para qual branch foi o merge.
- `apps/api/(shared)/lib/pull-request/delivery-revert.ts`: o revert usa a mutation `revertPullRequest` e só aceita uma
  PR existente se a base for a mesma da entrega. Numa tarefa de ciclo, essa base seria a branch do ciclo.

Runner:

- `apps/runner/src/git.ts:27`: a branch nova nasce de `origin/<baseBranch>`.
- `apps/runner/src/run-job.ts:464` e `:534`: `baseBranch` também decide de onde vêm as permissões, os hooks, os
  servidores MCP e os comandos que faltam na branch. É a garantia da
  [`agent-config-from-base`](../../docs/features/agent-config-from-base/spec.md).
- `packages/kanban-contract/src/boardConfig.ts:155`: o `verify` da etapa. O runner já roda esse comando fora da sessão do
  agente e só aceita o sucesso se ele passar.

CI e textos:

- `.github/workflows/ci.yml:4`: `pull_request` sem filtro de branch. Uma PR para a branch do ciclo rodaria o CI inteiro.
- `.claude/agents/analista-qa.md:86`: o QA compara com `origin/main` fixo. Numa tarefa de ciclo, ele veria também o
  código das anteriores.
- **Lacuna:** não existe branch nem PR que pertença a um ciclo, integração entre tarefas, mais de um ciclo ativo nem
  revert de uma tarefa que entrou na `main` dentro de uma PR maior.

## Premissas

As quatro foram confirmadas em 2027-01-01.

1. Um ciclo pode começar com a PR de outro ainda aberta.
2. O board faz merge sozinho na branch do ciclo.
3. Um ciclo com uma tarefa só vai direto para a `main`.
4. Até três ciclos simultâneos por board, com "Começar agora" como padrão.

A premissa 2 abre uma exceção na decisão "Merge da PR: nunca automático", de
[`DECISIONS.md`](../../docs/board/DECISIONS.md#decisões-tomadas). A exceção vale só para a branch do ciclo. O merge na
`main` continua dependendo de uma pessoa.

## Referências

- [`cycle-runs`](../../docs/features/cycle-runs/spec.md): a pergunta "avisar, bloquear ou empilhar as branches?" ficou
  em "avisar" no MVP. Esta spec troca essa resposta.
- [`cycle-contention-aware`](cycle-contention-aware.md), [`cycle-controls`](../../docs/features/cycle-controls/spec.md),
  [`cycle-queue-edit`](../../docs/features/cycle-queue-edit/spec.md) e
  [`cycle-schedule`](../../docs/features/cycle-schedule/spec.md): regras do ciclo que continuam valendo.
- [`delivery-revert`](../../docs/features/delivery-revert/spec.md): o revert atual e por que refazer na mesma branch
  ficou fora dele.
- [`stage-verify-command`](../../docs/features/stage-verify-command/spec.md): como o runner mede os gates.
- [git-revert](https://git-scm.com/docs/git-revert) (consultado em 2027-01-01): `-m` escolhe o lado do merge que fica.
  Depois do revert de um merge, merges posteriores não trazem aquelas mudanças de volta. Por isso reabrir a tarefa exige
  reverter o revert.
- Não deu para abrir a documentação do GitHub nesta rodada. O `/analyze` confirma nela os três pontos marcados em
  "Riscos e trade-offs".

## Proposta: corte de MVP

Uma spec só, construída nesta ordem. Cada parte depende da anterior.

### Parte 1. Branch do ciclo e PR única

Branch:

- [ ] Ao começar um ciclo com duas ou mais tarefas, o board cria `cycle/<data>-<id>` a partir da `main`. Se o GitHub
      recusar, o ciclo não começa e a tela diz o motivo.
- [ ] A branch da tarefa continua `feat/<slug>` (o `branchPattern` do board), mas nasce da ponta da branch do ciclo.
- [ ] Antes de começar cada tarefa, o board traz a `main` para a branch do ciclo se o merge for limpo. Com conflito, a
      tarefa começa da ponta atual e o conflito fica para o fim do ciclo.
- [ ] A base do trabalho (de onde a branch nasce, para onde a PR vai, com o que o diff compara) passa a ser a branch do
      ciclo. Permissões, hooks, MCP, comando de verificação e `board.yml` continuam vindo da `main`.
- [ ] Um runner que não conhece essa separação não recebe tarefa de ciclo com branch, e o board pede a atualização
      dele. Sem isso, ele leria as permissões da branch do ciclo.
- [ ] Os agentes não escrevem na branch do ciclo enquanto trabalham numa tarefa: o hook que protege a `main` vale também
      para ela.
- [ ] Um ciclo com uma tarefa só não cria branch de ciclo e abre a PR direto para a `main`. O que conta é o número de
      tarefas no começo do ciclo.
- [ ] Um ciclo com duas ou mais tarefas só começa se a pessoa que o criou tiver um runner local online e atualizado. Sem
      ele, "Começar agora" fica indisponível com o motivo, e "Entrar na fila" continua valendo. O ciclo de uma tarefa
      não tem essa exigência.

Integração de cada tarefa:

- [ ] Ao passar na etapa anterior à de PR, a tarefa entra na etapa de PR e abre uma PR pequena apontando para
      a branch do ciclo. O comando da etapa roda como hoje, e depois a tarefa entra na fila de integração do ciclo.
- [ ] A fila integra uma tarefa por vez: traz a ponta do ciclo para a branch da tarefa, resolve conflito se houver, roda
      os gates no runner e faz o merge da PR pequena. O agente só abre sessão se houver conflito ou gate vermelho.
- [ ] O merge vale para o commit que os gates mediram. Se a branch da tarefa ou a do ciclo mudou nesse meio tempo, a
      integração recomeça.
- [ ] O merge é sempre um commit de merge, seja qual for o `mergeMethod` do board. O card e o ciclo guardam o sha.
- [ ] Os gates são o comando `verify` da última etapa que tiver um, com o limite de falhas que já existe. Sem `verify`
      no `board.yml`, ou com o sandbox ligado (que hoje desliga a medição), Novo ciclo avisa que as tarefas vão ser
      integradas sem gate.
- [ ] Se o conflito não se resolve ou os gates falham, a tarefa sai do ciclo com a branch guardada e o motivo no card.
      As outras seguem, ou o ciclo para, conforme a opção "o que fazer se uma falhar".
- [ ] Se o runner local cair no meio do ciclo, a integração espera na fila, a tela diz que falta um runner e nenhuma
      tarefa sai do ciclo por isso. Quando ele volta, a fila continua de onde parou. O mesmo vale para os gates do fim do
      ciclo.
- [ ] A tarefa integrada fica na coluna de PR com o selo "Integrada no ciclo" e vai para Concluído quando a PR do ciclo
      entra na `main`.

PR do ciclo:

- [ ] Quando a última tarefa sai da fila, o board traz a `main` para a branch do ciclo, resolve conflitos, repete os
      gates e abre uma PR para a `main`. Ela abre como rascunho ou pronta conforme a configuração da etapa de PR.
- [ ] Num ciclo "até Testando", as tarefas são integradas do mesmo jeito, com PR pequena e merge na branch do ciclo. O
      ciclo termina sem a PR para a `main`, e a tela dele oferece "Abrir PR" e "Descartar". "Abrir PR" faz o passo
      acima: traz a `main`, resolve conflitos, repete os gates e abre a PR.
- [ ] A descrição lista cada tarefa integrada (nome, card, resumo, PR pequena, sha), as que saíram e por quê, as
      pendências de infraestrutura e as decisões tomadas sem você.
- [ ] A tela do ciclo mostra a PR com estado, checks, conflito e o botão de merge, com as exigências e o papel que as
      outras PRs pedem. O merge é manual e só com commit de merge.
- [ ] Conflito e CI vermelho da PR do ciclo disparam o agente na branch do ciclo, com os limites que hoje valem por PR.
- [ ] Comentário de review na PR do ciclo dispara o comando `onPrComment` na branch do ciclo, com o limite por hora de
      `maxPrCommentRunsPerHour`. Comentário acima do limite ou durante outra execução fica guardado, como nas PRs de
      card. Sem `onPrComment` no `board.yml`, nada dispara.
- [ ] O CI deste repositório roda só em PRs para `main` e `production`. O `kit/README.md` diz como fazer o mesmo nos
      outros.
- [ ] Sem nenhuma tarefa integrada, não há PR e o board apaga a branch do ciclo.
- [ ] Num ciclo parado no meio, a pessoa escolhe entre abrir a PR com as tarefas integradas ou descartar a branch.

### Parte 2. Tarefas simultâneas e dependências

- [ ] As tarefas rodam em paralelo e são integradas na ordem em que terminam. A vaga só é liberada depois da
      integração, para a próxima já nascer com o código das anteriores.
- [ ] `contends_on` continua impedindo que duas tarefas com arquivo em comum rodem juntas.
- [ ] Novo ciclo aceita uma tarefa cuja única pendência é depender de outra escolhida no mesmo ciclo. Ela começa depois
      que a outra for integrada, e a tela mostra por quem espera.
- [ ] Se a tarefa de que ela depende sair do ciclo sem ser integrada, a dependente é pulada, e as que dependem dela
      também. O motivo aparece na tela.

### Parte 3. Ciclos simultâneos

- [ ] Dois ou três ciclos rodam ao mesmo tempo no board, cada um com branch, fila de integração e PR próprias. Um ciclo
      com a PR aberta, ou terminado em Testando, já não ocupa um desses lugares.
- [ ] Ao criar, a pessoa escolhe "Começar agora" (padrão) ou "Entrar na fila". Com três ciclos rodando, só a fila fica
      disponível.
- [ ] Um ciclo na fila começa sozinho quando nenhum outro está rodando, por ordem de chegada. Dá para iniciá-lo na hora
      enquanto houver lugar.
- [ ] Um ciclo na fila que precisa de runner local e não tem espera por ele, com o motivo na tela, e não segura os que
      estão atrás.
- [ ] O ciclo agendado começa na hora se houver lugar e runner local online. Se faltar um dos dois, entra na fila. Ele
      continua sem começar se o agendamento anterior ainda estiver ativo.
- [ ] Os runners online alternam entre os ciclos ao pegar trabalho. Se alguém reordenou a fila de runners à mão, vale a
      ordem da pessoa.
- [ ] Uma tarefa fica num ciclo só.
- [ ] Uma tarefa espera, sem travar as outras do ciclo dela, quando depende de outro ciclo que ainda não entrou na
      `main` ou declara arquivo que uma tarefa já começada ou integrada em outro ciclo também declara. A tela diz por
      qual ciclo ela espera.
- [ ] Quando só restam tarefas em espera num ciclo, elas voltam para Tarefas e a PR abre sem elas. A regra não consulta o
      estado do outro ciclo, e por isso dois ciclos não travam um ao outro.
- [ ] Pausar e parar valem só para aquele ciclo.
- [ ] Cada tarefa dispara uma única vez, também com dois ciclos avançando no mesmo instante.

### Parte 4. Retirar e reverter uma tarefa

- [ ] Enquanto o ciclo não entra na `main`, com ou sem PR aberta, "Retirar do ciclo" reverte o merge daquela
      tarefa na branch do ciclo (`git revert -m 1`), roda os gates no runner local e atualiza a descrição da PR, se
      houver. O card volta para Tarefas.
- [ ] Com o ciclo já na `main`, "Reverter entrega" cria uma branch a partir da `main` com o revert daquele sha e abre uma
      PR só dele. O merge é manual, e o card segue em Concluído com o selo "Revertida", como nas outras entregas.
- [ ] Antes de confirmar, o board lista as tarefas que dependem da retirada e as que mudaram os mesmos arquivos.
- [ ] Se o revert conflitar ou os gates falharem, nada muda na branch e o board propõe retirar o grupo listado.
- [ ] Ao reabrir o card de uma tarefa retirada ou revertida, o board reverte o revert na branch dela antes da primeira
      etapa. Sem isso, o trabalho antigo não volta.
- [ ] Reverter o ciclo inteiro continua possível a partir da PR do ciclo, e marca todas as tarefas dela como revertidas.
- [ ] Se alguém mergear a PR do ciclo no GitHub com squash ou rebase, os shas das tarefas não existem na `main`. O board
      detecta, esconde o revert isolado e diz que só dá para reverter o ciclo inteiro.

Tarefa que saiu do ciclo carrega commits das anteriores:

- [ ] Enquanto o ciclo não entra na `main` nem é descartado, ela pode voltar a ele.
- [ ] Depois do merge, ela segue sozinha, com a `main` como base.
- [ ] Se o ciclo for descartado, o board leva só os commits dela para uma branch nova a partir da `main`. O mesmo vale
      para as tarefas já integradas, que voltam para Tarefas.

### Fora do corte

- Merge automático na `main`.
- Mais de duas tarefas ao mesmo tempo no mesmo ciclo. O total sobe com mais ciclos.
- Acrescentar uma tarefa nova a um ciclo que já começou.
- Descobrir arquivos em comum pelo diff para decidir quem espera. Quem roda junto continua saindo de `contends_on`; o
  diff real serve só para o aviso de retirada, quando ele já existe.
- Reabrir uma tarefa isolada depois de reverter o ciclo inteiro. O caminho é reverter o revert do ciclo.
- Converter ciclos que já estavam rodando na atualização. Eles terminam pela regra antiga, com uma PR por tarefa.
- Branch de ciclo em board sem etapa de PR. Ali o ciclo segue como hoje.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Estados novos do ciclo (integrando, com PR aberta) e do item (em integração, integrado); regras puras de fila de integração, espera entre ciclos, dependência e grupo de retirada; separação entre base do trabalho e base da configuração no trabalho do runner |
| `packages/sdk` | PR, branch e integração no DTO do ciclo; ações de iniciar na hora, abrir PR, descartar, retirar, reabrir e das ações da PR do ciclo |
| `packages/internationalization` | Textos das telas de ciclo, do selo, das confirmações e dos códigos de erro novos |
| `apps/api` | Trava de vários ciclos; criação, atualização e remoção da branch; PR que pertence a um ciclo no webhook, no conflito, nos checks e no merge; conclusão e revert em grupo |
| `apps/runner` | Integração e revert executados no worktree, com gates; permissões e comandos lidos da base da configuração |
| `apps/app` | Novo ciclo, tela do ciclo com a PR e a fila de integração, lista de ciclos, selo no card, confirmações de retirada e revert |
| `kit/` e `.claude/` | Regra do modo board e comandos comparando com a base que o `get_card` informa; `analista-qa` sem `origin/main` fixo |
| `docs/board/` | `DECISIONS.md` (merge automático na branch do ciclo), `ARCHITECTURE.md`, `CONTRACT.md`, `ACCESS.md`, `SCREENS.md` |
| Infra/env | Filtro de branches no `ci.yml`. Nenhuma variável nova. Conferir se algum ruleset do GitHub alcança `cycle/*` |

As sessões na nuvem recebem `baseBranch` no disparo (`packages/kanban-contract/src/scheduledTask.ts:52`), então a branch
da tarefa pode nascer da branch do ciclo também ali. A integração não pode: ela precisa de gates medidos, e quem mede é o
runner local. Daí a exigência de um runner local nos ciclos com branch.

## Riscos e trade-offs

- A spec é grande e vai para uma PR só, por decisão do pedido. Cada parte precisa fechar com os gates verdes antes da
  seguinte. Parar no meio deixa a parte pronta usável.
- O CI só vê o código no fim. Um defeito que os gates do runner não pegam (emulador e E2E, neste repositório) aparece na
  PR do ciclo, com várias tarefas juntas, e a origem fica mais difícil de achar.
- Os gates rodam uma vez por tarefa na integração e outra no fim, além das que as etapas já rodam. Com um gate longo, a
  fila de integração vira o gargalo do ciclo. O `/analyze` mede a duração aqui.
- O ciclo agendado de duas ou mais tarefas deixa de rodar com o computador desligado, o que a nuvem permite hoje. Ele
  espera na fila até o runner voltar e, enquanto espera, os próximos horários do agendamento não criam outro ciclo.
- Um ciclo "até Testando" pode ficar sem PR por muito tempo. As tarefas dele seguem fora da `main`, e as de outros ciclos
  que dependem delas ou declaram os mesmos arquivos esperam ou voltam para Tarefas.
- As correções que o agente faz na PR do ciclo (conflito, CI, comentário) não pertencem a nenhuma tarefa. Retirar ou
  reverter uma tarefa não desfaz essas correções, e o revert pode conflitar com elas.
- Trocar uma trava única por várias põe em risco a garantia de disparo único. Os testes precisam cobrir dois ciclos
  avançando juntos e um ciclo terminando enquanto outro começa.
- `contends_on` é declarado à mão. Dois ciclos podem mexer no mesmo arquivo sem o board saber. O conflito aparece na PR
  do segundo e cai na correção automática.
- A PR do ciclo é maior que as de hoje, e a revisão humana fica mais pesada. A descrição por tarefa e os links para as
  PRs pequenas reduzem o problema.
- O aviso de base quebrada é por card. Com várias tarefas no mesmo merge, ele precisa sair uma vez só.
- Números do fluxo e notas de entrega contam por card. A data da entrega passa a ser a do merge do ciclo para todas.

Pontos do GitHub que o `/analyze` confirma na documentação antes de fechar o plano:

- O que acontece com uma PR pequena aberta quando a branch do ciclo é apagada.
- Se um ruleset de histórico linear na `main`, ou o repositório com commit de merge desligado, recusa o merge do ciclo.
  Se recusar, o aviso tem de vir em Novo ciclo.
- Se o filtro `branches` do `pull_request` usa a branch de destino da PR.

## Sinais de pronto

- Um ciclo com três tarefas termina com uma PR para a `main`, três merges na branch do ciclo e uma rodada de CI por
  push nessa PR. As PRs pequenas não têm CI.
- A segunda tarefa usa código criado pela primeira, sem a `main` ter mudado.
- Uma tarefa que altera `.claude/settings.json` não muda o que a tarefa seguinte do ciclo pode rodar.
- Uma tarefa com gate vermelho sai do ciclo, e a PR abre com as outras.
- Um ciclo "até Testando" termina com as tarefas na branch do ciclo e nenhuma PR para a `main`. "Abrir PR" cria a PR.
- Desligar o runner local no meio do ciclo deixa a integração em espera. Ao religar, o ciclo termina sem perder tarefa.
- Um comentário de review na PR do ciclo gera um commit na branch do ciclo.
- Dois ciclos criados com "Começar agora" rodam juntos, e pausar um não para o outro.
- Dois ciclos em que cada um tem uma tarefa que depende do outro terminam, e as duas tarefas voltam para Tarefas.
- Retirar a tarefa do meio de um ciclo de três deixa a PR com as outras duas e os gates verdes.
- Reverter uma tarefa de um ciclo já mergeado abre uma PR só com ela. Reabrir o card traz o trabalho de volta.
- Um ciclo com uma tarefa só se comporta como hoje.

## Decisões desta spec

Respondidas pela pessoa em 2027-01-01:

- As quatro premissas valem.
- "Até Testando", num ciclo com branch, integra as tarefas e não abre a PR. Ela sai por um botão na tela do ciclo.
- Ciclo com duas ou mais tarefas exige runner local online para começar e espera se ele cair.
- Comentário de review na PR do ciclo dispara o agente na branch do ciclo.

O pedido não cobria os pontos abaixo. Valem como escrito aqui, salvo objeção:

- Fim da fila automática: um ciclo que a pessoa pôs na fila espera não haver nenhum rodando. Começar assim que sobra um
  dos três lugares anularia a escolha.
- "Mudar" uma decisão numa tarefa já integrada segue a regra atual e se aplica quando o ciclo termina. Com a PR do ciclo
  aberta, a tarefa volta à etapa, trabalha a partir da ponta do ciclo e é integrada de novo. O card guarda os shas dos
  dois merges, e retirar a tarefa reverte ambos.
- A tarefa integrada fica na coluna de PR, sem coluna nova: as colunas vêm do `board.yml`.
- A branch do ciclo mergeada segue a configuração do GitHub sobre apagar branches. O board só apaga a de um ciclo sem
  tarefa integrada ou descartado.
- Num ciclo "até Testando", a tarefa integrada também vai para a coluna de PR, porque a PR pequena dela já foi aberta e
  mergeada. Assim a integração segue um caminho só nas duas opções.
- O runner local que conta é o de quem criou o ciclo, como nas execuções de hoje. No ciclo agendado, é o de quem criou o
  agendamento.
