---
id: run-heartbeat-lease
title: Etapa encerrada quando o runner para de dar sinal
status: approved
value: médio
effort: P
audience: time
phase: 3
area: [packages/kanban-contract, apps/api, apps/app, packages/internationalization]
depends_on: []
contends_on: ["apps/api/(shared)/lib/orchestrator/orchestrator.ts", packages/kanban-contract/src/run.ts, "apps/api/app/(routes)/runner/runs/[runId]/heartbeat/route.ts"]
feature: null
updated: 2026-12-01
---

# Etapa encerrada quando o runner para de dar sinal

> **Resumo**
> - **O quê:** se o runner que pegou uma etapa deixa de mandar heartbeat por alguns minutos, o board encerra a execução com um motivo próprio e agenda a nova tentativa, em vez de esperar o prazo da etapa.
> - **Por quê:** hoje um notebook que dorme ou um runner que morre no meio da etapa deixa o card como "rodando" por até 45 minutos (até 240, se o board aumentou o prazo), e só então a nova tentativa começa.
> - **Status:** `approved` · valor médio · esforço P · time
> - **Próximo passo:** `/analyze run-heartbeat-lease` (aprovada pelo usuário em 2026-12-01)

## Problema

O runner manda heartbeat a cada 30 s durante a etapa. A API usa esse sinal só para gravar os turnos e
devolver `active: false` quando alguém para a etapa. Se o sinal some, nada acontece: a run continua
`running` até o `deadlineAt`, calculado com `stageTimeoutMinutes` (padrão 45, máximo 240). Num ciclo
noturno com o notebook dormindo, isso gasta quase uma hora por queda antes de a nova tentativa ir para
outro runner, e o card mostra "rodando" o tempo todo.

## O que já existe no repo

- `apps/api/app/(routes)/runner/runs/[runId]/heartbeat/route.ts:14-37`: grava `turns` e responde `active`.
- `apps/runner/src/supervisor.ts:38` e `:129-140`: heartbeat a cada 30 s.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:670-679`: run vencida termina com `timeout`.
- `apps/api/(shared)/lib/runner/runner-claim.ts:57-68`: antes do claim já existe uma tolerância
  (`RUNNER_CLAIM_GRACE_MS`, 4 min) que encerra com `no_runner`. Depois do claim, não há equivalente.
- `packages/kanban-contract/src/runner.ts:18`: runner conta como online se visto nos últimos 180 s.
- `packages/kanban-contract/src/run.ts:48-72`: motivos que admitem nova tentativa e a espera entre elas
  (30 s, 2 min, 5 min).
- `apps/runner/src/leftovers.ts:126-154`: quando o runner volta, limpa o que sobrou e fecha a etapa como
  `failed`. Isso só acontece se ele voltar.
- **Lacuna:** a run não guarda o horário do último heartbeat, e o tick do orquestrador não olha para ele.

## Referências

- [Self-hosted runners reference](https://docs.github.com/en/actions/reference/runners/self-hosted-runners)
  (GitHub Docs, coletado em 2026-12-01): um job atribuído que o runner não pega em 60 s volta para a fila
  "so that a new runner can accept it". A página não diz o que acontece quando o runner cai no meio do job;
  o paralelo com esta spec é a ideia de devolver o trabalho cedo, não um número a copiar.
- [`ROADMAP.md`](../../docs/board/ROADMAP.md): o G4 mede uma semana sem card travado; uma etapa presa por 45 min
  a cada queda de runner conta contra o gate.

## Proposta — corte de MVP

- [ ] A run passa a guardar o horário do último heartbeat; a escrita continua limitada, como o `lastSeenAt` do
  runner já faz, para não gastar escrita a cada 30 s sem necessidade.
- [ ] O tick do orquestrador encerra a run `running` sem heartbeat há mais de uma janela fixa com um motivo novo
  no contrato (por exemplo, runner perdido), que admite nova tentativa como `no_runner`.
- [ ] O card mostra o motivo traduzido ("o runner parou de responder") no lugar de "tempo esgotado".
- [ ] O token da run encerrada deixa de valer, então um runner que volta depois da janela recebe recusa e não
  grava nada no card.

### Fora do corte

- Janela configurável no `board.yml`: começar com uma constante do contrato.
- Retomar a sessão do Claude no mesmo ponto (`--resume`): a nova tentativa começa do zero, como hoje.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | Motivo de fim novo, janela de tolerância e inclusão na lista de motivos com nova tentativa |
| `packages/sdk` | Tipo do motivo novo |
| `apps/api` | Heartbeat grava o horário; tick encerra a run |
| `apps/app` | Texto do motivo no card e na notificação |
| Infra/env | Nenhum |

## Riscos e trade-offs

- Um runner vivo com a rede instável pode perder a run no meio do trabalho. A janela precisa ser várias vezes
  o intervalo de 30 s; 3 minutos casa com a janela de online que o contrato já usa.
- O tick só roda quando alguém lê o board ou um runner termina (`orchestrator.ts:657-661`). Sem leitura, a run
  fica até o próximo tick, como já acontece com o `timeout`.

## Sinais de pronto

- Matar o processo do runner no meio de uma etapa faz o card sair de "rodando" e agendar nova tentativa em
  poucos minutos, com o motivo certo, sem esperar o prazo da etapa.

## Perguntas em aberto

- Tamanho da janela? — **recomendação:** 3 minutos, igual a `RUNNER_ONLINE_WINDOW_MS`.
