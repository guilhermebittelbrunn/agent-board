---
slug: stage-result-badge
title: Resultado da etapa no card
task: -
spec: stage-result-badge
branch: feat/stage-result-badge
epic: -
updated: 2026-12-11 10:39
---

# Pipeline: Resultado da etapa no card

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-11 08:42 | analyze/plan.md | `result` opcional (`label` até 40, `tone` em 4 valores) no `complete_stage`; mapa `stageResults` por etapa gravado na transação do `finishOnCard`; selo do mais recente no quadro (Concluído e Descartados inclusive), slot e ordem por `tone` na Lista, bloco por etapa no detalhe; kit 7 |
| develop | done    | 2026-12-11 09:42 | develop/handoff.md | `result` no contrato, `stageResults` gravado na transação do `finishOnCard`, selo no quadro, ordem e slot na Lista, bloco no detalhe, kit 7; emulador não rodou (JDK 17) |
| review  | done    | 2026-12-11 09:58 | review/review.md | Sem bloqueante; slot do selo na Lista passa a existir só em quadro com resultado; emulador e gravação real ficam para o `/test` |
| test    | done    | 2026-12-11 10:40 | test/criterios-aceite.md | Suíte e emulador (JDK 21) passam; gravação real, selo, Lista e detalhe confirmados no navegador em claro, escuro e 390 px; 2 testes novos da Lista. Desvio médio: selo da Lista alinha a ±10 px. Sem `test/report.md` (gravação bloqueada pela ferramenta); `viewer` e `caution` ficam 🔒 |
| observe | done    | 2026-12-11 10:39 | observacao.md   | Observação para o card: o resultado da etapa vira selo no quadro, na Lista (com ordenação) e no detalhe; aviso para atualizar a configuração dos repositórios já importados |

## Notas

- Análise feita em modo board, sem perguntas. As 17 decisões estão na seção 11 do plano, com a regra usada e a
  marca de produto.
- Sem índice, regra do Firestore, variável de ambiente ou mudança de CSP. Card antigo é lido com
  `stageResults: []`, sem migração.
- `label` acima de 40 caracteres é recusado com 400 `VALIDATION_FAILED`, como todo texto do contrato dos agentes
  (decisão D3).
