---
slug: run-permission-denials
title: Permissões negadas da execução aparecem no card
task: -
spec: run-permission-denials
branch: feat/run-permission-denials
epic: -
updated: 2026-12-20 18:10
---

# Pipeline: permissões negadas da execução aparecem no card

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-20 12:35 | analyze/plan.md | Evento `kind: "denial"` no registro da sessão (ferramenta, trecho mascarado, `blockedBy` runner/repositório, regras de allow exatas), deduplicado por `tool_use_id`; contagem `permissionDenials` no `run` pelo heartbeat e `finish`; nota de `finish` e `failureSummary` citam a contagem; bloco "Permissões negadas" no registro com `RunnerCommandLine` para copiar |
| develop | done    | 2026-12-20 12:52 | develop/handoff.md | Evento `denial` no contrato, contagem `permissionDenials` no run, classificação e regras de allow no runner, bloco "Permissões negadas" no card; gates verdes, `claude -p` real e visual ficam para o /test |
| review  | done    | 2026-12-20 13:01 | review/review.md | Sem bloqueante; duas correções no runner (regra repetida, parte com barra invertida) e o título do bloco em `h4`; sete itens para o /test medir, a começar pelo formato real do `permission_denied` |
| test    | done    | 2026-12-20 18:07 | test/report.md  | `claude -p` real confirma o evento e o `result`; tela em claro, escuro e 390 px ok; 3 testes novos, suíte verde; achados médios: recusa de hook sugere regra inútil e frase "saíram do registro" em execução viva |
| observe | done    | 2026-12-20 18:10 | observacao.md   | Negações da execução aparecem no card com a regra pronta para copiar; aviso de publicar a API antes do runner e recusa de hook ainda sugerindo regra |

## Notas

- Plano feito em modo board, dentro de um ciclo, sem perguntas: as 14 decisões estão na seção 11 do plano, com a regra
  usada.
- O formato completo do evento `system/permission_denied` não está documentado. O plano depende só do `tool_use_id`, e
  o `/test` confere com um `claude -p` real (fluxo F5 da seção 8).
- A API precisa ir ao ar antes do runner atualizado (seção 4 do plano).
