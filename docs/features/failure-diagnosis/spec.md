---
id: failure-diagnosis
title: Falha da etapa explicada, com a próxima ação sugerida
status: done
value: alto
effort: M
audience: time
phase: 3
area: [apps/app, apps/api, apps/runner, packages/kanban-contract]
depends_on: []
contends_on: []
feature: failure-diagnosis
updated: 2026-12-23
---

# Falha da etapa explicada, com a próxima ação sugerida

> **Resumo**
> - **O quê:** Toda etapa que falha mostra a causa em linguagem simples e, em destaque, a ação indicada para ela (refazer, continuar, trocar credencial, atualizar o runner, abrir a configuração).
> - **Por quê:** O card falho já mostra uma frase com o motivo, mas os botões são sempre os mesmos e com o mesmo peso. Quem não acompanhou o runner não sabe se refazer adianta ou repete o erro.
> - **Status:** `done` · valor alto · esforço M · time
> - **Próximo passo:** entregue na branch `feat/failure-diagnosis`

## Problema

Quando uma etapa falha, o card mostra uma frase sobre o motivo e os botões Refazer e Continuar, lado a lado e com o mesmo peso. A frase às vezes indica o caminho ("Veja Minhas credenciais"), mas não leva até ele, e às vezes o botão em evidência é justamente o que vai falhar de novo: refazer sem credencial ou com o runner desatualizado repete o erro. Em falha do próprio agente, o card mostra só a primeira linha do relatório, sem dizer se vale refazer. A pessoa acaba abrindo o log da sessão para decidir.

## O que já existe no repo

- `packages/kanban-contract/src/run.ts:20`: `RUN_END_REASONS`, os 13 motivos de fim de uma execução (`agent`, `timeout`, `dispatch_failed`, `stopped`, `no_runner`, `no_credential`, `turn_limit`, `runner_outdated`, `cloud_unauthorized`, `cloud_rate_limited`, `runner_lost`, `usage_limited`, `sandbox_unavailable`).
- `packages/kanban-contract/src/run.ts:75`: `isRetryableFailure` separa o que o board refaz sozinho do que espera uma pessoa.
- `packages/kanban-contract/src/runner.ts:65`: `RUNNER_EXITS`, como a sessão do Claude Code terminou, vindo do runner no `complete_stage`.
- `apps/app/.../boards/(components)/cardRunReason.ts`: já traduz o motivo de fim numa frase para o card falho, com o texto em `runReason` (`packages/internationalization/translations/apps/app/pages/common/boards.ts:633`). O mapa mora no app, é uma cadeia de `if` que cai em `null` e não cobre a ação.
- `apps/app/.../boards/(components)/CardRunControls.tsx:116`: mostra essa frase e monta os botões Refazer e Continuar a partir de `cardRunActions`, sem levar o motivo em conta.
- `apps/runner/src/turns.ts:48` e `:59`: o runner lê do resultado da CLI só `error_max_turns` e o erro `rate_limit`; os outros `subtype` não chegam à API.
- `apps/app/.../boards/(components)/CardRuns.tsx`: a linha do tempo das execuções não mostra o motivo de fim.
- **Lacuna:** não existe mapa motivo → ação sugerida; o mapa motivo → frase está no app, sem garantia de que um motivo novo ganhe texto; a linha do tempo não explica a falha; a falha do agente não distingue erro da CLI de etapa reprovada.

## Referências

- [Headless — Claude Code](https://code.claude.com/docs/en/headless) (consultado em 2026-12-19): o resultado em `stream-json` traz `subtype` e erros como `max_output_tokens`, `rate_limit` e `server_error`.
- Repetição automática e motivos de fim: [`docs/board/`](../../board/README.md).

## Proposta — corte de MVP

Na entrega, o campo se chama `cliError`: `server_error` e `max_output_tokens` vêm no `error` da mensagem do assistente, e não no `subtype` do resultado.

- [x] Um mapa único no contrato, `describeFailure`, que recebe o motivo de fim (e o `subtype` da CLI, quando houver) e devolve um código de causa e a ação sugerida. Ele cobre todos os `RunEndReason` e tem um caso padrão para `subtype` desconhecido.
- [x] No card falho, uma faixa com a causa e o botão da ação sugerida em destaque. Quando a ação é fora do card (credencial, runner, configuração do board), o botão leva até a tela certa. Refazer continua disponível, com peso menor, quando não é a ação sugerida.
- [x] A mesma causa na linha do tempo das execuções, na execução que falhou.
- [x] A API guarda o `subtype` do resultado da CLI quando a etapa falha, para separar erro da CLI (`server_error`, `max_output_tokens`) de etapa que o agente concluiu como `failed`.
- [x] Textos no dicionário (`runReason` e um bloco novo para as ações), sem string solta.

### Fora do corte

- Ação sugerida na notificação push de falha: fica para um segundo passo, depois que o mapa estiver no contrato e puder ser reaproveitado.
- Diagnóstico por IA do log da sessão.
- Executar a ação sugerida sem confirmação da pessoa.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | `describeFailure` com o mapa motivo/`subtype` → causa e ação; lista fechada de ações. |
| `packages/sdk` | `subtype` (ou a causa) no DTO da execução, se faltar. |
| `apps/api` | receber e persistir o `subtype` que o runner informa no fim da etapa. |
| `apps/runner` | repassar o `subtype` do resultado da CLI no `complete_stage`. |
| `apps/app` | faixa de falha no card, botão da ação sugerida, causa na linha do tempo; `cardRunReason` passa a ler o mapa do contrato. |
| Infra/env | nenhuma |

## Riscos e trade-offs

- Os `subtype` mudam entre versões do Claude Code; o mapa precisa de caso padrão e não pode quebrar com valor novo.
- Mover o mapa para o contrato mexe em `cardRunReason.ts` e nos testes de `apps/app/__tests__/cardRunActions.test.tsx`; o texto exibido hoje deve continuar o mesmo onde já está certo.
- Uma ação sugerida errada é pior que nenhuma: em dúvida, o mapa sugere abrir o log em vez de refazer.

## Sinais de pronto

- Todo `RunEndReason` tem causa, texto e ação no mapa; um teste falha se um motivo novo entrar no contrato sem entrada no mapa.
- Card falho por `no_credential`, `runner_outdated` ou `turn_limit` mostra em destaque uma ação diferente de Refazer.
- A execução falha aparece na linha do tempo com a mesma causa do card.

## Perguntas em aberto

Nenhuma. A dúvida da proposta (mostrar a ação também no push de falha) foi resolvida pela recomendação dela: fica para um segundo passo, em "Fora do corte".
