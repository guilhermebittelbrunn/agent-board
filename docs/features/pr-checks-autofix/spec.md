---
id: pr-checks-autofix
title: Agente corrige o CI que falhou na PR do card
status: done
value: alto
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, apps/api, apps/app, kit]
depends_on: []
contends_on: [packages/kanban-contract/src/boardConfig.ts, packages/kanban-contract/src/pullRequest.ts]
feature: pr-checks-autofix
updated: 2026-12-09
---

# Agente corrige o CI que falhou na PR do card

> **Resumo**
> - **O quê:** checks da PR em falha disparam sozinhos um comando de correção na branch do card, com teto de tentativas.
> - **Por quê:** hoje o card chega em Aguardando PR com CI vermelho e fica parado até alguém ler o log e arrastar o card de volta.
> - **Status:** `done` · valor alto · esforço M · time
> - **Próximo passo:** nenhum. Entregue pela PR #35 e #53, mergeada em `main` em 2026-12-05; a conferência está na seção "Entrega".

## Problema

O board já reage a conflito com a base (`onConflict`) e a comentário de revisão (`/mediate`), mas não a CI vermelho. Um lint, um teste ou um typecheck que só falha no GitHub Actions deixa a PR presa: o merge exige checks passando, e ninguém é avisado de forma acionável. Num ciclo noturno, a PR fica parada até a manhã por uma correção que o próprio agente faria em poucos turnos.

## O que já existe no repo

- `packages/kanban-contract/src/pullRequest.ts:215-225` — `check_suite_completed` atualiza `checks` da PR.
- `packages/kanban-contract/src/pullRequest.ts:403-421` — `summarizeChecks` devolve `failure` quando algum check falhou.
- `packages/kanban-contract/src/boardConfig.ts:65-80` — `onConflict` (`:76`) como comando opcional da etapa de PR; `pruneConflictRuns` (`pullRequest.ts:284`) e `canRunPrComment` (`pullRequest.ts:394-400`) limitam disparos por janela.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:359` — `onPullRequestComment` é o modelo de disparo vindo de evento da PR.
- **Lacuna:** nenhum gatilho para checks em falha; o agente não recebe o nome nem o resumo do check que quebrou.

## Referências

- Copilot cloud agent, correção de Actions em um clique: https://github.blog/changelog/2026-05-18-one-click-fixes-for-failing-actions-with-copilot-cloud-agent/ (coletado em 2026-12-02)
- Agent Merge: https://github.blog/changelog/2026-10-28-agent-merge-watches-and-fixes-pull-requests-in-the-cloud
- Regras de PR do board: `docs/board/DECISIONS.md` (merge nunca automático)

## Proposta — corte de MVP

- [x] Campo opcional `onChecksFailed` (comando) na etapa de PR do `board.yml`; sem ele, nada muda.
- [x] Quando todos os checks da cabeça atual terminam e o resumo é `failure`, o board dispara o comando com gatilho novo `pr_checks`, uma vez por SHA de cabeça.
- [x] Teto de tentativas por PR (padrão 2); passado o teto, o card vai para "esperando você" com o nome dos checks que falharam.
- [x] `get_card` traz, na PR, os checks com falha (app, nome, conclusão, SHA) como dado; o agente lê o log com as próprias ferramentas.
- [x] O kit ganha um comando de correção de CI que reproduz o check localmente, corrige e dá push na branch do card, sem merge.
- [x] A linha do tempo do card registra cada disparo e o resultado.

### Fora do corte

- Merge automático depois de verde: contraria a decisão "merge nunca automático".
- Ler o log do Actions pela API do board: o agente usa `gh run view --log-failed` no próprio ambiente.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | `onChecksFailed`, gatilho `pr_checks`, regra de quando disparar e teto |
| `packages/sdk` | Nenhum, além do campo de checks já exposto |
| `apps/api` | Orquestrador reage ao resumo `failure` vindo do webhook e do sync da PR |
| `apps/app` | Selo e texto do disparo na linha do tempo; aviso quando o teto estoura |
| Infra/env | GitHub App já assina `check_suite`; o agente precisa de `gh` com leitura de Actions |

## Riscos e trade-offs

- Check instável (flaky) gasta tentativas à toa; o teto por PR limita o gasto.
- Disparar enquanto outro check ainda roda corrige pela metade; por isso o gatilho espera todos os checks da cabeça terminarem.

## Sinais de pronto

- Uma PR com lint quebrado recebe um commit de correção sem ninguém arrastar o card, e os checks ficam verdes.
- Uma PR que continua vermelha depois de duas tentativas para em "esperando você" com o nome do check.

## Perguntas em aberto

- Ligado por padrão no kit ou opt-in? — **recomendação:** opt-in, com o comando já presente no kit.
- Teto padrão? — **recomendação:** 2 tentativas por PR, zerando quando uma pessoa dá push.

## Entrega parcial

Conferida no código em 2026-12-03 pelo `/spec --sync`, depois do merge da PR #35 (`66ccbee`). Quatro dos seis itens do
corte estão no código; a spec fica `in-progress` e não é arquivada.

| item do corte | situação | evidência |
|---------------|----------|-----------|
| `onChecksFailed` opcional | entregue, desligado | `boardConfig.ts:77`; comentado em `.kanban/board.yml:61` e `kit/.kanban/board.yml:63` |
| disparo `pr_checks` uma vez por SHA, com os checks assentados | entregue | `pullRequest.ts:337-372`; reivindicação em transação em `apps/api/(shared)/lib/pull-request-checks.ts:74-124`; webhook em `pull-request-webhook.ts:268-269` e sync em `tick-safely.ts:40` |
| teto por PR e "esperando você" | entregue | `boardConfig.ts:17` (`DEFAULT_CHECK_FIX_RUNS_PER_PR = 2`); `pull-request-checks.ts:104-108`; push de pessoa zera em `pull-request-webhook.ts:248` |
| `failedChecks` no `get_card` | entregue | `apps/api/(shared)/lib/agent-contract/agent-card-view.ts:174-183` |
| comando de correção de CI no kit | ausente | não há `fix-checks` em `.claude/commands/`, `kit/.claude/commands/` nem `kit/commands/`; `kit/apply.mjs:17` copia só `resolve-conflicts.md` |
| linha do tempo com disparo e resultado | parcial | o disparo e o estouro do teto entram (`pull-request-checks.ts:166-177`, `:190-197`); o resultado da run de correção não, e o texto está fixo em português na API (`pull-request-events.ts:29-36`) |

O que a fatia 2 precisa entregar: o `/fix-checks` em `kit/.claude/commands/` e em `.claude/commands/`, a cópia dele pelo
`apply.mjs`, a permissão de `gh run view` na lista do runner, o registro do resultado da run na linha do tempo e um card
de exemplo `qa-pr-checks-failing` no emulador. Sem o comando, ligar `onChecksFailed` dispara algo que nenhum repositório
importado tem; o board de exemplo do emulador já liga o campo (`github-sample-repositories.ts:70`).

Deriva aceita como melhor que o texto: o disparo usa `failedChecks` (exclui `cancelled` e `action_required`) em vez de
`summarizeChecks === "failure"`, tem um fusível de 10 disparos por dia por board, pula PR em conflito, card dentro de
ciclo e card com run ativa, e o teto virou `limits.maxCheckFixRunsPerPr` do board em vez de campo da etapa.

## Entrega

Fechada na auditoria de 2026-12-09, no código de `main` em `498c2332`. A PR #35 (2026-12-02) entregou os quatro
primeiros itens, conferidos na "Entrega parcial" acima. A PR #53, da
[`runner-corrigindo-pipiline-hoje-ja`](../runner-corrigindo-pipiline-hoje-ja/spec.md), mergeada em 2026-12-05, entregou
o resto: o comando `/fix-checks` no kit e neste repositório, a cópia dele pelo `apply.mjs`, os subcomandos de leitura
do `gh` liberados no runner e o resultado da correção no card. A evidência por item está na seção "Entregues" do
[`AUDIT.md`](../../../specs/reference/AUDIT.md#entregues).

O `STATE.md` da `runner-corrigindo-pipiline-hoje-ja` previa marcar esta spec como `superseded`. A auditoria a arquivou
como `done`: o corte inteiro está no código, e `superseded` deixaria em `specs/` uma spec já entregue.

O que saiu diferente do texto acima, além da deriva já registrada na "Entrega parcial":

- O board grava sozinho cada disparo e o resultado "nada corrigível", com o motivo de cada check. Quando há push, o
  resultado chega pelo `post_update` e pelo relatório que o `/fix-checks` manda o agente escrever; o app não mostra o
  `checksReport` com `pushed: true`.
- O `onChecksFailed` só é lido na etapa de PR, embora o schema aceite o campo em qualquer etapa.
