---
slug: followup-suggestions
title: Agente sugere tarefas de acompanhamento ao fim da etapa
task: -
spec: followup-suggestions
branch: feat/followup-suggestions
epic: -
updated: 2026-12-19 13:29
---

# Pipeline: Agente sugere tarefas de acompanhamento ao fim da etapa

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-19 12:25 | analyze/plan.md | `suggestions` (até 5) no `complete_stage`, estado por posição no `report` (molde de `infraPendingDone`); rotas `suggestions/draft` e `suggestions/dismiss` sob `trigger`, com reserva antes do rascunho (molde de `acceptProposal`); `request.followup` no rascunho; `create_card` sai do contrato; kit 9 |
| develop | done    | 2026-12-19 12:57 | develop/handoff.md | `suggestions` no contrato, rotas `suggestions/draft` e `dismiss`, UI no relatório e origem no rascunho, `create_card` fora, kit 9; emulador não rodou (JDK 17) |
| review  | done    | 2026-12-19 13:04 | review/review.md | Nada bloqueante; guard `trigger`, reserva transacional, limites e saída de `create_card` conferidos; 2 ajustes no app (link de origem abaixo de "Pedido", nome de tipo); gates estáticos limpos |
| test    | done    | 2026-12-19 13:29 | test/report.md | Testes verdes (app 2071, api 2738, contrato 918, emulador 218); navegador em claro/escuro/390 px; 2 achados médios (âncora do link de origem não rola, foco perdido após a ação), sem bloqueio |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita em modo board, dentro de um ciclo, sem perguntas. As duas perguntas técnicas da spec seguiram a
  recomendação dela. As decisões estão na seção 13 do plano.
- Sem índice, regra do Firestore, variável de ambiente ou credencial nova.
