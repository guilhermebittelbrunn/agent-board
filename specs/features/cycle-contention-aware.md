---
id: cycle-contention-aware
title: Ciclo não roda em paralelo duas specs que mexem nos mesmos arquivos
status: in-progress
value: médio
effort: P
audience: time
phase: 3
area: [packages/kanban-contract, apps/api, apps/app]
depends_on: []
contends_on: ["apps/api/(shared)/lib/orchestrator/cycle.ts", "packages/kanban-contract/src/specFrontmatter.ts"]
feature: cycle-contention-aware
updated: 2026-12-10
---

# Ciclo não roda em paralelo duas specs que mexem nos mesmos arquivos

> **Resumo**
> - **O quê:** num ciclo com concorrência 2, o board escolhe a próxima spec entre as que não disputam arquivos (`contends_on`) com a que já está rodando; sem candidata livre, espera a vaga.
> - **Por quê:** duas specs que alteram o mesmo arquivo em paralelo terminam em PRs que conflitam entre si, e a segunda volta para `onConflict` ou para a pessoa.
> - **Status:** `in-progress` · valor médio · esforço P · time · plano em [`docs/features/cycle-contention-aware/analyze/plan.md`](../../docs/features/cycle-contention-aware/analyze/plan.md)
> - **Próximo passo:** `/develop`

## Problema

O ciclo do board aceita concorrência 1 ou 2. Com 2, ele pega o próximo item pendente pela ordem, sem olhar o que cada spec vai tocar. O frontmatter das specs já declara `contends_on` (os arquivos existentes que a spec altera), e o `/cycle` local só monta lote com `contends_on` disjunto, porque `depends_on` vazio modela ordem, não contenção. O board ignora o campo. Duas specs que mexem no mesmo componente rodam juntas, e a que chega depois na base gasta uma etapa de resolução de conflito ou para o ciclo.

## O que já existe no repo

- `apps/api/(shared)/lib/orchestrator/cycle.ts:487-495`: `hasIdleSlot` libera vaga só pela contagem de itens `running` contra `cycle.options.concurrency`.
- `packages/kanban-contract/src/cycle.ts:43`: concorrência `1 | 2`.
- `packages/kanban-contract/src/specFrontmatter.ts:3-8` e `:145-161`: o parser do board lê `id`, `title`, `status` e `depends_on`; `contends_on` é descartado.
- `.claude/cycle-policy.md:157` e `.claude/commands/cycle.md:97`: no `/cycle` local, lote só com `contends_on` disjunto.
- `apps/api/(shared)/lib/pull-request/pull-request-conflict.ts:44-53`: o remédio atual é o `onConflict`, que só age depois que o conflito já existe.
- **Lacuna:** o ciclo do board não lê nem usa `contends_on`.

## Referências

- Estudo com PRs de agentes de IA: fluxos independentes geram conflito textual em 19,8% dos pares. https://arxiv.org/pdf/2607.04697 (preprint, consultado em 2026-12-10). Outro preprint achou 47,3% dos conflitos mesmo com arquivos disjuntos: https://arxiv.org/pdf/2610.04779 (consultado em 2026-12-10). Os dois são estudos únicos; o número dá a ordem de grandeza, e o segundo mostra que `contends_on` reduz conflito, mas não o elimina.
- Relatos de uso com worktrees em paralelo apontam a divisão de arquivos antes do disparo como o que torna conflito raro: https://dev.to/yureki_lab/how-i-run-multiple-claude-code-agents-in-parallel-without-collisions-3pbk (consultado em 2026-12-10).

## Proposta — corte de MVP

- [ ] O parser do contrato lê `contends_on` (lista de caminhos; ausente vale lista vazia).
- [ ] Ao abrir uma vaga, o ciclo escolhe o primeiro item pendente cujos arquivos não se cruzam com os dos itens em andamento; se nenhum servir, a vaga espera.
- [ ] A tela do ciclo mostra, no item que espera, com qual spec ele disputa arquivos.
- [ ] Com concorrência 1, nada muda.

### Fora do corte

- Inferir os arquivos pelo plano do `/analyze` quando a spec não declara `contends_on`.
- Aplicar a mesma regra a disparos manuais fora de ciclo.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | `contendsOn` no frontmatter parseado; função pura de escolha do próximo item |
| `packages/sdk` | motivo de espera no item do ciclo |
| `apps/api` | `cycle.ts` usa a função na abertura de vaga |
| `apps/app` | texto do motivo de espera na tela do ciclo |
| Infra/env | nenhum |

## Riscos e trade-offs

- `contends_on` é declarado à mão e pode estar errado ou vazio. Spec sem o campo continua paralelizável como hoje.
- Pular a ordem do ciclo para achar uma spec livre muda a prioridade. A alternativa seria esperar sempre; o corte escolhe pular para não desperdiçar a vaga.

## Sinais de pronto

- Um ciclo com três specs, das quais as duas primeiras declaram o mesmo arquivo, roda a primeira e a terceira juntas e a segunda depois.

## Perguntas em aberto

Nenhuma. A dúvida da proposta (pular a ordem para ocupar a vaga ou esperar a spec seguinte da fila) ficou resolvida pela recomendação que veio com ela: pular, e mostrar o motivo da espera na tela do ciclo. Está no corte acima.
