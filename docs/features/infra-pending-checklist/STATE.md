---
slug: infra-pending-checklist
title: Pendências de infraestrutura no card, marcáveis e lembradas antes do merge
task: -
spec: infra-pending-checklist
branch: feat/infra-pending-checklist
epic: -
updated: 2026-12-11 08:36
---

# Pipeline: Pendências de infraestrutura no card, marcáveis e lembradas antes do merge

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-10 13:15 | analyze/plan.md | `infraPendingDone` por posição no `report` (molde de `decisionReviews`); `POST .../infra-pending` sob `trigger`; lista no relatório, no painel da PR, na confirmação do merge (só abertas) e no ciclo; ações novas na linha do tempo; regra do kit em qualquer etapa, `KIT_VERSION` 7 |
| develop | done    | 2026-12-10 13:31 | develop/handoff.md | Contrato, SDK, rota `infra-pending`, lista no relatório/painel da PR/ciclo, bloco no diálogo do merge, i18n e kit 7; typecheck, `pnpm check` e testes verdes; teste de emulador escrito e não rodado |
| review  | done    | 2026-12-10 13:35 | review/review.md | Sem bloqueio; duas correções leves (aria-describedby, texto de comentário); gates estáticos verdes |
| test    | done    | 2026-12-10 18:30 | test/report.md | Todos os testes verdes (app 1785, api 2338, contrato 746, emulador ok); CA12 (tema/mobile) e passada no navegador não verificados |
| observe | done    | 2026-12-11 08:36 | observacao.md | Observação para o card: pendências no relatório, marcáveis no painel da PR e listadas no merge; avisa QA sobre tema claro/escuro e 390 px |

## Notas

- Análise feita em modo board, dentro de um ciclo, sem perguntas. As duas perguntas da spec seguiram a
  recomendação dela (merge só lista; ciclo usa a mesma marca). As decisões estão na seção 13 do plano.
- Sem índice, regra do Firestore, variável de ambiente ou credencial nova.
