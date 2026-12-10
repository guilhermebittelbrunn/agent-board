---
id: board-dispatch-pause
title: Pausar todos os disparos do board com um botão
status: done
value: médio
effort: M
audience: confianca
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app]
depends_on: []
contends_on: ["apps/api/(shared)/lib/orchestrator/orchestrator.ts"]
feature: board-dispatch-pause
updated: 2026-12-09
---

# Pausar todos os disparos do board com um botão

> **Resumo**
> - **O quê:** um interruptor por board que segura na fila todo disparo novo até alguém retomar e, se a pessoa marcar, para as execuções em andamento.
> - **Por quê:** quando os agentes começam a errar em série, hoje é preciso parar card a card, e enquanto isso retentativas e comentários de PR continuam abrindo execuções.
> - **Status:** `done` · valor médio · esforço M · confianca
> - **Próximo passo:** nenhum. Entregue pela PR #45, mergeada em `main` em 2026-12-03; a conferência está na seção "Entrega".

## Problema

O board dispara etapas por ação de alguém (arrasto, "Rodar de novo", aprovação) e por gatilhos automáticos: retentativa,
transição, resposta a pergunta, comentário de PR, conflito de PR, ciclo e descoberta. Se um agente começa a errar em
série, se a branch base está quebrada ou se a pessoa vai mexer no repositório à mão, não há como segurar tudo de uma
vez. Parar um card não impede a retentativa de outro nem que o próximo comentário de PR dispare o `/mediate`. Com
ciclos rodando sem acompanhamento, e a `cycle-schedule` a caminho, a falta de um freio geral pesa mais.

## O que já existe no repo

- `packages/kanban-contract/src/run.ts:41-52`: os dez gatilhos de run (`drag`, `rerun`, `approve`, `answer`,
  `transition`, `pr_comment`, `pr_conflict`, `cycle`, `retry`, `discovery`).
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:77`: `triggerStage` enfileira a run do card e chama
  `pumpBoard`. A descoberta não passa por ele: `apps/api/app/(routes)/boards/[id]/discoveries/route.ts:66` grava a
  run e chama `pumpBoard` direto. Os dois caminhos terminam no mesmo ponto.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:477`: `pumpBoard` promove as runs `queued` que cabem no WIP da
  coluna, numa transação (`runRepository.promote`), e despacha para o executor. Não há nenhuma checagem de pausa.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:745`: a varredura periódica chama `pumpBoard` sempre que há run
  `queued`. É ela que solta a retentativa quando o `notBefore` passa.
- `packages/kanban-contract/src/run.ts:148`: a retentativa já é uma run `queued` com `notBefore`, e
  `apps/api/(shared)/lib/orchestrator/decide.ts:714` só expira run `running`. Uma run na fila pode esperar o tempo
  que for sem virar timeout.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:329`: com run ativa no card, o comentário de PR fica marcado
  em `unhandledCommentAt` e é atendido quando a run termina. Vários comentários seguidos já viram um disparo só.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:382`: `stopRun`, por card, cancela no executor e avisa o ciclo
  com resultado `stopped`.
- `packages/kanban-contract/src/cycle.ts:166`: no ciclo, só `failed` conta como falha. Item `stopped` sai do ciclo e os
  outros seguem, mesmo com `onFailure: stop`.
- `packages/kanban-contract/src/roles.ts:47`: `canTriggerStages` exige `operator` ou acima.
- **Lacuna:** o board não tem estado de pausa, e nenhuma rota pausa ou retoma.

## Referências

- Riscos de agente sem supervisão com permissão de escrita em [`docs/board/DECISIONS.md`](../../board/DECISIONS.md).
- Pausa de ciclo prevista na [`cycle-controls`](../../features/cycle-controls/spec.md), a fatia 2 do ciclo. Lá a pausa é do ciclo (parar depois da etapa
  atual); aqui é do board inteiro, para qualquer gatilho.

## Proposta — corte de MVP

- [x] Botão "Pausar disparos" no cabeçalho do board, com confirmação, para quem tem papel `operator` ou acima. A API
  recusa pausar e retomar vindos de papel abaixo disso.
- [x] Com o board pausado, nenhuma run sai da fila: o orquestrador continua criando as runs de todos os gatilhos, mas
  não promove nenhuma. O card que ficou esperando mostra "Board pausado" no lugar do estado de fila.
- [x] Na confirmação, a opção "Parar também as execuções em andamento", desmarcada. Marcada, ela tem o mesmo efeito
  de parar cada card que está rodando ou esperando o runner.
- [x] Faixa fixa no topo do board enquanto pausado, com quem pausou e quando, visível para todos os membros,
  inclusive `viewer`. O botão "Retomar" fica na faixa, só para `operator` ou acima.
- [x] Retomar libera a fila na ordem normal, respeitando o WIP de cada coluna. Retentativas cujo `notBefore` já passou
  saem na hora, e comentários de PR acumulados viram um disparo por card.
- [x] Pausar um board já pausado, ou retomar um que não está, não muda nada e não dá erro.

### Fora do corte

- Pausa agendada (janela de manutenção): fica para a `cycle-schedule`.
- Pausa por runner, por credencial ou por coluna.
- Retomar sozinho depois de um tempo.
- Recusar disparos durante a pausa.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Regra "o board pausado não promove run" ao lado de `pickPromotions`, e o papel mínimo para pausar e retomar ao lado de `canTriggerStages` |
| `packages/sdk` | Ações de pausar (com a opção de parar as execuções) e de retomar o board; o estado de pausa no DTO do board |
| `apps/api` | Estado de pausa no documento do board (quem e quando), rotas de pausar e retomar com guard de papel, checagem na promoção da fila, parada em lote reaproveitando `stopRun` |
| `apps/app` | Botão e confirmação no cabeçalho, faixa no topo, "Board pausado" no card |
| `packages/internationalization` | Textos do botão, da confirmação, da faixa e do estado do card |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- Esquecer o board pausado: a faixa fixa no topo deixa o estado evidente em toda visita.
- Corrida entre pausar e uma promoção já em curso: a checagem precisa ler a pausa dentro da mesma transação que
  promove a run. Lida fora dela, um `pumpBoard` iniciado um instante antes da pausa ainda despacha.
- Parar as execuções em andamento marca cada item de ciclo afetado como `stopped`: ele sai do ciclo, e os outros
  itens esperam a retomada. Com `onFailure: stop` o ciclo não encerra, porque só `failed` conta como falha.
- Run já promovida que ainda espera o runner pegar (`waiting_runner`) conta como em andamento: a pausa sozinha não a
  segura, só a opção de parar.
- Webhook de PR durante a pausa: o evento é aplicado à PR (estado, checks, conflito); só o disparo espera a retomada.
- Ao retomar com muita coisa na fila, várias etapas começam juntas até o limite de WIP. É o mesmo comportamento de
  quando uma coluna libera vaga.

## Sinais de pronto

- Com o board pausado, uma falha que normalmente teria retentativa não dispara nada, um comentário de PR não abre
  execução e um arrasto move o card sem iniciar a etapa.
- Ao retomar, o card que ficou esperando dispara uma vez, e a coluna não passa do WIP.
- Um ciclo em andamento durante a pausa continua `running` e retoma junto com o board.
- Um `viewer` vê a faixa e não vê o botão; a API recusa a pausa vinda dele.

## Perguntas em aberto

Nenhuma. Respostas da triagem, já aplicadas no corte acima:

- **Disparo durante a pausa vai para a fila.** Nenhum gatilho é recusado: arrasto, "Rodar de novo", aprovação,
  retentativa, transição, resposta, comentário e conflito de PR, ciclo e descoberta criam a run como hoje, e ela
  espera a retomada. Por isso não há `error.code` de disparo recusado.
- **Quem pausa e quem retoma:** `operator` ou acima, nos dois. É o mesmo papel de disparar e de parar um card.
- **Execuções em andamento:** a confirmação traz a opção de também pará-las, desmarcada por padrão.
- **Ciclo em andamento:** continua `running` e espera a retomada. A pausa não muda o estado do ciclo.
- **`viewer`** vê a faixa de pausa e não vê o botão.
- **Comentários de PR acumulados** viram um disparo por card, como o `unhandledCommentAt` já faz.

## Entrega

Entregue pela PR #45 (`feat/board-dispatch-pause`), mergeada em `main` em 2026-12-03 sem o fechamento na branch. A
auditoria de 2026-12-09 conferiu os seis itens do corte no código de `main` (`498c2332`); a evidência por item está na
seção "Entregues" do [`AUDIT.md`](../../../specs/reference/AUDIT.md#entregues). O `/test` passou com a suíte e o
emulador (JDK 21), percorreu a tela em claro, escuro e 390 px e deixou sem medição o ciclo, o webhook de PR e o
operador com permissão `read` no GitHub.

O que saiu diferente do texto acima:

- A faixa de pausa fica no topo do conteúdo do board, abaixo do cabeçalho, e rola com a página. O texto pedia uma faixa
  fixa.
- No celular, o botão de pausar mostra só o ícone, com o nome no `aria-label`.
- Além do selo, o próximo passo no detalhe do card avisa que o board está pausado, e o diálogo de confirmação mostra
  quantas execuções estão rodando.
