---
id: cycle-queue-edit
title: Tirar e reordenar tarefas de um ciclo em andamento
status: done
value: médio
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, packages/sdk, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: [packages/kanban-contract/src/cycle.ts, "apps/api/(shared)/repositories/cycle.repository.ts", "apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleProgressTable.tsx"]
feature: cycle-queue-edit
updated: 2026-12-24
---

# Tirar e reordenar tarefas de um ciclo em andamento

> **Resumo**
> - **O quê:** na tela do ciclo, a pessoa muda a ordem das tarefas pendentes e tira as que não quer mais, com o ciclo rodando ou pausado.
> - **Por quê:** a fila é decidida na criação, e mudar de ideia depois exige parar o ciclo e montar outro.
> - **Status:** `done` · valor médio · esforço M · time
> - **Próximo passo:** entregue na branch `feat/cycle-queue-edit`; falta a PR

## Problema

A pessoa inicia um ciclo com oito tarefas. Na terceira, descobre que a sétima é urgente ou que a quinta deixou de
fazer sentido. Na tela do ciclo ela pode pausar, retomar ou parar. Parar encerra o ciclo inteiro, e as tarefas que
sobraram precisam de um ciclo novo, com seleção e opções refeitas. Se nada for feito, o ciclo gasta uma tarde numa
tarefa que ninguém quer mais.

## O que já existe no repo

- [`cycle-controls`](../cycle-controls/spec.md): deixou fora do corte reordenar a fila e tirar uma
  spec, e registra que nenhuma outra spec cobre o pedido.
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CycleSummary.tsx:251`: os controles são
  Pausar, Retomar e Parar. As rotas exigem a permissão `trigger`.
- `packages/kanban-contract/src/cycle.ts:246`: `pickCycleStarts` escolhe os próximos itens pela ordem gravada e pula os
  que disputam arquivos com um item rodando.
- `packages/kanban-contract/src/cycle.ts:178`: `advanceCycle` já encerra como `completed` um ciclo rodando ou pausado
  sem item pendente nem rodando.
- `packages/kanban-contract/src/cycle.ts:370`: `cycleDependencyWarnings` acha as dependências entre as tarefas
  escolhidas. Hoje só Novo ciclo usa.
- `apps/api/(shared)/repositories/cycle.repository.ts:303`: há `pause`, `resume` e `stop`. O avanço do ciclo já roda em
  transação (linha 204).
- `apps/app/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardCycleMark.ts:22`: o selo de um card
  pendente vem da lista de itens do ciclo. O card só recebe `cycleId` quando a primeira etapa dispara.
- **Lacuna:** a lista de itens não muda depois da criação.

## Referências

- [`cycle-runs`](../cycle-runs/spec.md) e [`cycle-contention-aware`](../../../specs/features/cycle-contention-aware.md):
  regras de ordem e de disputa por arquivos que a edição precisa respeitar.

## Proposta — corte de MVP

- [ ] Num ciclo rodando ou pausado, cada tarefa pendente tem as ações "Subir", "Descer" e "Tirar do ciclo". Tarefas
      rodando ou terminadas não têm.
- [ ] A nova ordem vale na próxima vaga. O que já está rodando não é interrompido.
- [ ] "Tirar do ciclo" pede confirmação. O card continua em Tarefas, na mesma posição, sem o selo do ciclo, e pode
      entrar em outro ciclo na hora.
- [ ] A tarefa tirada continua listada no ciclo com o estado "tirada por" e o nome de quem tirou, e não conta como falha
      nem no total a fazer.
- [ ] Se outra tarefa do ciclo depende da que sai, a confirmação avisa e cita qual.
- [ ] Se a tarefa começou entre abrir a tela e clicar, a API recusa, e a tela mostra o estado novo.
- [ ] Tirar a última pendente, sem nada rodando, encerra o ciclo como concluído.
- [ ] A atividade do ciclo registra cada mudança. Quem tem a permissão de pausar e parar o ciclo edita a fila, mesmo sem
      ter iniciado o ciclo, e a API confere.

### Fora do corte

- Editar um ciclo que ainda espera na fila de ciclos: nada começou, e parar e criar outro não perde trabalho.
- Acrescentar tarefas a um ciclo em andamento: traz de volta as checagens da criação (prontidão, executor, limite de
  itens) e fica para a próxima fatia.
- Arrastar para reordenar: os botões funcionam no teclado e no celular.
- Mudar opções do ciclo, como concorrência ou até qual etapa ir.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Estado de item tirado e as regras de reordenar e tirar, com o motivo de cada recusa |
| `packages/sdk` | Ações de edição da fila e campos novos no item |
| `apps/api` | Rota de edição com guard `trigger`, em transação com o avanço do ciclo; registro das mudanças na atividade |
| `apps/app` | Ações na tabela do ciclo, confirmação e contadores |
| `packages/internationalization` | Textos das ações, da confirmação e do estado novo; `apiErrors` das recusas |
| Infra/env | Nenhum |

## Riscos e trade-offs

- A edição concorre com o avanço do ciclo. As duas escritas precisam da mesma transação, senão uma tarefa tirada pode
  começar.
- Contadores, resumo, lista de ciclos, busca e aviso de fim de ciclo usam o total de itens. Todos precisam ignorar os que
  saíram.
- A criação de um ciclo (`cycle.repository.ts:158`), a agenda (`cycle-schedule.ts:164`) e Novo ciclo
  (`NewCycleClient.tsx:205`) tratam como ocupado todo item de um ciclo ativo, em qualquer estado. Sem ajuste nos três, a
  tarefa tirada segue presa até o ciclo acabar.
- A atividade do ciclo é montada só com atualizações e relatórios dos cards (`cycle-detail.ts:61`) e mostra as
  dez últimas entradas. A mudança na fila não é nenhum dos dois, então o `/analyze` decide onde gravá-la.
- Com concorrência 2, a primeira da fila pode ser pulada por disputar arquivos com a que roda. A tela já explica a
  espera, e a ordem nova não muda essa regra.

## Sinais de pronto

- Num ciclo com cinco tarefas, subir a quinta para o topo das pendentes faz com que ela seja a próxima a começar, se não
  disputar arquivos com a que roda.
- Tirar uma tarefa a deixa em Tarefas, livre para outro ciclo, e o ciclo termina sem ela.

## Perguntas em aberto

Nenhuma. A dúvida da proposta (quem edita precisa ser quem iniciou o ciclo?) seguiu a recomendação que veio com ela:
não, vale a mesma permissão de pausar e parar.
