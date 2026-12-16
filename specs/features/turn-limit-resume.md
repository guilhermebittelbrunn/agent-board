---
id: turn-limit-resume
title: Etapa que bateu o limite de turnos continua de onde parou
status: in-progress
value: alto
effort: M
audience: time
phase: 1
area: [packages/kanban-contract, apps/api, apps/runner, apps/app]
depends_on: []
contends_on: [apps/runner/src/session.ts, apps/runner/src/run-job.ts]
feature: turn-limit-resume
updated: 2026-12-16
---

# Etapa que bateu o limite de turnos continua de onde parou

> **Resumo**
> - **O quê:** quando a sessão termina por `turn_limit`, o card oferece "Continuar", que retoma a mesma conversa do Claude Code no mesmo worktree com mais um lote de turnos.
> - **Por quê:** refazer a etapa joga fora tudo o que a sessão leu e decidiu; o agente recomeça a exploração e muitas vezes bate no limite de novo.
> - **Status:** `in-progress` · valor alto · esforço M · time
> - **Próximo passo:** `/develop`

## Problema

Etapas grandes, como um `/develop` de slice inteiro ou um `/test` com browser, passam do `maxTurnsPerStage`. O card mostra "a sessão passou do limite de turnos" e a única saída é refazer a etapa, o que abre uma sessão nova: o agente relê o plano, o código e o próprio diff antes de seguir. Quem dispara paga de novo pelo contexto e corre o risco de bater no mesmo teto. Aumentar o limite do board resolve um card e afrouxa todos os outros.

## O que já existe no repo

- `apps/runner/src/session.ts:147`: `buildAgentArgs` monta `-p`, `--max-turns` e o resto. Não há `--resume`.
- `apps/runner/src/turns.ts:87`: o runner já lê o `session_id` do evento `init` da saída `stream-json`.
- `packages/kanban-contract/src/runner.ts:234`: o `runnerFinishSchema` já aceita `sessionId`, e `apps/runner/src/run-job.ts:783` o envia no fim da execução.
- `apps/api/(shared)/lib/runner/runner-finish.ts:73`: a API só escreve o id como texto na nota da linha do tempo ("Sessão local: ..."); ele não fica num campo da execução que outra rota possa ler.
- `apps/runner/src/run-job.ts:797`: o runner remove o worktree ao fim da execução, qualquer que seja o motivo.
- `apps/runner/src/report.ts:12`: `turn_limit` já é um motivo de fim com texto próprio.
- `apps/app/.../boards/(components)/cardRunReason.ts:65`: o card explica o motivo com o limite configurado.
- `apps/runner/src/leftovers.ts`: o runner já cuida de worktrees que sobram de execuções anteriores.
- **Lacuna:** a conversa interrompida não pode ser retomada a partir do board.

## Referências

- Modo headless do Claude Code: `claude -p --resume "$session_id"` retoma a conversa; o `session_id` sai na saída JSON. [headless](https://code.claude.com/docs/en/headless), [CLI reference](https://code.claude.com/docs/en/cli-reference). Consultado em 2026-12-15.
- `limits.maxTurnsPerStage` em `docs/board/CONTRACT.md` e `.claude/rules/board-mode.md` §5.
- `T26` em `specs/BACKLOG.md`: atrito com worktree que sobra de uma etapa anterior na mesma máquina.

## Proposta — corte de MVP

- [ ] A execução guarda num campo próprio o id da sessão do Claude Code, e o runner mantém o worktree quando o fim é `turn_limit`.
- [ ] O card cuja última execução terminou em `turn_limit` mostra "Continuar" ao lado de "Refazer", para quem pode disparar a etapa.
- [ ] "Continuar" cria uma execução nova da mesma etapa, presa ao mesmo runner, que roda `--resume <id>` com uma instrução curta de seguir e o mesmo `maxTurnsPerStage`.
- [ ] Uma etapa pode ser continuada um número limitado de vezes (padrão 1), para que o limite de turnos não vire infinito.
- [ ] Se o runner ou o worktree não existem mais, "Continuar" fica indisponível com o motivo, e "Refazer" segue funcionando.

### Fora do corte

- Continuar na nuvem: a tarefa agendada começa num clone novo e não tem a sessão.
- Continuar depois de `timeout` ou de interrupção manual: o mesmo mecanismo serve, numa extensão posterior.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | gatilho de execução "continuar"; campo do id da sessão na execução; regra de quantas continuações cabem |
| `packages/sdk` | ação de continuar a etapa |
| `apps/api` | guardar o `sessionId` do fim da execução; rota que cria a execução de continuação presa ao runner; o job leva o id da sessão |
| `apps/runner` | preservação do worktree em `turn_limit` e montagem do `--resume` |
| `apps/app` | botão "Continuar" e o motivo quando não dá |
| Infra/env | nenhuma |

## Riscos e trade-offs

- O worktree preservado ocupa disco e prende a branch, o mesmo atrito do `T26`. A limpeza precisa liberar o worktree quando a pessoa escolhe "Refazer" ou quando o card sai da etapa.
- Retomar uma sessão longa carrega o contexto inteiro de volta; perto do teto de contexto, a continuação rende pouco.
- O runner precisa ser o mesmo, então com vários runners o card espera pelo certo.

## Sinais de pronto

- Um `/develop` que parou em `turn_limit` continua pelo board e termina com `complete_stage` sem reler o plano do zero (visível no log da sessão).
- Uma segunda tentativa de continuar a mesma etapa é recusada com o motivo.

## Perguntas em aberto

- Quantas continuações por etapa? **Recomendação:** uma, configurável no `board.yml` depois, se fizer falta.
