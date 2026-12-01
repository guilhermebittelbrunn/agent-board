---
slug: board-flow-reliability
title: Fluxo do board mais confiável e mais legível
task: -
spec: -
branch: feat/board-flow-reliability
epic: -
updated: 2026-11-30 18:55
---

# Pipeline: Fluxo do board mais confiável e mais legível

| etapa   | status      | quando           | artefato | resumo (1 linha) |
|---------|-------------|------------------|----------|------------------|
| analyze | done        | 2026-11-30 15:45 | analyze/plan.md | Diagnóstico da descoberta que falhava (runner antigo recusa `slug` vazio) e da sessão expirada (ID token vencido no header), e plano em quatro frentes |
| develop | done        | 2026-11-30 17:00 | develop/handoff-frente-{a,b,c,d}.md | Runner com versão e capacidades, retries com espera, vez de quem no card, conflito automático, notificações, prints no Storage, selo de runners, ajuda na Configuração e abas corrigidas |
| review  | done        | 2026-11-30 17:40 | develop/handoff-frente-{a,b,d}.md | Revisão independente: 1 bloqueante (git fetch/merge negados ao runner) e 5 pontos corrigidos; gates do CI verdes (28/28, emulador incluído) |
| test    | done        | 2026-11-30 18:55 | test/report.md | Suíte verde (api 1679, emulador 169, app 1036, runner 111, contrato 373); 21 ✅, 1 ❌ não bloqueante (faixa com lista de runners desatualizada), 3 🔒; passada no navegador em claro, escuro e 360 px |

## Notas

- Pedido do usuário: tudo numa branch só. O Orca renomeou a branch do workspace de `guilhermebittelbrunn/cetacean`
  para `guilhermebittelbrunn/chore-review-pasted-attachments`; o commit base é o mesmo (`254ec9e`). Os commits
  vão para `feat/board-flow-reliability`, criada a partir dessa branch, porque o nome do Orca não segue o
  padrão `<project>/<type>/<title>`.
- Correções feitas fora das frentes: `setAuthTokenProvider` no SDK e no `ApiAuthProvider` (sessão expirada),
  `BoardSectionNav` (abas) e o script `agent-board-upload` do runner, que substitui o `curl` liberado para o
  envio de prints.
- Ordem de deploy: a API vai para produção antes de qualquer runner ser reinstalado. Um runner novo manda
  `runnerExit: "rejected"`, que a API antiga recusa.
