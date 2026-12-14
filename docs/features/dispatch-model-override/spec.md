---
id: dispatch-model-override
title: Escolher modelo e esforço ao disparar ou refazer uma etapa
status: done
value: médio
effort: P
audience: time
phase: 2
area: [packages/kanban-contract, apps/api, apps/app, packages/sdk]
depends_on: []
contends_on: ["packages/kanban-contract/src/requestedExecutor.ts"]
feature: dispatch-model-override
updated: 2026-12-11
---

# Escolher modelo e esforço ao disparar ou refazer uma etapa

> **Resumo**
> - **O quê:** no mesmo lugar em que se escolhe onde a etapa roda, dá para trocar o modelo (`opus`, `sonnet`, `haiku`) e o esforço só para aquela execução.
> - **Por quê:** quando uma etapa falha ou volta com rework, a saída mais comum é tentar de novo com mais capacidade; hoje isso exige um commit no `board.yml` que vale para todos os cards.
> - **Status:** `done` · valor médio · esforço P · time
> - **Próximo passo:** nenhum; entregue na branch `feat/dispatch-model-override`

## Problema

Cada etapa tem modelo e esforço fixos no `.kanban/board.yml` (padrão `sonnet` e `medium`). Isso funciona para o caso comum, mas não para a exceção: a spec difícil cujo `/develop` voltou com rework duas vezes, ou a revisão simples que não precisa de `opus`. Mudar o arquivo mexe no board inteiro, passa por PR e precisa ser desfeito depois. Na prática a pessoa aceita o retrabalho ou move o card para fora do board. A `stage-rerun-feedback` já deixa dizer *o que* refazer; falta dizer *com quê*.

## O que já existe no repo

- `packages/kanban-contract/src/boardConfig.ts:116-117` — `model` e `effort` por etapa, com padrão `sonnet` e `medium`.
- `apps/runner/src/session.ts:149-152` — o runner passa `--model` e `--effort` do job ao `claude -p`.
- `packages/kanban-contract/src/requestedExecutor.ts:3-5` — a escolha por disparo já existe para o executor (`auto`, `local`, `cloud`), vinda da `stage-executor-choice`.
- `apps/api/app/(routes)/boards/[id]/stage-settings/route.ts:16` — a configuração no board cobre limites, aprovação e cores; modelos ficam só no `board.yml`.
- **Lacuna:** o disparo não aceita modelo nem esforço; a run sempre herda os da etapa.

## Referências

- `--model` e `--effort` valem só para a sessão iniciada com eles, e `-p` aceita todas as opções da CLI — https://code.claude.com/docs/en/cli-reference e https://code.claude.com/docs/en/model-config (consultados em 2026-12-10).
- Decisão de custo em `docs/board/DECISIONS.md` ("Quanto custa rodar"): trocar para `opus` em toda etapa pesa na assinatura, por isso a troca é por execução e não por board.

## Proposta — corte de MVP

- [ ] O diálogo de disparo e o de refazer etapa mostram modelo e esforço, já preenchidos com os da etapa.
- [ ] A troca vale só para aquela run; a run guarda o que foi usado, e a linha do tempo mostra quando difere do padrão.
- [ ] A API valida contra os mesmos enums do contrato e exige o mesmo papel do disparo.
- [ ] Ciclos e disparos automáticos (`pr_checks`, comentário de PR) continuam usando o padrão da etapa.

### Fora do corte

- Trocar o padrão da etapa pela tela do board: continua no `board.yml`.
- Escolher modelo por card para todas as etapas seguintes.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | `model` e `effort` opcionais no pedido de disparo; campo na run |
| `packages/sdk` | parâmetros novos nas ações de disparo e refazer |
| `apps/api` | rotas `run-now`, `move` e reabertura aceitam e gravam a troca; job usa a da run |
| `apps/app` | dois campos no diálogo de disparo; selo na linha do tempo |
| Infra/env | nenhum; tarefa agendada da nuvem precisa aceitar modelo por disparo (conferir no `/analyze`) |

## Riscos e trade-offs

- Mais um controle no diálogo de disparo. Recolher em "Avançado" mantém o caminho comum de um clique.
- `max`/`xhigh` dependem do modelo; a combinação inválida precisa de erro com `error.code`, não de falha da CLI.

## Sinais de pronto

- Refazer um `/develop` com `opus` e `high` gera uma run cujo comando no runner leva esses valores, e a linha do tempo mostra a troca.

## Perguntas em aberto

- Quem pode trocar o modelo: qualquer papel que dispara ou só `admin`? — **recomendação:** qualquer papel que dispara, igual à escolha do executor. Nenhuma seção depende do contrário; se a escolha for "só `admin`", muda apenas o guard da API e a visibilidade dos campos no diálogo.

## Entrega

Branch `feat/dispatch-model-override`, PR ainda não aberta. Os quatro itens do corte foram conferidos no código e no `/test`:

- Diálogo de disparo e de refazer com modelo e esforço numa seção recolhida, já preenchidos com os da etapa (`TriggerStageDialog.tsx`, `StageRunDialogs.tsx`).
- A troca vale só para a run: `modelOverride` fica na run e no evento de ação, e a linha do tempo mostra um selo quando difere do padrão. Retry, `usage_limit` e retomada depois de resposta herdam a troca.
- `POST .../runs` valida `model` e `effort` contra os enums de `@repo/kanban-contract` e exige o mesmo papel do disparo; não há `error.code` novo.
- Ciclos e disparos automáticos seguem o padrão da etapa.

Ficam 🔒 no `/test`: o 403 de `viewer` ao vivo (só teste de rota) e o runner real com `--model` e `--effort`.
