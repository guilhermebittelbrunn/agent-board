---
slug: webhook-delivery-dedup
title: Entrega do webhook do GitHub processada uma vez só
task: -
spec: webhook-delivery-dedup
branch: -
epic: -
updated: 2026-12-02 02:30
---

# Pipeline: entrega do webhook do GitHub processada uma vez só

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-02 02:12 | analyze/plan.md | Coleção `webhookDelivery` com TTL de 7 dias; a rota do webhook ignora a entrega de PR repetida e grava o id só depois de processar com efeito |
| develop | done    | 2026-12-02 02:19 | develop/handoff.md | Repositório `webhookDelivery`, rota checa antes e grava depois; falha na checagem vira 503 `GITHUB_WEBHOOK_PROCESSING_FAILED` em vez de 500 (desvio do plano) |
| review  | done    | 2026-12-02 02:24 | review/review.md | Sem bloqueante; a corrida entre entregas simultâneas adia um segundo `/mediate` em vez de recusar (decisão em aberto); prazo do TTL corrigido no `PRE-PRODUCTION.md`; branch proposta `api/feat/webhook-delivery-dedup` |
| test    | done    | 2026-12-02 02:30 | test/report.md  | Os 4 itens medidos no emulador: repetição responde `repeated: true` sem segunda run; `create()` real devolve `duplicate`; corrida simultânea confirma o limite (segundo `/mediate` adiado); teste de emulador do repositório criado; `pnpm test` da raiz verde |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita dentro de um `/cycle` autônomo: as decisões D1 a D8 do plano foram tomadas pela política, pela spec ou pelo menor impacto, sem pergunta.
- `docs/board/ARCHITECTURE.md` tem mudança não commitada de outra feature; esta só acrescenta uma linha na tabela de coleções.
