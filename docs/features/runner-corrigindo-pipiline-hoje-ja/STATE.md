---
slug: runner-corrigindo-pipiline-hoje-ja
title: Runner corrige a pipeline da PR e o card da PR aparece abaixo dos detalhes
task: -
spec: runner-corrigindo-pipiline-hoje-ja
branch: feat/runner-corrigindo-pipiline-hoje-ja
epic: -
updated: 2026-12-04 20:01
---

# Pipeline — Runner corrige a pipeline da PR e o card da PR aparece abaixo dos detalhes

| etapa   | status  | quando           | artefato        | resumo (1 linha) |
|---------|---------|------------------|-----------------|------------------|
| analyze | done    | 2026-12-04 18:54 | analyze/plan.md | Comando `/fix-checks` no kit e no repo; board lê commit status (a Vercel publica por esse canal, medido); `complete_stage` ganha `checksReport` e a run "nada corrigível" devolve a tentativa e põe o card esperando você; runner libera `gh` de leitura; PR logo abaixo de Detalhes nos três modos |
| develop | done    | 2026-12-04 19:36 | develop/handoff.md | Contrato, API (commit status, webhook `status`, `checksReport`), runner (`gh` de leitura), PR abaixo de Detalhes, `/fix-checks` no repo e no kit com `onChecksFailed` ligado, docs |
| review  | done    | 2026-12-04 20:01 | review/review.md | Sem bloqueante; 2 correções na API (status só cai para suítes em recusa por permissão; tentativa só volta se a cabeça não mudou), exceção de commit explícita no `/fix-checks`; gates estáticos verdes |
| test    | done    | 2026-12-04 21:55 | test/report.md | Sem defeito de código; 4 testes novos (18 casos), tela conferida nos três modos; test:emulator e /fix-checks real ficam 🔒 por ambiente |
| observe | pending | -                | -               | - (opcional)     |

## Notas

- Absorve a fatia 2 da `pr-checks-autofix`; o `/spec --sync` marca aquela spec como `superseded`.
- Pendência de infra para o `docs/PRE-PRODUCTION.md`: permissão Commit statuses: read e evento Status no
  GitHub App; `gh` autenticado na máquina do runner.
