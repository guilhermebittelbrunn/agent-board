---
slug: followup-suggestions
title: Agente sugere tarefas de acompanhamento ao fim da etapa
task: -
spec: followup-suggestions
branch: feat/followup-suggestions
epic: -
updated: 2026-12-19 14:21
---

# Pipeline: Agente sugere tarefas de acompanhamento ao fim da etapa

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-19 12:25 | analyze/plan.md | `suggestions` (até 5) no `complete_stage`, estado por posição no `report` (molde de `infraPendingDone`); rotas `suggestions/draft` e `suggestions/dismiss` sob `trigger`, com reserva antes do rascunho (molde de `acceptProposal`); `request.followup` no rascunho; `create_card` sai do contrato; kit 9 |
| develop | done    | 2026-12-19 14:05 | develop/handoff.md | `suggestions` no contrato, rotas `suggestions/draft` e `dismiss`, UI no relatório e origem no rascunho, `create_card` fora, kit 9; emulador não rodou (JDK 17) |
| review  | done    | 2026-12-19 14:03 | review/review.md | Terceira passada: o alvo do hash sobrevive à repetição do efeito no StrictMode; o vínculo com o alvo é desfeito quando a contagem de eventos muda, para apagar um comentário não voltar ao relatório; gates estáticos limpos |
| test    | done    | 2026-12-19 14:20 | test/report.md | Rodada 3: âncora do link de origem leva ao relatório no clique (1280 e 390 px, claro e escuro, dev); foco e comentar/apagar confirmados; produção 🔒 não medida. Testes verdes (app 2085, api 2738, emulador 218) |
| observe | done    | 2026-12-19 14:21 | observacao.md   | Observação final: sugestões no relatório viram rascunho com origem, sem duplicar; alerta ao CTO sobre a reserva presa se o servidor cair no clique |

## Notas

- Análise feita em modo board, dentro de um ciclo, sem perguntas. As duas perguntas técnicas da spec seguiram a
  recomendação dela. As decisões estão na seção 13 do plano.
- Sem índice, regra do Firestore, variável de ambiente ou credencial nova.
