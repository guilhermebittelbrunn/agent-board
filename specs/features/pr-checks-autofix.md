---
id: pr-checks-autofix
title: Agente corrige o CI que falhou na PR do card
status: in-progress
value: alto
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, apps/api, apps/app, kit]
depends_on: []
contends_on: [packages/kanban-contract/src/boardConfig.ts, packages/kanban-contract/src/pullRequest.ts]
feature: pr-checks-autofix
updated: 2026-12-02
---

# Agente corrige o CI que falhou na PR do card

> **Resumo**
> - **O quê:** checks da PR em falha disparam sozinhos um comando de correção na branch do card, com teto de tentativas.
> - **Por quê:** hoje o card chega em Aguardando PR com CI vermelho e fica parado até alguém ler o log e arrastar o card de volta.
> - **Status:** `in-progress` · valor alto · esforço M · time
> - **Próximo passo:** `/develop`

## Problema

O board já reage a conflito com a base (`onConflict`) e a comentário de revisão (`/mediate`), mas não a CI vermelho. Um lint, um teste ou um typecheck que só falha no GitHub Actions deixa a PR presa: o merge exige checks passando, e ninguém é avisado de forma acionável. Num ciclo noturno, a PR fica parada até a manhã por uma correção que o próprio agente faria em poucos turnos.

## O que já existe no repo

- `packages/kanban-contract/src/pullRequest.ts:206-216` — `check_suite_completed` atualiza `checks` da PR.
- `packages/kanban-contract/src/pullRequest.ts:289-307` — `summarizeChecks` devolve `failure` quando algum check falhou.
- `packages/kanban-contract/src/boardConfig.ts:59-74` — `onConflict` como comando opcional da etapa de PR; `pruneConflictRuns` e `canRunPrComment` (`pullRequest.ts:275-288`) limitam disparos por janela.
- `apps/api/(shared)/lib/orchestrator/orchestrator.ts:329` — `onPullRequestComment` é o modelo de disparo vindo de evento da PR.
- **Lacuna:** nenhum gatilho para checks em falha; o agente não recebe o nome nem o resumo do check que quebrou.

## Referências

- Copilot cloud agent, correção de Actions em um clique: https://github.blog/changelog/2026-05-18-one-click-fixes-for-failing-actions-with-copilot-cloud-agent/ (coletado em 2026-12-02)
- Agent Merge: https://github.blog/changelog/2026-10-28-agent-merge-watches-and-fixes-pull-requests-in-the-cloud
- Regras de PR do board: `docs/board/DECISIONS.md` (merge nunca automático)

## Proposta — corte de MVP

- [ ] Campo opcional `onChecksFailed` (comando) na etapa de PR do `board.yml`; sem ele, nada muda.
- [ ] Quando todos os checks da cabeça atual terminam e o resumo é `failure`, o board dispara o comando com gatilho novo `pr_checks`, uma vez por SHA de cabeça.
- [ ] Teto de tentativas por PR (padrão 2); passado o teto, o card vai para "esperando você" com o nome dos checks que falharam.
- [ ] `get_card` traz, na PR, os checks com falha (app, nome, conclusão, SHA) como dado; o agente lê o log com as próprias ferramentas.
- [ ] O kit ganha um comando de correção de CI que reproduz o check localmente, corrige e dá push na branch do card, sem merge.
- [ ] A linha do tempo do card registra cada disparo e o resultado.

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
