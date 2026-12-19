---
slug: followup-suggestions
title: Agente sugere tarefas de acompanhamento ao fim da etapa
task: -
spec: followup-suggestions
branch: feat/followup-suggestions
epic: -
updated: 2026-12-19 14:03
---

# Pipeline: Agente sugere tarefas de acompanhamento ao fim da etapa

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-19 12:25 | analyze/plan.md | `suggestions` (até 5) no `complete_stage`, estado por posição no `report` (molde de `infraPendingDone`); rotas `suggestions/draft` e `suggestions/dismiss` sob `trigger`, com reserva antes do rascunho (molde de `acceptProposal`); `request.followup` no rascunho; `create_card` sai do contrato; kit 9 |
| develop | done    | 2026-12-19 14:05 | develop/handoff.md | `suggestions` no contrato, rotas `suggestions/draft` e `dismiss`, UI no relatório e origem no rascunho, `create_card` fora, kit 9; emulador não rodou (JDK 17) |
| review  | done    | 2026-12-19 14:03 | review/review.md | Terceira passada: o alvo do hash sobrevive à repetição do efeito no StrictMode; o vínculo com o alvo é desfeito quando a contagem de eventos muda, para apagar um comentário não voltar ao relatório; gates estáticos limpos |
| test    | blocked | 2026-12-19 13:58 | test/report.md | Rodada 2: foco corrigido; âncora do link de origem ainda cai no fim da lista ao clicar em desenvolvimento (StrictMode repete o efeito e zera o hash), só a recarga funciona; produção não medida. Testes verdes (app 2081, emulador 218) |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Análise feita em modo board, dentro de um ciclo, sem perguntas. As duas perguntas técnicas da spec seguiram a
  recomendação dela. As decisões estão na seção 13 do plano.
- Sem índice, regra do Firestore, variável de ambiente ou credencial nova.
