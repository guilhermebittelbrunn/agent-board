---
slug: run-session-log
title: Execuções do card com o registro da sessão do agente
task: -
spec: run-session-log
branch: feat/run-session-log
epic: -
updated: 2026-12-03 11:53
---

# Pipeline: execuções do card com o registro da sessão do agente

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-03 10:41 | analyze/plan.md | Coleção `runSession` (um doc por run, até 600 eventos e 700 KB, TTL de 30 dias) alimentada pelo heartbeat e pelo `finish` com `seq` idempotente; máscara de segredos no contrato com cópia no runner; `GET .../runs` e `GET .../runs/[runId]/session` com `view`; aba Execuções no card com poll de 15 s só na run viva |
| develop | done    | 2026-12-03 11:30 | develop/handoff.md | Contrato, SDK, API (runSession, rotas GET), runner (resumo mascarado no heartbeat e no finish), aba Execuções e i18n implementados; typecheck, lint e testes passam; teste de emulador escrito, não rodado (JDK 17) |
| review  | done    | 2026-12-03 11:53 | review/review.md | Sem bloqueante; corrigidos o `runSession` vazio criado por `finish` sem eventos e o lote sem teto de bytes (413 no heartbeat); typecheck 6/6, `pnpm check` e `apiErrorCodes` limpos; merge da base abortado por conflito (pendência) |
| test    | pending | -                | -               | -                |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Plano feito em modo board, sem perguntas: as vinte decisões estão na seção 11 do plano, com a regra usada.
- O cálculo de leituras e escritas está na seção 2.4 do plano. A cota de 20 mil escritas por dia veio da spec e da
  página de cotas citada na `firestore-read-budget`; não foi reconferida nesta análise.
