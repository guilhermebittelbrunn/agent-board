---
id: base-ci-after-merge
title: Card concluído avisa quando o CI da base quebra depois do merge
status: done
value: médio
effort: M
audience: time
phase: 3
area: [packages/kanban-contract, apps/api, apps/app]
depends_on: []
contends_on: ["apps/api/(shared)/lib/pull-request/pull-request-webhook.ts"]
feature: base-ci-after-merge
updated: 2026-12-16
---

# Card concluído avisa quando o CI da base quebra depois do merge

> **Resumo**
> - **O quê:** depois do merge, o board acompanha os checks do commit de merge na branch base; se algum falhar, o card concluído ganha um selo, quem disparou recebe notificação e o card oferece "Abrir card de correção".
> - **Por quê:** com specs andando em paralelo, duas PRs verdes isoladas podem quebrar a base juntas, e hoje ninguém fica sabendo pelo board.
> - **Status:** `done` · valor médio · esforço M · time
> - **Próximo passo:** nenhum, entregue na branch `feat/base-ci-after-merge`

## Problema

O ciclo roda várias specs em paralelo e cada uma passa no CI da própria PR. Depois do merge, a combinação delas na base pode falhar: dois cards alteram o mesmo contrato, um teste depende de outro, um merge automático resolveu conflito errado. O board move o card para Concluído no merge e para de olhar. A pessoa descobre o vermelho na base quando o próximo card falha nos checks por motivo que não é dele, e o `/fix-checks` desse card tenta consertar o que não é seu.

## O que já existe no repo

- `apps/api/(shared)/lib/pull-request/pull-request-webhook.ts:183` — `parseCheckSuite` ignora a suite sem PR associada, que é o caso do commit na base.
- `apps/api/(shared)/lib/orchestrator/decide.ts:333` — a correção automática de checks só vale com a PR aberta.
- `apps/api/(shared)/lib/board-notifications.ts:352` — `notifyPullRequest` já notifica eventos de PR.
- **Lacuna:** nada liga o resultado do CI da base ao card que acabou de ser mergeado.

## Referências

- Webhook `check_suite` e API de Checks do GitHub: `pull_requests` lista só PRs com a mesma head; o commit de merge na base chega com a lista vazia. [GitHub webhooks](https://docs.github.com/en/webhooks/webhook-events-and-payloads?actionType=closed). Consultado em 2026-12-15.
- `pr-checks-autofix` e `pr-check-links` (aceitas) cobrem a PR aberta; esta spec cobre o depois.

## Proposta — corte de MVP

- [ ] No merge, o board guarda no card o sha do commit de merge e a branch base.
- [ ] Uma `check_suite` concluída na branch base cujo sha bate com o de um card concluído atualiza o card: verde não muda nada; falha grava "CI da base falhou depois do merge" com o nome e o link do check.
- [ ] O card concluído com falha na base mostra um selo `negative` e um evento na linha do tempo; quem disparou a última etapa recebe notificação.
- [ ] O card oferece "Abrir card de correção", que cria um rascunho com o link do check e a referência do card de origem. Não dispara nada sozinho.
- [ ] O acompanhamento acaba no primeiro resultado da base ou em 24 horas.

### Fora do corte

- Correção automática na base: o agente não deve commitar em branch protegida, e abrir PR sozinho foge da regra.
- Detectar qual de dois cards mergeados juntos quebrou a base; os dois ganham o aviso.

## Impacto por camada

| Camada | Impacto |
|--------|---------|
| `packages/kanban-contract` | estado "CI da base" no card concluído; regra de quando o acompanhamento termina |
| `packages/sdk` | campo novo no DTO do card |
| `apps/api` | parser aceita a suite da base e casa pelo sha; notificação; ação de abrir rascunho |
| `apps/app` | selo, evento na linha do tempo e botão de correção |
| Infra/env | o GitHub App já assina `Check suite` (T4 do backlog confirma a assinatura) |

## Riscos e trade-offs

- Merge com squash gera um sha novo; o board precisa ler o `merge_commit_sha` do evento de fechamento, não a head da PR.
- Base com CI instável vai gerar avisos falsos; o card de correção é opcional justamente por isso.

## Sinais de pronto

- Um card mergeado cujo commit de merge falha no CI da base mostra o selo e o link do check em até um minuto após o webhook.
- Com o CI da base verde, o card não muda.

## Perguntas em aberto

- Notificar só quem disparou ou todos os membros com papel `trigger`? — **recomendação:** só quem disparou a última etapa.
