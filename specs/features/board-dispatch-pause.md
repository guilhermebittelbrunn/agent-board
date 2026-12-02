---
id: board-dispatch-pause
title: Pausar todos os disparos do board com um botão
status: proposed
value: médio
effort: P
audience: confianca
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app]
depends_on: []
contends_on: ["apps/api/(shared)/lib/orchestrator/orchestrator.ts"]
feature: null
updated: 2026-12-02
---

# Pausar todos os disparos do board com um botão

> **Resumo**
> - **O quê:** um interruptor por board que segura todo disparo novo até alguém retomar e, se a pessoa quiser, para as execuções em andamento.
> - **Por quê:** quando os agentes começam a errar em série, hoje é preciso parar card a card, e enquanto isso retentativas e comentários de PR continuam abrindo execuções.
> - **Status:** `proposed` · valor médio · esforço P · confianca
> - **Próximo passo:** aguardando as respostas das perguntas em aberto

## Problema

O board dispara etapas por ação de alguém (arrasto, "Rodar de novo", aprovação) e por gatilhos automáticos: retentativa,
transição, resposta a pergunta, comentário de PR, conflito de PR, ciclo e descoberta. Se um agente começa a errar em
série, se a branch base está quebrada ou se a pessoa vai mexer no repositório à mão, não há como segurar tudo de uma
vez. Parar um card não impede a retentativa de outro nem que o próximo comentário de PR dispare o `/mediate`. Com
ciclos rodando sem acompanhamento, e a `cycle-schedule` a caminho, a falta de um freio geral pesa mais.

## O que já existe no repo

- `packages/kanban-contract/src/run.ts:41-52`: os dez gatilhos de run (`drag`, `rerun`, `approve`, `answer`,
  `transition`, `pr_comment`, `pr_conflict`, `cycle`, `retry`, `discovery`).
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:77`: `triggerStage` enfileira a run no card e chama
  `pumpBoard`. Todos os gatilhos passam por ele.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:477`: `pumpBoard` promove as runs `queued` que cabem no WIP da
  coluna e despacha para o executor. Não há nenhuma checagem de pausa.
- `packages/kanban-contract/src/run.ts:148`: a retentativa já é uma run `queued` com `notBefore`, e
  `apps/api/(shared)/lib/orchestrator/decide.ts:714` só expira run `running`. Uma run na fila pode esperar o tempo
  que for sem virar timeout.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:329`: com run ativa no card, o comentário de PR fica marcado
  em `unhandledCommentAt` e é atendido quando a run termina. Vários comentários seguidos já viram um disparo só.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:382`: `stopRun`, por card, cancela no executor e avisa o ciclo
  com resultado `stopped`.
- `packages/kanban-contract/src/roles.ts:47`: `canTriggerStages` exige `operator` ou acima.
- **Lacuna:** o board não tem estado de pausa, e nenhuma rota pausa ou retoma.

## Referências

- Riscos de agente sem supervisão com permissão de escrita em [`docs/board/DECISIONS.md`](../../docs/board/DECISIONS.md).
- Pausa de ciclo prevista na fatia 2 da [`cycle-runs`](cycle-runs.md). Lá a pausa é do ciclo (parar depois da etapa
  atual); aqui é do board inteiro, para qualquer gatilho.

## Proposta — corte de MVP

- [ ] Botão "Pausar disparos" no cabeçalho do board, com confirmação, para quem tem papel `operator` ou acima
  (depende de P2).
- [ ] Com o board pausado, nenhuma run sai da fila: o orquestrador continua aceitando disparos, mas não promove nada.
  O card que ficou esperando mostra "Board pausado" (depende de P1).
- [ ] Na confirmação, uma opção de também parar as execuções em andamento, com o mesmo efeito de parar cada card
  (depende de P3).
- [ ] Faixa fixa no topo do board enquanto pausado, com quem pausou e quando, visível para todos os membros,
  inclusive `viewer`. O botão "Retomar" fica na faixa.
- [ ] Retomar libera a fila na ordem normal, respeitando o WIP de cada coluna. Retentativas cujo `notBefore` já passou
  saem na hora; comentários de PR acumulados viram um disparo por card.
- [ ] A rota de disparo recusa com `BOARD_DISPATCH_PAUSED` o que for recusado em vez de enfileirado (depende de P1).

### Fora do corte

- Pausa agendada (janela de manutenção): fica para a `cycle-schedule`.
- Pausa por runner, por credencial ou por coluna.
- Retomar sozinho depois de um tempo.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Regra "o board pausado não promove run" ao lado de `pickPromotions`, e o papel mínimo para pausar e retomar ao lado de `canTriggerStages` |
| `packages/sdk` | Ações de pausar e retomar o board; o estado de pausa no DTO do board |
| `apps/api` | Estado de pausa no documento do board (quem e quando), rotas de pausar e retomar com guard de papel, checagem em `pumpBoard`, `error.code` novo |
| `apps/app` | Botão e confirmação no cabeçalho, faixa no topo, "Board pausado" no card |
| Infra/env | Nenhuma |

## Riscos e trade-offs

- Esquecer o board pausado: a faixa fixa no topo deixa o estado evidente em toda visita.
- Parar as execuções em andamento conta como `stopped` para o ciclo. Num ciclo com `onFailure: stop`, isso encerra o
  ciclo (depende de P4).
- Run já promovida que ainda espera o runner pegar (`waiting_runner`) conta como em andamento: a pausa sozinha não a
  segura, só a opção de parar.
- Webhook de PR durante a pausa: o evento é aplicado à PR (estado, checks, conflito); só o disparo espera a retomada.
- Ao retomar com muita coisa na fila, várias etapas começam juntas até o limite de WIP. É o mesmo comportamento de
  quando uma coluna libera vaga.

## Sinais de pronto

- Com o board pausado, uma falha que normalmente teria retentativa não dispara nada, e um comentário de PR não abre
  execução.
- Ao retomar, o card que ficou esperando dispara uma vez, e a coluna não passa do WIP.
- Um `viewer` vê a faixa e não vê o botão; a API recusa a pausa vinda dele.

## Perguntas em aberto

- **P1. Disparo durante a pausa: fila ou recusa?** Dela dependem o segundo e o último item do corte. **Recomendação:**
  tudo entra na fila e espera a retomada, inclusive o arrasto; o `BOARD_DISPATCH_PAUSED` só existiria se alguma ação
  for recusada.
- **P2. Quem pausa e quem retoma?** Depende dela o primeiro item do corte. **Recomendação:** `operator` ou acima nos
  dois, o mesmo papel de parar um card.
- **P3. Execuções em andamento ao pausar.** Depende dela o terceiro item do corte. **Recomendação:** opção na
  confirmação, desmarcada por padrão.
- **P4. Ciclo em andamento quando o board pausa.** Dela depende o risco sobre `onFailure: stop`. **Recomendação:** o
  ciclo continua `running` e só espera a retomada; a pausa do board não mexe no estado do ciclo.

Decidido sem perguntar, por seguir o que o código já faz: o `viewer` vê a faixa sem o botão, e comentários de PR
acumulados viram um disparo por card (o `unhandledCommentAt` já junta os comentários).
