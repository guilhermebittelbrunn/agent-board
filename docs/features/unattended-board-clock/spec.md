---
id: unattended-board-clock
title: O board segue andando sem ninguém com ele aberto
status: done
value: alto
effort: M
audience: time
phase: 3
area: [apps/api, packages/kanban-contract]
depends_on: []
contends_on: ["apps/api/(shared)/lib/orchestrator/orchestrator.ts", "apps/api/app/(routes)/runner/claim/route.ts", "apps/api/(shared)/repositories/board.repository.ts"]
feature: unattended-board-clock
updated: 2026-12-25
---

# O board segue andando sem ninguém com ele aberto

> **Resumo**
> - **O quê:** a consulta periódica do runner passa a mover o relógio do board, que hoje quase só anda quando alguém abre uma tela.
> - **Por quê:** uma execução travada à noite segura a fila até alguém abrir o board de manhã.
> - **Status:** `done` · valor alto · esforço M · time
> - **Próximo passo:** nenhum; entregue na branch `feat/unattended-board-clock`

## Problema

Fechar execução com prazo vencido, declarar runner perdido, repetir etapa e soltar a fila que esperava um horário são tarefas do relógio do board. Esse relógio anda quando alguém lê uma tela do board. Com todas as abas fechadas, ele para.

Se o runner cai no meio de uma etapa às 23h, a execução continua "rodando" até a primeira visita do dia seguinte. A repetição automática não acontece e a vaga do ciclo fica presa. Na nuvem, uma etapa que espera o limite de uso voltar também não começa no horário. O gate G4 pede uma semana de backlog sem intervenção, e abrir a tela para o board andar é uma intervenção.

## O que já existe no repo

- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:982` — `tick` fecha execuções vencidas ou sem runner e solta a fila. O comentário da função diz que ela roda nas leituras do board por falta de agendador nos planos gratuitos.
- `apps/api/(shared)/lib/orchestrator/tick-safely.ts:31` — `tickSafely` junta o `tick`, a agenda de ciclos e a conferência de PRs. Uma falha comum vira log; cota esgotada do Firestore ainda sobe como erro.
- `apps/api/app/(routes)/runner/claim/route.ts:27` — o runner pergunta por trabalho a cada 30 segundos, ou a cada 2 minutos depois de 5 minutos ocioso, sem mover o relógio.
- `apps/api/app/(routes)/runner/runs/[runId]/heartbeat/route.ts` — o heartbeat chega a cada 30 segundos durante a etapa e também não move o relógio.
- `apps/api/app/(routes)/runner/runs/[runId]/finish/route.ts:96` — ao encerrar uma execução por prazo dentro de um ciclo, o board já move o relógio. É o mesmo problema, resolvido num caso só.
- `apps/api/(shared)/lib/pull-request/pull-request-sync.ts:373` — a conferência de PRs usa uma trava por board com intervalo de um minuto, para duas leituras simultâneas não repetirem o trabalho.
- `apps/api/(shared)/mappers/board.mapper.ts:65` — o documento do board já guarda `activeRunCount`, o número de execuções ativas. Em board antigo o campo pode ser `null`.
- `apps/api/vercel.json` — dois crons diários: agenda de ciclos e retenção de prints.
- **Lacuna:** nenhum caminho sem pessoa move o relógio de forma geral.

## Referências

- [Vercel, uso e preço de cron](https://vercel.com/docs/cron-jobs/usage-and-pricing), coletado em 2026-12-24: no Hobby, um cron roda no máximo uma vez por dia; no Pro, uma vez por minuto.
- [Roadmap, gate G4](../../board/ROADMAP.md).
- [`firestore-read-budget`](../firestore-read-budget/spec.md): cota gratuita de 50 mil leituras por dia e o teto de 2 leituras por consulta de runner ocioso.

## Proposta — corte de MVP

- [ ] Quando um runner consulta a API, por busca de trabalho ou por heartbeat, a API move o relógio dos boards em que o dono do runner é membro e que têm execução ativa.
- [ ] Cada board é movido no máximo uma vez por minuto, somando todos os runners e todas as telas abertas.
- [ ] Um runner com todas as vagas ocupadas também move o relógio, pelo heartbeat.
- [ ] A conferência de PRs entra no mesmo movimento e mantém a própria trava de um minuto.
- [ ] O cron diário que já existe passa a mover todo board com execução ativa, como reserva para quem usa só a nuvem ou está com o runner desligado.
- [ ] Uma falha ao mover o relógio não atrasa nem derruba a resposta ao runner.

### Fora do corte

- Cron por minuto na Vercel: exige o plano Pro, e a consulta do runner já cobre quem tem uma máquina ligada.
- Aviso de card parado: `board-health-view`, ainda em branch, mostra cards parados numa tela. Ela informa, esta spec age. Não há dependência entre as duas.
- Agendador externo gratuito chamando a API: abre mais uma credencial para guardar. Só vale se o cron diário se mostrar insuficiente para quem usa só a nuvem.
- Board com PR aberta e nenhuma execução ativa: continua dependendo dos webhooks do GitHub e da leitura do board.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Intervalo mínimo entre dois movimentos do relógio |
| `packages/sdk` | Nenhum |
| `apps/api` | Consulta do runner e heartbeat movem o relógio; trava por board; varredura no cron diário |
| `apps/app` | Nenhum |
| `apps/runner` | Nenhum: o runner já faz as chamadas necessárias |
| Infra/env | Nenhuma variável nova; `CRON_SECRET` já existe. Pode pedir um índice para achar boards com execução ativa |

## Riscos e trade-offs

- **Leituras no Firestore.** Um runner consulta até 2.880 vezes por dia no ritmo de 30 segundos e 720 vezes no ritmo ocioso. Achar os boards do dono também custa leitura, mesmo quando nenhum tem execução ativa. A trava de um minuto e o filtro por execução ativa limitam o resto. O plano precisa medir as leituras por dia antes e depois, contra o orçamento da `firestore-read-budget`.
- Mover o relógio dentro da consulta do runner aumenta o tempo da resposta. O trabalho deve rodar depois dela ou ter teto de tempo.
- Com o runner ocioso, o relógio anda a cada 2 minutos, e não a cada minuto.
- Quem usa só a nuvem melhora pouco: passa de "quando alguém abrir" para "no máximo um dia".

## Sinais de pronto

- Com o app fechado, uma execução cujo runner foi morto termina como runner perdido, e a repetição começa, enquanto outro runner da mesma pessoa está ligado.
- Com o app fechado, a fila anda depois de um prazo vencido.
- Duas consultas no mesmo minuto movem o relógio uma vez só, provado por teste.
- O número de leituras por dia com um runner ocioso está registrado no relatório de teste.

## Decisões

A proposta trazia duas perguntas, e as duas seguem a recomendação dela:

- O runner move todos os boards em que o dono é membro e que têm execução ativa, e não só os boards de que ele é dono.
- A conferência de PRs entra no mesmo movimento, porque já tem a própria trava de um minuto.

## Perguntas em aberto

Nenhuma.
